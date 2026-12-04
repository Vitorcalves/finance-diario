import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { LancamentoRecente } from '../models/transacoesModel';
import {
  agruparDescricoes,
  chaveDescricao,
  type DescricaoUsada,
  sugerirDescricoes,
} from './sugestoesDescricao';

const lancamento = (
  descricao: string,
  valor: number,
  data: string,
  extra: Partial<LancamentoRecente> = {},
): LancamentoRecente => ({
  descricao,
  valor,
  data,
  categoria_id: null,
  empresa_id: null,
  created_at: `${data}T12:00:00.000Z`,
  ...extra,
});

const usada = (descricao: string, extra: Partial<DescricaoUsada> = {}): DescricaoUsada => ({
  descricao,
  tipo: 'saida',
  valor: 10,
  categoriaId: null,
  empresaId: null,
  vezes: 1,
  ultimaData: '2026-11-01',
  ...extra,
});

describe('chaveDescricao', () => {
  test('ignora maiusculas, acentos e espacos sobrando', () => {
    assert.equal(chaveDescricao('  Almoço   no Trabalho '), 'almoco no trabalho');
  });
});

describe('agruparDescricoes', () => {
  test('junta a mesma descricao e fica com os dados da mais recente', () => {
    const grupos = agruparDescricoes([
      lancamento('Ônibus', -5.5, '2026-11-20', { categoria_id: 'transporte' }),
      lancamento('onibus ', -5, '2026-11-10', { categoria_id: 'outros' }),
      lancamento('ONIBUS', -4.8, '2026-10-01'),
    ]);

    assert.deepEqual(grupos, [
      {
        descricao: 'Ônibus',
        tipo: 'saida',
        valor: 5.5,
        categoriaId: 'transporte',
        empresaId: null,
        vezes: 3,
        ultimaData: '2026-11-20',
      },
    ]);
  });

  test('separa entrada e saida com a mesma descricao', () => {
    const grupos = agruparDescricoes([
      lancamento('Pix João', 50, '2026-11-20'),
      lancamento('Pix João', -30, '2026-11-19'),
    ]);

    assert.deepEqual(
      grupos.map((grupo) => [grupo.tipo, grupo.valor]),
      [
        ['entrada', 50],
        ['saida', 30],
      ],
    );
  });

  test('pula descricao vazia e valor zero', () => {
    assert.deepEqual(
      agruparDescricoes([lancamento('  ', -5, '2026-11-20'), lancamento('Nada', 0, '2026-11-20')]),
      [],
    );
  });
});

describe('sugerirDescricoes', () => {
  const usadas = [
    usada('Almoço no trabalho', { vezes: 3 }),
    usada('Uber', { vezes: 10 }),
    usada('Uber Eats', { vezes: 2 }),
    usada('Pix aluguel', { tipo: 'entrada' }),
    usada('Cabeleireiro'),
  ];

  test('precisa de duas letras', () => {
    assert.deepEqual(sugerirDescricoes(usadas, 'u', 'saida'), []);
    assert.deepEqual(
      sugerirDescricoes(usadas, 'ub', 'saida').map((s) => s.descricao),
      ['Uber', 'Uber Eats'],
    );
  });

  test('o que comeca com o texto vem antes de palavra no meio e de trecho', () => {
    const todas = [
      usada('Trabalho extra'),
      usada('Almoço no trabalho', { vezes: 9 }),
      usada('Atrasado', { vezes: 20 }),
    ];

    assert.deepEqual(
      sugerirDescricoes(todas, 'tra', 'saida').map((s) => s.descricao),
      ['Trabalho extra', 'Almoço no trabalho', 'Atrasado'],
    );
  });

  test('a descricao igual a digitada vem primeiro, para preencher o resto', () => {
    assert.deepEqual(
      sugerirDescricoes(usadas, 'uber', 'saida').map((s) => s.descricao),
      ['Uber', 'Uber Eats'],
    );
  });

  test('ignora acentos e aceita as palavras em qualquer ordem', () => {
    assert.deepEqual(
      sugerirDescricoes(usadas, 'trab almo', 'saida').map((s) => s.descricao),
      ['Almoço no trabalho'],
    );
  });

  test('so sugere do tipo do lancamento', () => {
    assert.deepEqual(sugerirDescricoes(usadas, 'pix', 'saida'), []);
    assert.deepEqual(
      sugerirDescricoes(usadas, 'pix', 'entrada').map((s) => s.descricao),
      ['Pix aluguel'],
    );
  });

  test('empate: a mais usada e depois a mais recente', () => {
    const todas = [
      usada('Padaria antiga', { vezes: 2, ultimaData: '2026-01-01' }),
      usada('Padaria nova', { vezes: 2, ultimaData: '2026-11-01' }),
      usada('Padaria do Zé', { vezes: 5, ultimaData: '2025-01-01' }),
    ];

    assert.deepEqual(
      sugerirDescricoes(todas, 'pad', 'saida').map((s) => s.descricao),
      ['Padaria do Zé', 'Padaria nova', 'Padaria antiga'],
    );
  });

  test('respeita o limite', () => {
    const muitas = ['Mercado A', 'Mercado B', 'Mercado C', 'Mercado D', 'Mercado E'].map((d) =>
      usada(d),
    );

    assert.equal(sugerirDescricoes(muitas, 'merc', 'saida').length, 4);
    assert.equal(sugerirDescricoes(muitas, 'merc', 'saida', 2).length, 2);
  });
});
