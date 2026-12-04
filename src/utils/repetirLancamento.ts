import type { ItemTransacao } from '../models/itensTransacao';
import type { DadosModelo } from '../models/modelosLancamento';
import type { Transacoes } from '../models/transacoesModel';
import type { RascunhoLancamento } from '../views/Home/types';

/**
 * Duplicar um lancamento e transforma-lo em modelo (tarefa F3). Modulo puro:
 * a lista so pergunta se a acao vale para a linha e o formulario recebe o
 * rascunho.
 */

/**
 * So gasto e entrada avulsos se repetem: transferencia e pagamento de fatura
 * nao sao gasto, e a parcela ou cobranca de um plano ja se repete sozinha.
 */
export const podeRepetir = (transacao: Transacoes): boolean =>
  !transacao.plano_id &&
  (transacao.natureza === 'movimento' || transacao.natureza === 'compra_cartao') &&
  transacao.valor !== 0;

const tipoDo = (transacao: Pick<Transacoes, 'valor'>): 'saida' | 'entrada' =>
  transacao.valor < 0 ? 'saida' : 'entrada';

/**
 * Rascunho para lancar de novo o mesmo gasto: mesma descricao, valor, conta,
 * categoria, empresa, tags e itens. A data fica de fora (o formulario abre
 * em hoje) e a chave da nota fiscal tambem: a nota e daquela compra so.
 * `null` quando o lancamento nao se repete (ver `podeRepetir`).
 */
export const rascunhoParaDuplicar = (
  transacao: Transacoes,
  itens: ItemTransacao[],
  tagIds: string[],
): RascunhoLancamento | null => {
  if (!podeRepetir(transacao)) {
    return null;
  }

  return {
    tipo: tipoDo(transacao),
    descricao: transacao.descricao,
    valor: Math.abs(transacao.valor),
    contaId: transacao.conta_id ?? null,
    empresaId: transacao.empresa_id ?? null,
    categoriaId: transacao.categoria_id ?? null,
    tagIds,
    itens: itens.map((item) => ({
      produtoId: item.produto_id ?? null,
      varianteId: item.variante_id ?? null,
      descricao: item.descricao,
      quantidade: item.quantidade,
      precoUnitario: item.valor,
    })),
  };
};

/** O que o modelo guarda de um lancamento: o cabecalho, sem data, itens nem tags. */
export const modeloDoLancamento = (transacao: Transacoes): DadosModelo | null => {
  if (!podeRepetir(transacao)) {
    return null;
  }

  return {
    descricao: transacao.descricao,
    tipo: tipoDo(transacao),
    valor: Math.abs(transacao.valor),
    categoria_id: transacao.categoria_id ?? null,
    empresa_id: transacao.empresa_id ?? null,
    conta_id: transacao.conta_id ?? null,
  };
};
