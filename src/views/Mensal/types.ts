import type { Transacoes } from '../../models/transacoesModel';
import type { AvaliacaoLimite } from '../../utils/limiteCategoria';

export type DiaDoMes = {
  /** Data no formato YYYY-MM-DD. */
  data: string;
  dia: number;
  /** Total gasto no dia, sempre positivo (saidas ja realizadas). */
  gasto: number;
  /** Saidas ja lancadas para um dia futuro: parcelas e assinaturas a vencer. */
  comprometido: number;
  /** Total recebido no dia, sempre positivo (entradas). */
  entrada: number;
  /** Gasto realizado somado do dia 1 ate este dia. */
  acumulado: number;
  fimDeSemana: boolean;
  /** Dias ainda nao vividos no mes corrente: sem barra cheia, so projecao. */
  futuro: boolean;
  hoje: boolean;
};

export type ResumoMes = {
  gastoTotal: number;
  entradaTotal: number;
  mediaDiaria: number;
  /**
   * Media diaria dos gastos avulsos (sem plano). E ela que projeta o resto do
   * mes: parcelas e assinaturas ja entram pelo valor exato.
   */
  mediaDiariaVariavel: number;
  /** Saidas do mes ja lancadas com vencimento futuro. */
  comprometido: number;
  /** Realizado + comprometido a vencer + media dos gastos avulsos restantes. */
  projecao: number;
  diasComGasto: number;
  maiorDia: DiaDoMes | null;
};

export type ComparativoMes = {
  /** Total fechado do mes anterior. */
  totalAnterior: number;
  /** Total do mes anterior ate o mesmo dia do mes atual. */
  ateMesmoDia: number;
  /** Variacao percentual contra `ateMesmoDia`; `null` quando nao ha base. */
  variacao: number | null;
};

export type DetalheDoDia = {
  dia: DiaDoMes;
  lancamentos: Transacoes[];
};

export type GastoPorLocal = {
  localId: number;
  descricao: string;
  /** Total gasto no local, sempre positivo (saidas ja realizadas). */
  gasto: number;
};

export type GastoPorCategoria = {
  /** `null` agrupa os lancamentos sem categoria. */
  categoriaId: string | null;
  nome: string;
  icone: string | null;
  cor: string | null;
  /** Total gasto na categoria, sempre positivo (saidas ja realizadas). */
  gasto: number;
  /** Quantos lancamentos entraram na soma. */
  lancamentos: number;
};

/** Categoria com limite mensal e como o mes esta indo contra ele. */
export type LimiteDaCategoria = AvaliacaoLimite & {
  categoriaId: string;
  nome: string;
  icone: string;
  cor: string;
  /** "No ritmo atual, Mercado estoura dia 22"; `null` dentro do limite. */
  aviso: string | null;
};
