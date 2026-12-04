import { toCurrency } from './format';
import { projetarMes, type SituacaoMes, type TransacaoDoMes } from './projecaoMes';

/**
 * Limite mensal por categoria (tarefa 11): compara o gasto da categoria com o
 * limite usando a mesma projecao da tela do mes (`projetarMes`) e acha o dia
 * em que, no ritmo atual, o limite estoura.
 */

/** `estourou`: o realizado ja passou; `vaiEstourar`: so a projecao passa. */
export type SituacaoLimite = 'dentro' | 'vaiEstourar' | 'estourou';

export type AvaliacaoLimite = {
  limite: number;
  /** Gasto ja realizado na categoria. */
  gasto: number;
  /** Projecao de fechamento da categoria (igual ao gasto no mes passado). */
  projecao: number;
  /** Gasto sobre o limite, de 0 em diante (passa de 100 quando estoura). */
  percentual: number;
  situacao: SituacaoLimite;
  /** Dia do mes em que estoura ou estourou; `null` dentro do limite. */
  diaEstouro: number | null;
};

type ParametrosLimite = {
  /** YYYY-MM-DD: separa o realizado do que vai vencer. */
  hoje: string;
  situacao: SituacaoMes;
  diasDecorridos: number;
  diasNoMes: number;
};

/** So o dia (YYYY-MM-DD): ha lancamentos gravados com hora. */
const diaIso = (data: string): string => data.slice(0, 10);

const gastoDe = (transacao: TransacaoDoMes): number =>
  transacao.valor < 0 ? Math.abs(transacao.valor) : 0;

/**
 * Avalia o limite com as transacoes do mes de uma categoria.
 *
 * O dia do estouro sai do acumulado dia a dia: o realizado ate hoje e, nos
 * dias que faltam, o comprometido daquele dia mais a media dos gastos avulsos
 * (a mesma curva tracejada do grafico do mes). No mes passado so o realizado
 * conta; no futuro, so o comprometido.
 */
export const avaliarLimite = (
  transacoes: TransacaoDoMes[],
  limite: number,
  { hoje, situacao, diasDecorridos, diasNoMes }: ParametrosLimite,
): AvaliacaoLimite => {
  // A projecao compara o dia sem a hora, para um gasto de hoje as 10h contar
  // como realizado.
  const doDia = transacoes.map((transacao) => ({ ...transacao, data: diaIso(transacao.data) }));
  const projecao = projetarMes(doDia, { hoje, situacao, diasDecorridos, diasNoMes });

  const porDia = Array.from({ length: diasNoMes }, () => 0);

  for (const transacao of doDia) {
    const dia = Number(transacao.data.slice(8, 10));

    if (dia >= 1 && dia <= diasNoMes) {
      porDia[dia - 1] += gastoDe(transacao);
    }
  }

  const ritmo = situacao === 'corrente' ? projecao.mediaDiariaVariavel : 0;
  let acumulado = 0;
  let diaEstouro: number | null = null;

  for (let dia = 1; dia <= diasNoMes && diaEstouro === null; dia += 1) {
    acumulado += porDia[dia - 1] + (dia > diasDecorridos ? ritmo : 0);

    // Centavo de folga: R$ 500,00 gastos num limite de R$ 500,00 nao estoura.
    if (acumulado - limite > 0.005) {
      diaEstouro = dia;
    }
  }

  const estourou = projecao.gastoRealizado - limite > 0.005;

  return {
    limite,
    gasto: projecao.gastoRealizado,
    projecao: projecao.projecao,
    percentual: limite > 0 ? (projecao.gastoRealizado / limite) * 100 : 0,
    situacao: estourou ? 'estourou' : diaEstouro !== null ? 'vaiEstourar' : 'dentro',
    diaEstouro: estourou || diaEstouro !== null ? diaEstouro : null,
  };
};

/**
 * Aviso da categoria, ou `null` dentro do limite: "No ritmo atual, Mercado
 * estoura dia 22" ou "Mercado estourou o limite dia 18".
 */
export const avisoDoLimite = (nome: string, avaliacao: AvaliacaoLimite): string | null => {
  if (avaliacao.situacao === 'estourou') {
    const passou = toCurrency(avaliacao.gasto - avaliacao.limite);

    return avaliacao.diaEstouro !== null
      ? `${nome} estourou o limite dia ${avaliacao.diaEstouro}: ${passou} acima.`
      : `${nome} estourou o limite: ${passou} acima.`;
  }

  if (avaliacao.situacao === 'vaiEstourar' && avaliacao.diaEstouro !== null) {
    return `No ritmo atual, ${nome} estoura dia ${avaliacao.diaEstouro}.`;
  }

  return null;
};

/** Ordem de prioridade na lista: o que estourou, o que vai estourar e o resto. */
const PESO: Record<SituacaoLimite, number> = { estourou: 0, vaiEstourar: 1, dentro: 2 };

export const compararLimites = (a: AvaliacaoLimite, b: AvaliacaoLimite): number =>
  PESO[a.situacao] - PESO[b.situacao] ||
  (a.diaEstouro ?? 99) - (b.diaEstouro ?? 99) ||
  b.percentual - a.percentual;
