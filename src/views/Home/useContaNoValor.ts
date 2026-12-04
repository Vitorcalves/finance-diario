import { useState } from 'react';
import {
  apertarOperador,
  calcularConta,
  type ContaEmAndamento,
  descreverConta,
  fecharConta,
  type OperadorConta,
  operandoEhFator,
  type ResultadoConta,
} from '../../utils/contaNoValor';

export type ContaNoValor = {
  /** O que esta no campo, no formato do `BrazilianIntegerInput` (`'35.00'`). */
  digitado: string;
  setDigitado: (valor: string) => void;
  /** `null` enquanto o usuario nao apertou nenhum operador. */
  conta: ContaEmAndamento | null;
  /** Ex.: `35,00 + 12,50 ×`; vazio sem conta. */
  descricao: string;
  /** O campo esta esperando um fator (× ou ÷) em vez de um valor em reais. */
  digitandoFator: boolean;
  /** Valor final: o resultado da conta ou, sem conta, o que esta digitado. */
  resultado: ResultadoConta;
  operar: (operador: OperadorConta) => void;
  /** Troca a conta pelo resultado no campo (botao "="). */
  igualar: () => void;
  limpar: () => void;
};

const lerDigitado = (digitado: string): number | null =>
  digitado === '' ? null : Number(digitado);

/**
 * Estado da conta rapida no campo de valor do lancamento (tarefa F5). A regra
 * fica em `utils/contaNoValor`; aqui so a ligacao com o campo.
 */
export function useContaNoValor(valorInicial: string): ContaNoValor {
  const [digitado, setDigitado] = useState(valorInicial);
  const [conta, setConta] = useState<ContaEmAndamento | null>(null);

  const valorDigitado = lerDigitado(digitado);
  const resultado: ResultadoConta = conta
    ? calcularConta(fecharConta(conta, valorDigitado))
    : { ok: true, valor: valorDigitado ?? 0 };

  const operar = (operador: OperadorConta): void => {
    setConta(apertarOperador(conta, valorDigitado, operador));
    setDigitado('');
  };

  const igualar = (): void => {
    if (!conta || !resultado.ok || resultado.valor <= 0) {
      return;
    }

    setConta(null);
    setDigitado(resultado.valor.toFixed(2));
  };

  const limpar = (): void => {
    setConta(null);
    setDigitado('');
  };

  return {
    digitado,
    setDigitado,
    conta,
    descricao: conta ? descreverConta(conta) : '',
    digitandoFator: conta !== null && operandoEhFator(conta.operadorPendente),
    resultado,
    operar,
    igualar,
    limpar,
  };
}
