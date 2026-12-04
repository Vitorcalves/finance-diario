import { useState } from 'react';
import { View } from 'react-native';
import dayjs from 'dayjs';
import BrazilianDateInput from '../../../components/BrazilianDateInput';
import BrazilianIntegerInput from '../../../components/BrazilianIntegerInput';
import { BottomSheet, Button, ChipSelector, Text, TextInput } from '../../../components/ui';
import type { CategoriaLancamento } from '../../../models/categoriasLancamento';
import type { ContaComSaldo } from '../../../models/contas';
import type { DadosRendimento } from '../../../models/lancamentos';
import { fontSize, fontWeight, makeStyles, useTheme } from '../../../theme';
import { toCurrency } from '../../../utils/format';

/** Reserva que vai receber o rendimento e a categoria sugerida para ele. */
export type AberturaRendimento = {
  reserva: ContaComSaldo;
  /** A do ultimo rendimento desta reserva; `null` sem sugestao. */
  categoriaSugerida: string | null;
};

type RendimentoReservaModalProps = {
  abertura: AberturaRendimento | null;
  /** Categorias de entrada, para classificar o rendimento (opcional). */
  categorias: CategoriaLancamento[];
  salvando: boolean;
  onFechar: () => void;
  /** Devolve `true` quando o rendimento foi gravado, o que fecha o painel. */
  onConfirmar: (dados: DadosRendimento) => Promise<boolean>;
};

/**
 * Rendimento do mes direto na reserva (tarefa 9), sem passar pelo caixa:
 * valor, data, categoria de entrada (opcional) e descricao.
 */
export default function RendimentoReservaModal({
  abertura,
  categorias,
  salvando,
  onFechar,
  onConfirmar,
}: RendimentoReservaModalProps): React.ReactNode {
  const { sharedStyles } = useTheme();
  const styles = useStyles();
  const reserva = abertura?.reserva ?? null;

  const [valor, setValor] = useState('');
  const [data, setData] = useState(dayjs().format('YYYY-MM-DD'));
  const [dataInputKey, setDataInputKey] = useState(0);
  const [descricao, setDescricao] = useState('');
  const [categoriaId, setCategoriaId] = useState<string | null>(null);

  // Ao abrir: campos limpos e a categoria do ultimo rendimento. Ajuste durante
  // a renderizacao (padrao "You Might Not Need an Effect").
  const [aberturaAnterior, setAberturaAnterior] = useState(abertura);
  if (abertura !== aberturaAnterior) {
    setAberturaAnterior(abertura);
    if (abertura) {
      setValor('');
      setData(dayjs().format('YYYY-MM-DD'));
      setDataInputKey((atual) => atual + 1);
      setDescricao('');
      setCategoriaId(
        categorias.some((categoria) => categoria.id === abertura.categoriaSugerida)
          ? abertura.categoriaSugerida
          : null,
      );
    }
  }

  const valorNumero = Number(valor) || 0;

  const confirmar = (): void => {
    if (!reserva) {
      return;
    }

    void (async (): Promise<void> => {
      const salvou = await onConfirmar({
        reservaId: reserva.id,
        valor: valorNumero,
        data: data.trim(),
        descricao: descricao.trim(),
        categoriaId,
      });

      if (salvou) {
        onFechar();
      }
    })();
  };

  return (
    <BottomSheet
      visivel={abertura !== null}
      onFechar={onFechar}
      titulo={`Rendimento de ${reserva?.nome ?? ''}`}
      subtitulo="Entra direto na reserva, sem passar pelo caixa."
      rodape={
        <View style={sharedStyles.actionsRow}>
          <Button label="Cancelar" variant="secondary" flex onPress={onFechar} />
          <Button label="Lançar" icon="trending-up" loading={salvando} flex onPress={confirmar} />
        </View>
      }
    >
      <View style={sharedStyles.formGroup}>
        <Text style={sharedStyles.label}>Quanto rendeu (R$) *</Text>
        <BrazilianIntegerInput
          value={valor}
          onChangeValue={setValor}
          decimalScale={2}
          placeholder="Ex.: 42,17"
          style={sharedStyles.input}
          accessibilityLabel="Valor do rendimento"
        />
      </View>

      <View style={sharedStyles.formGroup}>
        <Text style={sharedStyles.label}>Data</Text>
        <BrazilianDateInput
          key={`rendimento-${dataInputKey}`}
          defaultValue={data}
          onChangeValue={setData}
          placeholder={dayjs().format('DD/MM/YYYY')}
          style={sharedStyles.input}
        />
      </View>

      {categorias.length > 0 ? (
        <View style={sharedStyles.formGroup}>
          <Text style={sharedStyles.label}>Categoria (opcional)</Text>
          <ChipSelector
            opcoes={categorias.map((categoria) => ({
              valor: categoria.id,
              rotulo: categoria.nome,
            }))}
            selecionado={categoriaId}
            // Tocar de novo na escolhida tira a categoria.
            onSelecionar={(id): void => setCategoriaId((atual) => (atual === id ? null : id))}
            scroll
          />
        </View>
      ) : null}

      <View style={sharedStyles.formGroup}>
        <Text style={sharedStyles.label}>Descrição (opcional)</Text>
        <TextInput
          value={descricao}
          onChangeText={setDescricao}
          placeholder={`Rendimento — ${reserva?.nome ?? ''}`}
          style={sharedStyles.input}
        />
      </View>

      {valorNumero > 0 && reserva ? (
        <Text style={styles.saldoApos}>
          {`Saldo da reserva após: ${toCurrency(reserva.saldo + valorNumero)}`}
        </Text>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  saldoApos: {
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
    color: colors.textMuted,
  },
}));
