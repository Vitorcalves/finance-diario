import { normalizarTexto } from './busca';

/**
 * Leitura do extrato do banco (tarefa F2): OFX (o formato de "exportar para
 * Money/Quicken" dos bancos, nas versoes SGML e XML) e CSV (planilha). Modulo
 * puro, sem React nem banco: recebe o texto do arquivo e devolve as linhas.
 */

/** Uma linha do extrato, ja no formato do app. */
export type LinhaExtrato = {
  /**
   * Identificador da linha: o `FITID` do OFX ou a coluna de identificador do
   * CSV. Sem ele, um gerado a partir de data, valor, descricao e da ordem das
   * linhas iguais, para o mesmo arquivo dar sempre os mesmos ids.
   */
  idExtrato: string;
  /** YYYY-MM-DD. */
  data: string;
  /** Com sinal, do ponto de vista da conta: negativo saiu, positivo entrou. */
  valor: number;
  descricao: string;
};

export type FormatoExtrato = 'ofx' | 'csv';

export type ExtratoLido = {
  formato: FormatoExtrato;
  /** O OFX diz se e extrato de cartao (`CREDITCARDMSGSRSV1`); no CSV, `null`. */
  ehCartao: boolean | null;
  linhas: LinhaExtrato[];
  /** O que foi pulado e por que, para a tela mostrar. */
  avisos: string[];
};

export type ResultadoExtrato = { ok: true; extrato: ExtratoLido } | { ok: false; erro: string };

// ---- texto do arquivo ----

/**
 * UTF-8 quando os bytes sao UTF-8 valido; senao Latin-1 (muitos bancos
 * brasileiros gravam o OFX em `CHARSET:1252`). Escrito aqui porque o Hermes
 * nao garante `TextDecoder`.
 */
export const decodificarTexto = (bytes: Uint8Array): string => {
  const inicio = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const codigos: number[] = [];
  let i = inicio;

  while (i < bytes.length) {
    const byte = bytes[i];
    let tamanho = 0;
    let codigo = 0;

    if (byte < 0x80) {
      codigos.push(byte);
      i += 1;
      continue;
    } else if (byte >= 0xc2 && byte <= 0xdf) {
      tamanho = 2;
      codigo = byte & 0x1f;
    } else if (byte >= 0xe0 && byte <= 0xef) {
      tamanho = 3;
      codigo = byte & 0x0f;
    } else if (byte >= 0xf0 && byte <= 0xf4) {
      tamanho = 4;
      codigo = byte & 0x07;
    } else {
      return decodificarLatin1(bytes, inicio);
    }

    if (i + tamanho > bytes.length) {
      return decodificarLatin1(bytes, inicio);
    }

    for (let j = 1; j < tamanho; j += 1) {
      const continuacao = bytes[i + j];

      if ((continuacao & 0xc0) !== 0x80) {
        return decodificarLatin1(bytes, inicio);
      }

      codigo = (codigo << 6) | (continuacao & 0x3f);
    }

    codigos.push(codigo);
    i += tamanho;
  }

  return textoDeCodigos(codigos);
};

const decodificarLatin1 = (bytes: Uint8Array, inicio: number): string =>
  textoDeCodigos(Array.from(bytes.subarray(inicio)));

const textoDeCodigos = (codigos: number[]): string => {
  const pedacos: string[] = [];

  // Em blocos: cada codigo vira um argumento do `fromCodePoint`.
  for (let i = 0; i < codigos.length; i += 4096) {
    pedacos.push(String.fromCodePoint(...codigos.slice(i, i + 4096)));
  }

  return pedacos.join('');
};

// ---- numeros, datas e texto ----

/**
 * "1.234,56", "-35,00", "R$ 35,00", "(35,00)", "35.5" e "-1,234.56". Com
 * virgula e ponto, o ultimo dos dois e o decimal; so com virgula, ela e o
 * decimal; so com ponto, o ponto e o decimal. `null` quando nao e numero.
 */
export const lerValor = (texto: string): number | null => {
  let limpo = texto.replace(/R\$|\s/gi, '');
  let negativo = false;

  if (/^\(.*\)$/.test(limpo)) {
    negativo = true;
    limpo = limpo.slice(1, -1);
  }

  if (limpo.endsWith('-')) {
    negativo = !negativo;
    limpo = limpo.slice(0, -1);
  }

  const ultimaVirgula = limpo.lastIndexOf(',');
  const ultimoPonto = limpo.lastIndexOf('.');

  if (ultimaVirgula > ultimoPonto) {
    limpo = limpo.replace(/\./g, '').replace(',', '.');
  } else if (ultimaVirgula !== -1) {
    limpo = limpo.replace(/,/g, '');
  }

  if (!/^[+-]?\d+(\.\d+)?$/.test(limpo)) {
    return null;
  }

  const valor = Math.round(Number(limpo) * 100) / 100;
  return negativo ? -valor : valor;
};

/** DD/MM/AAAA, DD/MM/AA, DD-MM-AAAA, AAAA-MM-DD e AAAAMMDD (OFX). `null` se invalida. */
export const lerData = (texto: string): string | null => {
  const limpo = texto.trim();
  let ano: number;
  let mes: number;
  let dia: number;

  const brasileira = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(\s|$)/.exec(limpo);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(limpo);
  const ofx = /^(\d{4})(\d{2})(\d{2})/.exec(limpo);

  if (iso) {
    [ano, mes, dia] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (brasileira) {
    dia = Number(brasileira[1]);
    mes = Number(brasileira[2]);
    ano = Number(brasileira[3]);
    ano = brasileira[3].length === 2 ? 2000 + ano : ano;
  } else if (ofx) {
    [ano, mes, dia] = [Number(ofx[1]), Number(ofx[2]), Number(ofx[3])];
  } else {
    return null;
  }

  const data = new Date(Date.UTC(ano, mes - 1, dia));

  if (
    data.getUTCFullYear() !== ano ||
    data.getUTCMonth() !== mes - 1 ||
    data.getUTCDate() !== dia
  ) {
    return null;
  }

  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
};

const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const limparDescricao = (texto: string): string =>
  texto
    .replace(/&(#\d+|[a-z]+);/gi, (inteira: string, nome: string) => {
      if (nome.startsWith('#')) {
        return String.fromCodePoint(Number(nome.slice(1)));
      }

      return ENTIDADES[nome.toLowerCase()] ?? inteira;
    })
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Da id as linhas sem identificador: o mesmo arquivo da sempre os mesmos ids,
 * e duas linhas iguais no mesmo dia (dois cafes de R$ 5) ganham `#1` e `#2`.
 */
const idGerado = (
  data: string,
  valor: number,
  descricao: string,
  vistos: Map<string, number>,
): string => {
  const base = `${data}|${Math.round(valor * 100)}|${normalizarTexto(descricao)}`;
  const vez = (vistos.get(base) ?? 0) + 1;
  vistos.set(base, vez);
  return `gerado:${base}#${vez}`;
};

/** Linha de saldo que alguns bancos poem no meio do extrato: nao e lancamento. */
const ehLinhaDeSaldo = (descricao: string): boolean =>
  /^(saldo|s\s*a\s*l\s*d\s*o)\b/.test(normalizarTexto(descricao));

// ---- OFX ----

const campoOfx = (bloco: string, tag: string): string | null => {
  const achado = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(bloco);
  const valor = achado?.[1].trim();
  return valor ? valor : null;
};

/** Le o OFX 1 (SGML, sem fechar as tags simples) e o OFX 2 (XML). */
export const lerOfx = (texto: string): ResultadoExtrato => {
  const blocos = texto.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi);

  if (!blocos) {
    return { ok: false, erro: 'O arquivo OFX não tem nenhum lançamento.' };
  }

  const linhas: LinhaExtrato[] = [];
  const avisos: string[] = [];
  const vistos = new Map<string, number>();
  let ignoradas = 0;

  for (const bloco of blocos) {
    const data = lerData(campoOfx(bloco, 'DTPOSTED') ?? '');
    const valor = lerValor(campoOfx(bloco, 'TRNAMT') ?? '');
    const descricao = limparDescricao(
      campoOfx(bloco, 'MEMO') ?? campoOfx(bloco, 'NAME') ?? campoOfx(bloco, 'TRNTYPE') ?? '',
    );

    if (!data || valor === null || valor === 0 || ehLinhaDeSaldo(descricao)) {
      ignoradas += 1;
      continue;
    }

    const fitid = campoOfx(bloco, 'FITID');
    linhas.push({
      idExtrato: fitid ? `ofx:${fitid}` : idGerado(data, valor, descricao, vistos),
      data,
      valor,
      descricao: descricao || 'Lançamento do extrato',
    });
  }

  if (ignoradas > 0) {
    avisos.push(
      `${ignoradas} ${ignoradas === 1 ? 'linha pulada' : 'linhas puladas'} (saldo, valor zero ou sem data).`,
    );
  }

  return {
    ok: true,
    extrato: {
      formato: 'ofx',
      ehCartao: /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(texto),
      linhas,
      avisos,
    },
  };
};

// ---- CSV ----

/** Separa uma linha do CSV respeitando as aspas ("Padaria; centro"). */
const celulasCsv = (linha: string, separador: string): string[] => {
  const celulas: string[] = [];
  let atual = '';
  let entreAspas = false;

  for (let i = 0; i < linha.length; i += 1) {
    const letra = linha[i];

    if (letra === '"') {
      if (entreAspas && linha[i + 1] === '"') {
        atual += '"';
        i += 1;
      } else {
        entreAspas = !entreAspas;
      }
    } else if (letra === separador && !entreAspas) {
      celulas.push(atual.trim());
      atual = '';
    } else {
      atual += letra;
    }
  }

  celulas.push(atual.trim());
  return celulas;
};

const escolherSeparador = (linhas: string[]): string => {
  const amostra = linhas.slice(0, 5).join('\n');
  const contar = (separador: string): number => amostra.split(separador).length - 1;
  return [';', '\t', ','].reduce((melhor, separador) =>
    contar(separador) > contar(melhor) ? separador : melhor,
  );
};

type ColunasCsv = {
  data: number;
  descricao: number;
  /** Coluna unica de valor, com sinal; `-1` quando o banco separa credito e debito. */
  valor: number;
  credito: number;
  debito: number;
  id: number;
};

const indiceDe = (cabecalho: string[], aceita: (nome: string) => boolean): number =>
  cabecalho.findIndex((nome) => aceita(nome));

/** Acha as colunas pelo nome no cabecalho (Nubank, Inter, Itau, BB...). `null` sem cabecalho. */
const colunasDoCabecalho = (celulas: string[]): ColunasCsv | null => {
  const nomes = celulas.map((celula) => normalizarTexto(celula));
  const data = indiceDe(nomes, (nome) => nome === 'date' || nome.startsWith('data'));
  const descricao = indiceDe(nomes, (nome) =>
    /descri|historico|^title$|^titulo$|estabelecimento|^memo$|^lancamento$|^detalhe/.test(nome),
  );
  const valor = indiceDe(nomes, (nome) => /^valor|^amount|^quantia|^montante/.test(nome));
  const credito = indiceDe(nomes, (nome) => /^credito|^entrada/.test(nome));
  const debito = indiceDe(nomes, (nome) => /^debito|^saida/.test(nome));
  const id = indiceDe(nomes, (nome) => /^identificador|^id$|^fitid|^id da transacao/.test(nome));

  if (data === -1 || descricao === -1 || (valor === -1 && (credito === -1 || debito === -1))) {
    return null;
  }

  return { data, descricao, valor, credito, debito, id };
};

/** Le o CSV pelo cabecalho; o cabecalho pode vir depois de algumas linhas de titulo. */
export const lerCsv = (texto: string): ResultadoExtrato => {
  // BOM do UTF-8 no comeco (Excel grava assim).
  const semBom = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
  const todas = semBom.split(/\r?\n/);
  const separador = escolherSeparador(todas.filter((linha) => linha.trim()));
  let colunas: ColunasCsv | null = null;
  let inicio = 0;

  for (let i = 0; i < Math.min(todas.length, 20) && !colunas; i += 1) {
    colunas = colunasDoCabecalho(celulasCsv(todas[i], separador));
    inicio = i + 1;
  }

  if (!colunas) {
    return {
      ok: false,
      erro: 'Não achei as colunas de data, descrição e valor no cabeçalho do CSV.',
    };
  }

  const linhas: LinhaExtrato[] = [];
  const vistos = new Map<string, number>();
  let ignoradas = 0;

  for (const linha of todas.slice(inicio)) {
    if (!linha.trim()) {
      continue;
    }

    const celulas = celulasCsv(linha, separador);
    const data = lerData(celulas[colunas.data] ?? '');
    const descricao = limparDescricao(celulas[colunas.descricao] ?? '');
    let valor: number | null;

    if (colunas.valor !== -1) {
      valor = lerValor(celulas[colunas.valor] ?? '');
    } else {
      const credito = lerValor(celulas[colunas.credito] ?? '') ?? 0;
      const debito = lerValor(celulas[colunas.debito] ?? '') ?? 0;
      valor = Math.abs(credito) - Math.abs(debito);
    }

    if (!data || valor === null || valor === 0 || !descricao || ehLinhaDeSaldo(descricao)) {
      ignoradas += 1;
      continue;
    }

    const id = colunas.id === -1 ? '' : (celulas[colunas.id] ?? '');
    linhas.push({
      idExtrato: id ? `csv:${id}` : idGerado(data, valor, descricao, vistos),
      data,
      valor,
      descricao,
    });
  }

  return {
    ok: true,
    extrato: {
      formato: 'csv',
      ehCartao: null,
      linhas,
      avisos:
        ignoradas > 0
          ? [
              `${ignoradas} ${ignoradas === 1 ? 'linha pulada' : 'linhas puladas'} (saldo, valor zero ou sem data).`,
            ]
          : [],
    },
  };
};

/** Decide o formato pelo conteudo: OFX tem `<OFX>`; o resto e tratado como CSV. */
export const lerExtrato = (texto: string): ResultadoExtrato => {
  if (/<OFX>|OFXHEADER/i.test(texto)) {
    return lerOfx(texto);
  }

  if (!texto.trim()) {
    return { ok: false, erro: 'O arquivo está vazio.' };
  }

  return lerCsv(texto);
};

/** Troca o sinal de todas as linhas: CSV de fatura de cartao costuma trazer o gasto positivo. */
export const inverterSinais = (linhas: LinhaExtrato[]): LinhaExtrato[] =>
  linhas.map((linha) => ({ ...linha, valor: -linha.valor }));
