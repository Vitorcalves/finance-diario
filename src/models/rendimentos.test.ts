import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { prepararBanco } from '../../tests/setup/banco';
import {
  type Conta,
  inativarConta,
  insertConta,
  listMovimentosDaConta,
  saldoDaConta,
  totalAportadoNoMes,
  totalRendidoNoMes,
  ultimaCategoriaDeRendimento,
} from './contas';
import { registrarLancamento, registrarRendimento } from './lancamentos';

const conta = (id: string, tipo: Conta['tipo'], saldoInicial = 0): Conta => ({
  id,
  nome: id === 'reserva' ? 'Reserva de emergência' : 'Conta',
  tipo,
  dia_fechamento: tipo === 'cartao' ? 5 : null,
  dia_vencimento: tipo === 'cartao' ? 12 : null,
  meta_valor: null,
  saldo_inicial: saldoInicial,
  cor: null,
  ativo: 1,
  ordem: 0,
  created_at: '2026-01-01T00:00:00.000Z',
});

const render = (
  valor: number,
  data = '2026-03-31',
  categoriaId: string | null = null,
): Promise<void> =>
  registrarRendimento({ reservaId: 'reserva', valor, data, descricao: '', categoriaId }, 1);

beforeEach(async () => {
  await prepararBanco();
  await insertConta(conta('caixa', 'caixa', 1000));
  await insertConta(conta('reserva', 'reserva', 5000));
});

describe('rendimento direto na reserva (tarefa 9)', () => {
  test('soma na reserva e nao passa pelo caixa', async () => {
    await render(42.17);

    assert.equal(await saldoDaConta('reserva', '2026-04-01'), 5042.17);
    assert.equal(await saldoDaConta('caixa', '2026-04-01'), 1000);

    const [movimento] = await listMovimentosDaConta('reserva');
    assert.equal(movimento.natureza, 'movimento');
    assert.equal(movimento.valor, 42.17);
    assert.equal(movimento.conta_id, 'reserva');
    assert.equal(movimento.conta_destino_id, null);
    assert.equal(movimento.descricao, 'Rendimento — Reserva de emergência');
  });

  test('o rendido no mes separa rendimento de aporte', async () => {
    await render(40, '2026-03-31');
    await render(41, '2026-04-30');
    await registrarLancamento(
      {
        descricao: 'Aporte',
        data: '2026-03-10',
        empresaId: null,
        categoriaId: null,
        valor: -300,
        itens: [],
        contaId: 'caixa',
        contaDestinoId: 'reserva',
      },
      1,
    );

    assert.equal(await totalRendidoNoMes('reserva', '2026-03'), 40);
    assert.equal(await totalAportadoNoMes('reserva', '2026-03'), 300);
    assert.equal(await totalRendidoNoMes('reserva', '2026-04'), 41);
  });

  test('o proximo rendimento sugere a categoria do ultimo', async () => {
    assert.equal(await ultimaCategoriaDeRendimento('reserva'), null);

    await render(40, '2026-02-28', 'outras_entradas');
    await render(41, '2026-03-31', 'renda_extra');

    assert.equal(await ultimaCategoriaDeRendimento('reserva'), 'renda_extra');
  });

  test('recusa valor zero, conta que nao e reserva e reserva inativa', async () => {
    await assert.rejects(render(0), /maior que zero/);
    await assert.rejects(
      registrarRendimento(
        { reservaId: 'caixa', valor: 10, data: '2026-03-31', descricao: '', categoriaId: null },
        1,
      ),
      /numa reserva/,
    );

    await inativarConta('reserva');
    await assert.rejects(render(10), /inativa/);
    assert.deepEqual(await listMovimentosDaConta('reserva'), []);
  });
});
