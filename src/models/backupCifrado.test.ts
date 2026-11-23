import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { prepararBanco } from '../../tests/setup/banco';
import { analisarBackup, BackupInvalidoError, exportarBanco, importarBanco } from './backup';
import {
  BACKUP_CIFRADO_FORMATO,
  BACKUP_CIFRADO_VERSAO,
  cifrarBackup,
  decifrarBackup,
  type EnvelopeCifrado,
  lerBackupCifrado,
  type ParametrosScrypt,
  SCRYPT_PADRAO,
  SenhaIncorretaError,
} from './backupCifrado';
import { insertEmpresa } from './empresas';
import { insertMarca } from './marcas';

const SENHA = 'senha fixa dos testes';

/** Custo minimo: os testes conferem o formato e a cifra, nao a demora. */
const RAPIDO: ParametrosScrypt = { N: 16, r: 8, p: 1 };

const TEXTO = JSON.stringify({ observacao: 'ação, coração e "aspas" 🙂', valor: -123.45 });

const cifrar = async (texto = TEXTO, senha = SENHA): Promise<EnvelopeCifrado> =>
  JSON.parse((await cifrarBackup(texto, senha, RAPIDO)).json) as EnvelopeCifrado;

/** Le o envelope, que nos testes sempre e reconhecido. */
const ler = (
  envelope: EnvelopeCifrado | string,
): NonNullable<ReturnType<typeof lerBackupCifrado>> => {
  const lido = lerBackupCifrado(typeof envelope === 'string' ? envelope : JSON.stringify(envelope));
  assert.ok(lido !== null, 'esperava reconhecer o envelope');
  return lido;
};

const abrir = (envelope: EnvelopeCifrado, senha = SENHA): Promise<string> =>
  decifrarBackup(ler(envelope), senha);

/** Troca um caractere do meio de um campo em base64 por outro, tambem valido. */
const adulterar = (base64: string): string => {
  const meio = Math.floor(base64.length / 2);
  const trocado = base64[meio] === 'A' ? 'B' : 'A';
  return base64.slice(0, meio) + trocado + base64.slice(meio + 1);
};

const recusaLeitura = (envelope: unknown, trecho: RegExp): void => {
  assert.throws(
    () => lerBackupCifrado(JSON.stringify(envelope)),
    (error: unknown) => {
      assert.ok(error instanceof BackupInvalidoError, 'esperava BackupInvalidoError');
      assert.match(error.message, trecho);
      return true;
    },
  );
};

describe('cifrarBackup', () => {
  test('monta o envelope com formato, versao, cifra e parametros do scrypt', async () => {
    const envelope = await cifrar();

    assert.equal(envelope.formato, BACKUP_CIFRADO_FORMATO);
    assert.equal(envelope.versao, BACKUP_CIFRADO_VERSAO);
    assert.equal(envelope.cifra, 'aes-256-gcm');
    assert.deepEqual(
      { ...envelope.kdf, sal: '' },
      { algoritmo: 'scrypt', N: 16, r: 8, p: 1, sal: '' },
    );
    assert.equal(Buffer.from(envelope.kdf.sal, 'base64').length, 16);
    assert.equal(Buffer.from(envelope.nonce, 'base64').length, 12);
    // Texto cifrado do tamanho do original, mais a etiqueta de 16 bytes.
    assert.equal(
      Buffer.from(envelope.dados, 'base64').length,
      Buffer.byteLength(TEXTO, 'utf8') + 16,
    );
  });

  test('o texto do backup nao aparece no envelope', async () => {
    const { json } = await cifrarBackup(TEXTO, SENHA, RAPIDO);

    assert.ok(!json.includes('observacao'));
    assert.ok(!json.includes('aspas'));
    assert.ok(!json.includes(SENHA));
  });

  test('sal e nonce novos a cada arquivo', async () => {
    const [primeiro, segundo] = await Promise.all([cifrar(), cifrar()]);

    assert.notEqual(primeiro.kdf.sal, segundo.kdf.sal);
    assert.notEqual(primeiro.nonce, segundo.nonce);
    assert.notEqual(primeiro.dados, segundo.dados);
  });

  test('sem parametros usa o custo padrao e informa o tempo da derivacao', async () => {
    const gerado = await cifrarBackup(TEXTO, SENHA);
    const envelope = JSON.parse(gerado.json) as EnvelopeCifrado;

    assert.deepEqual({ N: envelope.kdf.N, r: envelope.kdf.r, p: envelope.kdf.p }, SCRYPT_PADRAO);
    assert.ok(Number.isInteger(gerado.derivacaoMs) && gerado.derivacaoMs >= 0);
    assert.equal(await abrir(envelope), TEXTO);
  });

  test('recusa senha vazia e parametros invalidos', async () => {
    await assert.rejects(cifrarBackup(TEXTO, '', RAPIDO), /senha do backup está vazia/);
    await assert.rejects(cifrarBackup(TEXTO, SENHA, { N: 1000, r: 8, p: 1 }), /scrypt inválidos/);
    await assert.rejects(cifrarBackup(TEXTO, SENHA, { N: 16, r: 0, p: 1 }), /scrypt inválidos/);
  });
});

describe('decifrarBackup', () => {
  test('devolve o texto original, com acentos e emoji', async () => {
    assert.equal(await abrir(await cifrar()), TEXTO);
  });

  test('ida e volta com textos de todos os restos de base64', async () => {
    // 0, 1 e 2 bytes sobrando no fim: sem `=`, com `==` e com `=`.
    for (const texto of ['', 'a', 'ab', 'abc', 'abcd', 'x'.repeat(10000)]) {
      assert.equal(await abrir(await cifrar(texto)), texto);
    }
  });

  test('senha errada da SenhaIncorretaError', async () => {
    const envelope = await cifrar();

    await assert.rejects(abrir(envelope, 'outra senha'), SenhaIncorretaError);
    await assert.rejects(abrir(envelope, SENHA.toUpperCase()), SenhaIncorretaError);
    await assert.rejects(abrir(envelope, `${SENHA} `), SenhaIncorretaError);
  });

  test('arquivo alterado da o mesmo erro da senha errada', async () => {
    const envelope = await cifrar();

    await assert.rejects(
      abrir({ ...envelope, dados: adulterar(envelope.dados) }),
      SenhaIncorretaError,
    );
    await assert.rejects(
      abrir({ ...envelope, nonce: adulterar(envelope.nonce) }),
      SenhaIncorretaError,
    );
    await assert.rejects(
      abrir({ ...envelope, kdf: { ...envelope.kdf, sal: adulterar(envelope.kdf.sal) } }),
      SenhaIncorretaError,
    );
    // Trocar o custo no arquivo muda a chave: nao ha como baratear a tentativa.
    await assert.rejects(
      abrir({ ...envelope, kdf: { ...envelope.kdf, N: 32 } }),
      SenhaIncorretaError,
    );
  });

  test('dados cortados no fim nao abrem', async () => {
    const envelope = await cifrar('x'.repeat(300));
    const cortado = envelope.dados.slice(0, envelope.dados.length - 8);

    await assert.rejects(abrir({ ...envelope, dados: cortado }), SenhaIncorretaError);
  });

  test('a mesma senha abre com o acento composto ou separado', async () => {
    const composta = 'café da manhã'.normalize('NFC');
    const separada = composta.normalize('NFD');
    assert.notEqual(composta, separada);

    assert.equal(await abrir(await cifrar(TEXTO, composta), separada), TEXTO);
  });
});

describe('o formato abre fora do app', () => {
  test('o crypto do Node decifra o envelope do app', async () => {
    const envelope = await cifrar();
    const { N, r, p } = envelope.kdf;
    const chave = scryptSync(SENHA, Buffer.from(envelope.kdf.sal, 'base64'), 32, { N, r, p });
    const dados = Buffer.from(envelope.dados, 'base64');

    const decifrador = createDecipheriv(
      'aes-256-gcm',
      chave,
      Buffer.from(envelope.nonce, 'base64'),
    );
    decifrador.setAuthTag(dados.subarray(dados.length - 16));
    const claro = Buffer.concat([
      decifrador.update(dados.subarray(0, dados.length - 16)),
      decifrador.final(),
    ]);

    assert.equal(claro.toString('utf8'), TEXTO);
  });

  test('o app decifra um envelope montado com o crypto do Node', async () => {
    const parametros = { N: 64, r: 4, p: 2 };

    for (const texto of [TEXTO, 'a', 'ab', 'abc']) {
      const sal = randomBytes(16);
      const nonce = randomBytes(12);
      const chave = scryptSync(SENHA, sal, 32, parametros);
      const cifrador = createCipheriv('aes-256-gcm', chave, nonce);
      const dados = Buffer.concat([
        cifrador.update(texto, 'utf8'),
        cifrador.final(),
        cifrador.getAuthTag(),
      ]);

      const envelope: EnvelopeCifrado = {
        formato: BACKUP_CIFRADO_FORMATO,
        versao: BACKUP_CIFRADO_VERSAO,
        cifra: 'aes-256-gcm',
        kdf: { algoritmo: 'scrypt', ...parametros, sal: sal.toString('base64') },
        nonce: nonce.toString('base64'),
        dados: dados.toString('base64'),
      };

      assert.equal(await abrir(envelope), texto);
    }
  });
});

describe('lerBackupCifrado', () => {
  test('nao reconhece o JSON em claro nem texto que nao e JSON', () => {
    const emClaro = JSON.stringify({ formato: 'finance-diario-backup', versao: 1, tabelas: {} });

    assert.equal(lerBackupCifrado(emClaro), null);
    assert.equal(lerBackupCifrado(''), null);
    assert.equal(lerBackupCifrado('{ "formato": '), null);
    assert.equal(lerBackupCifrado(`{ "formato": "${BACKUP_CIFRADO_FORMATO}", `), null);
    assert.equal(lerBackupCifrado('[]'), null);
  });

  test('o nome do formato dentro dos dados de um backup em claro nao engana', () => {
    const emClaro = JSON.stringify({
      formato: 'finance-diario-backup',
      versao: 1,
      tabelas: { notas: [{ texto: BACKUP_CIFRADO_FORMATO }] },
    });

    assert.equal(lerBackupCifrado(emClaro), null);
  });

  test('reconhece o envelope com espacos em volta e com as chaves em outra ordem', async () => {
    const envelope = await cifrar();
    const reordenado = {
      dados: envelope.dados,
      nonce: envelope.nonce,
      kdf: envelope.kdf,
      cifra: envelope.cifra,
      versao: envelope.versao,
      formato: envelope.formato,
    };

    assert.equal(await decifrarBackup(ler(`\n  ${JSON.stringify(envelope)}\n`), SENHA), TEXTO);
    assert.equal(await decifrarBackup(ler(JSON.stringify(reordenado)), SENHA), TEXTO);
  });

  test('recusa versao e algoritmos que este app nao conhece', async () => {
    const envelope = await cifrar();

    recusaLeitura({ ...envelope, versao: 2 }, /Versão de backup cifrado não suportada: 2/);
    recusaLeitura({ ...envelope, cifra: 'aes-128-cbc' }, /algoritmo não suportado/);
    recusaLeitura(
      { ...envelope, kdf: { ...envelope.kdf, algoritmo: 'pbkdf2' } },
      /algoritmo não suportado/,
    );
    recusaLeitura({ ...envelope, kdf: undefined }, /algoritmo não suportado/);
  });

  test('recusa parametros do scrypt invalidos ou altos demais', async () => {
    const envelope = await cifrar();
    const comKdf = (kdf: Partial<EnvelopeCifrado['kdf']>): unknown => ({
      ...envelope,
      kdf: { ...envelope.kdf, ...kdf },
    });

    recusaLeitura(comKdf({ N: 1000 }), /parâmetros do scrypt/);
    recusaLeitura(comKdf({ N: 2 ** 21 }), /parâmetros do scrypt/);
    recusaLeitura(comKdf({ N: 16.5 }), /parâmetros do scrypt/);
    recusaLeitura(comKdf({ N: '16' as never }), /parâmetros do scrypt/);
    recusaLeitura(comKdf({ r: 0 }), /parâmetros do scrypt/);
    recusaLeitura(comKdf({ p: 17 }), /parâmetros do scrypt/);
    // 2^20 * 16 * 128 bytes = 2 GB de memoria.
    recusaLeitura(comKdf({ N: 2 ** 20, r: 16 }), /parâmetros do scrypt/);
  });

  test('recusa campo em base64 invalido ou de tamanho errado', async () => {
    const envelope = await cifrar();

    recusaLeitura({ ...envelope, dados: 'não é base64!' }, /campo "dados"/);
    // `=` no meio do texto, e nao no fim.
    recusaLeitura({ ...envelope, dados: `QUJD=UJD${'QUJD'.repeat(8)}` }, /campo "dados"/);
    recusaLeitura({ ...envelope, dados: 'QUJD' }, /campo "dados"/);
    recusaLeitura({ ...envelope, dados: undefined }, /campo "dados"/);
    recusaLeitura({ ...envelope, nonce: 'QUJD' }, /campo "nonce"/);
    recusaLeitura({ ...envelope, kdf: { ...envelope.kdf, sal: 'QQ==' } }, /campo "sal"/);
  });
});

describe('backup do banco cifrado', () => {
  beforeEach(async () => {
    await prepararBanco();
  });

  test('exportar, cifrar, decifrar e importar devolve o mesmo banco', async () => {
    await insertMarca({ nome: 'Marca A', created_at: '2026-01-01T00:00:00.000Z' });
    await insertEmpresa({
      id: 'e1',
      nome: 'Loja',
      observacao: 'observação com acento',
      created_at: '2026-01-01T00:00:00.000Z',
    });
    const original = await exportarBanco();
    const { json } = await cifrarBackup(JSON.stringify(original), SENHA, RAPIDO);

    await prepararBanco();
    await importarBanco(analisarBackup(await decifrarBackup(ler(json), SENHA)));

    assert.deepEqual((await exportarBanco()).tabelas, original.tabelas);
  });

  test('o analisarBackup nao aceita o envelope como backup em claro', async () => {
    const { json } = await cifrarBackup(JSON.stringify(await exportarBanco()), SENHA, RAPIDO);

    assert.throws(() => analisarBackup(json), BackupInvalidoError);
  });
});
