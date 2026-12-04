import dayjs from 'dayjs';
import type { AcaoLinha, LancamentoDaConta } from '../utils/conferenciaExtrato';
import type { LinhaExtrato } from '../utils/extratoBancario';
import { emTransacao, getConnection } from './database';
import { registrarLancamento } from './lancamentos';

/**
 * Importacao do extrato do banco (tarefa F2, migration 024): o que ja foi
 * importado de cada conta e a gravacao das linhas conferidas.
 */

/** Ids das linhas ja importadas na conta (lancadas, ligadas ou ignoradas). */
export const listIdsImportados = async (contaId: string): Promise<Set<string>> => {
  const db = await getConnection();
  const linhas = await db.getAllAsync<{ id_extrato: string }>(
    'SELECT id_extrato FROM extrato_linhas WHERE conta_id = ?',
    [contaId],
  );

  return new Set(linhas.map((linha) => linha.id_extrato));
};

/**
 * Lancamentos que mexem na conta entre `inicio` e `fim` (com folga de alguns
 * dias para os dois lados), do ponto de vista dela: a transferencia que chega
 * vem positiva. O registro da compra parcelada nao mexe em saldo e fica de
 * fora. `vinculado` marca o que ja esta ligado a uma linha desta conta.
 */
export const listLancamentosDaConta = async (
  contaId: string,
  inicio: string,
  fim: string,
  folgaDias = 5,
): Promise<LancamentoDaConta[]> => {
  const db = await getConnection();
  const de = dayjs(inicio).subtract(folgaDias, 'day').format('YYYY-MM-DD');
  const ate = dayjs(fim).add(folgaDias, 'day').format('YYYY-MM-DD');

  const linhas = await db.getAllAsync<{
    id: string;
    data: string;
    valor: number;
    descricao: string;
    vinculado: number;
  }>(
    `
        SELECT t.id,
               t.data,
               CASE WHEN t.conta_id = ? THEN t.valor ELSE -t.valor END AS valor,
               t.descricao,
               EXISTS (SELECT 1
                       FROM extrato_linhas e
                       WHERE e.transacao_id = t.id
                         AND e.conta_id = ?)                       AS vinculado
        FROM transacoes t
        WHERE (t.conta_id = ? OR t.conta_destino_id = ?)
          AND t.natureza <> 'registro_compra'
          AND t.data BETWEEN ? AND ?
        ORDER BY t.data
    `,
    [contaId, contaId, contaId, contaId, de, ate],
  );

  return linhas.map((linha) => ({ ...linha, vinculado: linha.vinculado === 1 }));
};

/** Uma linha do extrato com a decisao do usuario. */
export type DecisaoLinha = LinhaExtrato & {
  acao: AcaoLinha;
  /** So em `vincular`: o lancamento que ja existia. */
  transacaoId?: string | null;
  /** So em `lancar`. */
  categoriaId?: string | null;
  empresaId?: string | null;
};

export type ResultadoImportacao = {
  lancados: number;
  vinculados: number;
  ignorados: number;
};

const ACAO_GRAVADA: Record<AcaoLinha, 'lancado' | 'vinculado' | 'ignorado'> = {
  lancar: 'lancado',
  vincular: 'vinculado',
  ignorar: 'ignorado',
};

/**
 * Grava as decisoes, tudo ou nada. `lancar` cria o lancamento na conta (no
 * cartao, na fatura do ciclo, pelo mesmo `registrarLancamento` do
 * formulario); `vincular` so liga a linha ao lancamento que ja existia;
 * `ignorar` guarda a linha para ela nao voltar como nova. Linha ja importada
 * (outra importacao no meio do caminho) e pulada.
 */
export const importarExtrato = async (
  contaId: string,
  decisoes: DecisaoLinha[],
  local: number,
  agora: string = new Date().toISOString(),
): Promise<ResultadoImportacao> =>
  emTransacao(async () => {
    const db = await getConnection();
    const jaImportados = await listIdsImportados(contaId);
    const resultado: ResultadoImportacao = { lancados: 0, vinculados: 0, ignorados: 0 };

    for (const decisao of decisoes) {
      if (jaImportados.has(decisao.idExtrato)) {
        continue;
      }

      let transacaoId: string | null = null;

      if (decisao.acao === 'lancar') {
        transacaoId = await registrarLancamento(
          {
            descricao: decisao.descricao,
            data: decisao.data,
            empresaId: decisao.empresaId ?? null,
            categoriaId: decisao.categoriaId ?? null,
            valor: decisao.valor,
            itens: [],
            contaId,
          },
          local,
        );
        resultado.lancados += 1;
      } else if (decisao.acao === 'vincular') {
        if (!decisao.transacaoId) {
          throw new Error('Linha para ligar sem o lançamento do app.');
        }

        transacaoId = decisao.transacaoId;
        resultado.vinculados += 1;
      } else {
        resultado.ignorados += 1;
      }

      await db.runAsync(
        `
            INSERT INTO extrato_linhas (conta_id, id_extrato, acao, transacao_id, data, valor,
                                        descricao, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          contaId,
          decisao.idExtrato,
          ACAO_GRAVADA[decisao.acao],
          transacaoId,
          decisao.data,
          decisao.valor,
          decisao.descricao,
          agora,
        ],
      );
      jaImportados.add(decisao.idExtrato);
    }

    return resultado;
  });
