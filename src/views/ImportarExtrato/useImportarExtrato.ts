import { useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useToast } from '../../components/ui';
import {
  type CategoriaLancamento,
  listCategoriasLancamento,
  ultimaCategoriaPorEmpresa,
} from '../../models/categoriasLancamento';
import { type Conta, listContasPorTipo } from '../../models/contas';
import { type Empresa, listCategoriasPorEmpresa, listEmpresas } from '../../models/empresas';
import {
  type DecisaoLinha,
  importarExtrato,
  listIdsImportados,
  listLancamentosDaConta,
} from '../../models/extrato';
import { getLocalPadrao } from '../../models/settingsModel';
import { listLancamentosRecentes } from '../../models/transacoesModel';
import {
  type AcaoLinha,
  type CatalogoSugestao,
  conferirExtrato,
  type LinhaConferida,
  periodoDoExtrato,
  resumirConferencia,
  type ResumoConferencia,
} from '../../utils/conferenciaExtrato';
import { sugerirCategoriaDaEmpresa } from '../../utils/empresasPorCategoria';
import { type ExtratoLido, inverterSinais, lerExtrato } from '../../utils/extratoBancario';
import { agruparDescricoes } from '../../utils/sugestoesDescricao';
import { escolherArquivoExtrato } from './arquivoExtrato';

/** O que o usuario mudou numa linha; o resto vem da conferencia. */
type Ajuste = {
  acao?: AcaoLinha;
  categoriaId?: string | null;
};

/** Linha como a tela mostra: a conferencia com os ajustes do usuario. */
export type LinhaNaTela = LinhaConferida & {
  categoriaId: string | null;
};

export type UseImportarExtrato = {
  carregando: boolean;
  /** Caixas, reservas e cartoes ativos: a conta do extrato. */
  contas: Conta[];
  contaId: string | null;
  escolherConta: (id: string) => void;
  categorias: CategoriaLancamento[];
  nomeEmpresa: (id: string | null) => string | null;
  nomeArquivo: string | null;
  extrato: ExtratoLido | null;
  /** CSV de fatura costuma trazer o gasto positivo: o usuario inverte. */
  sinaisInvertidos: boolean;
  inverter: () => void;
  linhas: LinhaNaTela[];
  resumo: ResumoConferencia;
  conferindo: boolean;
  importando: boolean;
  escolherArquivo: () => void;
  mudarAcao: (idExtrato: string, acao: AcaoLinha) => void;
  mudarCategoria: (idExtrato: string, categoriaId: string | null) => void;
  importar: () => void;
};

/** Importacao do extrato do banco: arquivo, conferencia e gravacao (tarefa F2). */
export function useImportarExtrato(): UseImportarExtrato {
  const toast = useToast();
  const [carregando, setCarregando] = useState(true);
  const [contas, setContas] = useState<Conta[]>([]);
  const [contaId, setContaId] = useState<string | null>(null);
  const [categorias, setCategorias] = useState<CategoriaLancamento[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [catalogo, setCatalogo] = useState<CatalogoSugestao | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [extrato, setExtrato] = useState<ExtratoLido | null>(null);
  const [sinaisInvertidos, setSinaisInvertidos] = useState(false);
  const [conferidas, setConferidas] = useState<LinhaConferida[]>([]);
  const [ajustes, setAjustes] = useState<Map<string, Ajuste>>(new Map());
  const [conferindo, setConferindo] = useState(false);
  const [importando, setImportando] = useState(false);

  const carregarCadastros = useCallback(async (): Promise<void> => {
    try {
      const [
        caixas,
        reservas,
        cartoes,
        categoriasDoBanco,
        empresasDoBanco,
        recentes,
        ultimaPorEmpresa,
        categoriasPorEmpresa,
      ] = await Promise.all([
        listContasPorTipo('caixa'),
        listContasPorTipo('reserva'),
        listContasPorTipo('cartao'),
        listCategoriasLancamento(),
        listEmpresas(),
        listLancamentosRecentes(),
        ultimaCategoriaPorEmpresa(),
        listCategoriasPorEmpresa(),
      ]);

      const todas = [...caixas, ...cartoes, ...reservas];
      setContas(todas);
      setContaId((atual) =>
        atual && todas.some((conta) => conta.id === atual) ? atual : (todas[0]?.id ?? null),
      );
      setCategorias(categoriasDoBanco);
      setEmpresas(empresasDoBanco);
      setCatalogo({
        descricoes: agruparDescricoes(recentes),
        empresas: empresasDoBanco,
        categoriaDaEmpresa: (empresaId, tipo) =>
          sugerirCategoriaDaEmpresa(
            empresaId,
            tipo,
            categoriasDoBanco,
            ultimaPorEmpresa,
            categoriasPorEmpresa,
          ),
      });
    } catch (error: unknown) {
      console.error('Erro ao carregar a importacao do extrato', error);
      Alert.alert('Erro', 'Não foi possível carregar as contas');
    } finally {
      setCarregando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void carregarCadastros();
    }, [carregarCadastros]),
  );

  const conta = contas.find((atual) => atual.id === contaId) ?? null;

  /** Confere o extrato com a conta escolhida; roda de novo ao trocar a conta ou o sinal. */
  const conferir = useCallback(
    async (lido: ExtratoLido, idConta: string, invertido: boolean): Promise<void> => {
      if (!catalogo) {
        return;
      }

      const linhas = invertido ? inverterSinais(lido.linhas) : lido.linhas;
      const periodo = periodoDoExtrato(linhas);

      try {
        setConferindo(true);
        const [lancamentos, idsImportados] = await Promise.all([
          periodo
            ? listLancamentosDaConta(idConta, periodo.inicio, periodo.fim)
            : Promise.resolve([]),
          listIdsImportados(idConta),
        ]);
        const ehCartao =
          contas.find((atual) => atual.id === idConta)?.tipo === 'cartao' || lido.ehCartao === true;

        setConferidas(conferirExtrato(linhas, lancamentos, catalogo, { idsImportados, ehCartao }));
        setAjustes(new Map());
      } catch (error: unknown) {
        console.error('Erro ao conferir o extrato', error);
        Alert.alert('Erro', 'Não foi possível conferir o extrato com a conta');
      } finally {
        setConferindo(false);
      }
    },
    [catalogo, contas],
  );

  const escolherArquivo = (): void => {
    void (async (): Promise<void> => {
      try {
        const arquivo = await escolherArquivoExtrato();

        if (!arquivo) {
          return;
        }

        const resultado = lerExtrato(arquivo.texto);

        if (!resultado.ok) {
          Alert.alert('Extrato não reconhecido', resultado.erro);
          return;
        }

        if (resultado.extrato.linhas.length === 0) {
          Alert.alert('Extrato vazio', 'O arquivo não tem nenhum lançamento para importar.');
          return;
        }

        // O OFX diz se e cartao: escolhe o primeiro cartao se a conta atual for caixa.
        let idConta = contaId;
        if (resultado.extrato.ehCartao && conta?.tipo !== 'cartao') {
          idConta = contas.find((atual) => atual.tipo === 'cartao')?.id ?? contaId;
          setContaId(idConta);
        }

        setNomeArquivo(arquivo.nome);
        setExtrato(resultado.extrato);
        setSinaisInvertidos(false);

        if (idConta) {
          await conferir(resultado.extrato, idConta, false);
        }
      } catch (error: unknown) {
        console.error('Erro ao ler o extrato', error);
        Alert.alert('Erro', 'Não foi possível ler o arquivo');
      }
    })();
  };

  const escolherConta = (id: string): void => {
    setContaId(id);

    if (extrato) {
      void conferir(extrato, id, sinaisInvertidos);
    }
  };

  const inverter = (): void => {
    const novo = !sinaisInvertidos;
    setSinaisInvertidos(novo);

    if (extrato && contaId) {
      void conferir(extrato, contaId, novo);
    }
  };

  const linhas = useMemo(
    (): LinhaNaTela[] =>
      conferidas.map((linha) => {
        const ajuste = ajustes.get(linha.idExtrato);
        return {
          ...linha,
          acao: ajuste?.acao ?? linha.acao,
          categoriaId:
            ajuste?.categoriaId !== undefined ? ajuste.categoriaId : linha.sugestao.categoriaId,
        };
      }),
    [conferidas, ajustes],
  );

  const resumo = useMemo(() => resumirConferencia(linhas), [linhas]);

  const ajustar = (idExtrato: string, ajuste: Ajuste): void =>
    setAjustes((atuais) => {
      const novos = new Map(atuais);
      novos.set(idExtrato, { ...atuais.get(idExtrato), ...ajuste });
      return novos;
    });

  const nomeEmpresa = useCallback(
    (id: string | null): string | null =>
      empresas.find((empresa) => empresa.id === id)?.nome ?? null,
    [empresas],
  );

  const importar = (): void => {
    if (!contaId || !extrato || importando) {
      return;
    }

    const decisoes: DecisaoLinha[] = linhas
      .filter((linha) => linha.situacao !== 'ja_importado')
      .map((linha) => ({
        idExtrato: linha.idExtrato,
        data: linha.data,
        valor: linha.valor,
        descricao: linha.descricao,
        acao: linha.acao,
        transacaoId: linha.lancamento?.id ?? null,
        categoriaId: linha.categoriaId,
        empresaId: linha.sugestao.empresaId,
      }));

    if (decisoes.length === 0) {
      return;
    }

    void (async (): Promise<void> => {
      try {
        setImportando(true);
        const resultado = await importarExtrato(contaId, decisoes, await getLocalPadrao());
        const partes = [
          resultado.lancados > 0 ? `${resultado.lancados} lançados` : null,
          resultado.vinculados > 0 ? `${resultado.vinculados} ligados` : null,
          resultado.ignorados > 0 ? `${resultado.ignorados} ignorados` : null,
        ].filter(Boolean);
        toast.mostrar(`Extrato importado: ${partes.join(', ') || 'nada novo'}`);
        await carregarCadastros();
        await conferir(extrato, contaId, sinaisInvertidos);
      } catch (error: unknown) {
        console.error('Erro ao importar o extrato', error);
        Alert.alert('Erro', 'Não foi possível importar o extrato. Nada foi gravado.');
      } finally {
        setImportando(false);
      }
    })();
  };

  return {
    carregando,
    contas,
    contaId,
    escolherConta,
    categorias,
    nomeEmpresa,
    nomeArquivo,
    extrato,
    sinaisInvertidos,
    inverter,
    linhas,
    resumo,
    conferindo,
    importando,
    escolherArquivo,
    mudarAcao: (idExtrato, acao): void => ajustar(idExtrato, { acao }),
    mudarCategoria: (idExtrato, categoriaId): void => ajustar(idExtrato, { categoriaId }),
    importar,
  };
}
