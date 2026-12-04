import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AGORA, prepararBanco } from '../../tests/setup/banco';
import {
  deleteHistoricoPrecoById,
  getHistoricoPrecoById,
  type HistoricoPreco,
  insertHistoricoPreco,
  listHistoricoPreco,
} from './historicoPreco';
import { insertProduto } from './produtos';
import { insertProdutoVariantes } from './produtoVariantes';

const preco = (id: string, valor: number, data: string): HistoricoPreco => ({
  id,
  produto_id: 'arroz',
  variante_id: 'tio',
  empresa_id: null,
  preco: valor,
  data,
  local: 1,
  created_at: AGORA,
});

beforeEach(async () => {
  await prepararBanco();
  await insertProduto({
    id: 'arroz',
    nome: 'Arroz',
    preco: 20,
    unidade_id: null,
    created_at: AGORA,
  });
  await insertProdutoVariantes({
    id: 'tio',
    produto_id: 'arroz',
    marca_id: null,
    unidade_id: null,
    quantidade: null,
    codigo_barras: null,
    preco: 20,
    created_at: AGORA,
  });
});

describe('apagar um preco do historico (tarefa 8)', () => {
  test('apaga so o registro escolhido', async () => {
    await insertHistoricoPreco(preco('certo', 24.9, '2026-01-10 10:00'));
    await insertHistoricoPreco(preco('errado', 249, '2026-02-10 10:00'));

    await deleteHistoricoPrecoById('errado');

    const restantes = await listHistoricoPreco();
    assert.deepEqual(
      restantes.map((registro) => registro.id),
      ['certo'],
    );
  });

  test('o "Desfazer" grava de novo o mesmo registro, com id e datas', async () => {
    const errado = preco('errado', 249, '2026-02-10 10:00');
    await insertHistoricoPreco(errado);
    const gravado = await getHistoricoPrecoById('errado');
    assert.ok(gravado);

    await deleteHistoricoPrecoById('errado');
    assert.equal(await getHistoricoPrecoById('errado'), null);

    await insertHistoricoPreco(gravado);
    assert.deepEqual(await getHistoricoPrecoById('errado'), gravado);
  });
});
