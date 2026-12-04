import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { View } from 'react-native';
import { ChipSelector, PressableScale, Text } from '../../../components/ui';
import {
  fontSize,
  fontWeight,
  iconSize,
  makeStyles,
  radius,
  spacing,
  useTheme,
} from '../../../theme';
import type { AcaoLinha } from '../../../utils/conferenciaExtrato';
import { formatarData, toCurrency } from '../../../utils/format';
import type { LinhaNaTela } from '../useImportarExtrato';

type LinhaExtratoCardProps = {
  linha: LinhaNaTela;
  nomeCategoria: string | null;
  nomeEmpresa: string | null;
  onAcao: (idExtrato: string, acao: AcaoLinha) => void;
  onCategoria: (linha: LinhaNaTela) => void;
};

const ROTULO_SITUACAO = {
  novo: 'Nova',
  ja_lancado: 'Já lançada',
  ja_importado: 'Já importada',
} as const;

/** Uma linha do extrato conferida, com a escolha do que fazer com ela. */
function LinhaExtratoCard({
  linha,
  nomeCategoria,
  nomeEmpresa,
  onAcao,
  onCategoria,
}: LinhaExtratoCardProps): React.ReactNode {
  const { colors } = useTheme();
  const styles = useStyles();
  const importada = linha.situacao === 'ja_importado';
  const corSituacao =
    linha.situacao === 'novo'
      ? colors.primary
      : linha.situacao === 'ja_lancado'
        ? colors.success
        : colors.textMuted;

  const opcoes: { valor: AcaoLinha; rotulo: string }[] = [
    ...(linha.situacao === 'ja_lancado'
      ? [{ valor: 'vincular' as const, rotulo: 'É o mesmo' }]
      : []),
    { valor: 'lancar', rotulo: linha.situacao === 'ja_lancado' ? 'Lançar outro' : 'Lançar' },
    { valor: 'ignorar', rotulo: 'Ignorar' },
  ];

  return (
    <View style={[styles.card, (importada || linha.acao === 'ignorar') && styles.cardApagado]}>
      <View style={styles.topo}>
        <View style={styles.textos}>
          <Text style={styles.descricao} numberOfLines={2}>
            {linha.descricao}
          </Text>
          <Text style={styles.detalhe}>
            {formatarData(linha.data)}
            <Text style={[styles.situacao, { color: corSituacao }]}>
              {` · ${ROTULO_SITUACAO[linha.situacao]}`}
            </Text>
          </Text>
        </View>
        <Text style={[styles.valor, { color: linha.valor > 0 ? colors.success : colors.text }]}>
          {`${linha.valor > 0 ? '+' : ''}${toCurrency(linha.valor)}`}
        </Text>
      </View>

      {linha.lancamento ? (
        <Text style={styles.detalhe} numberOfLines={1}>
          {`No app: ${linha.lancamento.descricao} · ${formatarData(linha.lancamento.data)}`}
        </Text>
      ) : null}

      {importada ? null : (
        <ChipSelector
          opcoes={opcoes}
          selecionado={linha.acao}
          onSelecionar={(acao): void => onAcao(linha.idExtrato, acao)}
        />
      )}

      {!importada && linha.acao === 'lancar' ? (
        <PressableScale
          style={styles.categoria}
          onPress={(): void => onCategoria(linha)}
          accessibilityRole="button"
          accessibilityLabel={`Categoria: ${nomeCategoria ?? 'sem categoria'}. Trocar`}
        >
          <Ionicons name="pricetag-outline" size={iconSize.sm} color={colors.textMuted} />
          <Text style={styles.categoriaTexto} numberOfLines={1}>
            {[nomeCategoria ?? 'Sem categoria', nomeEmpresa].filter(Boolean).join(' · ')}
          </Text>
          <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textMuted} />
        </PressableScale>
      ) : null}
    </View>
  );
}

export default memo(LinhaExtratoCard);

const useStyles = makeStyles((colors) => ({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  cardApagado: {
    opacity: 0.6,
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  textos: {
    flex: 1,
    gap: 2,
  },
  descricao: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.medium,
    color: colors.textStrong,
  },
  detalhe: {
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
  situacao: {
    fontWeight: fontWeight.bold,
  },
  valor: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.bold,
  },
  categoria: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  categoriaTexto: {
    flex: 1,
    fontSize: fontSize.small,
    color: colors.text,
  },
}));
