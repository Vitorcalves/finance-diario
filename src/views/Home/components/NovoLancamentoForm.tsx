import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import dayjs from 'dayjs';
import { v4 as uuidv4 } from 'uuid';
import BrazilianDateInput from '../../../components/BrazilianDateInput';
import NomeSimplesForm from '../../../components/NomeSimplesForm';
import SeletorCategoria from '../../../components/SeletorCategoria';
import SeletorMultiplo from '../../../components/SeletorMultiplo';
import {
  BottomSheet,
  Button,
  ChipSelector,
  SegmentedControl,
  Text,
  TextInput,
  useToast,
} from '../../../components/ui';
import { type ModeloLancamento, registrarUsoModelo } from '../../../models/modelosLancamento';
import { salvarTag, ValidacaoTagError } from '../../../models/tags';
import {
  fontSize,
  fontWeight,
  iconSize,
  makeStyles,
  radius,
  spacing,
  useTheme,
} from '../../../theme';
import { faturaDaCompra } from '../../../utils/cartao';
import { opcoesDeEmpresa, sugerirCategoriaDaEmpresa } from '../../../utils/empresasPorCategoria';
import { formatarData, toCurrency } from '../../../utils/format';
import { vibrarAviso } from '../../../utils/haptics';
import { type DescricaoUsada, sugerirDescricoes } from '../../../utils/sugestoesDescricao';
import { useCatalogoLancamento } from '../useCatalogoLancamento';
import { useContaNoValor } from '../useContaNoValor';
import type { ItemLancamento, NovoLancamento, RascunhoLancamento, TipoLancamento } from '../types';
import LancamentoItemCard from './LancamentoItemCard';
import LancamentoItemForm, { type DadosItemLancamento } from './LancamentoItemForm';
import ModelosLancamento from './ModelosLancamento';
import ParcelamentoSelector from './ParcelamentoSelector';
import SugestoesDescricao from './SugestoesDescricao';
import ValorComConta from './ValorComConta';

const todayIso = (): string => dayjs().format('YYYY-MM-DD');
const ontemIso = (): string => dayjs().subtract(1, 'day').format('YYYY-MM-DD');

type AtalhoData = 'hoje' | 'ontem';

/** Mostra o erro de validacao sem fechar o painel. */
const avisar = (mensagem: string): void => {
  vibrarAviso();
  Alert.alert('Confira o lançamento', mensagem);
};

type NovoLancamentoFormProps = {
  visivel: boolean;
  onFechar: () => void;
  onAddLancamento: (lancamento: NovoLancamento) => Promise<void>;
  /**
   * Dados para abrir o formulario ja preenchido (ex.: compra da lista de compras).
   * Lido so na montagem: troque a `key` do formulario para aplicar outro.
   */
  rascunho?: RascunhoLancamento | null;
  /** Mensagem do aviso depois de salvar; o padrao descreve o valor registrado. */
  mensagemSucesso?: string;
};

/**
 * Painel de novo lancamento: valor em destaque no topo, tipo, descricao,
 * data, empresa, tags de evento, itens e parcelamento.
 *
 * Guarda apenas o cabecalho do lancamento e a lista de itens; a edicao de um
 * item fica em `LancamentoItemForm`.
 */
export default function NovoLancamentoForm({
  visivel,
  onFechar,
  onAddLancamento,
  rascunho,
  mensagemSucesso,
}: NovoLancamentoFormProps): React.ReactNode {
  const { colors, sharedStyles } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const catalogo = useCatalogoLancamento();
  const { carregar } = catalogo;

  const [tipo, setTipo] = useState<TipoLancamento>(rascunho?.tipo ?? 'saida');
  const [empresaId, setEmpresaId] = useState<string | null>(rascunho?.empresaId ?? null);
  const [categoriaId, setCategoriaId] = useState<string | null>(rascunho?.categoriaId ?? null);
  /** Depois que o usuario escolhe a categoria, a empresa nao a troca mais. */
  const [categoriaManual, setCategoriaManual] = useState(Boolean(rascunho?.categoriaId));
  const [descricao, setDescricao] = useState(rascunho?.descricao ?? '');
  /** Descricao escolhida nas sugestoes: enquanto o texto for ela, a lista fica fechada. */
  const [descricaoEscolhida, setDescricaoEscolhida] = useState<string | null>(
    rascunho?.descricao ?? null,
  );
  const [data, setData] = useState(rascunho?.data ?? todayIso());
  const [dataInputKey, setDataInputKey] = useState(0);
  /** Campo de valor com a conta rapida (+ − × ÷) da tarefa F5. */
  const contaValor = useContaNoValor(
    rascunho?.valor && rascunho.valor > 0 ? rascunho.valor.toFixed(2) : '',
  );
  const [salvando, setSalvando] = useState(false);

  const parcelasRascunho =
    rascunho?.parcelas !== undefined && rascunho.parcelas >= 2 ? rascunho.parcelas : null;
  const [parcelado, setParcelado] = useState(parcelasRascunho !== null);
  const [parcelas, setParcelas] = useState(parcelasRascunho ?? 2);
  const [primeiraParcela, setPrimeiraParcela] = useState(rascunho?.data ?? todayIso());
  const [parcelaDataKey, setParcelaDataKey] = useState(0);

  /** Conta do lancamento (origem na transferencia); `null` ate o catalogo carregar. */
  const [contaId, setContaId] = useState<string | null>(rascunho?.contaId ?? null);
  /** So transferencia: conta que recebe o valor. */
  const [contaDestinoId, setContaDestinoId] = useState<string | null>(null);
  /** Tags de evento ("Viagem julho"); nao valem para transferencia. */
  const [tagIds, setTagIds] = useState<string[]>(rascunho?.tagIds ?? []);
  /** Modelo aplicado (F3): ganha um uso quando o lancamento e salvo. */
  const [modeloId, setModeloId] = useState<string | null>(null);
  /** Chave da NFC-e quando o rascunho veio do QR Code do cupom; vai junto ao salvar. */
  const [chaveNfce, setChaveNfce] = useState<string | null>(rascunho?.chaveNfce ?? null);
  /** O que nao fechou na leitura da nota, para o usuario conferir. */
  const [avisos, setAvisos] = useState<string[]>(rascunho?.avisos ?? []);

  const [itens, setItens] = useState<ItemLancamento[]>(() =>
    (rascunho?.itens ?? []).map((item) => ({ ...item, localId: uuidv4() })),
  );
  /** O mini formulario de item so aparece quando o usuario pede. */
  const [formItemAberto, setFormItemAberto] = useState(false);
  const [itemEditIndex, setItemEditIndex] = useState<number | null>(null);
  /** Trocada a cada edicao/salvamento para remontar o mini formulario limpo. */
  const [itemFormKey, setItemFormKey] = useState(0);

  // Cadastros frescos a cada abertura: um produto criado agora ja aparece.
  useEffect(() => {
    if (visivel) {
      carregar();
    }
  }, [visivel, carregar]);

  // Padrao: a primeira conta caixa ativa recebe o lancamento sem conta escolhida.
  // Ajuste durante a renderizacao (padrao "You Might Not Need an Effect").
  const [contaPadraoAplicada, setContaPadraoAplicada] = useState(false);
  const [visivelAnterior, setVisivelAnterior] = useState(visivel);
  if (visivel !== visivelAnterior) {
    setVisivelAnterior(visivel);
    if (visivel) {
      setContaPadraoAplicada(false);
    }
  }
  if (visivel && !contaPadraoAplicada && catalogo.contas.length > 0) {
    setContaPadraoAplicada(true);
    if (contaId === null) {
      setContaId(catalogo.contas.find((conta) => conta.tipo === 'caixa')?.id ?? null);
    }
  }

  const trocarTipo = (novo: TipoLancamento): void => {
    setTipo(novo);

    // Categoria de saida nao serve para entrada (e vice-versa).
    const atual = catalogo.categorias.find((categoria) => categoria.id === categoriaId);

    if (atual && atual.tipo !== novo) {
      setCategoriaId(null);
      setCategoriaManual(false);
    }
  };

  const escolherEmpresa = (id: string): void => {
    const nova = empresaId === id ? null : id;
    setEmpresaId(nova);

    if (!nova || categoriaManual) {
      return;
    }

    // Sugere a categoria vinculada a empresa ou a usada da ultima vez nela.
    const sugerida = sugerirCategoriaDaEmpresa(
      nova,
      tipo,
      catalogo.categorias,
      catalogo.categoriaPorEmpresa,
      catalogo.categoriasDaEmpresa,
    );

    if (sugerida) {
      setCategoriaId(sugerida);
    }
  };

  /**
   * Com a categoria escolhida, a empresa vinculada so a outras categorias sai
   * da lista e volta quando o usuario busca pelo nome.
   */
  const opcoesEmpresa = useMemo(
    () => opcoesDeEmpresa(catalogo.empresas, catalogo.categoriasDaEmpresa, categoriaId),
    [catalogo.empresas, catalogo.categoriasDaEmpresa, categoriaId],
  );
  const nomeCategoria = catalogo.categorias.find((categoria) => categoria.id === categoriaId)?.nome;

  /** Autocompletar (F4): so sem itens (a descricao vem deles) e fora da transferencia. */
  const sugestoesDescricao = useMemo(
    () =>
      tipo === 'transferencia' || itens.length > 0 || descricao === descricaoEscolhida
        ? []
        : sugerirDescricoes(catalogo.descricoes, descricao, tipo),
    [tipo, itens.length, descricao, descricaoEscolhida, catalogo.descricoes],
  );

  /**
   * Usa a descricao ja lancada e preenche o que ainda esta vazio com o da
   * ultima vez: categoria (se nao foi escolhida a mao), empresa e valor. O que
   * o usuario ja preencheu fica como esta.
   */
  const escolherSugestao = (sugestao: DescricaoUsada): void => {
    setDescricao(sugestao.descricao);
    setDescricaoEscolhida(sugestao.descricao);

    const categoriaValida = catalogo.categorias.some(
      (categoria) => categoria.id === sugestao.categoriaId && categoria.tipo === tipo,
    );

    if (!categoriaManual && categoriaValida) {
      setCategoriaId(sugestao.categoriaId);
      setCategoriaManual(true);
    }

    if (
      empresaId === null &&
      catalogo.empresas.some((empresa) => empresa.id === sugestao.empresaId)
    ) {
      setEmpresaId(sugestao.empresaId);
    }

    if (contaValor.conta === null && contaValor.digitado === '' && sugestao.valor > 0) {
      contaValor.setDigitado(sugestao.valor.toFixed(2));
    }
  };

  /**
   * Aplica o modelo (F3): tipo, descricao, valor, conta, categoria e empresa.
   * Cadastro que nao existe mais (empresa excluida, conta inativada) fica de
   * fora, e o campo continua como estava.
   */
  const aplicarModelo = (modelo: ModeloLancamento): void => {
    setModeloId(modelo.id);
    setTipo(modelo.tipo);
    setDescricao(modelo.descricao);
    setDescricaoEscolhida(modelo.descricao);
    contaValor.limpar();

    if (modelo.valor > 0) {
      contaValor.setDigitado(modelo.valor.toFixed(2));
    }

    const categoriaValida = catalogo.categorias.some(
      (categoria) => categoria.id === modelo.categoria_id && categoria.tipo === modelo.tipo,
    );
    setCategoriaId(categoriaValida ? modelo.categoria_id : null);
    setCategoriaManual(categoriaValida);
    setEmpresaId(
      catalogo.empresas.some((empresa) => empresa.id === modelo.empresa_id)
        ? modelo.empresa_id
        : null,
    );

    if (catalogo.contas.some((conta) => conta.id === modelo.conta_id)) {
      setContaId(modelo.conta_id);
    }
  };

  const removerModelo = (modelo: ModeloLancamento): void => {
    vibrarAviso();
    Alert.alert(
      'Remover modelo',
      `Remover o modelo "${modelo.descricao}"? Os lançamentos feitos com ele continuam.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: (): void => {
            catalogo
              .removerModelo(modelo.id)
              .then(() => {
                if (modeloId === modelo.id) {
                  setModeloId(null);
                }

                toast.mostrar(`Modelo "${modelo.descricao}" removido`);
              })
              .catch((error: unknown) => {
                console.error('Erro ao remover modelo', error);
                Alert.alert('Erro', 'Não foi possível remover o modelo');
              });
          },
        },
      ],
    );
  };

  const alternarTag = (id: string): void =>
    setTagIds((atuais) =>
      atuais.includes(id) ? atuais.filter((atual) => atual !== id) : [...atuais, id],
    );

  /** Cria a tag sem sair do formulario e ja a marca no lancamento. */
  const criarTag = async (nome: string): Promise<boolean> => {
    try {
      const tag = await salvarTag({ nome });
      catalogo.incluirTag(tag);
      setTagIds((atuais) => [...atuais, tag.id]);
      return true;
    } catch (error: unknown) {
      if (error instanceof ValidacaoTagError) {
        avisar(error.message);
      } else {
        console.error('Erro ao criar tag', error);
        Alert.alert('Erro', 'Não foi possível criar a tag');
      }

      return false;
    }
  };

  /**
   * Cada linha arredondada ao centavo, como no cupom, e a soma feita em
   * centavos: 0,196 kg x R$ 119,8979... da R$ 23,50, e o total fecha com o
   * valor pago da nota sem sobra de ponto flutuante.
   */
  const totalItens = useMemo(
    () =>
      itens.reduce(
        (soma, item) => soma + Math.round(item.quantidade * item.precoUnitario * 100),
        0,
      ) / 100,
    [itens],
  );

  /** Sem itens, vale o campo de valor, com a conta rapida ja resolvida. */
  const valorDoCampo = contaValor.resultado.ok ? contaValor.resultado.valor : 0;
  const totalLancamento = itens.length > 0 ? totalItens : valorDoCampo;

  const contaSelecionada = catalogo.contas.find((conta) => conta.id === contaId);
  const ehTransferencia = tipo === 'transferencia';

  /** Entrada parcelada nao faz sentido aqui: o parcelamento e do que se compra. */
  const permiteParcelar = tipo === 'saida';

  /**
   * Compra no cartao: qual fatura recebe o lancamento, atualizado em tempo
   * real conforme a data muda. Parcelado, a referencia e a data da 1a parcela
   * (cada parcela cai no ciclo da propria data). A view nunca calcula data na
   * mao: quem decide o ciclo e o util de calendario.
   */
  const cicloFatura = useMemo(() => {
    if (
      contaSelecionada?.tipo !== 'cartao' ||
      contaSelecionada.dia_fechamento == null ||
      contaSelecionada.dia_vencimento == null
    ) {
      return null;
    }

    const referencia = permiteParcelar && parcelado ? primeiraParcela : data;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(referencia)) {
      return null;
    }

    return faturaDaCompra(
      referencia,
      contaSelecionada.dia_fechamento,
      contaSelecionada.dia_vencimento,
    );
  }, [contaSelecionada, data, permiteParcelar, parcelado, primeiraParcela]);

  const atalhoData: AtalhoData | null =
    data === todayIso() ? 'hoje' : data === ontemIso() ? 'ontem' : null;

  const escolherData = (atalho: AtalhoData): void => {
    setData(atalho === 'hoje' ? todayIso() : ontemIso());
    setDataInputKey((atual) => atual + 1);
  };

  const alternarParcelamento = (ativo: boolean): void => {
    setParcelado(ativo);

    if (ativo) {
      // Por padrao a 1a parcela vence no dia da compra; o usuario ajusta se quiser.
      setPrimeiraParcela(data);
      setParcelaDataKey((atual) => atual + 1);
    }
  };

  const abrirFormItem = (index: number | null): void => {
    setItemEditIndex(index);
    setItemFormKey((atual) => atual + 1);
    setFormItemAberto(true);
  };

  const fecharFormItem = (): void => {
    setItemEditIndex(null);
    setFormItemAberto(false);
  };

  const limparFormulario = (): void => {
    setTipo('saida');
    setEmpresaId(null);
    setCategoriaId(null);
    setCategoriaManual(false);
    setDescricao('');
    setDescricaoEscolhida(null);
    setData(todayIso());
    setDataInputKey((atual) => atual + 1);
    contaValor.limpar();
    setParcelado(false);
    setParcelas(2);
    setPrimeiraParcela(todayIso());
    setParcelaDataKey((atual) => atual + 1);
    setContaId(catalogo.contas.find((conta) => conta.tipo === 'caixa')?.id ?? null);
    setContaDestinoId(null);
    setTagIds([]);
    setModeloId(null);
    setChaveNfce(null);
    setAvisos([]);
    setItens([]);
    fecharFormItem();
  };

  const salvarItem = (dados: DadosItemLancamento): void => {
    setItens((prev) => {
      if (itemEditIndex === null) {
        return [...prev, { ...dados, localId: uuidv4() }];
      }

      const copia = [...prev];
      // O item que veio da nota continua sabendo de onde veio (de-para ao salvar).
      copia[itemEditIndex] = {
        ...dados,
        itemNota: dados.itemNota ?? prev[itemEditIndex].itemNota ?? null,
        localId: prev[itemEditIndex].localId,
      };
      return copia;
    });

    fecharFormItem();
  };

  const removerItem = (index: number): void => {
    setItens((prev) => prev.filter((_, posicao) => posicao !== index));

    if (itemEditIndex === index) {
      fecharFormItem();
    }
  };

  const salvarLancamento = async (): Promise<void> => {
    // Um segundo toque enquanto grava criaria o lancamento em dobro.
    if (salvando) {
      return;
    }

    if (ehTransferencia) {
      if (!contaId || !contaDestinoId) {
        avisar('Escolha a conta de origem e a conta de destino.');
        return;
      }

      if (contaId === contaDestinoId) {
        avisar('Origem e destino precisam ser contas diferentes.');
        return;
      }
    }

    const descricaoFinal =
      descricao.trim() ||
      itens[0]?.descricao ||
      (ehTransferencia ? 'Transferência entre contas' : '');
    const dataFinal = data.trim();

    if (!descricaoFinal) {
      avisar('Informe a descrição do lançamento.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataFinal)) {
      avisar('Informe uma data válida.');
      return;
    }

    if (itens.length === 0 && !contaValor.resultado.ok) {
      avisar(contaValor.resultado.erro);
      return;
    }

    if (itens.length === 0 && contaValor.conta && totalLancamento <= 0) {
      avisar(`A conta deu ${toCurrency(totalLancamento)}. O valor precisa ser maior que zero.`);
      return;
    }

    if (totalLancamento <= 0) {
      avisar('Informe o valor ou adicione ao menos um item.');
      return;
    }

    const parcelandoAgora = permiteParcelar && parcelado;

    if (parcelandoAgora && parcelas < 2) {
      avisar('Uma compra parcelada precisa de ao menos 2 parcelas.');
      return;
    }

    if (parcelandoAgora && !/^\d{4}-\d{2}-\d{2}$/.test(primeiraParcela)) {
      avisar('Informe uma data válida para a 1ª parcela.');
      return;
    }

    try {
      setSalvando(true);

      await onAddLancamento({
        tipo,
        descricao: descricaoFinal,
        data: dataFinal,
        empresaId: ehTransferencia ? null : empresaId,
        categoriaId: ehTransferencia ? null : categoriaId,
        valor: tipo === 'entrada' ? totalLancamento : -totalLancamento,
        itens: ehTransferencia ? [] : itens,
        parcelamento: parcelandoAgora ? { parcelas, primeiraParcela } : null,
        contaId,
        contaDestinoId: ehTransferencia ? contaDestinoId : null,
        tagIds: ehTransferencia ? [] : tagIds,
        chaveNfce: ehTransferencia ? null : chaveNfce,
      });

      if (modeloId) {
        registrarUsoModelo(modeloId).catch((error: unknown) =>
          console.error('Erro ao contar o uso do modelo', error),
        );
      }

      const mensagem =
        mensagemSucesso ??
        (parcelandoAgora
          ? `Compra parcelada em ${parcelas}x registrada`
          : ehTransferencia
            ? `Transferência de ${toCurrency(totalLancamento)} registrada`
            : `${tipo === 'saida' ? 'Saída' : 'Entrada'} de ${toCurrency(totalLancamento)} registrada`);

      limparFormulario();
      onFechar();
      toast.mostrar(mensagem);
    } catch (error: unknown) {
      console.error('Erro ao adicionar lancamento', error);
      Alert.alert('Erro', 'Não foi possível salvar o lançamento. Nada foi gravado.');
    } finally {
      setSalvando(false);
    }
  };

  const corTotal = tipo === 'saida' ? colors.danger : colors.success;

  return (
    <BottomSheet
      visivel={visivel}
      onFechar={onFechar}
      titulo="Novo lançamento"
      rodape={
        <View style={sharedStyles.actionsRow}>
          <Button label="Cancelar" variant="secondary" flex onPress={onFechar} />
          <Button
            label={
              permiteParcelar && parcelado
                ? `Parcelar em ${parcelas}x`
                : ehTransferencia
                  ? 'Transferir'
                  : tipo === 'saida'
                    ? 'Adicionar saída'
                    : 'Adicionar entrada'
            }
            variant={tipo === 'entrada' ? 'success' : 'primary'}
            icon="checkmark"
            loading={salvando}
            flex
            onPress={(): void => {
              void salvarLancamento();
            }}
          />
        </View>
      }
    >
      {chaveNfce ? null : (
        <ModelosLancamento
          modelos={catalogo.modelos}
          selecionadoId={modeloId}
          onEscolher={aplicarModelo}
          onRemover={removerModelo}
        />
      )}

      {chaveNfce && !ehTransferencia ? (
        <View style={[styles.nota, avisos.length > 0 && styles.notaComAviso]}>
          <View style={styles.notaTitulo}>
            <Ionicons
              name={avisos.length > 0 ? 'alert-circle-outline' : 'receipt-outline'}
              size={iconSize.sm}
              color={avisos.length > 0 ? colors.warning : colors.primary}
            />
            <Text style={styles.notaTituloTexto}>
              {avisos.length > 0 ? 'Confira a nota antes de lançar' : 'Lido do cupom fiscal'}
            </Text>
          </View>
          {avisos.length > 0 ? (
            avisos.map((aviso) => (
              <Text key={aviso} style={styles.notaAviso}>
                {`• ${aviso}`}
              </Text>
            ))
          ) : (
            <Text style={styles.notaAviso}>Confira os itens e o valor e lance.</Text>
          )}
        </View>
      ) : null}

      <SegmentedControl
        opcoes={[
          { valor: 'saida', rotulo: 'Saída', cor: colors.danger },
          { valor: 'entrada', rotulo: 'Entrada', cor: colors.success },
          { valor: 'transferencia', rotulo: 'Transferência', cor: colors.primary },
        ]}
        valor={tipo}
        onChange={trocarTipo}
      />

      <View style={styles.valorBloco}>
        {itens.length === 0 ? (
          <ValorComConta conta={contaValor} cor={corTotal} />
        ) : (
          <>
            <Text style={styles.valorRotulo}>
              {`Soma de ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}`}
            </Text>
            <Text style={[styles.valorTotal, { color: corTotal }]}>
              {toCurrency(totalLancamento)}
            </Text>
          </>
        )}
      </View>

      {!ehTransferencia ? (
        <>
          <Text style={sharedStyles.label}>Conta</Text>
          <ChipSelector
            opcoes={catalogo.contas.map((conta) => ({
              valor: conta.id,
              rotulo: conta.nome,
            }))}
            selecionado={contaId}
            onSelecionar={setContaId}
            scroll
          />
          {cicloFatura ? (
            <Text style={styles.faturaEtiqueta}>
              {permiteParcelar && parcelado
                ? `1ª parcela cai na fatura de ${formatarData(cicloFatura.dataFechamento)} `
                : `Cai na fatura de ${formatarData(cicloFatura.dataFechamento)} `}
              {`(vence ${formatarData(cicloFatura.dataVencimento)})`}
            </Text>
          ) : null}
        </>
      ) : (
        <>
          <Text style={sharedStyles.label}>De (origem)</Text>
          <ChipSelector
            opcoes={catalogo.contas.map((conta) => ({
              valor: conta.id,
              rotulo: conta.nome,
            }))}
            selecionado={contaId}
            onSelecionar={setContaId}
            scroll
          />
          <Text style={sharedStyles.label}>Para (destino)</Text>
          <ChipSelector
            opcoes={catalogo.contas
              .filter((conta) => conta.id !== contaId)
              .map((conta) => ({
                valor: conta.id,
                rotulo: conta.nome,
              }))}
            selecionado={contaDestinoId}
            onSelecionar={setContaDestinoId}
            scroll
          />
        </>
      )}

      {!ehTransferencia ? (
        <>
          <Text style={sharedStyles.label}>Categoria</Text>
          <SeletorCategoria
            categorias={catalogo.categorias}
            tipo={tipo === 'entrada' ? 'entrada' : 'saida'}
            selecionada={categoriaId}
            onSelecionar={(id): void => {
              setCategoriaId(id);
              setCategoriaManual(id !== null);
            }}
          />
        </>
      ) : null}

      <Text style={sharedStyles.label}>Descrição</Text>
      <TextInput
        value={descricao}
        onChangeText={setDescricao}
        placeholder={itens[0]?.descricao ?? 'Ex.: Mercado'}
        style={[sharedStyles.input, sharedStyles.inputSpaced]}
      />
      <SugestoesDescricao
        sugestoes={sugestoesDescricao}
        nomeCategoria={(id): string | null =>
          catalogo.categorias.find((categoria) => categoria.id === id)?.nome ?? null
        }
        nomeEmpresa={(id): string | null =>
          catalogo.empresas.find((empresa) => empresa.id === id)?.nome ?? null
        }
        onEscolher={escolherSugestao}
      />

      <Text style={sharedStyles.label}>Data</Text>
      <View style={styles.dataLinha}>
        <ChipSelector
          opcoes={[
            { valor: 'hoje' as const, rotulo: 'Hoje' },
            { valor: 'ontem' as const, rotulo: 'Ontem' },
          ]}
          selecionado={atalhoData}
          onSelecionar={escolherData}
        />
        <BrazilianDateInput
          key={`data-${dataInputKey}`}
          defaultValue={data}
          onChangeValue={setData}
          placeholder={dayjs().format('DD/MM/YYYY')}
          style={[sharedStyles.input, styles.dataInput]}
        />
      </View>

      {!ehTransferencia ? (
        <>
          <SeletorMultiplo
            label="Empresa"
            opcoes={opcoesEmpresa}
            selecionados={empresaId ? [empresaId] : []}
            onToggle={escolherEmpresa}
            placeholderBusca="Buscar empresa"
            textoTrigger="Selecionar empresa"
            textoVazio="Nenhuma empresa cadastrada"
            textoNenhumEncontrado="Nenhuma empresa encontrada"
            textoOcultas={
              nomeCategoria
                ? `Mostrando as empresas de ${nomeCategoria}. Digite para buscar em todas.`
                : undefined
            }
          />

          <SeletorMultiplo
            label="Tags"
            multiplo
            opcoes={catalogo.tags.map((tag) => ({ id: tag.id, nome: tag.nome }))}
            selecionados={tagIds}
            onToggle={alternarTag}
            placeholderBusca="Buscar tag"
            textoTrigger="Marcar evento (Viagem, Reforma...)"
            textoVazio="Nenhuma tag criada ainda"
            textoNenhumEncontrado="Nenhuma tag encontrada"
            add
            textoAdicionar="Nova tag"
            formAdicionar={(fechar): React.ReactNode => (
              <NomeSimplesForm
                placeholder="Ex.: Viagem julho"
                onSalvar={criarTag}
                onCancelar={fechar}
              />
            )}
          />

          <View style={styles.itensCabecalho}>
            <Text style={sharedStyles.label}>Itens</Text>
          </View>

          {itens.length === 0 && !formItemAberto && (
            <Text style={styles.itensDica}>
              Opcional: detalhe os produtos comprados para acompanhar o histórico de preços.
            </Text>
          )}

          {itens.map((item, index) => (
            <LancamentoItemCard
              key={item.localId}
              item={item}
              variante={catalogo.variantes.find((variante) => variante.id === item.varianteId)}
              onEditar={(): void => abrirFormItem(index)}
              onRemover={(): void => removerItem(index)}
            />
          ))}
          {!formItemAberto && (
            <Button
              label="Adicionar item"
              icon="add"
              variant="ghost"
              size="sm"
              onPress={(): void => abrirFormItem(null)}
            />
          )}

          {formItemAberto && (
            <LancamentoItemForm
              key={`item-${itemFormKey}`}
              produtos={catalogo.produtos}
              variantes={catalogo.variantes}
              marcas={catalogo.marcas}
              itemInicial={itemEditIndex !== null ? itens[itemEditIndex] : null}
              onSalvar={salvarItem}
              onCancelar={fecharFormItem}
            />
          )}
        </>
      ) : null}

      {permiteParcelar && (
        <ParcelamentoSelector
          ativo={parcelado}
          onAlternar={alternarParcelamento}
          parcelas={parcelas}
          onChangeParcelas={setParcelas}
          primeiraParcela={primeiraParcela}
          onChangePrimeiraParcela={setPrimeiraParcela}
          dataInputKey={parcelaDataKey}
          total={totalLancamento}
        />
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  valorBloco: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.xs,
  },
  valorRotulo: {
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
    color: colors.textMuted,
  },
  valorTotal: {
    fontSize: 40,
    fontWeight: fontWeight.heavy,
    letterSpacing: -1,
  },
  dataLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  dataInput: {
    flex: 1,
  },
  faturaEtiqueta: {
    fontSize: fontSize.caption,
    color: colors.primary,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  itensCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itensDica: {
    fontSize: fontSize.caption,
    color: colors.textSubtle,
    marginBottom: spacing.md,
  },
  nota: {
    gap: spacing.xs,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  notaComAviso: {
    backgroundColor: colors.warningSoft,
  },
  notaTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  notaTituloTexto: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.bold,
    color: colors.textStrong,
  },
  notaAviso: {
    fontSize: fontSize.caption,
    color: colors.text,
  },
}));
