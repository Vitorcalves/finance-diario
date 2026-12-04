import Ionicons from '@expo/vector-icons/Ionicons';
import { Share, View } from 'react-native';
import { BottomSheet, Button, Text } from '../../../components/ui';
import { type ItemTransacao, totalItemTransacao } from '../../../models/itensTransacao';
import type { Transacoes } from '../../../models/transacoesModel';
import {
  fontSize,
  fontWeight,
  iconSize,
  makeStyles,
  radius,
  spacing,
  useTheme,
} from '../../../theme';
import { detalharChaveNfce } from '../../../utils/detalhesNotaFiscal';
import { formatarData, formatarQuantidade, toCurrency } from '../../../utils/format';

type NotaFiscalSheetProps = {
  visivel: boolean;
  /** Lancamento lido do QR Code; continua preenchido enquanto o painel fecha. */
  transacao: Transacoes | null;
  itens: ItemTransacao[];
  empresa: string;
  onFechar: () => void;
};

/** Uma linha "rotulo: valor" do quadro da nota. */
function Linha({ rotulo, valor }: { rotulo: string; valor: string }): React.ReactNode {
  const styles = useStyles();

  return (
    <View style={styles.linha}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <Text style={styles.valorLinha} numberOfLines={2}>
        {valor}
      </Text>
    </View>
  );
}

/**
 * Detalhes da nota fiscal de um lancamento lido pelo QR Code: total, data,
 * emitente, numero e serie, os itens e a chave de acesso (que da para
 * compartilhar e consultar no portal da SEFAZ).
 */
export default function NotaFiscalSheet({
  visivel,
  transacao,
  itens,
  empresa,
  onFechar,
}: NotaFiscalSheetProps): React.ReactNode {
  const { colors, sharedStyles } = useTheme();
  const styles = useStyles();
  const chave = transacao?.chave_nfce ?? null;
  const detalhes = detalharChaveNfce(chave);
  const somaItens = itens.reduce((soma, item) => soma + totalItemTransacao(item), 0);

  const compartilharChave = (): void => {
    if (chave) {
      void Share.share({ message: chave });
    }
  };

  return (
    <BottomSheet
      visivel={visivel}
      onFechar={onFechar}
      titulo={detalhes ? `Nota fiscal (${detalhes.modelo})` : 'Nota fiscal'}
      subtitulo={empresa || transacao?.descricao}
      rodape={
        <View style={sharedStyles.actionsRow}>
          <Button label="Fechar" variant="secondary" flex onPress={onFechar} />
          <Button
            label="Compartilhar chave"
            icon="share-outline"
            flex
            disabled={!chave}
            onPress={compartilharChave}
          />
        </View>
      }
    >
      {transacao && (
        <View style={styles.conteudo}>
          <View style={styles.total}>
            <Text style={styles.totalValor}>{toCurrency(Math.abs(transacao.valor))}</Text>
            <Text style={styles.totalData}>{`Compra de ${formatarData(transacao.data)}`}</Text>
          </View>

          <View style={styles.quadro}>
            {empresa ? <Linha rotulo="Emitente" valor={empresa} /> : null}
            {detalhes ? (
              <>
                <Linha rotulo="CNPJ" valor={detalhes.cnpj} />
                <Linha rotulo="Número" valor={`${detalhes.numero} · série ${detalhes.serie}`} />
                <Linha
                  rotulo="Emissão"
                  valor={`${detalhes.mesEmissao} · ${detalhes.uf}${
                    detalhes.contingencia ? ' · contingência' : ''
                  }`}
                />
              </>
            ) : null}
          </View>

          <Text style={sharedStyles.label}>
            {itens.length > 0
              ? `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}`
              : 'Itens'}
          </Text>
          {itens.length > 0 ? (
            <View style={styles.quadro}>
              {itens.map((item) => (
                <View key={item.id} style={styles.item}>
                  <Text style={styles.itemDescricao} numberOfLines={2}>
                    {`${formatarQuantidade(item.quantidade)}× ${item.descricao}`}
                  </Text>
                  <Text style={styles.itemValor}>{toCurrency(totalItemTransacao(item))}</Text>
                </View>
              ))}
              {Math.abs(somaItens - Math.abs(transacao.valor)) > 0.005 && (
                <Text style={styles.observacao}>
                  {`Soma dos itens: ${toCurrency(somaItens)} (o total tem desconto ou acréscimo).`}
                </Text>
              )}
            </View>
          ) : (
            <Text style={styles.observacao}>Lançada sem os itens da nota.</Text>
          )}

          <Text style={sharedStyles.label}>Chave de acesso</Text>
          <View style={[styles.quadro, styles.chave]}>
            <Ionicons name="qr-code-outline" size={iconSize.md} color={colors.textMuted} />
            <Text style={styles.chaveTexto} selectable>
              {detalhes?.chaveFormatada ?? chave ?? '—'}
            </Text>
          </View>
          <Text style={styles.observacao}>
            Com a chave dá para consultar a nota no portal da SEFAZ do estado.
          </Text>
        </View>
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  conteudo: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  total: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.sm,
  },
  totalValor: {
    fontSize: fontSize.title,
    fontWeight: fontWeight.bold,
    color: colors.textStrong,
  },
  totalData: {
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
  quadro: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
    marginBottom: spacing.sm,
  },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rotulo: {
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
  valorLinha: {
    flex: 1,
    textAlign: 'right',
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
    color: colors.textStrong,
  },
  item: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  itemDescricao: {
    flex: 1,
    fontSize: fontSize.caption,
    color: colors.text,
  },
  itemValor: {
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
    color: colors.textStrong,
  },
  chave: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chaveTexto: {
    flex: 1,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.medium,
    color: colors.textStrong,
    letterSpacing: 0.5,
  },
  observacao: {
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
}));
