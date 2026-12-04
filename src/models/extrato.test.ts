import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { prepararBanco } from '../../tests/setup/banco';
import { type Conta, CONTA_CAIXA_PADRAO, insertConta } from './contas';
import { getConnection } from './database';
import { importarExtrato, listIdsImportados, listLancamentosDaConta } from './extrato';
import { listFaturas } from './faturas';
import { registrarLancamento } from './lancamentos';
import { excluirTransacao, listTransacoes } from './transacoesModel';

const cartao: Conta = {
  id: 'cartao1',
  nome: 'Cartão',
  tipo: 'cartao',
  dia_fechamento: 30,
  dia_vencimento: 10,
  meta_valor: null,
  saldo_inicial: 0,
  cor: null,
  ativo: 1,
  ordem: 0,
  created_at: '2026-01-01T00:00:00.000Z',
};

const lancar = (
  descricao: string,
  valor: number,
  data: string,
  contaId = CONTA_CAIXA_PADRAO,
): Promise<string> =>
  registrarLancamento(
    { descricao, data, valor, empresaId: null, categoriaId: null, itens: [], contaId },
    1,
  );

beforeEach(async () => {
  await prepararBanco();
});

describe('listLancamentosDaConta', () => {
  test('ve a conta dos dois lados da transferencia e marca o que ja esta ligado', async () => {
    await insertConta({ ...cartao, id: 'reserva', nome: 'Reserva', tipo: 'reserva' });
    const gasto = await lancar('Padaria', -10, '2026-11-03');
    await registrarLancamento(
      {
        descricao: 'Resgate',
        data: '2026-11-04',
        valor: -100,
        empresaId: null,
        categoriaId: null,
        itens: [],
        contaId: 'reserva',
        contaDestinoId: CONTA_CAIXA_PADRAO,
      },
      1,
    );
    await lancar('Longe', -1, '2026-12-30');
    await importarExtrato(
      CONTA_CAIXA_PADRAO,
      [
        {
          idExtrato: 'x',
          data: '2026-11-03',
          valor: -10,
          descricao: 'PADARIA',
          acao: 'vincular',
          transacaoId: gasto,
        },
      ],
      1,
    );

    const lancamentos = await listLancamentosDaConta(
      CONTA_CAIXA_PADRAO,
      '2026-11-01',
      '2026-11-30',
    );

    assert.deepEqual(
      lancamentos.map((l) => [l.descricao, l.valor, l.vinculado]),
      [
        ['Padaria', -10, true],
        ['Resgate', 100, false],
      ],
    );
  });
});

describe('importarExtrato', () => {
  test('lanca, liga e ignora; a mesma importacao de novo nao faz nada', async () => {
    const existente = await lancar('Mercado', -50, '2026-11-02');
    const decisoes = [
      {
        idExtrato: 'ofx:1',
        data: '2026-11-03',
        valor: -35.5,
        descricao: 'PADARIA',
        acao: 'lancar' as const,
        categoriaId: 'alimentacao',
      },
      {
        idExtrato: 'ofx:2',
        data: '2026-11-02',
        valor: -50,
        descricao: 'MERCADO X',
        acao: 'vincular' as const,
        transacaoId: existente,
      },
      {
        idExtrato: 'ofx:3',
        data: '2026-11-04',
        valor: -1,
        descricao: 'TARIFA',
        acao: 'ignorar' as const,
      },
    ];

    const primeira = await importarExtrato(CONTA_CAIXA_PADRAO, decisoes, 1);
    const segunda = await importarExtrato(CONTA_CAIXA_PADRAO, decisoes, 1);
    const transacoes = await listTransacoes('2026-11-01', '2026-11-30');

    assert.deepEqual(primeira, { lancados: 1, vinculados: 1, ignorados: 1 });
    assert.deepEqual(segunda, { lancados: 0, vinculados: 0, ignorados: 0 });
    assert.deepEqual(
      transacoes.map((t) => [t.descricao, t.valor, t.categoria_id]).sort(),
      [
        ['Mercado', -50, null],
        ['PADARIA', -35.5, 'alimentacao'],
      ].sort(),
    );
    assert.deepEqual([...(await listIdsImportados(CONTA_CAIXA_PADRAO))].sort(), [
      'ofx:1',
      'ofx:2',
      'ofx:3',
    ]);
  });

  test('no cartao a compra cai na fatura do ciclo', async () => {
    await insertConta(cartao);

    await importarExtrato(
      'cartao1',
      [{ idExtrato: 'a', data: '2026-11-10', valor: -89.9, descricao: 'NETFLIX', acao: 'lancar' }],
      1,
    );
    const [compra] = await listTransacoes('2026-11-01', '2026-11-30', {
      incluirComprasCartao: true,
    });

    assert.equal(compra.natureza, 'compra_cartao');
    assert.ok(compra.fatura_id);
    assert.equal((await listFaturas()).length, 1);
  });

  test('apagar o lancamento libera a linha para a proxima importacao', async () => {
    await importarExtrato(
      CONTA_CAIXA_PADRAO,
      [{ idExtrato: 'a', data: '2026-11-03', valor: -10, descricao: 'PADARIA', acao: 'lancar' }],
      1,
    );
    const [lancada] = await listTransacoes('2026-11-01', '2026-11-30');

    await excluirTransacao(lancada.id);

    assert.equal((await listIdsImportados(CONTA_CAIXA_PADRAO)).size, 0);
  });

  test('tudo ou nada: uma linha com erro nao deixa as outras gravadas', async () => {
    await assert.rejects(
      importarExtrato(
        CONTA_CAIXA_PADRAO,
        [
          { idExtrato: 'a', data: '2026-11-03', valor: -10, descricao: 'PADARIA', acao: 'lancar' },
          {
            idExtrato: 'b',
            data: '2026-11-03',
            valor: -10,
            descricao: 'SEM LIGACAO',
            acao: 'vincular',
          },
        ],
        1,
      ),
    );

    const db = await getConnection();
    const total = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transacoes');
    assert.equal(total?.n, 0);
    assert.equal((await listIdsImportados(CONTA_CAIXA_PADRAO)).size, 0);
  });
});
