import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { toCurrency } from './format';
import { avaliarLimite, avisoDoLimite, compararLimites } from './limiteCategoria';
import type { TransacaoDoMes } from './projecaoMes';

const gasto = (data: string, valor: number, planoId: string | null = null): TransacaoDoMes => ({
  data,
  valor: -valor,
  plano_id: planoId,
});

/** Dezembro de 2026 (31 dias), hoje dia 10. */
const corrente = {
  hoje: '2026-12-10',
  situacao: 'corrente' as const,
  diasDecorridos: 10,
  diasNoMes: 31,
};

describe('avaliarLimite', () => {
  test('no ritmo atual estoura num dia futuro', () => {
    // R$ 200 em 10 dias: R$ 20 por dia. Limite de R$ 400 passa no dia 21.
    const avaliacao = avaliarLimite(
      [gasto('2026-12-02', 120), gasto('2026-12-09', 80)],
      400,
      corrente,
    );

    assert.equal(avaliacao.situacao, 'vaiEstourar');
    assert.equal(avaliacao.diaEstouro, 21);
    assert.equal(avaliacao.gasto, 200);
    assert.equal(avaliacao.percentual, 50);
    assert.equal(avaliacao.projecao, 200 + 20 * 21);
    assert.equal(avisoDoLimite('Mercado', avaliacao), 'No ritmo atual, Mercado estoura dia 21.');
  });

  test('dentro do limite: sem dia de estouro nem aviso', () => {
    const avaliacao = avaliarLimite([gasto('2026-12-05', 50)], 1000, corrente);

    assert.equal(avaliacao.situacao, 'dentro');
    assert.equal(avaliacao.diaEstouro, null);
    assert.equal(avisoDoLimite('Mercado', avaliacao), null);
  });

  test('ja estourou: o dia e o do realizado que passou', () => {
    const avaliacao = avaliarLimite(
      [gasto('2026-12-03', 300), gasto('2026-12-07', 250)],
      500,
      corrente,
    );

    assert.equal(avaliacao.situacao, 'estourou');
    assert.equal(avaliacao.diaEstouro, 7);
    assert.equal(
      avisoDoLimite('Mercado', avaliacao),
      // toCurrency separa o "R$" com espaco nao separavel.
      `Mercado estourou o limite dia 7: ${toCurrency(50)} acima.`,
    );
  });

  test('gastar exatamente o limite nao estoura', () => {
    const passado = {
      hoje: '2026-12-10',
      situacao: 'passado' as const,
      diasDecorridos: 30,
      diasNoMes: 30,
    };
    const avaliacao = avaliarLimite(
      [gasto('2026-11-05', 499.9), gasto('2026-11-06', 0.1)],
      500,
      passado,
    );

    assert.equal(avaliacao.situacao, 'dentro');
  });

  test('parcela a vencer entra pelo valor exato, no dia dela, sem inflar a media', () => {
    // Avulso: R$ 10 em 10 dias (R$ 1/dia). Parcela de R$ 300 no dia 15.
    const avaliacao = avaliarLimite(
      [gasto('2026-12-04', 10), gasto('2026-12-15', 300, 'plano')],
      305,
      corrente,
    );

    assert.equal(avaliacao.situacao, 'vaiEstourar');
    assert.equal(avaliacao.diaEstouro, 15);
  });

  test('gasto de hoje gravado com hora conta como realizado', () => {
    const avaliacao = avaliarLimite([gasto('2026-12-10T18:30', 600)], 500, corrente);

    assert.equal(avaliacao.situacao, 'estourou');
    assert.equal(avaliacao.diaEstouro, 10);
  });

  test('mes passado nao projeta: so o realizado conta', () => {
    const passado = {
      hoje: '2026-12-10',
      situacao: 'passado' as const,
      diasDecorridos: 30,
      diasNoMes: 30,
    };
    const avaliacao = avaliarLimite([gasto('2026-11-02', 300)], 400, passado);

    assert.equal(avaliacao.situacao, 'dentro');
    assert.equal(avaliacao.projecao, 300);
  });

  test('mes futuro: so o comprometido', () => {
    const futuro = {
      hoje: '2026-12-10',
      situacao: 'futuro' as const,
      diasDecorridos: 0,
      diasNoMes: 31,
    };
    const avaliacao = avaliarLimite(
      [gasto('2027-01-05', 200, 'p1'), gasto('2027-01-20', 200, 'p2')],
      300,
      futuro,
    );

    assert.equal(avaliacao.situacao, 'vaiEstourar');
    assert.equal(avaliacao.diaEstouro, 20);
    assert.equal(avaliacao.gasto, 0);
  });

  test('entrada na categoria nao conta como gasto', () => {
    const avaliacao = avaliarLimite([{ data: '2026-12-02', valor: 900 }], 100, corrente);

    assert.equal(avaliacao.situacao, 'dentro');
  });
});

describe('compararLimites', () => {
  test('estourou, depois vai estourar (o mais cedo primeiro), depois o mais cheio', () => {
    const base = { limite: 100, gasto: 0, projecao: 0 };
    const lista = [
      { ...base, percentual: 90, situacao: 'dentro' as const, diaEstouro: null },
      { ...base, percentual: 40, situacao: 'vaiEstourar' as const, diaEstouro: 25 },
      { ...base, percentual: 120, situacao: 'estourou' as const, diaEstouro: 8 },
      { ...base, percentual: 30, situacao: 'vaiEstourar' as const, diaEstouro: 18 },
      { ...base, percentual: 95, situacao: 'dentro' as const, diaEstouro: null },
    ].sort(compararLimites);

    assert.deepEqual(
      lista.map((item) => `${item.situacao}:${item.diaEstouro ?? item.percentual}`),
      ['estourou:8', 'vaiEstourar:18', 'vaiEstourar:25', 'dentro:95', 'dentro:90'],
    );
  });
});
