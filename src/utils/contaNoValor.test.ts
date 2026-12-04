import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  apertarOperador,
  calcularConta,
  type Conta,
  type ContaEmAndamento,
  descreverConta,
  fecharConta,
  operandoEhFator,
} from './contaNoValor';

const valorDe = (conta: Conta): number => {
  const resultado = calcularConta(conta);
  assert.ok(resultado.ok, 'a conta deveria fechar');
  return resultado.valor;
};

describe('calcularConta', () => {
  test('sem passos devolve o valor inicial', () => {
    assert.equal(valorDe({ inicio: 35, passos: [] }), 35);
  });

  test('soma as parcelas de uma conta', () => {
    assert.equal(valorDe({ inicio: 35, passos: [{ operador: 'somar', valor: 12.5 }] }), 47.5);
  });

  test('soma em centavos, sem sobra de ponto flutuante', () => {
    // 0,1 + 0,2 em ponto flutuante da 0,30000000000000004.
    assert.equal(valorDe({ inicio: 0.1, passos: [{ operador: 'somar', valor: 0.2 }] }), 0.3);
  });

  test('subtrai um desconto', () => {
    assert.equal(valorDe({ inicio: 50, passos: [{ operador: 'subtrair', valor: 7.9 }] }), 42.1);
  });

  test('multiplica pela quantidade', () => {
    assert.equal(valorDe({ inicio: 5.5, passos: [{ operador: 'multiplicar', valor: 3 }] }), 16.5);
  });

  test('divide entre pessoas arredondando ao centavo', () => {
    assert.equal(valorDe({ inicio: 100, passos: [{ operador: 'dividir', valor: 3 }] }), 33.33);
    assert.equal(valorDe({ inicio: 0.05, passos: [{ operador: 'dividir', valor: 2 }] }), 0.03);
  });

  test('multiplica e divide antes de somar e subtrair', () => {
    const conta: Conta = {
      inicio: 10,
      passos: [
        { operador: 'somar', valor: 2 },
        { operador: 'multiplicar', valor: 3 },
        { operador: 'subtrair', valor: 12 },
        { operador: 'dividir', valor: 4 },
      ],
    };
    // 10 + (2 × 3) − (12 ÷ 4) = 13
    assert.equal(valorDe(conta), 13);
  });

  test('arredonda cada parcela antes de somar, como o usuario a enxerga', () => {
    const conta: Conta = {
      inicio: 100,
      passos: [
        { operador: 'dividir', valor: 3 },
        { operador: 'somar', valor: 100 },
        { operador: 'dividir', valor: 3 },
      ],
    };
    assert.equal(valorDe(conta), 66.66);
  });

  test('dividir e multiplicar pelo mesmo fator volta ao valor', () => {
    const conta: Conta = {
      inicio: 10,
      passos: [
        { operador: 'dividir', valor: 3 },
        { operador: 'multiplicar', valor: 3 },
      ],
    };
    assert.equal(valorDe(conta), 10);
  });

  test('pode dar zero ou negativo; quem decide se serve e o formulario', () => {
    const zero = valorDe({ inicio: 10, passos: [{ operador: 'subtrair', valor: 10 }] });
    assert.equal(zero, 0);
    assert.ok(Object.is(zero, 0), 'nao deve devolver -0');
    assert.equal(valorDe({ inicio: 10, passos: [{ operador: 'subtrair', valor: 15 }] }), -5);
  });

  test('dividir por zero devolve erro', () => {
    const resultado = calcularConta({ inicio: 10, passos: [{ operador: 'dividir', valor: 0 }] });
    assert.deepEqual(resultado, { ok: false, erro: 'Não dá para dividir por zero.' });
  });
});

describe('apertarOperador', () => {
  test('sem conta e sem valor digitado nao abre conta', () => {
    assert.equal(apertarOperador(null, null, 'somar'), null);
  });

  test('o primeiro operador guarda o valor digitado como inicio', () => {
    assert.deepEqual(apertarOperador(null, 35, 'somar'), {
      inicio: 35,
      passos: [],
      operadorPendente: 'somar',
    });
  });

  test('os seguintes entram como passo com o operador pendente', () => {
    const conta: ContaEmAndamento = { inicio: 35, passos: [], operadorPendente: 'somar' };
    assert.deepEqual(apertarOperador(conta, 12.5, 'multiplicar'), {
      inicio: 35,
      passos: [{ operador: 'somar', valor: 12.5 }],
      operadorPendente: 'multiplicar',
    });
  });

  test('com o campo vazio so troca o operador pendente', () => {
    const conta: ContaEmAndamento = {
      inicio: 35,
      passos: [{ operador: 'somar', valor: 12.5 }],
      operadorPendente: 'somar',
    };
    assert.deepEqual(apertarOperador(conta, null, 'dividir'), {
      ...conta,
      operadorPendente: 'dividir',
    });
  });

  test('nao altera a conta recebida', () => {
    const conta: ContaEmAndamento = { inicio: 35, passos: [], operadorPendente: 'somar' };
    apertarOperador(conta, 12.5, 'somar');
    assert.deepEqual(conta, { inicio: 35, passos: [], operadorPendente: 'somar' });
  });
});

describe('fecharConta', () => {
  const conta: ContaEmAndamento = { inicio: 35, passos: [], operadorPendente: 'somar' };

  test('inclui o valor digitado com o operador pendente', () => {
    assert.deepEqual(fecharConta(conta, 12.5), {
      inicio: 35,
      passos: [{ operador: 'somar', valor: 12.5 }],
    });
  });

  test('ignora o operador pendente enquanto nada foi digitado', () => {
    assert.deepEqual(fecharConta(conta, null), { inicio: 35, passos: [] });
  });
});

describe('descreverConta', () => {
  test('mostra valores em reais, fatores sem casas e o operador pendente', () => {
    const conta: ContaEmAndamento = {
      inicio: 1234.5,
      passos: [
        { operador: 'somar', valor: 12.5 },
        { operador: 'multiplicar', valor: 2 },
        { operador: 'subtrair', valor: 1 },
      ],
      operadorPendente: 'dividir',
    };
    assert.equal(descreverConta(conta), '1.234,50 + 12,50 × 2 − 1,00 ÷');
  });
});

describe('operandoEhFator', () => {
  test('so multiplicar e dividir recebem fator', () => {
    assert.equal(operandoEhFator('somar'), false);
    assert.equal(operandoEhFator('subtrair'), false);
    assert.equal(operandoEhFator('multiplicar'), true);
    assert.equal(operandoEhFator('dividir'), true);
  });
});
