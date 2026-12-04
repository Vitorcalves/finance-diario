import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ATALHOS_DO_ICONE, destinoDaUrl, ehDestinoAtalho, urlDoAtalho } from './atalhosApp';

describe('atalhos do app', () => {
  test('cada atalho do icone volta do proprio link', () => {
    for (const atalho of ATALHOS_DO_ICONE) {
      assert.equal(destinoDaUrl(urlDoAtalho(atalho.id)), atalho.id);
    }
  });

  test('o Android mostra no maximo 4 atalhos', () => {
    assert.ok(ATALHOS_DO_ICONE.length <= 4);
  });

  test('aceita barra, busca e ancora depois do destino', () => {
    assert.equal(destinoDaUrl('financediario://atalho/nota-voz/'), 'nota-voz');
    assert.equal(destinoDaUrl('financediario://atalho/lista-compras?x=1'), 'lista-compras');
    assert.equal(destinoDaUrl('FinanceDiario://atalho/novo-lancamento#a'), 'novo-lancamento');
  });

  test('null para o que nao e atalho', () => {
    assert.equal(destinoDaUrl(null), null);
    assert.equal(destinoDaUrl(''), null);
    assert.equal(destinoDaUrl('https://atalho/nota-voz'), null);
    assert.equal(destinoDaUrl('financediario://outra/nota-voz'), null);
    assert.equal(destinoDaUrl('financediario://atalho/apagar-tudo'), null);
  });

  test('ehDestinoAtalho', () => {
    assert.equal(ehDestinoAtalho('nota-voz'), true);
    assert.equal(ehDestinoAtalho('nota'), false);
    assert.equal(ehDestinoAtalho(3), false);
  });
});
