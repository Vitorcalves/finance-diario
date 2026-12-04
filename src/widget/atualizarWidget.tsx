import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import type { ResumoWidget as Resumo } from '../models/resumoWidget';

type ModulosWidget = {
  biblioteca: typeof import('react-native-android-widget');
  desenho: typeof import('./ResumoWidget');
};

/** `undefined` = ainda nao tentou; `null` = build sem o modulo nativo do widget. */
let modulos: ModulosWidget | null | undefined;

/**
 * O build tem o modulo nativo do widget? Sem ele (build feito antes da F6) a
 * biblioteca quebra no import ou na primeira chamada.
 */
export const temModuloDoWidget = (): boolean =>
  Platform.OS === 'android' &&
  (TurboModuleRegistry.get('AndroidWidget') != null || NativeModules.AndroidWidget != null);

/**
 * O `react-native-android-widget` procura o modulo nativo ja no import e
 * quebra num build feito antes da F6; por isso ele e o desenho do widget so
 * sao carregados aqui, dentro do try.
 */
const carregarModulos = (): ModulosWidget | null => {
  if (modulos === undefined) {
    if (!temModuloDoWidget()) {
      modulos = null;
      return modulos;
    }

    try {
      modulos = {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        biblioteca: require('react-native-android-widget') as ModulosWidget['biblioteca'],
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        desenho: require('./ResumoWidget') as ModulosWidget['desenho'],
      };
    } catch {
      modulos = null;
    }
  }

  return modulos;
};

/**
 * Redesenha o widget com o resumo que a Home acabou de calcular. Sem widget na
 * tela, ou num build sem o modulo, nao faz nada.
 */
export const atualizarWidget = async (resumo: Resumo): Promise<void> => {
  const carregados = carregarModulos();

  if (!carregados) {
    return;
  }

  const { ResumoWidget, NOME_WIDGET_RESUMO } = carregados.desenho;

  try {
    await carregados.biblioteca.requestWidgetUpdate({
      widgetName: NOME_WIDGET_RESUMO,
      renderWidget: () => <ResumoWidget resumo={resumo} />,
    });
  } catch (error: unknown) {
    console.error('Erro ao atualizar o widget', error);
  }
};
