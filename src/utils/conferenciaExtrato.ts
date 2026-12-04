import { normalizarTexto } from './busca';
import type { LinhaExtrato } from './extratoBancario';
import { chaveDescricao, type DescricaoUsada } from './sugestoesDescricao';

/**
 * Conferencia do extrato com o que ja esta no app (tarefa F2). Modulo puro:
 * a tela le o arquivo e os lancamentos da conta e recebe cada linha
 * classificada, com a acao sugerida.
 *
 * - `ja_importado`: o id da linha ja foi gravado numa importacao anterior.
 * - `ja_lancado`: ha um lancamento na conta com o mesmo valor e data proxima,
 *   que ainda nao esta ligado a outra linha do extrato.
 * - `novo`: nada parecido; vira lancamento, com a categoria sugerida.
 */

export type SituacaoLinha = 'ja_importado' | 'ja_lancado' | 'novo';

/** O que fazer com a linha ao importar. */
export type AcaoLinha = 'lancar' | 'vincular' | 'ignorar';

/** Lancamento da conta, do ponto de vista dela (transferencia recebida vem positiva). */
export type LancamentoDaConta = {
  id: string;
  data: string;
  valor: number;
  descricao: string;
  /** Ja ligado a uma linha de extrato importada antes. */
  vinculado: boolean;
};

export type SugestaoLinha = {
  categoriaId: string | null;
  empresaId: string | null;
};

export type LinhaConferida = LinhaExtrato & {
  situacao: SituacaoLinha;
  /** O lancamento parecido (`ja_lancado`); `null` nas outras. */
  lancamento: LancamentoDaConta | null;
  sugestao: SugestaoLinha;
  /** Acao inicial; o usuario troca na tela. */
  acao: AcaoLinha;
};

/** Ate quantos dias de diferenca o lancamento do app conta como a mesma linha. */
export const TOLERANCIA_DIAS = 3;

const DIA_MS = 24 * 60 * 60 * 1000;

const diasEntre = (a: string, b: string): number =>
  Math.round(Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DIA_MS);

const centavos = (valor: number): number => Math.round(valor * 100);

export type CatalogoSugestao = {
  /** Descricoes ja usadas (`agruparDescricoes`): a mesma descricao repete categoria e empresa. */
  descricoes: DescricaoUsada[];
  empresas: { id: string; nome: string }[];
  /** Categoria que a empresa sugere para o tipo (a do formulario de lancamento). */
  categoriaDaEmpresa: (empresaId: string, tipo: 'saida' | 'entrada') => string | null;
};

/**
 * Categoria e empresa para a linha nova:
 * 1. a mesma descricao ja lancada antes (do mesmo tipo) repete as dela;
 * 2. senao, a empresa cujo nome aparece na descricao do banco ("COMPRA
 *    CARTAO PADARIA SAO JOSE" acha a empresa "Padaria São José"), com a
 *    categoria que ela sugere. Nome com menos de 3 letras nao conta.
 */
export const sugerirParaLinha = (
  linha: LinhaExtrato,
  catalogo: CatalogoSugestao,
): SugestaoLinha => {
  const tipo = linha.valor < 0 ? 'saida' : 'entrada';
  const chave = chaveDescricao(linha.descricao);
  const mesma = catalogo.descricoes.find(
    (usada) => usada.tipo === tipo && chaveDescricao(usada.descricao) === chave,
  );

  if (mesma) {
    return { categoriaId: mesma.categoriaId, empresaId: mesma.empresaId };
  }

  const texto = ` ${normalizarTexto(linha.descricao).replace(/[^a-z0-9]+/g, ' ')} `;
  const empresa = catalogo.empresas
    .map((atual) => ({
      atual,
      nome: normalizarTexto(atual.nome)
        .replace(/[^a-z0-9]+/g, ' ')
        .trim(),
    }))
    .filter(({ nome }) => nome.length >= 3 && texto.includes(` ${nome} `))
    // O nome mais longo e o mais especifico: "Padaria Sao Jose" antes de "Sao Jose".
    .sort((a, b) => b.nome.length - a.nome.length)[0]?.atual;

  if (empresa) {
    return { categoriaId: catalogo.categoriaDaEmpresa(empresa.id, tipo), empresaId: empresa.id };
  }

  return { categoriaId: null, empresaId: null };
};

export type OpcoesConferencia = {
  /** Ids de linha ja gravados em importacoes anteriores desta conta. */
  idsImportados: Set<string>;
  /** Extrato de cartao: o que entra (pagamento da fatura, estorno) comeca ignorado. */
  ehCartao: boolean;
};

/**
 * Classifica as linhas. Cada lancamento do app casa com no maximo uma linha:
 * dois cafes de R$ 5 no extrato precisam de dois cafes no app. Entre os
 * candidatos, fica o de data mais proxima.
 */
export const conferirExtrato = (
  linhas: LinhaExtrato[],
  lancamentos: LancamentoDaConta[],
  catalogo: CatalogoSugestao,
  opcoes: OpcoesConferencia,
): LinhaConferida[] => {
  const usados = new Set<string>();
  const ordem = linhas
    .map((linha, indice) => ({ linha, indice }))
    .sort((a, b) => a.linha.data.localeCompare(b.linha.data) || a.indice - b.indice);
  const resultado = new Array<LinhaConferida>(linhas.length);

  for (const { linha, indice } of ordem) {
    const vazia: SugestaoLinha = { categoriaId: null, empresaId: null };

    if (opcoes.idsImportados.has(linha.idExtrato)) {
      resultado[indice] = {
        ...linha,
        situacao: 'ja_importado',
        lancamento: null,
        sugestao: vazia,
        acao: 'ignorar',
      };
      continue;
    }

    const parecido = lancamentos
      .filter(
        (lancamento) =>
          !lancamento.vinculado &&
          !usados.has(lancamento.id) &&
          centavos(lancamento.valor) === centavos(linha.valor) &&
          diasEntre(lancamento.data, linha.data) <= TOLERANCIA_DIAS,
      )
      .sort(
        (a, b) =>
          diasEntre(a.data, linha.data) - diasEntre(b.data, linha.data) ||
          a.data.localeCompare(b.data),
      )[0];

    if (parecido) {
      usados.add(parecido.id);
      resultado[indice] = {
        ...linha,
        situacao: 'ja_lancado',
        lancamento: parecido,
        sugestao: vazia,
        acao: 'vincular',
      };
      continue;
    }

    resultado[indice] = {
      ...linha,
      situacao: 'novo',
      lancamento: null,
      sugestao: sugerirParaLinha(linha, catalogo),
      acao: opcoes.ehCartao && linha.valor > 0 ? 'ignorar' : 'lancar',
    };
  }

  return resultado;
};

export type ResumoConferencia = Record<SituacaoLinha, number> & Record<AcaoLinha, number>;

export const resumirConferencia = (linhas: LinhaConferida[]): ResumoConferencia => {
  const resumo: ResumoConferencia = {
    ja_importado: 0,
    ja_lancado: 0,
    novo: 0,
    lancar: 0,
    vincular: 0,
    ignorar: 0,
  };

  for (const linha of linhas) {
    resumo[linha.situacao] += 1;

    if (linha.situacao !== 'ja_importado') {
      resumo[linha.acao] += 1;
    }
  }

  return resumo;
};

/** Primeiro e ultimo dia do extrato, para ler so os lancamentos da conta nessa janela. */
export const periodoDoExtrato = (
  linhas: LinhaExtrato[],
): { inicio: string; fim: string } | null => {
  if (linhas.length === 0) {
    return null;
  }

  const datas = linhas.map((linha) => linha.data).sort();
  return { inicio: datas[0], fim: datas[datas.length - 1] };
};
