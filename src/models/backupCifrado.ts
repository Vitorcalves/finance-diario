import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, randomBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { BackupInvalidoError } from './backup';

/**
 * Backup cifrado: o JSON do export (`backup.ts`) dentro de um envelope, para o
 * arquivo poder ir para o Drive, os Downloads ou o WhatsApp sem expor o banco.
 *
 * A chave sai da senha pelo scrypt, com sal aleatorio por arquivo, e cifra o
 * texto com AES-256-GCM. O GCM tambem autentica: senha errada e arquivo
 * alterado dao o mesmo erro, e nenhum dado sai sem a conferencia passar. Os
 * parametros do scrypt vao no envelope, entao mudar o custo padrao nao quebra
 * os arquivos ja exportados.
 *
 * So algoritmos padrao (RFC 7914 e NIST SP 800-38D): com a senha, o arquivo
 * abre fora do app, por exemplo com o `crypto` do Node. O teste confere isso.
 *
 * A senha chega por parametro. Quem le a variavel de ambiente e o
 * `senhaBackup.ts`.
 */

export const BACKUP_CIFRADO_FORMATO = 'finance-diario-backup-cifrado';
export const BACKUP_CIFRADO_VERSAO = 1;

const CIFRA = 'aes-256-gcm';
const KDF = 'scrypt';

const TAMANHO_CHAVE = 32;
const TAMANHO_SAL = 16;
/** 96 bits, o tamanho de nonce para o qual o GCM foi desenhado. */
const TAMANHO_NONCE = 12;
/** Etiqueta de autenticacao que o GCM poe no fim dos dados. */
const TAMANHO_ETIQUETA = 16;

export type ParametrosScrypt = {
  /** Custo de CPU e de memoria; potencia de 2. Dobrar o N dobra o tempo e a memoria. */
  N: number;
  /** Tamanho do bloco. A memoria usada e 128 * N * r bytes. */
  r: number;
  /** Paralelismo. */
  p: number;
};

/**
 * Custo do scrypt nos backups novos. O alvo e a derivacao levar de 1 a 2
 * segundos no aparelho: e o que cada tentativa de adivinhar a senha custa.
 *
 * Calibrar pelo proprio app: depois de gerar o backup, Integracao › Exportar
 * mostra o tempo da derivacao. Abaixo de 1 s, dobre o N; acima de 2 s, corte
 * pela metade. Os arquivos antigos continuam abrindo, porque cada um guarda os
 * parametros com que foi feito.
 *
 * O valor inicial saiu de uma medida no computador, so com o interpretador
 * (sem JIT, como o Hermes): 2^13 levou 1,5 s e 2^14 levou 3,7 s. Usa 8 MB.
 */
export const SCRYPT_PADRAO: ParametrosScrypt = { N: 2 ** 13, r: 8, p: 1 };

/**
 * Limites do que o Importar aceita ler. Sem eles, um arquivo com parametros
 * absurdos travaria o app ou estouraria a memoria antes de qualquer conferencia.
 */
const N_MAXIMO = 2 ** 20;
const R_MAXIMO = 16;
const P_MAXIMO = 16;
const MEMORIA_MAXIMA = 512 * 1024 * 1024;

/** O arquivo, como vai para o disco. `sal`, `nonce` e `dados` em base64. */
export type EnvelopeCifrado = {
  formato: string;
  versao: number;
  cifra: string;
  kdf: ParametrosScrypt & { algoritmo: string; sal: string };
  nonce: string;
  /** Texto cifrado seguido da etiqueta de autenticacao. */
  dados: string;
};

/** Envelope ja conferido e com os campos em bytes, pronto para o `decifrarBackup`. */
export type BackupCifrado = {
  scrypt: ParametrosScrypt;
  sal: Uint8Array;
  nonce: Uint8Array;
  dados: Uint8Array;
};

export type BackupCifradoGerado = {
  /** O envelope em JSON, pronto para salvar ou compartilhar. */
  json: string;
  /** Quanto o scrypt levou, em ms: a medida para calibrar o `SCRYPT_PADRAO`. */
  derivacaoMs: number;
};

/**
 * A senha nao abriu o backup. O GCM nao diz se a senha esta errada ou se o
 * arquivo foi alterado: nos dois casos a conferencia falha do mesmo jeito.
 */
export class SenhaIncorretaError extends Error {
  constructor() {
    super('Senha incorreta ou arquivo alterado.');
    this.name = 'SenhaIncorretaError';
  }
}

// ---- base64 ----
//
// Escrito aqui porque o Hermes nao tem `Buffer`, e o `btoa` so aceita texto.

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const CODIGO_DO_IGUAL = 61;

const CODIGOS = Array.from(ALFABETO, (letra) => letra.charCodeAt(0));

/** Valor de cada caractere do alfabeto pelo codigo dele; -1 para o que nao e base64. */
const VALORES = new Int8Array(128).fill(-1);
CODIGOS.forEach((codigo, valor) => {
  VALORES[codigo] = valor;
});

/**
 * Bytes de entrada por pedaco de texto. Multiplo de 3, para so o ultimo pedaco
 * levar `=`, e pequeno, porque cada caractere vira um argumento do
 * `String.fromCharCode`.
 */
const BLOCO_BASE64 = 3 * 1024;

const paraBase64 = (bytes: Uint8Array): string => {
  const pedacos: string[] = [];
  const saida: number[] = [];

  for (let inicio = 0; inicio < bytes.length; inicio += BLOCO_BASE64) {
    const fim = Math.min(inicio + BLOCO_BASE64, bytes.length);
    saida.length = 0;

    for (let i = inicio; i < fim; i += 3) {
      const temSegundo = i + 1 < fim;
      const temTerceiro = i + 2 < fim;
      const a = bytes[i];
      const b = temSegundo ? bytes[i + 1] : 0;
      const c = temTerceiro ? bytes[i + 2] : 0;

      saida.push(
        CODIGOS[a >> 2],
        CODIGOS[((a & 3) << 4) | (b >> 4)],
        temSegundo ? CODIGOS[((b & 15) << 2) | (c >> 6)] : CODIGO_DO_IGUAL,
        temTerceiro ? CODIGOS[c & 63] : CODIGO_DO_IGUAL,
      );
    }

    pedacos.push(String.fromCharCode.apply(null, saida));
  }

  return pedacos.join('');
};

/** Devolve `null` quando o texto nao e base64 valido. */
export const deBase64 = (texto: string): Uint8Array | null => {
  const tamanho = texto.length;

  if (tamanho % 4 !== 0) {
    return null;
  }

  let enchimento = 0;
  if (tamanho > 0 && texto.charCodeAt(tamanho - 1) === CODIGO_DO_IGUAL) enchimento += 1;
  if (tamanho > 1 && texto.charCodeAt(tamanho - 2) === CODIGO_DO_IGUAL) enchimento += 1;

  const bytes = new Uint8Array((tamanho / 4) * 3 - enchimento);
  const semEnchimento = tamanho - enchimento;
  let posicao = 0;

  for (let i = 0; i < tamanho; i += 4) {
    let grupo = 0;

    for (let j = i; j < i + 4; j += 1) {
      // O `=` do fim conta como zero; em qualquer outro lugar ele e invalido.
      const valor = j < semEnchimento ? (VALORES[texto.charCodeAt(j)] ?? -1) : 0;

      if (valor < 0) {
        return null;
      }

      grupo = (grupo << 6) | valor;
    }

    if (posicao < bytes.length) bytes[posicao++] = grupo >> 16;
    if (posicao < bytes.length) bytes[posicao++] = (grupo >> 8) & 255;
    if (posicao < bytes.length) bytes[posicao++] = grupo & 255;
  }

  return bytes;
};

// ---- envelope ----

const ehObjeto = (valor: unknown): valor is Record<string, unknown> => {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
};

const inteiroEntre = (valor: unknown, minimo: number, maximo: number): valor is number => {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= minimo && valor <= maximo;
};

const lerParametros = (kdf: Record<string, unknown>): ParametrosScrypt | null => {
  const { N, r, p } = kdf;

  const aceitos =
    inteiroEntre(N, 2, N_MAXIMO) &&
    (N & (N - 1)) === 0 &&
    inteiroEntre(r, 1, R_MAXIMO) &&
    inteiroEntre(p, 1, P_MAXIMO) &&
    128 * N * r <= MEMORIA_MAXIMA;

  return aceitos ? { N, r, p } : null;
};

/** Le um campo em base64 e confere o tamanho, em bytes. */
const lerBytes = (valor: unknown, campo: string, minimo: number, maximo: number): Uint8Array => {
  const bytes = typeof valor === 'string' ? deBase64(valor) : null;

  if (bytes === null || bytes.length < minimo || bytes.length > maximo) {
    throw new BackupInvalidoError(
      `Backup cifrado incompleto ou corrompido (campo "${campo}"). Exporte ou copie de novo.`,
    );
  }

  return bytes;
};

/**
 * Reconhece o envelope cifrado no texto escolhido ou colado no Importar.
 *
 * Devolve `null` quando o texto nao e um envelope: o chamador segue para o
 * `analisarBackup`, que le o JSON em claro dos backups antigos e da a mensagem
 * de erro do que nao for nem um nem outro. Envelope reconhecido mas com campo
 * invalido sobe como `BackupInvalidoError`.
 */
export const lerBackupCifrado = (texto: string): BackupCifrado | null => {
  // O JSON em claro pode ter varios MB: sem o nome do formato no texto, nem
  // vale o `JSON.parse`.
  if (!texto.includes(`"${BACKUP_CIFRADO_FORMATO}"`)) {
    return null;
  }

  let bruto: unknown;

  try {
    bruto = JSON.parse(texto.trim());
  } catch {
    return null;
  }

  if (!ehObjeto(bruto) || bruto.formato !== BACKUP_CIFRADO_FORMATO) {
    return null;
  }

  if (bruto.versao !== BACKUP_CIFRADO_VERSAO) {
    throw new BackupInvalidoError(
      `Versão de backup cifrado não suportada: ${String(bruto.versao)} ` +
        `(esperado ${BACKUP_CIFRADO_VERSAO}). Atualize o app antes de importar.`,
    );
  }

  const kdf = ehObjeto(bruto.kdf) ? bruto.kdf : {};

  if (bruto.cifra !== CIFRA || kdf.algoritmo !== KDF) {
    throw new BackupInvalidoError(
      `Backup cifrado com algoritmo não suportado (esperado ${CIFRA} com ${KDF}).`,
    );
  }

  const parametros = lerParametros(kdf);

  if (parametros === null) {
    throw new BackupInvalidoError(
      'Backup cifrado com parâmetros do scrypt inválidos ou altos demais para este app.',
    );
  }

  return {
    scrypt: parametros,
    sal: lerBytes(kdf.sal, 'sal', 8, 64),
    nonce: lerBytes(bruto.nonce, 'nonce', TAMANHO_NONCE, TAMANHO_NONCE),
    dados: lerBytes(bruto.dados, 'dados', TAMANHO_ETIQUETA, Number.MAX_SAFE_INTEGER),
  };
};

// ---- cifra ----

/**
 * Devolve a vez ao loop de eventos. O scrypt e o AES rodam em JavaScript e
 * seguram a thread por um ou dois segundos: a pausa antes de cada etapa deixa
 * a tela pintar o "Gerando..." e tratar um toque que estava na fila.
 */
const cederVez = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * A senha passa pelo NFKC antes: o mesmo "é" pode chegar como um caractere ou
 * como "e" + acento, conforme o teclado, e sem isso daria chaves diferentes.
 */
const derivarChave = (senha: string, sal: Uint8Array, { N, r, p }: ParametrosScrypt): Uint8Array =>
  scrypt(senha.normalize('NFKC'), sal, { N, r, p, dkLen: TAMANHO_CHAVE });

/**
 * Cifra o texto do backup com a senha e devolve o envelope em JSON.
 *
 * Sal e nonce novos a cada chamada: dois exports do mesmo banco, com a mesma
 * senha, saem diferentes. `parametros` existe para os testes, que usam um
 * custo baixo; o app usa o `SCRYPT_PADRAO`.
 */
export const cifrarBackup = async (
  texto: string,
  senha: string,
  parametros: ParametrosScrypt = SCRYPT_PADRAO,
): Promise<BackupCifradoGerado> => {
  if (senha.length === 0) {
    throw new Error('A senha do backup está vazia.');
  }

  const conferidos = lerParametros(parametros);

  if (conferidos === null) {
    throw new Error('Parâmetros do scrypt inválidos.');
  }

  const sal = randomBytes(TAMANHO_SAL);
  const nonce = randomBytes(TAMANHO_NONCE);

  await cederVez();
  const inicio = Date.now();
  const chave = derivarChave(senha, sal, conferidos);
  const derivacaoMs = Date.now() - inicio;

  try {
    await cederVez();
    const dados = gcm(chave, nonce).encrypt(utf8ToBytes(texto));

    await cederVez();
    const envelope: EnvelopeCifrado = {
      formato: BACKUP_CIFRADO_FORMATO,
      versao: BACKUP_CIFRADO_VERSAO,
      cifra: CIFRA,
      kdf: { algoritmo: KDF, ...conferidos, sal: paraBase64(sal) },
      nonce: paraBase64(nonce),
      dados: paraBase64(dados),
    };

    return { json: JSON.stringify(envelope, null, 2), derivacaoMs };
  } finally {
    chave.fill(0);
  }
};

/**
 * Abre o envelope com a senha e devolve o texto do backup, pronto para o
 * `analisarBackup`. Senha errada ou arquivo alterado: `SenhaIncorretaError`.
 */
export const decifrarBackup = async (backup: BackupCifrado, senha: string): Promise<string> => {
  await cederVez();
  const chave = derivarChave(senha, backup.sal, backup.scrypt);

  try {
    await cederVez();
    let claro: Uint8Array;

    try {
      claro = gcm(chave, backup.nonce).decrypt(backup.dados);
    } catch {
      throw new SenhaIncorretaError();
    }

    return bytesToUtf8(claro);
  } finally {
    chave.fill(0);
  }
};
