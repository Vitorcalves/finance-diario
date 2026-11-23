import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Share } from 'react-native';
import { useToast } from '../../components/ui';
import {
  analisarBackup,
  BackupInvalidoError,
  type BackupJson,
  exportarBanco,
  importarBanco,
  resumirBackup,
} from '../../models/backup';
import {
  type BackupAutomatico,
  criarBackupManual,
  lerBackupAutomatico,
  listarBackupsAutomaticos,
} from '../../models/backupAutomatico';
import {
  cifrarBackup,
  decifrarBackup,
  lerBackupCifrado,
  SenhaIncorretaError,
} from '../../models/backupCifrado';
import { senhaDoBackup } from '../../models/senhaBackup';
import { type ApiConfig, getApiConfig, saveApiConfig } from '../../models/settingsModel';
import { formatarDataHora } from '../../utils/format';
import { escolherArquivoJson, salvarArquivoJson } from './components/arquivoJson';
import {
  consultarIa as consultarIaNaApi,
  enviarParaApi as enviarBancoParaApi,
  MAX_PASSOS_PADRAO,
  SincronizacaoError,
} from '../../models/sincronizacaoApi';
import type {
  PedidoDeSenha,
  PreviaImportacao,
  ResultadoConsultaIa,
  ResultadoEnvioApi,
  ResultadoExportacao,
} from './types';

export type UseIntegracao = {
  /** `false` quando o app foi gerado sem a senha do backup: o Exportar recusa. */
  senhaConfigurada: boolean;
  exportacao: ResultadoExportacao | null;
  exportando: boolean;
  /** Exporta o banco e cifra o JSON com a senha do backup. Sem a senha, recusa. */
  gerarExportacao: () => Promise<void>;
  compartilharExportacao: () => Promise<void>;
  /** Grava o JSON atual no cache e abre a folha de "salvar em arquivos". */
  salvandoArquivo: boolean;
  salvarArquivoExportacao: () => Promise<void>;
  /** Grava agora uma copia na pasta de backups do app, a mesma que o Importar lista. */
  criandoBackup: boolean;
  criarBackup: () => Promise<void>;

  textoImportacao: string;
  setTextoImportacao: (texto: string) => void;
  previa: PreviaImportacao | null;
  importando: boolean;
  /** Enquanto o texto e validado; num backup cifrado, inclui derivar a chave e decifrar. */
  validando: boolean;
  /**
   * Valida o JSON colado e monta a previa; nao escreve no banco. O backup
   * cifrado e aberto com a senha do app; se ela nao abrir, vem o `pedidoDeSenha`.
   */
  validarImportacao: () => Promise<void>;
  /** Preenchido quando o backup cifrado precisa de uma senha digitada. */
  pedidoDeSenha: PedidoDeSenha | null;
  senhaImportacao: string;
  setSenhaImportacao: (senha: string) => void;
  /** Tenta abrir o backup cifrado com a senha digitada. */
  abrirComSenha: () => Promise<void>;
  /** Pede confirmacao e sobrescreve o banco com o JSON validado. */
  confirmarImportacao: (aoConcluir?: () => void) => void;
  limparImportacao: () => void;
  /** Abre o seletor de arquivos e joga o conteudo no campo de importacao. */
  escolherArquivoImportacao: () => Promise<void>;

  /** Copias da pasta de backups do app (automaticas e manuais); `null` enquanto a pasta e lida. */
  backupsAutomaticos: BackupAutomatico[] | null;
  /** Mensagem para a tela quando a pasta das copias nao pode ser lida. */
  erroBackupsAutomaticos: string | null;
  /** Nome da copia sendo lida ou restaurada. */
  backupEmUso: string | null;
  /** Le a copia, pede confirmacao e sobrescreve o banco com ela. */
  restaurarBackupAutomatico: (backup: BackupAutomatico) => Promise<void>;

  apiConfig: ApiConfig;
  /** Atualiza e persiste endereco/chave da API. */
  setApiConfig: (config: ApiConfig) => void;
  envioApi: ResultadoEnvioApi | null;
  enviando: boolean;
  /** Exporta o banco e envia para `POST /sync` da API. So le o banco local. */
  enviarParaApi: () => Promise<void>;

  pergunta: string;
  setPergunta: (pergunta: string) => void;
  /** Liga o modo de raciocinio do modelo (`pensar` no corpo da requisicao). */
  pensar: boolean;
  setPensar: (pensar: boolean) => void;
  consultaIa: ResultadoConsultaIa | null;
  consultando: boolean;
  /** Manda a pergunta para `POST /ia/consultar` da API. Nao toca o banco local. */
  consultarIa: () => Promise<void>;
  limparConsultaIa: () => void;
};

const LIMITE_TEXTO_SEGURO = 60000;

/** O backup que a validacao abriu e a previa mostrada dele. */
type ImportacaoValidada = {
  backup: BackupJson;
  previa: PreviaImportacao;
};

const mensagemDeErro = (error: unknown, fallback: string): string => {
  if (error instanceof BackupInvalidoError || error instanceof SincronizacaoError) {
    return error.message;
  }

  return error instanceof Error ? `${fallback} (${error.message})` : fallback;
};

/**
 * Estado da tela de integracao: gerar o backup cifrado, sobrescrever a partir
 * de um backup (cifrado ou em claro) e enviar para a API.
 */
export function useIntegracao(): UseIntegracao {
  const toast = useToast();
  const [exportacao, setExportacao] = useState<ResultadoExportacao | null>(null);
  const [exportando, setExportando] = useState(false);
  const [salvandoArquivo, setSalvandoArquivo] = useState(false);
  const [criandoBackup, setCriandoBackup] = useState(false);

  const [textoImportacao, setTextoImportacaoState] = useState('');
  // O Sobrescrever grava este objeto, o mesmo da previa: o backup cifrado nao
  // e decifrado de novo, e o que entra no banco e o que a tela mostrou.
  const [validada, setValidada] = useState<ImportacaoValidada | null>(null);
  const [validando, setValidando] = useState(false);
  const [pedidoDeSenha, setPedidoDeSenha] = useState<PedidoDeSenha | null>(null);
  const [senhaImportacao, setSenhaImportacao] = useState('');
  const [importando, setImportando] = useState(false);
  // Sobe a cada troca do texto: a validacao que terminar depois disso e descartada.
  const edicaoDoTexto = useRef(0);

  const [backupsAutomaticos, setBackupsAutomaticos] = useState<BackupAutomatico[] | null>(null);
  const [erroBackupsAutomaticos, setErroBackupsAutomaticos] = useState<string | null>(null);
  const [backupEmUso, setBackupEmUso] = useState<string | null>(null);

  const [apiConfig, setApiConfigState] = useState<ApiConfig>({ url: '', token: '' });
  const [envioApi, setEnvioApi] = useState<ResultadoEnvioApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  const [pergunta, setPergunta] = useState('');
  const [pensar, setPensar] = useState(true);
  const [consultaIa, setConsultaIa] = useState<ResultadoConsultaIa | null>(null);
  const [consultando, setConsultando] = useState(false);

  useEffect(() => {
    void getApiConfig().then(setApiConfigState);
  }, []);

  /** Le a pasta de backups para a lista do modo Importar. Nunca rejeita. */
  const carregarBackupsAutomaticos = useCallback(
    (): Promise<void> =>
      listarBackupsAutomaticos()
        .then((backups) => {
          setBackupsAutomaticos(backups);
          setErroBackupsAutomaticos(null);
        })
        .catch((error: unknown) => {
          console.error('Erro ao listar os backups salvos no app:', error);
          setErroBackupsAutomaticos('Não foi possível ler os backups salvos no app.');
        }),
    [],
  );

  useEffect(() => {
    void carregarBackupsAutomaticos();
  }, [carregarBackupsAutomaticos]);

  // ---- exportar ----

  const gerarExportacao = useCallback(async (): Promise<void> => {
    const senha = senhaDoBackup();

    // Sem a senha nao ha export: o JSON em claro nunca sai por aqui.
    if (senha === null) {
      Alert.alert(
        'Senha do backup não configurada',
        'O app foi gerado sem a EXPO_PUBLIC_SENHA_BACKUP. Sem ela o backup sairia em texto ' +
          'puro, então nada foi exportado.',
      );
      return;
    }

    setExportando(true);
    try {
      const backup = await exportarBanco();
      // Sem indentacao: ninguem le o texto de dentro, e ele ainda cresce 1/3 em base64.
      const cifrado = await cifrarBackup(JSON.stringify(backup), senha);

      setExportacao({
        json: cifrado.json,
        resumo: resumirBackup(backup),
        geradoEm: backup.exportado_em,
        derivacaoMs: cifrado.derivacaoMs,
      });
    } catch (error: unknown) {
      console.error('Erro ao exportar banco:', error);
      Alert.alert('Erro', mensagemDeErro(error, 'Não foi possível gerar o JSON'));
    } finally {
      setExportando(false);
    }
  }, []);

  const salvarArquivoExportacao = useCallback(async (): Promise<void> => {
    if (!exportacao) return;

    setSalvandoArquivo(true);
    try {
      const nome = `integracao-${new Date().toISOString().slice(0, 10)}.json`;
      await salvarArquivoJson(nome, exportacao.json);
    } catch (error: unknown) {
      console.error('Erro ao salvar arquivo:', error);
      Alert.alert('Erro', 'Não foi possível salvar o arquivo JSON');
    } finally {
      setSalvandoArquivo(false);
    }
  }, [exportacao]);

  const criarBackup = useCallback(async (): Promise<void> => {
    setCriandoBackup(true);

    try {
      await criarBackupManual();
      await carregarBackupsAutomaticos();
      toast.mostrar('Backup salvo no app. Para restaurar, use o modo Importar.');
    } catch (error: unknown) {
      console.error('Erro ao criar backup:', error);
      Alert.alert('Erro', mensagemDeErro(error, 'Não foi possível criar o backup'));
    } finally {
      setCriandoBackup(false);
    }
  }, [carregarBackupsAutomaticos, toast]);

  const compartilharExportacao = useCallback(async (): Promise<void> => {
    if (!exportacao) return;

    if (exportacao.json.length > LIMITE_TEXTO_SEGURO) {
      Alert.alert(
        'JSON muito grande',
        'Vários apps de mensagem cortam textos acima de ~60 mil caracteres. ' +
          'Para backups grandes, salve como arquivo.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Salvar arquivo', onPress: (): void => void salvarArquivoExportacao() },
        ],
      );
      return;
    }

    try {
      await Share.share({ message: exportacao.json });
    } catch (error: unknown) {
      console.error('Erro ao compartilhar backup:', error);
      Alert.alert('Erro', 'Não foi possível compartilhar o JSON');
    }
  }, [exportacao, salvarArquivoExportacao]);

  // ---- importar ----

  const alterarTextoImportacao = useCallback((texto: string): void => {
    edicaoDoTexto.current += 1;
    setTextoImportacaoState(texto);
    // Qualquer edicao invalida a previa e o pedido de senha: os dois valem
    // para o texto que foi validado, nao para o atual.
    setValidada(null);
    setPedidoDeSenha(null);
    setSenhaImportacao('');
  }, []);

  const limparImportacao = useCallback((): void => {
    alterarTextoImportacao('');
  }, [alterarTextoImportacao]);

  const escolherArquivoImportacao = useCallback(async (): Promise<void> => {
    try {
      const conteudo = await escolherArquivoJson();
      if (conteudo === null) return;
      alterarTextoImportacao(conteudo);
    } catch (error: unknown) {
      console.error('Erro ao ler arquivo JSON:', error);
      Alert.alert('Erro', 'Não foi possível ler o arquivo JSON');
    }
  }, [alterarTextoImportacao]);

  /**
   * Abre o texto do Importar e monta a previa. O JSON em claro (backup antigo
   * ou vindo da API) passa direto. O envelope cifrado e aberto com
   * `senhaDigitada` ou, sem ela, com a senha do app; se a senha nao abrir, a
   * tela passa a pedir uma.
   */
  const abrirImportacao = useCallback(
    async (senhaDigitada: string | null): Promise<void> => {
      const edicao = edicaoDoTexto.current;
      const textoMudou = (): boolean => edicaoDoTexto.current !== edicao;

      setValidando(true);

      try {
        const cifrado = lerBackupCifrado(textoImportacao);
        let backup: BackupJson;

        if (cifrado === null) {
          backup = analisarBackup(textoImportacao);
        } else {
          const senha = senhaDigitada ?? senhaDoBackup();

          if (senha === null) {
            setPedidoDeSenha('sem_senha_no_app');
            return;
          }

          try {
            backup = analisarBackup(await decifrarBackup(cifrado, senha));
          } catch (error: unknown) {
            if (!(error instanceof SenhaIncorretaError)) throw error;

            if (!textoMudou()) {
              setPedidoDeSenha(
                senhaDigitada === null ? 'senha_do_app_nao_abre' : 'senha_incorreta',
              );
            }
            return;
          }
        }

        if (textoMudou()) return;

        const resumo = resumirBackup(backup);

        setPedidoDeSenha(null);
        setSenhaImportacao('');
        setValidada({
          backup,
          previa: {
            resumo,
            schemaVersion: backup.schema_version,
            exportadoEm: backup.exportado_em,
            totalRegistros: resumo.reduce((total, item) => total + item.registros, 0),
            cifrado: cifrado !== null,
          },
        });
      } catch (error: unknown) {
        if (textoMudou()) return;

        setValidada(null);
        Alert.alert('JSON inválido', mensagemDeErro(error, 'Não foi possível ler o JSON'));
      } finally {
        setValidando(false);
      }
    },
    [textoImportacao],
  );

  const validarImportacao = useCallback(
    (): Promise<void> => abrirImportacao(null),
    [abrirImportacao],
  );

  const abrirComSenha = useCallback(
    (): Promise<void> => abrirImportacao(senhaImportacao),
    [abrirImportacao, senhaImportacao],
  );

  /** Troca todo o banco pelo backup e avisa o resultado; devolve se gravou. */
  const sobrescreverBanco = useCallback(
    async (backup: BackupJson): Promise<boolean> => {
      setImportando(true);

      try {
        const resumo = await importarBanco(backup);
        const total = resumo.reduce((soma, item) => soma + item.registros, 0);

        toast.mostrar(`Banco restaurado com ${total} ${total === 1 ? 'registro' : 'registros'}`);
        return true;
      } catch (error: unknown) {
        console.error('Erro ao importar banco:', error);
        Alert.alert(
          'Erro',
          mensagemDeErro(error, 'Não foi possível importar o JSON. O banco não foi alterado'),
        );
        return false;
      } finally {
        setImportando(false);
      }
    },
    [toast],
  );

  const executarImportacao = useCallback(
    async (backup: BackupJson, aoConcluir?: () => void): Promise<void> => {
      if (await sobrescreverBanco(backup)) {
        limparImportacao();
        aoConcluir?.();
      }
    },
    [limparImportacao, sobrescreverBanco],
  );

  const confirmarImportacao = useCallback(
    (aoConcluir?: () => void): void => {
      if (!validada) {
        Alert.alert('Atenção', 'Valide o JSON antes de sobrescrever o banco.');
        return;
      }

      const { backup, previa } = validada;

      Alert.alert(
        'Sobrescrever banco',
        `Todos os dados atuais serão apagados e substituídos por ${previa.totalRegistros} ` +
          'registro(s) do JSON. Esta ação não pode ser desfeita. Deseja continuar?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Sobrescrever',
            style: 'destructive',
            onPress: (): void => void executarImportacao(backup, aoConcluir),
          },
        ],
      );
    },
    [validada, executarImportacao],
  );

  // ---- backups automaticos ----

  const restaurarBackupAutomatico = useCallback(
    async (copia: BackupAutomatico): Promise<void> => {
      setBackupEmUso(copia.nome);
      const liberar = (): void => setBackupEmUso(null);

      let backup: BackupJson;

      try {
        backup = await lerBackupAutomatico(copia);
      } catch (error: unknown) {
        liberar();
        console.error('Erro ao ler backup automático:', error);
        Alert.alert('Erro', mensagemDeErro(error, 'Não foi possível ler o backup'));
        return;
      }

      const total = resumirBackup(backup).reduce((soma, item) => soma + item.registros, 0);

      Alert.alert(
        'Restaurar backup',
        `Todos os dados atuais serão apagados e substituídos pelos ${total} registro(s) do ` +
          `backup de ${formatarDataHora(copia.criadoEm)}. Esta ação não pode ser desfeita. ` +
          'Deseja continuar?',
        [
          { text: 'Cancelar', style: 'cancel', onPress: liberar },
          {
            text: 'Restaurar',
            style: 'destructive',
            onPress: (): void => void sobrescreverBanco(backup).finally(liberar),
          },
        ],
      );
    },
    [sobrescreverBanco],
  );

  // ---- api ----

  const setApiConfig = useCallback((config: ApiConfig): void => {
    setApiConfigState(config);
    void saveApiConfig(config);
  }, []);

  const enviarParaApi = useCallback(async (): Promise<void> => {
    setEnviando(true);

    try {
      const resultado = await enviarBancoParaApi(apiConfig);

      setEnvioApi({
        id: resultado.id,
        recebidoEm: resultado.recebido_em,
        totalRegistros: resultado.registros,
        resumo: resultado.tabelas,
        ignorados: resultado.ignorados,
      });
    } catch (error: unknown) {
      console.error('Erro ao enviar banco para a API:', error);
      Alert.alert('Erro', mensagemDeErro(error, 'Não foi possível enviar para a API'));
    } finally {
      setEnviando(false);
    }
  }, [apiConfig]);

  const consultarIa = useCallback(async (): Promise<void> => {
    setConsultando(true);

    try {
      const resposta = await consultarIaNaApi(apiConfig, {
        pergunta,
        pensar,
        max_passos: MAX_PASSOS_PADRAO,
      });

      setConsultaIa({
        pergunta: pergunta.trim(),
        resposta,
        recebidoEm: new Date().toISOString(),
      });
    } catch (error: unknown) {
      console.error('Erro ao consultar a IA da API:', error);
      Alert.alert('Erro', mensagemDeErro(error, 'Não foi possível consultar a IA'));
    } finally {
      setConsultando(false);
    }
  }, [apiConfig, pergunta, pensar]);

  const limparConsultaIa = useCallback((): void => {
    setPergunta('');
    setConsultaIa(null);
  }, []);

  return {
    // A variavel entra no bundle na hora do build: nao muda com o app aberto.
    senhaConfigurada: senhaDoBackup() !== null,
    exportacao,
    exportando,
    gerarExportacao,
    compartilharExportacao,
    salvandoArquivo,
    salvarArquivoExportacao,
    criandoBackup,
    criarBackup,

    textoImportacao,
    setTextoImportacao: alterarTextoImportacao,
    previa: validada?.previa ?? null,
    importando,
    validando,
    validarImportacao,
    pedidoDeSenha,
    senhaImportacao,
    setSenhaImportacao,
    abrirComSenha,
    confirmarImportacao,
    limparImportacao,
    escolherArquivoImportacao,

    backupsAutomaticos,
    erroBackupsAutomaticos,
    backupEmUso,
    restaurarBackupAutomatico,

    apiConfig,
    setApiConfig,
    envioApi,
    enviando,
    enviarParaApi,

    pergunta,
    setPergunta,
    pensar,
    setPensar,
    consultaIa,
    consultando,
    consultarIa,
    limparConsultaIa,
  };
}
