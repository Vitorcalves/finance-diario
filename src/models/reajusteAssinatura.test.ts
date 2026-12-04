import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { prepararBanco } from '../../tests/setup/banco';
import { type Conta, insertConta } from './contas';
import { listFaturas } from './faturas';
import {
  cancelarPlano,
  criarAssinatura,
  criarCompraParcelada,
  ReajustePlanoError,
  reajustarAssinatura,
} from './materializacaoPlanos';
import { getPlanoById } from './planosPagamento';
import { definirTagsTransacao, salvarTag, tagsDaTransacao } from './tags';
import { listTransacoesByPlano, type Transacoes } from './transacoesModel';

/** Cobrancas do plano em ordem de data. */
const cobrancasDo = async (planoId: string): Promise<Transacoes[]> =>
  (await listTransacoesByPlano(planoId))
    .filter((transacao) => (transacao.parcela_numero ?? 0) > 0)
    .sort((a, b) => a.data.localeCompare(b.data));

const cartao = (): Conta => ({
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
});

const streaming = {
  descricao: 'Streaming',
  empresaId: null,
  valorParcela: -39.9,
  dataInicio: '2026-01-10',
  frequencia: 'mensal' as const,
  intervalo: 1,
};

const reajuste = {
  descricao: 'Streaming premium',
  valorParcela: -49.9,
  empresaId: null,
  categoriaId: null,
  contaId: null,
  contaDestinoId: null,
};

/** Hoje nos testes: Jan e Fev ja venceram; Mar e Abr ainda nao. */
const HOJE = '2026-02-15';

beforeEach(async () => {
  await prepararBanco();
});

describe('reajustarAssinatura', () => {
  test('o valor novo vale so para as cobrancas que nao venceram', async () => {
    const planoId = await criarAssinatura(streaming, '2026-04-30');

    const geradas = await reajustarAssinatura(planoId, reajuste, HOJE, '2026-02-28');
    const cobrancas = await cobrancasDo(planoId);

    assert.equal(geradas, 2);
    assert.deepEqual(
      cobrancas.map((c) => [c.data, c.valor, c.parcela_numero]),
      [
        ['2026-01-10', -39.9, 1],
        ['2026-02-10', -39.9, 2],
        ['2026-03-10', -49.9, 3],
        ['2026-04-10', -49.9, 4],
      ],
    );
  });

  test('a descricao nova vai para as cobrancas futuras e para o plano', async () => {
    const planoId = await criarAssinatura(streaming, '2026-03-31');

    await reajustarAssinatura(planoId, reajuste, HOJE, '2026-03-31');
    const cobrancas = await cobrancasDo(planoId);

    assert.ok(cobrancas[0].descricao.startsWith('Streaming ('));
    assert.ok(cobrancas[2].descricao.startsWith('Streaming premium ('));
    assert.equal((await getPlanoById(planoId))?.descricao, 'Streaming premium');
    assert.equal((await getPlanoById(planoId))?.valor_parcela, -49.9);
  });

  test('a cobranca de hoje conta como ja vencida', async () => {
    const planoId = await criarAssinatura(streaming, '2026-03-31');

    await reajustarAssinatura(planoId, reajuste, '2026-02-10', '2026-03-31');
    const valores = (await cobrancasDo(planoId)).map((c) => c.valor);

    assert.deepEqual(valores, [-39.9, -39.9, -49.9]);
  });

  test('trocar para o cartao leva as cobrancas futuras para a fatura', async () => {
    await insertConta(cartao());
    const planoId = await criarAssinatura(streaming, '2026-03-31');

    await reajustarAssinatura(planoId, { ...reajuste, contaId: 'cartao1' }, HOJE, '2026-03-31');
    const cobrancas = await cobrancasDo(planoId);
    const faturas = await listFaturas();

    assert.equal(cobrancas[1].fatura_id, null);
    assert.equal(cobrancas[2].conta_id, 'cartao1');
    assert.equal(cobrancas[2].natureza, 'compra_cartao');
    assert.ok(cobrancas[2].fatura_id);
    assert.equal(faturas.length, 1);
  });

  test('sair do cartao apaga a fatura que ficou vazia', async () => {
    await insertConta(cartao());
    const planoId = await criarAssinatura(
      { ...streaming, dataInicio: '2026-03-10', contaId: 'cartao1' },
      '2026-03-31',
    );
    assert.equal((await listFaturas()).length, 1);

    await reajustarAssinatura(planoId, reajuste, HOJE, '2026-03-31');

    assert.equal((await listFaturas()).length, 0);
    assert.equal((await cobrancasDo(planoId))[0].natureza, 'movimento');
  });

  test('as tags do plano passam para as cobrancas geradas de novo', async () => {
    const planoId = await criarAssinatura(streaming, '2026-03-31');
    const tag = await salvarTag({ nome: 'Casa' });
    await definirTagsTransacao((await cobrancasDo(planoId))[0].id, [tag.id]);

    await reajustarAssinatura(planoId, reajuste, HOJE, '2026-03-31');
    const futura = (await cobrancasDo(planoId))[2];

    assert.deepEqual(await tagsDaTransacao(futura.id), [tag.id]);
  });

  test('mantem as tags mesmo quando nenhuma cobranca tinha vencido', async () => {
    const planoId = await criarAssinatura({ ...streaming, dataInicio: '2026-03-10' }, '2026-03-31');
    const tag = await salvarTag({ nome: 'Casa' });
    await definirTagsTransacao((await cobrancasDo(planoId))[0].id, [tag.id]);

    await reajustarAssinatura(planoId, reajuste, HOJE, '2026-03-31');
    const cobrancas = await cobrancasDo(planoId);

    assert.equal(cobrancas.length, 1);
    assert.equal(cobrancas[0].valor, -49.9);
    assert.deepEqual(await tagsDaTransacao(cobrancas[0].id), [tag.id]);
  });

  test('salario troca o caixa que recebe so nas entradas futuras', async () => {
    await insertConta({ ...cartao(), id: 'caixa2', nome: 'Banco', tipo: 'caixa' });
    const planoId = await criarAssinatura(
      { ...streaming, valorParcela: 3000, contaDestinoId: 'caixa-padrao' },
      '2026-03-31',
    );

    await reajustarAssinatura(
      planoId,
      { ...reajuste, valorParcela: 3200, contaDestinoId: 'caixa2' },
      HOJE,
      '2026-03-31',
    );
    const cobrancas = await cobrancasDo(planoId);

    assert.deepEqual(
      cobrancas.map((c) => [c.valor, c.conta_id]),
      [
        [3000, 'caixa-padrao'],
        [3000, 'caixa-padrao'],
        [3200, 'caixa2'],
      ],
    );
  });

  test('recusa parcelamento e assinatura encerrada', async () => {
    const { planoId: parcelado } = await criarCompraParcelada({
      descricao: 'Geladeira',
      empresaId: null,
      valorTotal: -300,
      dataCompra: '2026-01-10',
      parcelas: 3,
      primeiraParcela: '2026-01-10',
    });
    const assinatura = await criarAssinatura(streaming, '2026-03-31');
    const plano = await getPlanoById(assinatura);
    assert.ok(plano);
    await cancelarPlano(plano, HOJE);

    await assert.rejects(reajustarAssinatura(parcelado, reajuste, HOJE), ReajustePlanoError);
    await assert.rejects(reajustarAssinatura(assinatura, reajuste, HOJE), ReajustePlanoError);
    await assert.rejects(reajustarAssinatura('nao-existe', reajuste, HOJE), ReajustePlanoError);
  });
});
