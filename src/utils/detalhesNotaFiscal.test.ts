import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { detalharChaveNfce, formatarChaveNfce } from './detalhesNotaFiscal';

/** Mesmas chaves de `chaveNfce.test.ts` (digito verificador conferido). */
const CHAVE_REAL = '31261120320503001123650350001972781044038887';
const CHAVE_CONTINGENCIA = '31261120320503001123650350001972789044038882';
const CHAVE_SP = '35261120320503001123650350001972781044038886';
const CHAVE_CNPJ_LETRAS = '31261112ABC34501DE35650350001972781044038882';
const CHAVE_NFE = '31261120320503001123550350001972781044038884';

describe('detalharChaveNfce', () => {
  test('le emitente, numero, serie, mes e tipo da chave', () => {
    assert.deepEqual(detalharChaveNfce(CHAVE_REAL), {
      chaveFormatada: '3126 1120 3205 0300 1123 6503 5000 1972 7810 4403 8887',
      uf: 'MG',
      cnpj: '20.320.503/0011-23',
      modelo: 'NFC-e',
      numero: 197278,
      serie: 35,
      mesEmissao: 'Novembro de 2026',
      contingencia: false,
    });
  });

  test('contingencia, outra UF, NF-e e CNPJ com letras', () => {
    assert.equal(detalharChaveNfce(CHAVE_CONTINGENCIA)?.contingencia, true);
    assert.equal(detalharChaveNfce(CHAVE_SP)?.uf, 'SP');
    assert.equal(detalharChaveNfce(CHAVE_NFE)?.modelo, 'NF-e');
    assert.equal(detalharChaveNfce(CHAVE_CNPJ_LETRAS)?.cnpj, '12.ABC.345/01DE-35');
  });

  test('chave vazia ou com digito errado nao tem detalhes', () => {
    assert.equal(detalharChaveNfce(null), null);
    assert.equal(detalharChaveNfce(''), null);
    assert.equal(detalharChaveNfce(`${CHAVE_REAL.slice(0, 43)}0`), null);
  });
});

describe('formatarChaveNfce', () => {
  test('blocos de 4 sem espaco sobrando no fim', () => {
    assert.equal(formatarChaveNfce('12345678'), '1234 5678');
    assert.equal(formatarChaveNfce('123456'), '1234 56');
  });
});
