import { formatarMoeda, formatarQuantidade } from './format';

/**
 * Conta rapida no campo de valor do lancamento: "35,00 + 12,50", "120,00 ÷ 4".
 *
 * Modulo puro (sem React) para a regra ficar testavel: o formulario so guarda
 * a conta em andamento e chama estas funcoes. As parcelas de soma e subtracao
 * sao valores em reais; as de multiplicacao e divisao sao fatores (quantas
 * vezes, quantas pessoas), por isso o campo troca para numero inteiro.
 */

export type OperadorConta = 'somar' | 'subtrair' | 'multiplicar' | 'dividir';

export type PassoConta = {
  operador: OperadorConta;
  /** Reais em `somar`/`subtrair`; fator em `multiplicar`/`dividir`. */
  valor: number;
};

/** Conta ja fechada, pronta para calcular. */
export type Conta = {
  inicio: number;
  passos: PassoConta[];
};

/** Conta que o usuario ainda esta digitando: o ultimo operador espera o valor. */
export type ContaEmAndamento = Conta & {
  operadorPendente: OperadorConta;
};

export type ResultadoConta = { ok: true; valor: number } | { ok: false; erro: string };

export const SIMBOLO_OPERADOR: Record<OperadorConta, string> = {
  somar: '+',
  subtrair: '−',
  multiplicar: '×',
  dividir: '÷',
};

export const ROTULO_OPERADOR: Record<OperadorConta, string> = {
  somar: 'Somar',
  subtrair: 'Subtrair',
  multiplicar: 'Multiplicar por',
  dividir: 'Dividir por',
};

export const OPERADORES: readonly OperadorConta[] = ['somar', 'subtrair', 'multiplicar', 'dividir'];

/** Multiplicar e dividir recebem um fator, nao um valor em reais. */
export const operandoEhFator = (operador: OperadorConta): boolean =>
  operador === 'multiplicar' || operador === 'dividir';

/**
 * Trata o toque num operador. `digitado` e o que esta no campo (`null` se
 * vazio):
 * - com valor no campo, ele entra na conta e o operador fica pendente;
 * - com o campo vazio e uma conta aberta, so troca o operador pendente
 *   (o usuario mudou de ideia);
 * - sem nada digitado e sem conta, nao ha o que operar.
 */
export const apertarOperador = (
  conta: ContaEmAndamento | null,
  digitado: number | null,
  operador: OperadorConta,
): ContaEmAndamento | null => {
  if (digitado === null) {
    return conta ? { ...conta, operadorPendente: operador } : null;
  }

  if (!conta) {
    return { inicio: digitado, passos: [], operadorPendente: operador };
  }

  return {
    inicio: conta.inicio,
    passos: [...conta.passos, { operador: conta.operadorPendente, valor: digitado }],
    operadorPendente: operador,
  };
};

/** A conta como ela esta agora, incluindo o que esta digitado no campo. */
export const fecharConta = (conta: ContaEmAndamento, digitado: number | null): Conta => ({
  inicio: conta.inicio,
  passos:
    digitado === null
      ? conta.passos
      : [...conta.passos, { operador: conta.operadorPendente, valor: digitado }],
});

/**
 * Calcula com a precedencia de sempre (multiplicar e dividir antes de somar e
 * subtrair), em centavos. Cada parcela da soma e arredondada ao centavo antes
 * de somar, como o usuario a enxerga: `100 ÷ 3 + 100 ÷ 3` da `66,66`.
 */
export const calcularConta = (conta: Conta): ResultadoConta => {
  const parcelas: number[] = [];
  let atual = conta.inicio * 100;

  for (const passo of conta.passos) {
    switch (passo.operador) {
      case 'somar':
        parcelas.push(atual);
        atual = passo.valor * 100;
        break;
      case 'subtrair':
        parcelas.push(atual);
        atual = -passo.valor * 100;
        break;
      case 'multiplicar':
        atual *= passo.valor;
        break;
      case 'dividir':
        if (passo.valor === 0) {
          return { ok: false, erro: 'Não dá para dividir por zero.' };
        }

        atual /= passo.valor;
        break;
    }
  }

  parcelas.push(atual);
  const centavos = parcelas.reduce((soma, parcela) => soma + Math.round(parcela), 0);
  // `+ 0` evita o `-0` quando a conta zera ("10 - 10").
  return { ok: true, valor: centavos / 100 + 0 };
};

const formatarOperando = (operador: OperadorConta, valor: number): string =>
  operandoEhFator(operador) ? formatarQuantidade(valor) : formatarMoeda(valor);

/** Ex.: `35,00 + 12,50 × 2 ÷` (o ultimo operador ainda espera o valor). */
export const descreverConta = (conta: ContaEmAndamento): string =>
  [
    formatarMoeda(conta.inicio),
    ...conta.passos.map(
      (passo) =>
        `${SIMBOLO_OPERADOR[passo.operador]} ${formatarOperando(passo.operador, passo.valor)}`,
    ),
    SIMBOLO_OPERADOR[conta.operadorPendente],
  ].join(' ');
