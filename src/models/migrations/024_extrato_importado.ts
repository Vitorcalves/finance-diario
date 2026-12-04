import { Migration } from './types';

/**
 * Linhas de extrato ja importadas (tarefa F2). Cada linha do OFX (`FITID`) ou
 * do CSV fica registrada por conta, com o que foi feito dela: virou
 * lancamento, foi ligada a um lancamento que ja existia ou foi ignorada.
 * Importar o mesmo extrato de novo reconhece as linhas e nao lanca duas vezes,
 * e a linha ignorada (pagamento da fatura no extrato do cartao) nao volta como
 * nova.
 *
 * A tarefa pedia o identificador numa coluna de `transacoes`; uma tabela
 * propria guarda tambem as ignoradas e o caso da transferencia entre duas
 * contas que importam extrato (a mesma transacao ligada a duas linhas).
 * Apagar o lancamento apaga a linha junto (`ON DELETE CASCADE`), e a proxima
 * importacao a oferece de novo.
 */
export const migration024: Migration = {
  id: 24,
  name: '024_extrato_importado',
  up: async (db) => {
    await db.execAsync(`
        CREATE TABLE IF NOT EXISTS extrato_linhas
        (
            conta_id     TEXT NOT NULL REFERENCES contas (id) ON DELETE CASCADE,
            id_extrato   TEXT NOT NULL,
            acao         TEXT NOT NULL CHECK (acao IN ('lancado', 'vinculado', 'ignorado')),
            transacao_id TEXT REFERENCES transacoes (id) ON DELETE CASCADE,
            data         TEXT NOT NULL,
            valor        REAL NOT NULL,
            descricao    TEXT NOT NULL,
            created_at   TEXT NOT NULL,
            PRIMARY KEY (conta_id, id_extrato)
        );

        CREATE INDEX IF NOT EXISTS idx_extrato_linhas_transacao
            ON extrato_linhas (transacao_id);
    `);
  },
  down: async (db) => {
    await db.execAsync(`
        DROP INDEX IF EXISTS idx_extrato_linhas_transacao;
        DROP TABLE IF EXISTS extrato_linhas;
    `);
  },
};
