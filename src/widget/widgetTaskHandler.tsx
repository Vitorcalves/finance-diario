import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { calcularResumoWidget, type ResumoWidget as Resumo } from '../models/resumoWidget';
import { NOME_WIDGET_RESUMO, ResumoWidget } from './ResumoWidget';

/** Resumo para o widget; `null` se o banco nao abre (o widget pede para abrir o app). */
export const lerResumoParaWidget = async (): Promise<Resumo | null> => {
  try {
    return await calcularResumoWidget();
  } catch (error: unknown) {
    console.error('Erro ao calcular o resumo do widget', error);
    return null;
  }
};

/**
 * Chamado pelo Android com o app fechado (registrado no `index.ts`): ao pôr o
 * widget na tela, a cada 30 minutos (`updatePeriodMillis`) e ao redimensionar.
 * Os toques do widget (`OPEN_APP` e `OPEN_URI`) nao passam por aqui.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== NOME_WIDGET_RESUMO) {
    return;
  }

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<ResumoWidget resumo={await lerResumoParaWidget()} />);
      break;
    default:
      break;
  }
}
