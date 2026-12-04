import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AGORA, prepararBanco } from '../../tests/setup/banco';
import { deleteCategoriaLancamento, insertCategoriaLancamento } from './categoriasLancamento';
import {
  deleteModelo,
  listModelos,
  registrarUsoModelo,
  salvarModelo,
  ValidacaoModeloError,
} from './modelosLancamento';

const onibus = {
  descricao: 'Ônibus',
  tipo: 'saida' as const,
  valor: 5.5,
  categoria_id: null,
  empresa_id: null,
  conta_id: null,
};

beforeEach(async () => {
  await prepararBanco();
});

describe('salvarModelo', () => {
  test('grava e lista o modelo', async () => {
    const { modelo, atualizado } = await salvarModelo(onibus, AGORA);

    assert.equal(atualizado, false);
    assert.deepEqual(await listModelos(), [modelo]);
    assert.equal(modelo.usos, 0);
  });

  test('mesma descricao e tipo atualiza o modelo em vez de repetir', async () => {
    const { modelo } = await salvarModelo(onibus, AGORA);
    await registrarUsoModelo(modelo.id, AGORA);

    const segunda = await salvarModelo({ ...onibus, descricao: ' onibus ', valor: 6 }, AGORA);
    const modelos = await listModelos();

    assert.equal(segunda.atualizado, true);
    assert.equal(modelos.length, 1);
    assert.equal(modelos[0].valor, 6);
    assert.equal(modelos[0].descricao, 'onibus');
    assert.equal(modelos[0].usos, 1);
  });

  test('a mesma descricao como entrada e outro modelo', async () => {
    await salvarModelo(onibus, AGORA);
    await salvarModelo({ ...onibus, tipo: 'entrada' }, AGORA);

    assert.equal((await listModelos()).length, 2);
  });

  test('recusa descricao vazia e valor negativo', async () => {
    await assert.rejects(salvarModelo({ ...onibus, descricao: '  ' }), ValidacaoModeloError);
    await assert.rejects(salvarModelo({ ...onibus, valor: -1 }), ValidacaoModeloError);
  });

  test('arredonda o valor ao centavo', async () => {
    const { modelo } = await salvarModelo({ ...onibus, valor: 5.555 }, AGORA);

    assert.equal(modelo.valor, 5.56);
  });
});

describe('listModelos', () => {
  test('o mais usado primeiro; no empate, o usado por ultimo', async () => {
    const a = (await salvarModelo({ ...onibus, descricao: 'A' }, AGORA)).modelo;
    const b = (await salvarModelo({ ...onibus, descricao: 'B' }, AGORA)).modelo;
    const c = (await salvarModelo({ ...onibus, descricao: 'C' }, AGORA)).modelo;
    await registrarUsoModelo(c.id, '2026-11-01T10:00:00.000Z');
    await registrarUsoModelo(c.id, '2026-11-02T10:00:00.000Z');
    await registrarUsoModelo(a.id, '2026-11-01T10:00:00.000Z');
    await registrarUsoModelo(b.id, '2026-11-03T10:00:00.000Z');

    assert.deepEqual(
      (await listModelos()).map((modelo) => modelo.descricao),
      ['C', 'B', 'A'],
    );
  });
});

describe('cadastros ligados', () => {
  test('categoria apagada vira nula e o modelo continua', async () => {
    await insertCategoriaLancamento({
      id: 'transporte-teste',
      nome: 'Transporte teste',
      icone: 'bus-outline',
      cor: 'azul',
      tipo: 'saida',
      created_at: AGORA,
    });
    await salvarModelo({ ...onibus, categoria_id: 'transporte-teste' }, AGORA);

    await deleteCategoriaLancamento('transporte-teste');

    assert.equal((await listModelos())[0].categoria_id, null);
  });

  test('deleteModelo tira o modelo', async () => {
    const { modelo } = await salvarModelo(onibus, AGORA);

    await deleteModelo(modelo.id);

    assert.deepEqual(await listModelos(), []);
  });
});
