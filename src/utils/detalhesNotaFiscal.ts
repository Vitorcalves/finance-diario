import { lerChaveAcesso } from './chaveNfce';
import { formatarCnpj } from './rascunhoDaNotaFiscal';

/**
 * O que a chave de acesso guardada no lancamento (`transacoes.chave_nfce`)
 * conta sobre a nota: emitente, numero, serie, mes de emissao e tipo. O app nao
 * guarda a pagina da SEFAZ; o resto da nota (itens, total, empresa) ja esta no
 * proprio lancamento.
 */
export type DetalhesChaveNfce = {
  /** Os 44 caracteres em blocos de 4, como no rodape do cupom. */
  chaveFormatada: string;
  /** Sigla da UF do emitente (MG); o codigo IBGE quando nao e conhecido. */
  uf: string;
  cnpj: string;
  /** "NFC-e" (modelo 65) ou "NF-e" (modelo 55). */
  modelo: string;
  numero: number;
  serie: number;
  /** "Novembro de 2026", do `AAMM` da chave. */
  mesEmissao: string;
  /** Nota emitida em contingencia off-line (forma de emissao 9). */
  contingencia: boolean;
};

/** Codigos IBGE das UFs, que abrem a chave de acesso. */
const UFS: Record<string, string> = {
  '11': 'RO',
  '12': 'AC',
  '13': 'AM',
  '14': 'RR',
  '15': 'PA',
  '16': 'AP',
  '17': 'TO',
  '21': 'MA',
  '22': 'PI',
  '23': 'CE',
  '24': 'RN',
  '25': 'PB',
  '26': 'PE',
  '27': 'AL',
  '28': 'SE',
  '29': 'BA',
  '31': 'MG',
  '32': 'ES',
  '33': 'RJ',
  '35': 'SP',
  '41': 'PR',
  '42': 'SC',
  '43': 'RS',
  '50': 'MS',
  '51': 'MT',
  '52': 'GO',
  '53': 'DF',
};

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** `2611` vira "Novembro de 2026"; mes fora de 1 a 12 volta como `11/2026`. */
const mesPorExtenso = (anoMes: string): string => {
  const ano = `20${anoMes.slice(0, 2)}`;
  const mes = Number(anoMes.slice(2, 4));
  const nome = MESES[mes - 1];

  return nome ? `${nome} de ${ano}` : `${anoMes.slice(2, 4)}/${ano}`;
};

/** Blocos de 4 caracteres separados por espaco. */
export const formatarChaveNfce = (chave: string): string => chave.replace(/(.{4})(?=.)/g, '$1 ');

/** Detalhes da nota tirados da chave; `null` quando a chave nao e valida. */
export const detalharChaveNfce = (chave: string | null | undefined): DetalhesChaveNfce | null => {
  const lida = chave ? lerChaveAcesso(chave) : null;

  if (!lida) {
    return null;
  }

  return {
    chaveFormatada: formatarChaveNfce(lida.chave),
    uf: UFS[lida.uf] ?? lida.uf,
    cnpj: formatarCnpj(lida.cnpj),
    modelo:
      lida.modelo === '65' ? 'NFC-e' : lida.modelo === '55' ? 'NF-e' : `Modelo ${lida.modelo}`,
    numero: lida.numero,
    serie: lida.serie,
    mesEmissao: mesPorExtenso(lida.anoMes),
    contingencia: lida.formaEmissao === '9',
  };
};
