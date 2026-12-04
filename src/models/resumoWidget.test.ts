import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AGORA, prepararBanco } from '../../tests/setup/banco';
import { Locais } from '../utils/local';
import { insertConta } from './contas';
import { registrarLancamento } from './lancamentos';
import { calcularResumoWidget } from './resumoWidget';

const lancar = (
  descricao: string,
  data: string,
  valor: number,
  contaId?: string,
): Promise<string> =>
  registrarLancamento(
    { descricao, data, empresaId: null, categoriaId: null, valor, itens: [], contaId },
    Locais.padrao,
  );

beforeEach(async () => {
  await prepararBanco();
});

describe('calcularResumoWidget', () => {
  test('banco vazio', async () => {
    assert.deepEqual(await calcularResumoWidget('2026-12-03'), {
      saldo: 0,
      gastoMes: 0,
      hoje: '2026-12-03',
    });
  });

  test('saldo do caixa e gasto do mes ate hoje, com a compra no cartao', async () => {
    await insertConta({
      id: 'cartao1',
      nome: 'Visa',
      tipo: 'cartao',
      dia_fechamento: 30,
      dia_vencimento: 10,
      meta_valor: null,
      saldo_inicial: 0,
      cor: null,
      ativo: 1,
      ordem: 0,
      created_at: AGORA,
    });
    await lancar('Salario', '2026-12-01', 3000);
    await lancar('Mercado', '2026-12-02', -200);
    await lancar('Livraria', '2026-12-03', -80, 'cartao1');
    // Mes passado e dia seguinte ficam fora do gasto.
    await lancar('Farmacia', '2026-11-28', -50);
    await lancar('Aluguel', '2026-12-10', -1000);

    const resumo = await calcularResumoWidget('2026-12-03');

    assert.equal(resumo.gastoMes, 280);
    assert.equal(resumo.saldo, 3000 - 200 - 50);
  });
});
