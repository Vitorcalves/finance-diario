import type { LancamentoRecente } from '../models/transacoesModel';
import { normalizarTexto } from './busca';

/**
 * Autocompletar da descricao no formulario de lancamento (tarefa F4): ao
 * digitar "ub", sugerir "Uber" e, escolhida a sugestao, preencher categoria,
 * empresa e o valor da ultima vez. Modulo puro; o formulario so mostra.
 */

export type TipoSugestao = 'saida' | 'entrada';

/** Uma descricao ja usada, com o que veio no lancamento mais recente dela. */
export type DescricaoUsada = {
  /** Como foi escrita da ultima vez. */
  descricao: string;
  tipo: TipoSugestao;
  /** Valor da ultima vez, sem sinal. */
  valor: number;
  categoriaId: string | null;
  empresaId: string | null;
  /** Quantas vezes foi lancada (do mesmo tipo). */
  vezes: number;
  /** YYYY-MM-DD do lancamento mais recente. */
  ultimaData: string;
};

/** Menos letras que isso ainda sugere demais. */
export const MINIMO_LETRAS_SUGESTAO = 2;

/** "  Almoço   no Trabalho" e "almoco no trabalho" sao a mesma descricao. */
export const chaveDescricao = (descricao: string): string =>
  normalizarTexto(descricao).replace(/\s+/g, ' ');

/**
 * Junta os lancamentos pela descricao (sem diferenciar maiusculas, acentos e
 * espacos) e pelo tipo. `recentes` vem do mais novo para o mais antigo: o
 * primeiro de cada grupo da a escrita, o valor, a categoria e a empresa.
 */
export const agruparDescricoes = (recentes: LancamentoRecente[]): DescricaoUsada[] => {
  const grupos = new Map<string, DescricaoUsada>();

  for (const lancamento of recentes) {
    const chave = chaveDescricao(lancamento.descricao);

    if (!chave || lancamento.valor === 0) {
      continue;
    }

    const tipo: TipoSugestao = lancamento.valor < 0 ? 'saida' : 'entrada';
    const id = `${tipo}|${chave}`;
    const existente = grupos.get(id);

    if (existente) {
      existente.vezes += 1;
      continue;
    }

    grupos.set(id, {
      descricao: lancamento.descricao.trim().replace(/\s+/g, ' '),
      tipo,
      valor: Math.abs(lancamento.valor),
      categoriaId: lancamento.categoria_id ?? null,
      empresaId: lancamento.empresa_id ?? null,
      vezes: 1,
      ultimaData: lancamento.data,
    });
  }

  return [...grupos.values()];
};

/**
 * Quao bem a descricao combina com o que foi digitado; `null` = nao combina.
 * -1: e a mesma (digitou "Uber" inteiro: ainda vale preencher o resto); 0: comeca com o texto ("ub" em "Uber"); 1: alguma palavra comeca com ele
 * ("trab" em "Almoço no trabalho"); 2: todas as palavras digitadas aparecem
 * em algum ponto ("alm trab").
 */
const pontuar = (descricao: string, digitado: string): number | null => {
  const alvo = chaveDescricao(descricao);

  if (alvo === digitado) {
    return -1;
  }

  if (alvo.startsWith(digitado)) {
    return 0;
  }

  const palavrasAlvo = alvo.split(' ');

  if (palavrasAlvo.some((palavra) => palavra.startsWith(digitado))) {
    return 1;
  }

  const palavrasDigitadas = digitado.split(' ');
  return palavrasDigitadas.every((palavra) => alvo.includes(palavra)) ? 2 : null;
};

/**
 * Ate `limite` descricoes do `tipo` que combinam com `texto`: primeiro as que
 * comecam com ele, depois as mais usadas e as mais recentes.
 */
export const sugerirDescricoes = (
  usadas: DescricaoUsada[],
  texto: string,
  tipo: TipoSugestao,
  limite = 4,
): DescricaoUsada[] => {
  const digitado = chaveDescricao(texto);

  if (digitado.length < MINIMO_LETRAS_SUGESTAO) {
    return [];
  }

  return usadas
    .filter((usada) => usada.tipo === tipo)
    .map((usada) => ({ usada, pontos: pontuar(usada.descricao, digitado) }))
    .filter((item): item is { usada: DescricaoUsada; pontos: number } => item.pontos !== null)
    .sort(
      (a, b) =>
        a.pontos - b.pontos ||
        b.usada.vezes - a.usada.vezes ||
        b.usada.ultimaData.localeCompare(a.usada.ultimaData),
    )
    .slice(0, limite)
    .map((item) => item.usada);
};
