import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type dayjs from 'dayjs';
import { View } from 'react-native';
import CategoriaIcone from '../../../components/CategoriaIcone';
import { PressableScale, Text } from '../../../components/ui';
import type { RootTabParamList } from '../../../routes/types';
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
import type { SituacaoLimite } from '../../../utils/limiteCategoria';
import type { LimiteDaCategoria } from '../types';

type LimitesCategoriaProps = {
  limites: LimiteDaCategoria[];
  mes: dayjs.Dayjs;
};

/** Quanto do limite um valor ocupa, de 0 a 1 (a barra nao passa do fim). */
const fracao = (valor: number, limite: number): number =>
  limite > 0 ? Math.min(Math.max(valor / limite, 0), 1) : 0;

/**
 * Limite mensal das categorias: barra do gasto contra o limite, com a projecao
 * do mes em tom mais claro, e o aviso de quando estoura. Tocar abre os
 * lancamentos da categoria no mes.
 */
export default function LimitesCategoria({ limites, mes }: LimitesCategoriaProps): React.ReactNode {
  const { colors, sharedStyles } = useTheme();
  const styles = useStyles();
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();

  if (limites.length === 0) {
    return null;
  }

  const corDa: Record<SituacaoLimite, string> = {
    estourou: colors.danger,
    vaiEstourar: colors.warning,
    dentro: colors.success,
  };

  const abrirLancamentos = (item: LimiteDaCategoria): void => {
    navigation.navigate('Home', {
      screen: 'BuscaLancamentos',
      params: {
        categoriaId: item.categoriaId,
        inicio: mes.startOf('month').format('YYYY-MM-DD'),
        fim: mes.endOf('month').format('YYYY-MM-DD'),
      },
    });
  };

  return (
    <View style={sharedStyles.card}>
      <Text style={sharedStyles.sectionTitle}>Limites por categoria</Text>

      {limites.map((item, indice) => {
        const cor = corDa[item.situacao];
        const realizado = fracao(item.gasto, item.limite);
        const projetado = Math.max(fracao(item.projecao, item.limite) - realizado, 0);
        const resto = 1 - realizado - projetado;
        const mostraProjecao = item.projecao - item.gasto > 0.005;

        return (
          <View key={item.categoriaId}>
            {indice > 0 && <View style={styles.divisor} />}
            <PressableScale
              style={styles.linha}
              escala={0.98}
              onPress={(): void => abrirLancamentos(item)}
              accessibilityRole="button"
              accessibilityLabel={`${item.nome}: ${toCurrency(item.gasto)} de ${toCurrency(item.limite)}. ${item.aviso ?? 'Dentro do limite.'} Ver lançamentos`}
            >
              <View style={styles.cabecalho}>
                <CategoriaIcone icone={item.icone} cor={item.cor} tamanho={32} />
                <View style={styles.textos}>
                  <Text style={styles.nome} numberOfLines={1}>
                    {item.nome}
                  </Text>
                  <Text style={styles.detalhe} numberOfLines={1}>
                    {`${toCurrency(item.gasto)} de ${toCurrency(item.limite)}`}
                    {mostraProjecao ? ` · projeção ${toCurrency(item.projecao)}` : ''}
                  </Text>
                </View>
                <Text style={[styles.percentual, { color: cor }]}>
                  {`${Math.round(item.percentual)}%`}
                </Text>
              </View>

              <View style={styles.barra}>
                <View style={{ flex: realizado, backgroundColor: cor }} />
                <View style={[styles.projetado, { flex: projetado, backgroundColor: cor }]} />
                <View style={{ flex: resto }} />
              </View>

              {item.aviso && (
                <View style={styles.aviso}>
                  <Ionicons
                    name={item.situacao === 'estourou' ? 'alert-circle' : 'warning-outline'}
                    size={iconSize.sm}
                    color={cor}
                  />
                  <Text style={[styles.avisoTexto, { color: cor }]}>{item.aviso}</Text>
                </View>
              )}
            </PressableScale>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  linha: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  textos: {
    flex: 1,
    gap: 2,
  },
  nome: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.medium,
    color: colors.textStrong,
  },
  detalhe: {
    fontSize: fontSize.micro,
    color: colors.textSubtle,
  },
  percentual: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.bold,
  },
  barra: {
    flexDirection: 'row',
    height: 8,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  projetado: {
    opacity: 0.35,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  avisoTexto: {
    flex: 1,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
  },
  divisor: {
    height: 1,
    backgroundColor: colors.divider,
  },
}));
