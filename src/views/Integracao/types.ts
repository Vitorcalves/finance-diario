import type { ResumoTabela } from '../../models/backup';
import type { RespostaIa } from '../../models/sincronizacaoApi';

/** Aba ativa da tela de integracao. */
export type ModoIntegracao = 'exportar' | 'importar' | 'api' | 'ia';

export type ResultadoExportacao = {
  /** O envelope cifrado, em JSON: e o que vai para o arquivo, para o chat e para a tela. */
  json: string;
  /** Contagem de registros por tabela, mostrada acima do JSON. */
  resumo: ResumoTabela[];
  geradoEm: string;
  /** Quanto o scrypt levou para derivar a chave, em ms; serve para calibrar o custo no aparelho. */
  derivacaoMs: number;
};

/** Previa do JSON colado, antes de confirmar a sobrescrita. */
export type PreviaImportacao = {
  resumo: ResumoTabela[];
  schemaVersion: number;
  exportadoEm: string;
  totalRegistros: number;
  /** O texto era um backup cifrado, aberto com a senha. */
  cifrado: boolean;
};

/**
 * Por que o Importar pede a senha de um backup cifrado:
 * - `sem_senha_no_app`: o app foi gerado sem a `EXPO_PUBLIC_SENHA_BACKUP`;
 * - `senha_do_app_nao_abre`: a senha do app nao abriu (backup feito com uma senha antiga);
 * - `senha_incorreta`: a senha digitada tambem nao abriu.
 */
export type PedidoDeSenha = 'sem_senha_no_app' | 'senha_do_app_nao_abre' | 'senha_incorreta';

/** Ultimo envio bem-sucedido para a API, mostrado na aba API. */
export type ResultadoEnvioApi = {
  id: number;
  recebidoEm: string;
  totalRegistros: number;
  resumo: ResumoTabela[];
  ignorados: string[];
};

/** Ultima resposta do modelo, mostrada na aba IA junto com a pergunta que a gerou. */
export type ResultadoConsultaIa = {
  pergunta: string;
  resposta: RespostaIa;
  /** Momento em que a resposta chegou, em ISO. */
  recebidoEm: string;
};
