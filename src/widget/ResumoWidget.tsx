import {
  FlexWidget,
  type FlexWidgetStyle,
  type HexColor,
  TextWidget,
  type TextWidgetStyle,
} from 'react-native-android-widget';
import type { ResumoWidget as Resumo } from '../models/resumoWidget';
import { paletas } from '../theme/colors';
import { urlDoAtalho } from '../utils/atalhosApp';
import { toCurrency } from '../utils/format';

/** Nome do widget no `app.json` (plugin `react-native-android-widget`). */
export const NOME_WIDGET_RESUMO = 'ResumoMes';

type ResumoWidgetProps = {
  /** `null` quando o banco nao pode ser lido (o app ainda nao foi aberto). */
  resumo: Resumo | null;
};

/**
 * Widget da tela inicial do Android (tarefa F6): saldo atual e gasto do mes,
 * com o "+" que abre o formulario de lancamento. Tocar no resto abre o app.
 * So usa os componentes do `react-native-android-widget`, nao os do React Native.
 */
export function ResumoWidget({ resumo }: ResumoWidgetProps): React.JSX.Element {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Abrir o Finance Diário"
      style={estilos.fundo}
    >
      <FlexWidget style={estilos.textos}>
        <TextWidget text="Saldo atual" style={estilos.rotulo} />
        <TextWidget
          text={resumo ? toCurrency(resumo.saldo) : 'Abra o app'}
          maxLines={1}
          truncate="END"
          style={estilos.saldo}
        />
        <TextWidget
          text={resumo ? `Gasto no mês: ${toCurrency(resumo.gastoMes)}` : 'para ver o saldo'}
          maxLines={1}
          truncate="END"
          style={estilos.gasto}
        />
      </FlexWidget>

      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: urlDoAtalho('novo-lancamento') }}
        accessibilityLabel="Novo lançamento"
        style={estilos.botao}
      >
        <TextWidget text="+" style={estilos.mais} />
      </FlexWidget>
    </FlexWidget>
  );
}

// O widget e desenhado fora do app, sem o tema: usa o degrade do cartao de
// saldo da Home (o mesmo nos dois modos) e texto branco.
const BRANCO = '#ffffff';
const BRANCO_SUAVE = 'rgba(255, 255, 255, 0.78)';

const estilos: Record<'fundo' | 'textos' | 'botao', FlexWidgetStyle> &
  Record<'rotulo' | 'saldo' | 'gasto' | 'mais', TextWidgetStyle> = {
  fundo: {
    height: 'match_parent',
    width: 'match_parent',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundGradient: {
      from: paletas.light.heroStart as HexColor,
      to: paletas.light.heroEnd as HexColor,
      orientation: 'TL_BR',
    },
  },
  textos: { flex: 1, flexDirection: 'column', justifyContent: 'center' },
  rotulo: { fontSize: 12, color: BRANCO_SUAVE },
  saldo: { fontSize: 22, fontWeight: '700', color: BRANCO },
  gasto: { fontSize: 12, color: BRANCO_SUAVE, marginTop: 2 },
  botao: {
    height: 48,
    width: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mais: { fontSize: 28, fontWeight: '700', color: BRANCO },
};
