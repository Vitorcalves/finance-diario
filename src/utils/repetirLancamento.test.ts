import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ItemTransacao } from '../models/itensTransacao';
import type { Transacoes } from '../models/transacoesModel';
import { modeloDoLancamento, podeRepetir, rascunhoParaDuplicar } from './repetirLancamento';

const transacao = (extra: Partial<Transacoes> = {}): Transacoes => ({
  id: 't1',
  descricao: 'Almoço',
  valor: -35,
  data: '2026-11-20',
  natureza: 'movimento',
  contabilizado_saldo: 1,
  plano_id: null,
  categoria_id: 'alimentacao',
  empresa_id: 'restaurante',
  conta_id: 'caixa-padrao',
  chave_nfce: null,
  created_at: '2026-11-20T12:00:00.000Z',
  ...extra,
});

const item: ItemTransacao = {
  id: 'i1',
  transacao_id: 't1',
  produto_id: 'arroz',
  variante_id: 'arroz-5kg',
  descricao: 'Arroz 5kg',
  valor: 24.9,
  quantidade: 2,
  created_at: '2026-11-20T12:00:00.000Z',
};

describe('podeRepetir', () => {
  test('gasto e entrada avulsos, no caixa ou no cartao', () => {
    assert.equal(podeRepetir(transacao()), true);
    assert.equal(podeRepetir(transacao({ valor: 100 })), true);
    assert.equal(podeRepetir(transacao({ natureza: 'compra_cartao' })), true);
  });

  test('parcela, transferencia, pagamento de fatura e registro da compra nao', () => {
    assert.equal(podeRepetir(transacao({ plano_id: 'p1' })), false);
    assert.equal(podeRepetir(transacao({ natureza: 'transferencia' })), false);
    assert.equal(podeRepetir(transacao({ natureza: 'pagamento_fatura' })), false);
    assert.equal(podeRepetir(transacao({ natureza: 'registro_compra' })), false);
  });
});

describe('rascunhoParaDuplicar', () => {
  test('leva tudo menos a data e a nota fiscal', () => {
    const rascunho = rascunhoParaDuplicar(
      transacao({ chave_nfce: '3126...', natureza: 'compra_cartao', conta_id: 'cartao1' }),
      [item],
      ['viagem'],
    );

    assert.deepEqual(rascunho, {
      tipo: 'saida',
      descricao: 'Almoço',
      valor: 35,
      contaId: 'cartao1',
      empresaId: 'restaurante',
      categoriaId: 'alimentacao',
      tagIds: ['viagem'],
      itens: [
        {
          produtoId: 'arroz',
          varianteId: 'arroz-5kg',
          descricao: 'Arroz 5kg',
          quantidade: 2,
          precoUnitario: 24.9,
        },
      ],
    });
  });

  test('entrada vira entrada', () => {
    assert.equal(rascunhoParaDuplicar(transacao({ valor: 50 }), [], [])?.tipo, 'entrada');
  });

  test('null no que nao se repete', () => {
    assert.equal(rascunhoParaDuplicar(transacao({ plano_id: 'p1' }), [], []), null);
  });
});

describe('modeloDoLancamento', () => {
  test('o modelo guarda o cabecalho, sem itens nem tags', () => {
    assert.deepEqual(modeloDoLancamento(transacao()), {
      descricao: 'Almoço',
      tipo: 'saida',
      valor: 35,
      categoria_id: 'alimentacao',
      empresa_id: 'restaurante',
      conta_id: 'caixa-padrao',
    });
    assert.equal(modeloDoLancamento(transacao({ natureza: 'transferencia' })), null);
  });
});
