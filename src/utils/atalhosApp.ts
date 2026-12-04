/**
 * Atalhos de fora do app (tarefa F6): os itens que aparecem ao segurar o
 * icone e os toques no widget da tela inicial. Os dois caminhos terminam num
 * destino daqui, que a navegacao abre.
 */

export type DestinoAtalho = 'novo-lancamento' | 'nota-voz' | 'lista-compras';

export type AtalhoDoIcone = {
  id: DestinoAtalho;
  titulo: string;
};

/** Na ordem em que aparecem ao segurar o icone (o Android mostra ate 4). */
export const ATALHOS_DO_ICONE: AtalhoDoIcone[] = [
  { id: 'novo-lancamento', titulo: 'Novo lançamento' },
  { id: 'nota-voz', titulo: 'Nota por voz' },
  { id: 'lista-compras', titulo: 'Lista de compras' },
];

/** Esquema do app no `app.json`; o widget abre `financediario://atalho/<destino>`. */
export const ESQUEMA_APP = 'financediario';

const DESTINOS = new Set<string>(ATALHOS_DO_ICONE.map((atalho) => atalho.id));

export const ehDestinoAtalho = (valor: unknown): valor is DestinoAtalho =>
  typeof valor === 'string' && DESTINOS.has(valor);

export const urlDoAtalho = (destino: DestinoAtalho): string => `${ESQUEMA_APP}://atalho/${destino}`;

/**
 * Destino de um link do app (`financediario://atalho/nota-voz`); `null` para
 * outro esquema, outro caminho ou destino desconhecido.
 */
export const destinoDaUrl = (url: string | null | undefined): DestinoAtalho | null => {
  if (!url) {
    return null;
  }

  const prefixo = `${ESQUEMA_APP}://atalho/`;

  if (!url.toLowerCase().startsWith(prefixo)) {
    return null;
  }

  const destino = url.slice(prefixo.length).split(/[/?#]/)[0];
  return ehDestinoAtalho(destino) ? destino : null;
};
