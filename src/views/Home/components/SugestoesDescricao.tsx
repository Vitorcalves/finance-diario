import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { PressableScale, Text } from '../../../components/ui';
import {
  fontSize,
  fontWeight,
  iconSize,
  makeStyles,
  radius,
  spacing,
  useTheme,
} from '../../../theme';
import { toCurrency } from '../../../utils/format';
import type { DescricaoUsada } from '../../../utils/sugestoesDescricao';

type SugestoesDescricaoProps = {
  sugestoes: DescricaoUsada[];
  /** Nome da categoria da sugestao, para mostrar o que vai ser preenchido. */
  nomeCategoria: (id: string | null) => string | null;
  nomeEmpresa: (id: string | null) => string | null;
  onEscolher: (sugestao: DescricaoUsada) => void;
};

/**
 * Descricoes ja usadas que combinam com o que esta sendo digitado (tarefa
 * F4). Cada linha mostra o valor, a categoria e a empresa da ultima vez, que
 * o formulario preenche ao tocar.
 */
export default function SugestoesDescricao({
  sugestoes,
  nomeCategoria,
  nomeEmpresa,
  onEscolher,
}: SugestoesDescricaoProps): React.ReactNode {
  const { colors } = useTheme();
  const styles = useStyles();

  if (sugestoes.length === 0) {
    return null;
  }

  return (
    <View style={styles.lista} accessibilityLabel="Descrições já usadas">
      {sugestoes.map((sugestao) => {
        const detalhes = [
          toCurrency(sugestao.valor),
          nomeCategoria(sugestao.categoriaId),
          nomeEmpresa(sugestao.empresaId),
        ].filter(Boolean);

        return (
          <PressableScale
            key={`${sugestao.tipo}-${sugestao.descricao}`}
            style={styles.linha}
            onPress={(): void => onEscolher(sugestao)}
            accessibilityRole="button"
            accessibilityLabel={`Usar ${sugestao.descricao}, ${detalhes.join(', ')}`}
          >
            <Ionicons name="time-outline" size={iconSize.sm} color={colors.textMuted} />
            <View style={styles.textos}>
              <Text style={styles.descricao} numberOfLines={1}>
                {sugestao.descricao}
              </Text>
              <Text style={styles.detalhe} numberOfLines={1}>
                {detalhes.join(' · ')}
              </Text>
            </View>
            <Ionicons name="arrow-up-outline" size={iconSize.sm} color={colors.primary} />
          </PressableScale>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  lista: {
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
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
}));
