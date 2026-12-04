import { Migration } from './types';

/**
 * Limite mensal por categoria de lancamento (tarefa 11): quanto se pretende
 * gastar por mes numa categoria de saida. `NULL` e sem limite. A tela do mes
 * compara o gasto e a projecao da categoria com ele e avisa quando, no ritmo
 * atual, a categoria vai estourar.
 */
export const migration022: Migration = {
  id: 22,
  name: '022_limite_categoria',
  up: async (db) => {
    await db.execAsync(`
        ALTER TABLE categorias_lancamento
            ADD COLUMN limite_mensal REAL;
    `);
  },
  down: async (db) => {
    await db.execAsync(`
        ALTER TABLE categorias_lancamento
            DROP COLUMN limite_mensal;
    `);
  },
};
