import dayjs from 'dayjs';
import { v4 as uuid4 } from 'uuid';
import { faturaDaCompra } from '../utils/cartao';
import { chaveDoItemNota } from '../utils/rascunhoDaNotaFiscal';
import { CONTA_CAIXA_PADRAO, getContaById } from './contas';
import { emTransacao } from './database';
import { garantirFatura } from './faturas';
import { insertItemTransacao } from './itensTransacao';
import { criarCompraParcelada } from './materializacaoPlanos';
import { gravarDeParaItemNfce } from './nfceItensVariantes';
import { registrarPrecoVariante } from './produtoVariantes';
import { definirTagsTransacao } from './tags';
import { insertTransacao } from './transacoesModel';

export { CONTA_CAIXA_PADRAO };

/** Um item comprado no lancamento. */
export type ItemDoLancamento = {
  produtoId: string | null;
  varianteId: string | null;
  descricao: string;
  quantidade: number;
  precoUnitario: number;
  /**
   * So no item lido da nota fiscal: o codigo e a descricao da nota. Saindo
   * ligado a um produto, vira o de-para da empresa (`nfce_itens_variantes`).
   */
  itemNota?: { codigo: string | null; descricao: string } | null;
};

export type DadosLancamento = {
  descricao: string;
  /** YYYY-MM-DD. */
  data: string;
  empresaId: string | null;
  categoriaId: string | null;
  /** Valor ja com sinal: negativo para saida, positivo para entrada. */
  valor: number;
  itens: ItemDoLancamento[];
  /** Quando informado, o valor vira um plano e a conta recebe as parcelas. */
  parcelamento?: { parcelas: number; primeiraParcela: string } | null;
  /**
   * Conta do lancamento; `null`/ausente usa a caixa padrao. No cartao, a
   * compra a vista cai na fatura do ciclo e cada parcela cai na fatura do
   * ciclo da propria parcela.
   */
  contaId?: string | null;
  /**
   * Quando informado, o lancamento e uma transferencia entre contas (aporte
   * em reserva, resgate, pagamento avulso): uma unica linha carrega a conta
   * de origem em `contaId` e a de destino aqui, com o valor negativo saindo
   * da origem e entrando no destino.
   */
  contaDestinoId?: string | null;
  /**
   * Tags de evento ("Viagem julho"). Na compra parcelada vao para a compra e
   * para todas as parcelas; a transferencia nao recebe tags, porque nao e
   * gasto do evento.
   */
  tagIds?: string[];
  /**
   * Chave da NFC-e lida pelo QR Code. Fica na transacao dos itens (na compra
   * parcelada, no registro da compra); a transferencia nao leva.
   */
  chaveNfce?: string | null;
};

/** Data com hora local, para o historico de precos ser exibido no dia correto. */
const toDataHistorico = (data: string): string => dayjs(data).format('YYYY-MM-DDTHH:mm:ss');

/**
 * Grava um lancamento com seus itens e registra o preco pago de cada variante.
 *
 * Tudo ou nada: uma falha no meio nao deixa o lancamento gravado sem parte dos
 * itens (ou o plano sem as parcelas). Usado pela Home e pela lista de compras.
 *
 * Compra no cartao: a transacao da compra fica fora do caixa
 * (`contabilizado_saldo = 0`) presa a fatura do ciclo; o caixa so e afetado
 * quando a fatura e paga.
 *
 * Devolve o id da transacao gravada (na compra parcelada, a do registro da
 * compra): a importacao do extrato liga a linha a ela.
 */
export const registrarLancamento = async (dados: DadosLancamento, local: number): Promise<string> =>
  emTransacao(async () => {
    const agora = new Date().toISOString();
    const parcelamento = dados.parcelamento;
    const conta = dados.contaId ? await getContaById(dados.contaId) : null;
    const contaId = conta?.id ?? CONTA_CAIXA_PADRAO;

    // Transferencia entre contas: uma linha so, sem itens nem fatura.
    if (dados.contaDestinoId) {
      const transferenciaId = uuid4();

      if (!(Math.abs(dados.valor) > 0)) {
        throw new Error('Transferência precisa de um valor maior que zero.');
      }

      const destino = await getContaById(dados.contaDestinoId);

      if (!destino) {
        throw new Error('Conta de destino da transferência não encontrada.');
      }

      if (destino.id === contaId) {
        throw new Error('Origem e destino da transferência precisam ser contas diferentes.');
      }

      await insertTransacao({
        id: transferenciaId,
        descricao: dados.descricao,
        valor: -Math.abs(dados.valor),
        data: dados.data,
        empresa_id: null,
        categoria_id: null,
        local,
        conta_id: contaId,
        conta_destino_id: destino.id,
        natureza: 'transferencia',
        created_at: agora,
      });

      return transferenciaId;
    }

    // Fatura do ciclo da compra no cartao; nasce aqui mesmo, se preciso.
    // No parcelamento (2+), e o criarCompraParcelada que amarra cada parcela a
    // fatura do ciclo da data da parcela (gravarOcorrencia).
    const emPlano = Boolean(parcelamento && parcelamento.parcelas > 1);
    const fatura =
      conta?.tipo === 'cartao' &&
      !emPlano &&
      conta.dia_fechamento != null &&
      conta.dia_vencimento != null
        ? await garantirFatura(
            conta.id,
            faturaDaCompra(dados.data, conta.dia_fechamento, conta.dia_vencimento),
          )
        : null;

    /**
     * No parcelamento os itens vao para a transacao da compra (valor cheio),
     * nunca para a parcela: a parcela e caixa, a compra e o que foi comprado.
     */
    let transacaoDosItens: string;

    if (parcelamento && parcelamento.parcelas > 1) {
      const { compraTransacaoId } = await criarCompraParcelada({
        descricao: dados.descricao,
        empresaId: dados.empresaId,
        valorTotal: dados.valor,
        dataCompra: dados.data,
        parcelas: parcelamento.parcelas,
        primeiraParcela: parcelamento.primeiraParcela,
        local,
        categoriaId: dados.categoriaId,
        contaId,
        chaveNfce: dados.chaveNfce ?? null,
      });

      transacaoDosItens = compraTransacaoId;
    } else {
      transacaoDosItens = uuid4();

      await insertTransacao({
        id: transacaoDosItens,
        descricao: dados.descricao,
        valor: dados.valor,
        data: dados.data,
        empresa_id: dados.empresaId,
        categoria_id: dados.categoriaId,
        local,
        conta_id: fatura ? conta?.id : contaId,
        fatura_id: fatura?.id ?? null,
        natureza: fatura ? 'compra_cartao' : 'movimento',
        chave_nfce: dados.chaveNfce ?? null,
        created_at: agora,
      });
    }

    // Na compra parcelada, a transacao dos itens e a do plano: as tags se
    // espalham para todas as parcelas.
    if (dados.tagIds && dados.tagIds.length > 0) {
      await definirTagsTransacao(transacaoDosItens, dados.tagIds, agora);
    }

    for (const item of dados.itens) {
      await insertItemTransacao({
        id: uuid4(),
        transacao_id: transacaoDosItens,
        produto_id: item.produtoId,
        variante_id: item.varianteId,
        descricao: item.descricao,
        valor: item.precoUnitario,
        quantidade: item.quantidade,
        created_at: agora,
      });

      if (item.produtoId && item.varianteId) {
        await registrarPrecoVariante({
          produtoId: item.produtoId,
          varianteId: item.varianteId,
          empresaId: dados.empresaId,
          preco: item.precoUnitario,
          data: toDataHistorico(dados.data),
          local,
        });
      }

      // Item da nota ligado a um produto: a proxima nota da loja ja vem ligada.
      if (item.itemNota && item.produtoId && dados.empresaId) {
        await gravarDeParaItemNfce(
          {
            empresaId: dados.empresaId,
            chaveItem: chaveDoItemNota(item.itemNota),
            produtoId: item.produtoId,
            varianteId: item.varianteId,
          },
          agora,
        );
      }
    }

    return transacaoDosItens;
  });

/** Rendimento de uma reserva (juros, dividendos do mes), como o usuario digitou. */
export type DadosRendimento = {
  reservaId: string;
  /** Positivo: quanto a reserva rendeu. */
  valor: number;
  /** YYYY-MM-DD. */
  data: string;
  descricao: string;
  /** Categoria de entrada (Renda extra...); `null` deixa sem categoria. */
  categoriaId: string | null;
};

/**
 * Lanca o rendimento direto na reserva (tarefa 9): uma entrada (`movimento`
 * positivo) com `conta_id` na reserva. Antes era preciso dar entrada no caixa
 * e transferir para a reserva; o efeito no mes e o mesmo (conta como receita,
 * como a entrada no caixa contava), mas o caixa nao passa por um saldo que
 * nunca existiu.
 */
export const registrarRendimento = async (dados: DadosRendimento, local: number): Promise<void> => {
  if (!(dados.valor > 0)) {
    throw new Error('O rendimento precisa de um valor maior que zero.');
  }

  const reserva = await getContaById(dados.reservaId);

  if (!reserva || reserva.tipo !== 'reserva') {
    throw new Error('Rendimento só pode ser lançado numa reserva.');
  }

  if (!reserva.ativo) {
    throw new Error('Esta reserva está inativa.');
  }

  await registrarLancamento(
    {
      descricao: dados.descricao.trim() || `Rendimento — ${reserva.nome}`,
      data: dados.data,
      empresaId: null,
      categoriaId: dados.categoriaId,
      valor: Math.abs(dados.valor),
      itens: [],
      contaId: reserva.id,
    },
    local,
  );
};
