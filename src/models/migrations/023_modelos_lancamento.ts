import { Migration } from './types';

/**
 * Modelos de lancamento (tarefa F3): gastos que se repetem sem data certa
 * ("Ônibus R$ 5,50", "Almoço no trabalho") viram chips de um toque no topo do
 * formulario de lancamento. Guarda so o cabecalho do lancamento, sem data nem
 * itens. Categoria, empresa e conta apagadas viram `NULL`: o modelo continua,
 * so sem elas. `usos` e `ultimo_uso` ordenam os chips (o mais usado primeiro).
 */
export const migration023: Migration = {
  id: 23,
  name: '023_modelos_lancamento',
  up: async (db) => {
    await db.execAsync(`
        CREATE TABLE IF NOT EXISTS modelos_lancamento
        (
            id           TEXT PRIMARY KEY NOT NULL,
            descricao    TEXT             NOT NULL,
            tipo         TEXT             NOT NULL CHECK (tipo IN ('saida', 'entrada')),
            valor        REAL             NOT NULL CHECK (valor >= 0),
            categoria_id TEXT REFERENCES categorias_lancamento (id) ON DELETE SET NULL,
            empresa_id   TEXT REFERENCES empresas (id) ON DELETE SET NULL,
            conta_id     TEXT REFERENCES contas (id) ON DELETE SET NULL,
            usos         INTEGER          NOT NULL DEFAULT 0,
            ultimo_uso   TEXT,
            created_at   TEXT             NOT NULL
        );
    `);
  },
  down: async (db) => {
    await db.execAsync(`
        DROP TABLE IF EXISTS modelos_lancamento;
    `);
  },
};
