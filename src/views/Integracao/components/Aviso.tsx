import { View } from 'react-native';
import { Text } from '../../../components/ui';
import { fontSize, fontWeight, makeStyles, radius, spacing } from '../../../theme';

type AvisoProps = {
  titulo: string;
  children: React.ReactNode;
};

/** Caixa de alerta dos paineis: o que a acao apaga, ou por que ela esta bloqueada. */
export default function Aviso({ titulo, children }: AvisoProps): React.ReactNode {
  const styles = useStyles();

  return (
    <View style={styles.aviso}>
      <Text style={styles.titulo}>{titulo}</Text>
      <Text style={styles.texto}>{children}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  aviso: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: spacing.xs,
  },
  titulo: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.bold,
    color: colors.danger,
  },
  texto: {
    fontSize: fontSize.small,
    color: colors.textMuted,
  },
}));
