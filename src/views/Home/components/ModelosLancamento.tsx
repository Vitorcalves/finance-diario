import Ionicons from '@expo/vector-icons/Ionicons';
import { ScrollView, View } from 'react-native';
import { PressableScale, Text } from '../../../components/ui';
import type { ModeloLancamento } from '../../../models/modelosLancamento';
import { fontSize, iconSize, makeStyles, spacing, useTheme } from '../../../theme';
import { toCurrency } from '../../../utils/format';
import { vibrarSelecao } from '../../../utils/haptics';

type ModelosLancamentoProps = {
  modelos: ModeloLancamento[];
  /** Modelo aplicado agora, destacado ate o lancamento ser salvo. */
  selecionadoId: string | null;
  onEscolher: (modelo: ModeloLancamento) => void;
  /** Segurar o chip: o formulario confirma e remove o modelo. */
  onRemover: (modelo: ModeloLancamento) => void;
};

/**
 * Chips dos modelos de lancamento no topo do formulario (tarefa F3): um toque
 * preenche descricao, valor, conta, categoria e empresa. Segurar remove.
 */
export default function ModelosLancamento({
  modelos,
  selecionadoId,
  onEscolher,
  onRemover,
}: ModelosLancamentoProps): React.ReactNode {
  const { colors, sharedStyles } = useTheme();
  const styles = useStyles();

  if (modelos.length === 0) {
    return null;
  }

  return (
    <View style={styles.bloco}>
      <Text style={styles.titulo}>Modelos · segure para remover</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={sharedStyles.chipScrollRow}
        keyboardShouldPersistTaps="handled"
      >
        {modelos.map((modelo) => {
          const ativo = modelo.id === selecionadoId;
          const rotulo =
            modelo.valor > 0
              ? `${modelo.descricao} · ${toCurrency(modelo.valor)}`
              : modelo.descricao;

          return (
            <PressableScale
              key={modelo.id}
              escala={0.94}
              accessibilityRole="button"
              accessibilityState={{ selected: ativo }}
              accessibilityLabel={`Modelo ${rotulo}`}
              accessibilityHint="Preenche o lançamento. Segure para remover o modelo."
              style={[sharedStyles.chip, sharedStyles.chipSpaced, ativo && sharedStyles.chipActive]}
              onPress={(): void => {
                vibrarSelecao();
                onEscolher(modelo);
              }}
              onLongPress={(): void => onRemover(modelo)}
            >
              <Ionicons
                name={modelo.tipo === 'entrada' ? 'arrow-down-outline' : 'flash-outline'}
                size={iconSize.sm}
                color={
                  ativo
                    ? colors.primary
                    : modelo.tipo === 'entrada'
                      ? colors.success
                      : colors.textMuted
                }
              />
              <Text style={[sharedStyles.chipText, ativo && sharedStyles.chipTextActive]}>
                {rotulo}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  bloco: {
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  titulo: {
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
}));
