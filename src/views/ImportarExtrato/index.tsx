import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import CategoriaIcone from '../../components/CategoriaIcone';
import {
  Button,
  ChipSelector,
  EmptyState,
  LoadingState,
  OpcoesSheet,
  type OpcaoSheet,
  ScreenHeader,
  Text,
} from '../../components/ui';
import { makeStyles, spacing, useTheme } from '../../theme';
import LinhaExtratoCard from './components/LinhaExtratoCard';
import { type LinhaNaTela, useImportarExtrato } from './useImportarExtrato';

/** Valor da opcao "Sem categoria" no painel. */
const SEM_CATEGORIA = '__sem__';

/**
 * Importar o extrato do banco (OFX ou CSV) e conferir com o que ja foi
 * lancado: cada linha vira lancamento, e ligada ao lancamento que ja existe ou
 * e ignorada (tarefa F2).
 */
export default function ImportarExtratoView(): React.ReactNode {
  const { sharedStyles } = useTheme();
  const styles = useStyles();
  const navigation = useNavigation();
  const tela = useImportarExtrato();
  /** Linha cuja categoria esta sendo trocada; continua durante a saida do painel. */
  const [emEdicao, setEmEdicao] = useState<LinhaNaTela | null>(null);
  const [painelAberto, setPainelAberto] = useState(false);

  const nomeCategoria = (id: string | null): string | null =>
    tela.categorias.find((categoria) => categoria.id === id)?.nome ?? null;

  const tipoEmEdicao = emEdicao && emEdicao.valor > 0 ? 'entrada' : 'saida';
  const opcoesCategoria: OpcaoSheet<string>[] = [
    ...tela.categorias
      .filter((categoria) => categoria.tipo === tipoEmEdicao)
      .map((categoria) => ({
        valor: categoria.id,
        rotulo: categoria.nome,
        icone: <CategoriaIcone icone={categoria.icone} cor={categoria.cor} tamanho={36} />,
      })),
    { valor: SEM_CATEGORIA, rotulo: 'Sem categoria', icone: <CategoriaIcone tamanho={36} /> },
  ];

  const { resumo } = tela;
  const aGravar = resumo.lancar + resumo.vincular + resumo.ignorar;

  const cabecalho = (
    <View style={styles.cabecalho}>
      <Text style={sharedStyles.label}>Conta do extrato</Text>
      <ChipSelector
        opcoes={tela.contas.map((conta) => ({ valor: conta.id, rotulo: conta.nome }))}
        selecionado={tela.contaId}
        onSelecionar={tela.escolherConta}
        scroll
      />

      <Button
        label={tela.extrato ? 'Escolher outro arquivo' : 'Escolher arquivo (OFX ou CSV)'}
        icon="document-text-outline"
        variant={tela.extrato ? 'secondary' : 'primary'}
        disabled={!tela.contaId}
        onPress={tela.escolherArquivo}
      />

      {tela.extrato ? (
        <View style={styles.resumo}>
          <Text style={sharedStyles.sectionHint}>
            {`${tela.nomeArquivo ?? 'Arquivo'} · ${tela.extrato.formato.toUpperCase()} · ${tela.linhas.length} linhas`}
          </Text>
          <Text style={styles.resumoTexto}>
            {`${resumo.novo} novas · ${resumo.ja_lancado} já lançadas · ${resumo.ja_importado} já importadas`}
          </Text>
          {tela.extrato.avisos.map((aviso) => (
            <Text key={aviso} style={sharedStyles.sectionHint}>
              {aviso}
            </Text>
          ))}
          {tela.extrato.formato === 'csv' ? (
            <Button
              label={tela.sinaisInvertidos ? 'Sinais invertidos' : 'Inverter sinais'}
              icon="swap-vertical-outline"
              variant="ghost"
              size="sm"
              onPress={tela.inverter}
            />
          ) : null}
          <Text style={sharedStyles.sectionHint}>
            {tela.extrato.formato === 'csv'
              ? 'Gastos aparecem com sinal de menos. Se vieram positivos (fatura de cartão), inverta.'
              : 'Mesmo valor em até 3 dias de diferença conta como já lançado.'}
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={sharedStyles.screen}>
      <ScreenHeader
        title="Importar extrato"
        subtitle="Conferir o OFX ou CSV do banco"
        onBack={(): void => navigation.goBack()}
      />

      {tela.carregando ? (
        <LoadingState />
      ) : (
        <FlatList
          data={tela.linhas}
          keyExtractor={(linha): string => linha.idExtrato}
          ListHeaderComponent={cabecalho}
          ListEmptyComponent={
            tela.conferindo ? (
              <LoadingState message="Conferindo com a conta..." />
            ) : (
              <EmptyState
                icon="document-attach-outline"
                message="Nenhum extrato aberto"
                hint="No app do banco, exporte o extrato em OFX (Money/Quicken) ou CSV e escolha o arquivo aqui."
              />
            )
          }
          renderItem={({ item }): React.ReactElement => (
            <LinhaExtratoCard
              linha={item}
              nomeCategoria={nomeCategoria(item.categoriaId)}
              nomeEmpresa={tela.nomeEmpresa(item.sugestao.empresaId)}
              onAcao={tela.mudarAcao}
              onCategoria={(linha): void => {
                setEmEdicao(linha);
                setPainelAberto(true);
              }}
            />
          )}
          contentContainerStyle={styles.lista}
        />
      )}

      {tela.extrato ? (
        <View style={sharedStyles.footer}>
          <Button
            label={
              aGravar === 0
                ? 'Nada novo para importar'
                : `Importar: ${resumo.lancar} lançar, ${resumo.vincular} ligar, ${resumo.ignorar} ignorar`
            }
            icon="checkmark"
            loading={tela.importando}
            disabled={aGravar === 0 || tela.conferindo}
            onPress={tela.importar}
          />
        </View>
      ) : null}

      <OpcoesSheet
        visivel={painelAberto}
        titulo="Categoria do lançamento"
        opcoes={opcoesCategoria}
        selecionado={emEdicao ? (emEdicao.categoriaId ?? SEM_CATEGORIA) : null}
        onSelecionar={(valor): void => {
          if (emEdicao) {
            tela.mudarCategoria(emEdicao.idExtrato, valor === SEM_CATEGORIA ? null : valor);
          }
        }}
        onFechar={(): void => setPainelAberto(false)}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles(() => ({
  cabecalho: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    marginBottom: spacing.md,
  },
  resumo: {
    gap: spacing.xs,
  },
  resumoTexto: {
    fontWeight: '600',
  },
  lista: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.sm,
  },
}));
