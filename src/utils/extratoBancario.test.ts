import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodificarTexto,
  inverterSinais,
  lerCsv,
  lerData,
  lerExtrato,
  lerOfx,
  lerValor,
  type ExtratoLido,
  type ResultadoExtrato,
} from './extratoBancario';

const extrato = (resultado: ResultadoExtrato): ExtratoLido => {
  assert.ok(resultado.ok, resultado.ok ? '' : resultado.erro);
  return resultado.extrato;
};

/** OFX 1 (SGML), como o de bancos brasileiros: tags simples sem fechar. */
const OFX_SGML = [
  'OFXHEADER:100',
  'DATA:OFXSGML',
  'VERSION:102',
  'CHARSET:1252',
  '',
  '<OFX>',
  '<BANKMSGSRSV1><STMTTRNRS><STMTRS>',
  '<BANKTRANLIST>',
  '<DTSTART>20261101000000[-3:BRT]',
  '<STMTTRN>',
  '<TRNTYPE>DEBIT',
  '<DTPOSTED>20261103120000[-3:BRT]',
  '<TRNAMT>-35.50',
  '<FITID>2026110300001',
  '<MEMO>COMPRA CARTAO PADARIA SAO JOSE',
  '</STMTTRN>',
  '<STMTTRN>',
  '<TRNTYPE>CREDIT',
  '<DTPOSTED>20261105',
  '<TRNAMT>1.500,00',
  '<FITID>2026110500002',
  '<NAME>PIX RECEBIDO',
  '<MEMO>PIX RECEBIDO JOAO &amp; MARIA',
  '</STMTTRN>',
  '<STMTTRN>',
  '<TRNTYPE>OTHER',
  '<DTPOSTED>20261105',
  '<TRNAMT>0.00',
  '<FITID>2026110500003',
  '<MEMO>SALDO DO DIA',
  '</STMTTRN>',
  '</BANKTRANLIST>',
  '</STMTRS></STMTTRNRS></BANKMSGSRSV1>',
  '</OFX>',
].join('\r\n');

describe('lerValor', () => {
  test('formatos brasileiro e americano', () => {
    assert.equal(lerValor('1.234,56'), 1234.56);
    assert.equal(lerValor('-35,00'), -35);
    assert.equal(lerValor('R$ 35,90'), 35.9);
    assert.equal(lerValor('(35,00)'), -35);
    assert.equal(lerValor('35.5'), 35.5);
    assert.equal(lerValor('-1,234.56'), -1234.56);
    assert.equal(lerValor('35,00-'), -35);
  });

  test('null no que nao e numero', () => {
    assert.equal(lerValor(''), null);
    assert.equal(lerValor('abc'), null);
  });
});

describe('lerData', () => {
  test('formatos aceitos', () => {
    assert.equal(lerData('03/11/2026'), '2026-11-03');
    assert.equal(lerData('3/11/26'), '2026-11-03');
    assert.equal(lerData('2026-11-03'), '2026-11-03');
    assert.equal(lerData('20261103120000[-3:BRT]'), '2026-11-03');
    assert.equal(lerData('03-11-2026'), '2026-11-03');
  });

  test('null na data invalida', () => {
    assert.equal(lerData('31/02/2026'), null);
    assert.equal(lerData('ontem'), null);
  });
});

describe('decodificarTexto', () => {
  test('UTF-8, com e sem BOM', () => {
    const cafe = new Uint8Array([0x63, 0x61, 0x66, 0xc3, 0xa9]);

    assert.equal(decodificarTexto(cafe), 'caf' + String.fromCharCode(0xe9));
    assert.equal(
      decodificarTexto(new Uint8Array([0xef, 0xbb, 0xbf, ...cafe])),
      'caf' + String.fromCharCode(0xe9),
    );
  });

  test('Latin-1 quando nao e UTF-8 valido (OFX em CHARSET:1252)', () => {
    const latin1 = new Uint8Array([0x6c, 0x61, 0x6e, 0xe7, 0x61, 0x6d, 0x65, 0x6e, 0x74, 0x6f]);

    assert.equal(decodificarTexto(latin1), 'lan' + String.fromCharCode(0xe7) + 'amento');
  });
});

describe('lerOfx', () => {
  test('le o OFX 1 (SGML) e pula a linha de saldo', () => {
    const lido = extrato(lerOfx(OFX_SGML));

    assert.equal(lido.formato, 'ofx');
    assert.equal(lido.ehCartao, false);
    assert.deepEqual(lido.linhas, [
      {
        idExtrato: 'ofx:2026110300001',
        data: '2026-11-03',
        valor: -35.5,
        descricao: 'COMPRA CARTAO PADARIA SAO JOSE',
      },
      {
        idExtrato: 'ofx:2026110500002',
        data: '2026-11-05',
        valor: 1500,
        descricao: 'PIX RECEBIDO JOAO & MARIA',
      },
    ]);
    assert.equal(lido.avisos.length, 1);
  });

  test('le o OFX 2 (XML) de cartao', () => {
    const xml = `<?xml version="1.0"?><OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><BANKTRANLIST>
      <STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261110</DTPOSTED><TRNAMT>-89.90</TRNAMT>
      <FITID>abc</FITID><NAME>NETFLIX.COM</NAME></STMTTRN>
      </BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`;
    const lido = extrato(lerExtrato(xml));

    assert.equal(lido.ehCartao, true);
    assert.deepEqual(lido.linhas, [
      { idExtrato: 'ofx:abc', data: '2026-11-10', valor: -89.9, descricao: 'NETFLIX.COM' },
    ]);
  });

  test('sem FITID gera ids estaveis, diferentes para linhas iguais', () => {
    const bloco = '<STMTTRN><DTPOSTED>20261103<TRNAMT>-5,00<MEMO>CAFE</STMTTRN>';
    const ofx = `<OFX><BANKTRANLIST>${bloco}${bloco}</BANKTRANLIST></OFX>`;
    const ids = extrato(lerOfx(ofx)).linhas.map((linha) => linha.idExtrato);

    assert.deepEqual(ids, ['gerado:2026-11-03|-500|cafe#1', 'gerado:2026-11-03|-500|cafe#2']);
    assert.deepEqual(
      extrato(lerOfx(ofx)).linhas.map((linha) => linha.idExtrato),
      ids,
    );
  });

  test('erro quando nao ha lancamentos', () => {
    assert.equal(lerOfx('<OFX></OFX>').ok, false);
  });
});

describe('lerCsv', () => {
  test('extrato da conta do Nubank (virgula, valor com ponto, identificador)', () => {
    const csv = [
      'Data,Valor,Identificador,Descrição',
      '03/11/2026,-35.50,6542a1,Compra no débito - Padaria',
      '05/11/2026,1500.00,6542a2,"Transferência recebida - João, Maria"',
    ].join('\n');
    const lido = extrato(lerCsv(csv));

    assert.deepEqual(lido.linhas, [
      {
        idExtrato: 'csv:6542a1',
        data: '2026-11-03',
        valor: -35.5,
        descricao: 'Compra no débito - Padaria',
      },
      {
        idExtrato: 'csv:6542a2',
        data: '2026-11-05',
        valor: 1500,
        descricao: 'Transferência recebida - João, Maria',
      },
    ]);
  });

  test('ponto e virgula, titulo antes do cabecalho, credito e debito separados', () => {
    const csv = [
      'Extrato conta corrente',
      'Agência 0001;Conta 12345',
      'Data Lançamento;Histórico;Crédito (R$);Débito (R$);Saldo (R$)',
      '01/11/2026;SALDO ANTERIOR;;;100,00',
      '03/11/2026;PIX ENVIADO;;35,50;64,50',
      '04/11/2026;SALARIO;3.000,00;;3.064,50',
    ].join('\r\n');
    const lido = extrato(lerCsv(csv));

    assert.deepEqual(
      lido.linhas.map((linha) => [linha.data, linha.descricao, linha.valor]),
      [
        ['2026-11-03', 'PIX ENVIADO', -35.5],
        ['2026-11-04', 'SALARIO', 3000],
      ],
    );
    assert.equal(lido.avisos.length, 1);
    assert.ok(lido.linhas[0].idExtrato.startsWith('gerado:'));
  });

  test('fatura do cartao em ingles (date, title, amount) e inverter sinais', () => {
    const csv = ['date,title,amount', '2026-11-10,Uber *Trip,23.90'].join('\n');
    const lido = extrato(lerExtrato(csv));

    assert.equal(lido.formato, 'csv');
    assert.equal(inverterSinais(lido.linhas)[0].valor, -23.9);
  });

  test('erro sem as colunas', () => {
    const resultado = lerCsv('a;b;c\n1;2;3');

    assert.equal(resultado.ok, false);
  });
});
