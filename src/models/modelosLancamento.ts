import { v4 as uuidv4 } from 'uuid';
import { chaveDescricao } from '../utils/sugestoesDescricao';
import { getConnection } from './database';

/**
 * Modelo de lancamento (tarefa F3, migration 023): o cabecalho de um gasto ou
 * entrada que se repete sem data certa, para lancar com um toque.
 */
export type ModeloLancamento = {
  id: string;
  descricao: string;
  tipo: 'saida' | 'entrada';
  /** Sem sinal; `0` = o modelo nao sugere valor. */
  valor: number;
  categoria_id: string | null;
  empresa_id: string | null;
  /** `null` = a caixa padrao do formulario. */
  conta_id: string | null;
  usos: number;
  ultimo_uso: string | null;
  created_at: string;
};

export type DadosModelo = Pick<
  ModeloLancamento,
  'descricao' | 'tipo' | 'valor' | 'categoria_id' | 'empresa_id' | 'conta_id'
>;

/** Recusa de `salvarModelo`; a mensagem vai direto para o usuario. */
export class ValidacaoModeloError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidacaoModeloError';
  }
}

export const TAMANHO_MAXIMO_DESCRICAO_MODELO = 60;

const COLUNAS =
  'id, descricao, tipo, valor, categoria_id, empresa_id, conta_id, usos, ultimo_uso, created_at';

/** Do mais usado para o menos usado; no empate, o usado por ultimo. */
export const listModelos = async (): Promise<ModeloLancamento[]> => {
  const db = await getConnection();

  return await db.getAllAsync<ModeloLancamento>(
    `
        SELECT ${COLUNAS}
        FROM modelos_lancamento
        ORDER BY usos DESC, COALESCE(ultimo_uso, created_at) DESC, descricao
    `,
  );
};

export type ResultadoSalvarModelo = {
  modelo: ModeloLancamento;
  /** `true` quando ja havia um modelo com a mesma descricao e tipo, e ele foi atualizado. */
  atualizado: boolean;
};

/**
 * Grava o modelo. Um modelo com a mesma descricao (sem diferenciar
 * maiusculas, acentos e espacos) e o mesmo tipo e atualizado com os dados
 * novos, em vez de virar um segundo chip igual; os usos dele continuam.
 */
export const salvarModelo = async (
  dados: DadosModelo,
  agora: string = new Date().toISOString(),
): Promise<ResultadoSalvarModelo> => {
  const descricao = dados.descricao.trim().replace(/\s+/g, ' ');

  if (!descricao) {
    throw new ValidacaoModeloError('O modelo precisa de uma descrição.');
  }

  if (descricao.length > TAMANHO_MAXIMO_DESCRICAO_MODELO) {
    throw new ValidacaoModeloError(
      `A descrição do modelo pode ter até ${TAMANHO_MAXIMO_DESCRICAO_MODELO} letras.`,
    );
  }

  if (!Number.isFinite(dados.valor) || dados.valor < 0) {
    throw new ValidacaoModeloError('O valor do modelo não pode ser negativo.');
  }

  const valor = Math.round(dados.valor * 100) / 100;
  const db = await getConnection();
  const existente = (await listModelos()).find(
    (modelo) =>
      modelo.tipo === dados.tipo && chaveDescricao(modelo.descricao) === chaveDescricao(descricao),
  );

  if (existente) {
    await db.runAsync(
      `
          UPDATE modelos_lancamento
          SET descricao    = ?,
              valor        = ?,
              categoria_id = ?,
              empresa_id   = ?,
              conta_id     = ?
          WHERE id = ?
      `,
      [descricao, valor, dados.categoria_id, dados.empresa_id, dados.conta_id, existente.id],
    );

    return {
      modelo: { ...existente, ...dados, descricao, valor },
      atualizado: true,
    };
  }

  const modelo: ModeloLancamento = {
    ...dados,
    id: uuidv4(),
    descricao,
    valor,
    usos: 0,
    ultimo_uso: null,
    created_at: agora,
  };

  await db.runAsync(
    `
        INSERT INTO modelos_lancamento (${COLUNAS})
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      modelo.id,
      modelo.descricao,
      modelo.tipo,
      modelo.valor,
      modelo.categoria_id,
      modelo.empresa_id,
      modelo.conta_id,
      modelo.usos,
      modelo.ultimo_uso,
      modelo.created_at,
    ],
  );

  return { modelo, atualizado: false };
};

/** Conta um uso: chamado quando o lancamento feito a partir do modelo e salvo. */
export const registrarUsoModelo = async (
  id: string,
  agora: string = new Date().toISOString(),
): Promise<void> => {
  const db = await getConnection();
  await db.runAsync('UPDATE modelos_lancamento SET usos = usos + 1, ultimo_uso = ? WHERE id = ?', [
    agora,
    id,
  ]);
};

export const deleteModelo = async (id: string): Promise<void> => {
  const db = await getConnection();
  await db.runAsync('DELETE FROM modelos_lancamento WHERE id = ?', [id]);
};
