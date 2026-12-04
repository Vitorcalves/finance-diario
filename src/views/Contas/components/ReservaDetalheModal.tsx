import Ionicons from '@expo/vector-icons/Ionicons';
import { ScrollView, View } from 'react-native';
import { BottomSheet, BarraProgresso, Text } from '../../../components/ui';
import type { ContaComSaldo } from '../../../models/contas';
import type { Transacoes } from '../../../models/transacoesModel';
import { fontSize, fontWeight, makeStyles, spacing, useTheme } from '../../../theme';
import {
  corDaConta,
  movimentoNaReserva,
  progressoDaMeta,
  type TipoMovimentoReserva,
} from '../../../utils/contas';
import { formatarData, toCurrency } from '../../../utils/format';

export type DetalheReserva = {
  reserva: ContaComSaldo;
  /** Movimentos em qualquer das pontas, mais recentes primeiro. */
  movimentos: Transacoes[];
  /** Total aportado no mes corrente (entradas como destino). */
  aportadoNoMes: number;
  /** Total que rendeu no mes corrente (entradas lancadas direto na reserva). */
  rendidoNoMes: number;
  mesAtual: string;
};

type ReservaDetalheModalProps = {
  detalhe: DetalheReserva | null;
  onFechar: () => void;
};

const ICONE_MOVIMENTO: Record<TipoMovimentoReserva, React.ComponentProps<typeof Ionicons>['name']> =
  {
    aporte: 'arrow-down-circle',
    resgate: 'arrow-up-circle',
    rendimento: 'trending-up',
    retirada: 'arrow-up-circle',
  };

/**
 * Detalhe da reserva: saldo, meta com progresso, o aportado e o rendido no
 * mes e o extrato: aportes, resgates e rendimentos.
 */
export default function ReservaDetalheModal({
  detalhe,
  onFechar,
}: ReservaDetalheModalProps): React.ReactNode {
  const { colors, corCategoria, sharedStyles } = useTheme();
  const styles = useStyles();
  const reserva = detalhe?.reserva ?? null;
  const progresso = reserva ? progressoDaMeta(reserva) : null;

  return (
    <BottomSheet
      visivel={detalhe !== null}
      onFechar={onFechar}
      titulo={reserva?.nome ?? ''}
      subtitulo="Reserva de investimento"
    >
      {reserva ? (
        <ScrollView style={styles.extrato}>
          <View style={styles.resumo}>
            <Text style={styles.saldoLabel}>Saldo atual</Text>
            <Text style={[styles.saldoValor, reserva.saldo < 0 && { color: colors.danger }]}>
              {toCurrency(reserva.saldo)}
            </Text>

            {progresso && reserva.meta_valor ? (
              <>
                <Text style={styles.metaLinha}>
                  {`Meta: ${toCurrency(reserva.meta_valor)} · ${progresso.percentual}%`}
                </Text>
                <BarraProgresso
                  total={1}
                  corTrilho={colors.border}
                  segmentos={[{ valor: progresso.fracao, cor: corDaConta(reserva, corCategoria) }]}
                />
                <Text style={styles.metaLinha}>
                  {progresso.falta > 0 ? `Faltam ${toCurrency(progresso.falta)}` : 'Meta atingida'}
                </Text>
              </>
            ) : (
              <Text style={styles.metaLinha}>Sem meta definida</Text>
            )}

            <Text style={styles.aportado}>
              {`Aportado neste mês: ${toCurrency(detalhe?.aportadoNoMes ?? 0)}`}
            </Text>
            {detalhe && detalhe.rendidoNoMes > 0 ? (
              <Text style={styles.aportado}>
                {`Rendeu neste mês: ${toCurrency(detalhe.rendidoNoMes)}`}
              </Text>
            ) : null}
          </View>

          <Text style={sharedStyles.label}>Aportes, resgates e rendimentos</Text>

          {(detalhe?.movimentos ?? []).length === 0 ? (
            <Text style={styles.vazio}>
              Nada lançado ainda. Use Aportar, Resgatar ou Rendimento no card da reserva.
            </Text>
          ) : (
            (detalhe?.movimentos ?? []).map((movimento) => {
              const { tipo, efeito, rotulo } = movimentoNaReserva(movimento, reserva.id);
              const entrada = efeito >= 0;

              return (
                <View key={movimento.id} style={styles.movimento}>
                  <Ionicons
                    name={ICONE_MOVIMENTO[tipo]}
                    size={20}
                    color={entrada ? colors.success : colors.danger}
                  />
                  <View style={styles.movimentoInfo}>
                    <Text style={styles.movimentoDescricao} numberOfLines={1}>
                      {rotulo}
                    </Text>
                    <Text style={styles.movimentoData}>{formatarData(movimento.data)}</Text>
                  </View>
                  <Text
                    style={[
                      styles.movimentoValor,
                      { color: entrada ? colors.success : colors.danger },
                    ]}
                  >
                    {`${entrada ? '+' : '−'}${toCurrency(Math.abs(efeito))}`}
                  </Text>
                </View>
              );
            })
          )}
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  resumo: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  saldoLabel: {
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
    color: colors.textMuted,
  },
  saldoValor: {
    fontSize: fontSize.display,
    fontWeight: fontWeight.heavy,
    color: colors.textStrong,
  },
  metaLinha: {
    fontSize: fontSize.small,
    color: colors.textMuted,
  },
  aportado: {
    fontSize: fontSize.small,
    fontWeight: fontWeight.medium,
    color: colors.primary,
  },
  extrato: {
    maxHeight: 380,
  },
  vazio: {
    fontSize: fontSize.small,
    color: colors.textSubtle,
  },
  movimento: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  movimentoInfo: {
    flex: 1,
  },
  movimentoDescricao: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.medium,
    color: colors.text,
  },
  movimentoData: {
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
  movimentoValor: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.bold,
  },
}));
