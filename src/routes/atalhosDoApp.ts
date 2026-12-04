import { useEffect } from 'react';
import { Linking } from 'react-native';
import { createNavigationContainerRef } from '@react-navigation/native';
import * as QuickActions from 'expo-quick-actions';
import {
  ATALHOS_DO_ICONE,
  type DestinoAtalho,
  destinoDaUrl,
  ehDestinoAtalho,
} from '../utils/atalhosApp';
import type { RootTabParamList } from './types';

/**
 * Atalhos de fora do app (tarefa F6): os itens do icone (`expo-quick-actions`)
 * e o "+" do widget (link `financediario://atalho/...`) navegam por aqui.
 */
export const navigationRef = createNavigationContainerRef<RootTabParamList>();

/** Atalho que chegou antes da navegacao montar (app aberto pelo atalho). */
let pendente: DestinoAtalho | null = null;

const navegar = (destino: DestinoAtalho): void => {
  // O numero muda a cada toque: a tela reage mesmo se ja estiver aberta.
  const pedido = Date.now();

  switch (destino) {
    case 'novo-lancamento':
      navigationRef.navigate('Home', { screen: 'HomeMain', params: { novoLancamento: pedido } });
      break;
    case 'nota-voz':
      navigationRef.navigate('Home', { screen: 'NotasLancamento', params: { ditar: pedido } });
      break;
    case 'lista-compras':
      navigationRef.navigate('Home', { screen: 'ListaCompras' });
      break;
  }
};

export const irParaAtalho = (destino: DestinoAtalho): void => {
  if (!navigationRef.isReady()) {
    pendente = destino;
    return;
  }

  navegar(destino);
};

/** `onReady` do `NavigationContainer`: abre o atalho que esperava. */
export const navegacaoPronta = (): void => {
  if (pendente) {
    const destino = pendente;
    pendente = null;
    navegar(destino);
  }
};

/**
 * Publica os itens do icone e escuta os atalhos. Num build sem o modulo
 * nativo, o `expo-quick-actions` nao faz nada e so o link do widget conta.
 */
export function useAtalhosDoApp(): void {
  useEffect(() => {
    QuickActions.setItems(
      ATALHOS_DO_ICONE.map((atalho) => ({ id: atalho.id, title: atalho.titulo })),
    ).catch((error: unknown) => console.error('Erro ao publicar os atalhos do ícone', error));

    if (QuickActions.initial && ehDestinoAtalho(QuickActions.initial.id)) {
      irParaAtalho(QuickActions.initial.id);
    }

    const inscricaoIcone = QuickActions.addListener((acao) => {
      if (ehDestinoAtalho(acao.id)) {
        irParaAtalho(acao.id);
      }
    });

    Linking.getInitialURL()
      .then((url) => {
        const destino = destinoDaUrl(url);
        if (destino) {
          irParaAtalho(destino);
        }
      })
      .catch((error: unknown) => console.error('Erro ao ler o link de abertura', error));

    const inscricaoLink = Linking.addEventListener('url', ({ url }) => {
      const destino = destinoDaUrl(url);
      if (destino) {
        irParaAtalho(destino);
      }
    });

    return (): void => {
      inscricaoIcone.remove();
      inscricaoLink.remove();
    };
  }, []);
}
