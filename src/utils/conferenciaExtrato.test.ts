import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  type CatalogoSugestao,
  conferirExtrato,
  type LancamentoDaConta,
  periodoDoExtrato,
  resumirConferencia,
  sugerirParaLinha,
} from './conferenciaExtrato';
import type { LinhaExtrato } from './extratoBancario';

const linha = (id: string, data: string, valor: number, descricao = id): LinhaExtrato => ({
  idExtrato: id,
  data,
  valor,
  descricao,
});

const lancamento = (
  id: string,
  data: string,
  valor: number,
  vinculado = false,
): LancamentoDaConta => ({ id, data, valor, descricao: id, vinculado });

const catalogo: CatalogoSugestao = {
  descricoes: [
    {
      descricao: 'Uber',
      tipo: 'saida',
      valor: 20,
      categoriaId: 'transporte',
      empresaId: null,
      vezes: 3,
      ultimaData: '2026-10-01',
    },
  ],
  empresas: [
    { id: 'padaria', nome: 'Padaria São José' },
    { id: 'sj', nome: 'São José' },
    { id: 'ab', nome: 'AB' },
  ],
  categoriaDaEmpresa: (empresaId, tipo) =>
    empresaId === 'padaria' && tipo === 'saida' ? 'alimentacao' : null,
};

const semNada = { idsImportados: new Set<string>(), ehCartao: false };

describe('conferirExtrato', () => {
  test('mesmo valor em ate 3 dias e ja lancado; acima disso, novo', () => {
    const conferidas = conferirExtrato(
      [linha('a', '2026-11-03', -35.5), linha('b', '2026-11-10', -12)],
      [lancamento('t1', '2026-11-01', -35.5), lancamento('t2', '2026-11-05', -12)],
      catalogo,
      semNada,
    );

    assert.deepEqual(
      conferidas.map((c) => [c.situacao, c.acao, c.lancamento?.id ?? null]),
      [
        ['ja_lancado', 'vincular', 't1'],
        ['novo', 'lancar', null],
      ],
    );
  });

  test('cada lancamento casa com uma linha so; no empate de distancia, o mais antigo', () => {
    const conferidas = conferirExtrato(
      [
        linha('cafe1', '2026-11-03', -5),
        linha('cafe2', '2026-11-04', -5),
        linha('cafe3', '2026-11-04', -5),
      ],
      [lancamento('t-dia4', '2026-11-04', -5), lancamento('t-dia2', '2026-11-02', -5)],
      catalogo,
      semNada,
    );

    assert.deepEqual(
      conferidas.map((c) => c.lancamento?.id ?? c.situacao),
      ['t-dia2', 't-dia4', 'novo'],
    );
  });

  test('lancamento ja ligado a outra linha nao conta', () => {
    const conferidas = conferirExtrato(
      [linha('a', '2026-11-03', -35.5)],
      [lancamento('t1', '2026-11-03', -35.5, true)],
      catalogo,
      semNada,
    );

    assert.equal(conferidas[0].situacao, 'novo');
  });

  test('id ja importado fica de fora, mesmo com lancamento parecido', () => {
    const conferidas = conferirExtrato(
      [linha('a', '2026-11-03', -35.5)],
      [lancamento('t1', '2026-11-03', -35.5)],
      catalogo,
      { idsImportados: new Set(['a']), ehCartao: false },
    );

    assert.equal(conferidas[0].situacao, 'ja_importado');
    assert.equal(conferidas[0].acao, 'ignorar');
  });

  test('no cartao, o que entra (pagamento, estorno) comeca ignorado', () => {
    const conferidas = conferirExtrato(
      [linha('pag', '2026-11-10', 1200), linha('compra', '2026-11-11', -50)],
      [],
      catalogo,
      { idsImportados: new Set(), ehCartao: true },
    );

    assert.deepEqual(
      conferidas.map((c) => c.acao),
      ['ignorar', 'lancar'],
    );
  });

  test('mantem a ordem do arquivo', () => {
    const conferidas = conferirExtrato(
      [linha('depois', '2026-11-10', -1), linha('antes', '2026-11-01', -1)],
      [],
      catalogo,
      semNada,
    );

    assert.deepEqual(
      conferidas.map((c) => c.idExtrato),
      ['depois', 'antes'],
    );
  });
});

describe('sugerirParaLinha', () => {
  test('a mesma descricao ja lancada repete a categoria', () => {
    assert.deepEqual(sugerirParaLinha(linha('a', '2026-11-03', -20, ' UBER '), catalogo), {
      categoriaId: 'transporte',
      empresaId: null,
    });
  });

  test('o nome da empresa na descricao do banco, o mais longo primeiro', () => {
    assert.deepEqual(
      sugerirParaLinha(
        linha('a', '2026-11-03', -9, 'COMPRA CARTAO - PADARIA SAO JOSE*12'),
        catalogo,
      ),
      { categoriaId: 'alimentacao', empresaId: 'padaria' },
    );
  });

  test('nome curto ou pedaco de palavra nao conta', () => {
    assert.deepEqual(sugerirParaLinha(linha('a', '2026-11-03', -9, 'PIX ABCDE'), catalogo), {
      categoriaId: null,
      empresaId: null,
    });
  });
});

describe('resumirConferencia e periodoDoExtrato', () => {
  test('conta situacoes e acoes, sem as ja importadas nas acoes', () => {
    const conferidas = conferirExtrato(
      [linha('a', '2026-11-03', -1), linha('b', '2026-11-04', -2), linha('c', '2026-11-05', -3)],
      [lancamento('t', '2026-11-04', -2)],
      catalogo,
      { idsImportados: new Set(['c']), ehCartao: false },
    );

    assert.deepEqual(resumirConferencia(conferidas), {
      ja_importado: 1,
      ja_lancado: 1,
      novo: 1,
      lancar: 1,
      vincular: 1,
      ignorar: 0,
    });
    assert.deepEqual(periodoDoExtrato(conferidas), { inicio: '2026-11-03', fim: '2026-11-05' });
    assert.equal(periodoDoExtrato([]), null);
  });
});
