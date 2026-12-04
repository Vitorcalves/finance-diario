import 'react-native-get-random-values';
import { registerRootComponent } from 'expo';

import App from './App';
import { temModuloDoWidget } from './src/widget/atualizarWidget';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);

// Widget da tela inicial (tarefa F6): o Android chama esta tarefa com o app
// fechado. O modulo nativo so existe depois do build com o plugin; num build
// antigo o app segue sem widget.
if (temModuloDoWidget()) {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { registerWidgetTaskHandler } =
      require('react-native-android-widget') as typeof import('react-native-android-widget');
    const { widgetTaskHandler } =
      require('./src/widget/widgetTaskHandler') as typeof import('./src/widget/widgetTaskHandler');
    /* eslint-enable @typescript-eslint/no-require-imports */
    registerWidgetTaskHandler(widgetTaskHandler);
  } catch {
    // Build sem o modulo do widget.
  }
}
