import { View } from 'react-native';
import BrazilianIntegerInput from '../../../components/BrazilianIntegerInput';
import { PressableScale, Text } from '../../../components/ui';
import { fontSize, fontWeight, makeStyles, radius, spacing, useTheme } from '../../../theme';
import {
  OPERADORES,
  type OperadorConta,
  ROTULO_OPERADOR,
  SIMBOLO_OPERADOR,
} from '../../../utils/contaNoValor';
import { toCurrency } from '../../../utils/format';
import type { ContaNoValor } from '../useContaNoValor';

type ValorComContaProps = {
  conta: ContaNoValor;
  /** Cor do valor: vermelho na saida, verde na entrada. */
  cor: string;
};

type BotaoContaProps = {
  simbolo: string;
  rotulo: string;
  onPress: () => void;
  desabilitado?: boolean;
  ativo?: boolean;
};

function BotaoConta({
  simbolo,
  rotulo,
  onPress,
  desabilitado = false,
  ativo = false,
}: BotaoContaProps): React.ReactNode {
  const styles = useStyles();

  return (
    <PressableScale
      style={[styles.botao, ativo && styles.botaoAtivo, desabilitado && styles.botaoDesabilitado]}
      onPress={onPress}
      disabled={desabilitado}
      escala={0.9}
      vibrar
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: desabilitado, selected: ativo }}
    >
      <Text style={[styles.botaoTexto, ativo && styles.botaoTextoAtivo]}>{simbolo}</Text>
    </PressableScale>
  );
}

/**
 * Campo de valor do lancamento com conta rapida (tarefa F5): somar parcelas
 * de uma conta ("35,00 + 12,50"), subtrair um desconto, multiplicar pela
 * quantidade ou dividir entre pessoas, sem sair para a calculadora.
 *
 * O `BrazilianIntegerInput` continua igual; a conta vive em `useContaNoValor`.
 */
export default function ValorComConta({ conta, cor }: ValorComContaProps): React.ReactNode {
  const { colors } = useTheme();
  const styles = useStyles();

  const { resultado } = conta;
  const temConta = conta.conta !== null;
  const podeOperar = temConta || conta.digitado !== '';
  const podeIgualar = temConta && resultado.ok && resultado.valor > 0;
  const operadorPendente: OperadorConta | null = conta.conta?.operadorPendente ?? null;

  return (
    <>
      <Text style={styles.rotulo} numberOfLines={2}>
        {temConta ? conta.descricao : 'Valor'}
      </Text>
      <BrazilianIntegerInput
        value={conta.digitado}
        onChangeValue={conta.setDigitado}
        decimalScale={conta.digitandoFator ? 0 : 2}
        placeholder={conta.digitandoFator ? '0' : '0,00'}
        style={[styles.input, { color: cor }]}
        accessibilityLabel={
          operadorPendente ? ROTULO_OPERADOR[operadorPendente] : 'Valor do lançamento'
        }
      />

      {temConta ? (
        <Text
          style={[styles.resultado, { color: resultado.ok ? colors.textMuted : colors.danger }]}
          accessibilityLiveRegion="polite"
        >
          {resultado.ok ? `= ${toCurrency(resultado.valor)}` : resultado.erro}
        </Text>
      ) : null}

      <View style={styles.linhaBotoes}>
        {OPERADORES.map((operador) => (
          <BotaoConta
            key={operador}
            simbolo={SIMBOLO_OPERADOR[operador]}
            rotulo={ROTULO_OPERADOR[operador]}
            onPress={(): void => conta.operar(operador)}
            desabilitado={!podeOperar}
            ativo={operadorPendente === operador && conta.digitado === ''}
          />
        ))}
        {temConta ? (
          <>
            <BotaoConta
              simbolo="="
              rotulo="Usar o resultado"
              onPress={conta.igualar}
              desabilitado={!podeIgualar}
            />
            <BotaoConta simbolo="C" rotulo="Limpar a conta" onPress={conta.limpar} />
          </>
        ) : null}
      </View>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  rotulo: {
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
    color: colors.textMuted,
    textAlign: 'center',
  },
  input: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontSize: 40,
    fontWeight: fontWeight.heavy,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 0,
  },
  resultado: {
    fontSize: fontSize.subtitle,
    fontWeight: fontWeight.bold,
  },
  linhaBotoes: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  botao: {
    minWidth: 44,
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoAtivo: {
    backgroundColor: colors.primarySoft,
  },
  botaoDesabilitado: {
    opacity: 0.4,
  },
  botaoTexto: {
    fontSize: fontSize.section,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  botaoTextoAtivo: {
    color: colors.primary,
  },
}));
