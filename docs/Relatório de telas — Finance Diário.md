# Relatório de telas — Finance Diário

Nov 6, 2026 · @carlos

## Visão geral

O Finance Diário tem **23 telas** ativas, distribuídas em 5 abas inferiores. É um app React Native 0.88 com Expo 58,
banco local SQLite (expo-sqlite) e navegação React Navigation 7 (bottom tabs + native stacks, todos sem header nativo).

- **Início** (pilha Home): lançamentos do dia, busca de lançamentos, lista de compras e notas para lançar.
- **Mês**: tela única, sem pilha, com os gastos do mês.
- **Produtos** (pilha Produtos): lista e formulário de produtos.
- **Análises** (pilha Dashboard): hub de análises, análise de preços, histórico de preços, inflação pessoal e
  orçamento.
- **Menu** (pilha Menu): cadastros, financeiro (planos, contas, faturas, tags de eventos, importar extrato) e integração.

A app inicia na aba Início. Antes de mostrar as rotas, `App.tsx` inicializa o banco, carrega o tema preferido
(claro/escuro/sistema) e a fonte Inter; enquanto isso fica na frente a tela de abertura nativa (`expo-splash-screen`,
configurada em `app.json`), com a logo no fundo do tema, claro ou escuro conforme o aparelho. Quando há migration
pendente, a inicialização grava antes uma cópia do banco em JSON; o "Recriar banco" do Menu também grava uma antes de
apagar, e Integração › Exportar cria uma na hora. As 5 últimas cópias ficam em `backups/`, na pasta de documentos do
app, e podem ser restauradas em Integração › Importar. Cada tela segue o padrão `src/views/<Tela>/index.tsx` + um hook
`use<Tela>.ts` + uma pasta `components/`.

Excluir um produto, uma variante, uma marca, uma categoria de produto ou uma empresa não apaga a linha do banco: é uma
exclusão lógica (coluna `deleted_at`, migration 020). O cadastro some das listas e dos seletores, mas o que já foi
registrado com ele (histórico de preços, itens e empresa dos lançamentos, marca das variantes) continua inteiro e com
nome nas análises. A regra completa está em [`docs/telas/README.md`](telas/README.md), seção "Exclusão lógica dos
cadastros".

Marcas, empresas e categorias de produto não aceitam nome repetido, sem diferenciar maiúsculas nem acentos, como as
tags. Só os cadastros ativos contam: o nome de um excluído pode ser usado de novo. A regra está na seção "Nome único
nos cadastros" do mesmo README.

O cupom fiscal (NFC-e de Minas Gerais) vira lançamento pelo QR Code: o atalho "Cupom" da Home lê o QR Code, abre a
consulta da SEFAZ-MG numa WebView dentro do app (`ConsultaNfce`), o usuário passa pela verificação e toca em
"Visualizar", e o app lê a nota e abre o formulário de lançamento já com empresa, data, itens e valor. A chave da nota
fica no lançamento (`transacoes.chave_nfce`, migration 021), para avisar quando o mesmo cupom é lido de novo, e cada
item ligado a um produto ensina o de-para da loja (`nfce_itens_variantes`). A WebView (`react-native-webview`) pede
um build nativo novo; antes dele, a consulta mostra o aviso e o "Lançar sem os itens". Detalhes na
[Home](telas/Home.md), seção "Cupom fiscal (NFC-e)".

Este relatório é a visão geral. O detalhe de cada tela (funcionalidades, componentes, models e a lógica por trás) fica
em [`docs/telas/`](telas/README.md), um arquivo por tela; o [README](telas/README.md) de lá reúne o que vale para todas:
navegação, banco e migrations, natureza das transações, componentes e utilitários compartilhados.

## Mapa de telas

Todas as rotas estão em `src/routes/AppRoutes.tsx`; a pasta de cada tela fica em `src/views/`. O link na coluna Pasta
abre o documento detalhado da tela, em `docs/telas/`.

| Aba      | Rota                 | Pasta                                                 | Título na tela           | Propósito                                                       |
|----------|----------------------|-------------------------------------------------------|--------------------------|-----------------------------------------------------------------|
| Início   | HomeMain             | [Home](telas/Home.md)                                 | Finance Diário           | Saldo, atalhos, novo lançamento e lançamentos do dia            |
| Início   | BuscaLancamentos     | [BuscaLancamentos](telas/BuscaLancamentos.md)         | Lançamentos              | Todos os lançamentos com busca e filtros                        |
| Início   | ListaCompras         | [ListaCompras](telas/ListaCompras.md)                 | Lista de compras         | Lista com pesquisa de preços por mercado e fechamento da compra |
| Início   | NotasLancamento      | [NotasLancamento](telas/NotasLancamento.md)           | Notas para lançar        | Bloco de notas (texto ou voz) do que falta lançar               |
| Mês      | GastosMensais        | [Mensal](telas/Mensal.md)                             | Gastos do mês            | Evolução do gasto no mês, gráficos por dia, categoria e local   |
| Produtos | ProdutosList         | [ProdutosList](telas/ProdutosList.md)                 | Produtos                 | Lista de produtos cadastrados                                   |
| Produtos | ProdutoForm          | [ProdutoForm](telas/ProdutoForm.md)                   | Novo / Editar Produto    | Cadastro de produto, categorias e variantes                     |
| Análises | DashboardHome        | [Dashboard](telas/Dashboard.md)                       | Análises                 | Hub com quatro cartões de análise                               |
| Análises | AnalisePrecos        | [AnalisePrecos](telas/AnalisePrecos.md)               | Análise de preços        | Valor pago x histórico de preços ao longo do tempo              |
| Análises | HistoricoPrecos      | [HistoricoPrecos](telas/HistoricoPrecos.md)           | Histórico de Preços      | Preços registrados agrupados por variante ou produto            |
| Análises | InflacaoPessoal      | [InflacaoPessoal](telas/InflacaoPessoal.md)           | Inflação pessoal         | Quanto a cesta de compras de verdade subiu mês a mês            |
| Análises | Orcamento            | [Orcamento](telas/Orcamento.md)                       | Orçamento                | Pesquisa de preços por mercado, sem gerar lançamento            |
| Menu     | MenuHome             | [MenuHome](telas/MenuHome.md)                         | Menu                     | Cadastros, financeiro, preferências, sistema e zona de perigo   |
| Menu     | CategoriasLancamento | [CategoriasLancamento](telas/CategoriasLancamento.md) | Categorias               | Categorias dos lançamentos (Mercado, Transporte...)             |
| Menu     | Categorias           | [Categorias](telas/Categorias.md)                     | Categorias               | Categorias de produto                                           |
| Menu     | Marcas               | [Marcas](telas/Marcas.md)                             | Marcas                   | Marcas usadas nas variantes                                     |
| Menu     | Empresas             | [Empresas](telas/Empresas.md)                         | Empresas                 | Mercados e lojas                                                |
| Menu     | Planos               | [Planos](telas/Planos.md)                             | Assinaturas e parcelas   | Assinaturas e acompanhamento de parcelamentos                   |
| Menu     | Contas               | [Contas](telas/Contas.md)                             | Contas                   | Caixas, reservas de investimento e cartões                      |
| Menu     | Faturas              | [Faturas](telas/Faturas.md)                           | Faturas — nome do cartão | Faturas de um cartão e pagamento                                |
| Menu     | Integracao           | [Integracao](telas/Integracao.md)                     | Integração               | Exportar (cifrado)/importar JSON, API e perguntas à IA          |
| Menu     | Tags                 | [Tags](telas/Tags.md)                                 | Tags                     | Tags de eventos e quanto custou cada um                         |
| Menu     | ImportarExtrato      | [ImportarExtrato](telas/ImportarExtrato.md)           | Importar extrato         | Extrato do banco (OFX/CSV) conferido com os lançamentos         |
| —        | (sem rota)           | [More](telas/More.md)                                 | Mais funcionalidades     | Placeholder "Em construção", não está em nenhuma rota           |

As telas também se cruzam entre abas: a Home abre o Orçamento pelo atalho; o gráfico de categorias da aba Mês abre a
busca de lançamentos na aba Início; Produtos mostra o histórico de preços do produto num painel; Contas abre Faturas com
o `contaId` do cartão; a Inflação pessoal abre a Análise de preços já no produto do item tocado. A busca de lançamentos também está registrada na pilha Menu: a tela de Tags a abre já filtrada
pela tag, sem trocar de aba. Os atalhos entre abas usam `initial: false`,
então o hub da aba fica embaixo da tela aberta (o voltar leva ao hub). Trocar de aba mantém a tela aberta em cada
pilha (dá para deixar uma análise aberta e consultar outra aba); tocar de novo na aba já selecionada volta ao hub.

## Detalhe por tela

### Aba Início

**Home (Finance Diário)** — tela inicial, com a data por extenso no subtítulo.

- Resumo de totais no topo (`ResumoTotais`).
- Atalhos rápidos: Lista, Cupom, Notas e Orçamento (este abre a tela na aba Análises). Os atalhos Assinaturas e
  Preços estão comentados no código.
- **Cupom:** câmera no modo QR Code → aviso se a nota já foi lançada → consulta da SEFAZ-MG numa WebView de tela
  cheia (o usuário passa pela verificação e toca em Visualizar) → empresa achada pelo CNPJ (sem ela, o painel
  "Empresa da nota" deixa apontar a loja já cadastrada, que passa a ter o CNPJ, ou cadastrar uma nova) → formulário
  de lançamento preenchido com data, itens (desconto rateado), categoria e valor, para conferir. "Lançar sem os itens"
  abre o formulário só com o que o QR Code dá. Só notas de MG.
- Lançamento lido do QR Code do cupom tem o botão "Nota", que abre os detalhes da nota fiscal (emitente, CNPJ,
  número e série, itens e a chave de acesso, que dá para compartilhar).
- Lançamentos agrupados por dia; deslizar o item define a categoria, marca tags de evento (só em gasto e entrada),
  repete (duplicar com a data de hoje ou salvar como modelo, só em gasto e entrada avulsos) ou exclui (com desfazer). As tags aparecem como etiquetas abaixo da descrição.
- Botão flutuante (+) abre `NovoLancamentoForm`, com tags de evento (criadas na hora, se preciso), itens de produto e
  compra parcelada. Com itens, o total soma cada linha arredondada ao centavo. No topo, os modelos de um toque
  (segurar remove); embaixo da descrição, as descrições já usadas, que preenchem categoria, empresa e o valor da
  última vez. O campo de valor faz conta (+ − × ÷).
- Busca no header e "Ver todos" levam à Busca; puxar para baixo atualiza.

**Busca de lançamentos** — todos os lançamentos com filtros.

- Busca por texto, período (inclusive personalizado), tipo, categoria, empresa, conta e tag (o filtro de tag aparece
  quando há alguma tag). O filtro de empresa traz também as excluídas, marcadas "(excluída)".
- Resumo com quantidade, total de saídas e de entradas.
- Pode abrir com filtros já aplicados (ex.: vinda do gráfico de categorias ou da tela de Tags); reutiliza
  `ListaLancamentos` da Home (o "Repetir" daqui só salva como modelo).

**Lista de compras** — a tela mais completa (442 linhas no `index.tsx`).

- Adicionar rápido por produto, sugestões (pelo consumo: quantidade e tamanho da embalagem comprada) e leitura de
  código de barras pela câmera.
- Mercados: escolhe o mercado atual e anota o preço de cada item, inclusive várias marcas/embalagens.
- Comparação entre mercados; seções "A comprar" e "No carrinho".
- Finalizar gera um lançamento pré-preenchido com o carrinho e grava os preços no histórico.
- Menu "...": adicionar com detalhes, ler código, salvar preços no histórico, apagar preços, tirar o carrinho, esvaziar
  lista.

**Notas para lançar** — bloco de notas do que ainda falta lançar ("almoço 35 ontem no cartão").

- Escrever ou ditar: o microfone usa o reconhecedor de fala do próprio celular (`expo-speech-recognition`, pt-BR) e
  acrescenta o que foi dito ao texto. Sem o módulo nativo no build, o botão some e a tela avisa.
- Cada nota mostra o que o app entendeu dela (valor, parcelas, dia, conta, empresa, categoria); deslizar edita ou exclui
  (com desfazer).
- "Lançar" abre o `NovoLancamentoForm` já preenchido pelo interpretador local (`src/utils/interpretarNota.ts`, por
  regras, sem rede); ao salvar, o lançamento é gravado e a nota sai da lista na mesma transação.
- As notas ficam na tabela `notas_lancamento` (migration 017) e entram no backup em JSON.

### Aba Mês

**Gastos do mês** — ritmo do gasto do dia 1 ao fim do mês.

- Seletor de mês; arrastar para o lado troca de mês; botão para voltar ao mês atual.
- Resumo com comparativo ao mês anterior e projeção.
- Limites por categoria (quando alguma tem limite): gasto contra o limite, projeção e o aviso "No ritmo atual,
  Mercado estoura dia 22.".
- Gráficos: acumulado (com projeção e, ao fundo, a curva do mês anterior para comparar o ritmo dia a dia), diário
  (tocar no dia mostra o detalhe), por categoria e por local.

### Aba Produtos

**Produtos** — lista com filtro Frequentes / Eventuais / Todos e contadores.

- Cartão com categorias e variantes de cada produto.
- Menu do produto: ver histórico de preços, editar, excluir.
- Excluir tira o produto (e as variantes dele) do cadastro, do lançamento e da lista de compras; o histórico de preços
  e as compras já lançadas continuam nas análises. O alerta diz isso.

**Novo / Editar Produto** — nome, unidade, categorias e variantes (marca, embalagem, código de barras).

- Cria categoria e marca na hora, sem sair do formulário.
- Marca "compra eventual" para tirar o produto da lista padrão.
- Remover uma variante e salvar a exclui sem apagar o histórico de preços dela.

### Aba Análises

**Análises (hub)** — quatro cartões: Análise de preços, Histórico de preços, Inflação pessoal, Orçamento.

**Análise de preços** — gráfico de linhas do valor pago contra o histórico de preços do produto.

- Filtros de produto e variante; opção de ver o preço por unidade base (R$/kg) quando as unidades batem.
- Cartão de resumo dos preços.
- Produto excluído continua no filtro, depois dos ativos e marcado "(excluído)".

**Histórico de Preços** — preços registrados agrupados por variante ou produto.

- Destaca o grupo com menor preço atual; filtro por código de barras lido.
- Mostra também o histórico de produto, variante e mercado excluídos, com o nome de sempre.
- Apaga um preço digitado errado: arrastar o registro para o lado e "Apagar", com "Desfazer" no aviso.

**Inflação pessoal** — quanto a cesta de compras de verdade subiu mês a mês.

- Acumulado do período (6 meses, 12 meses ou tudo), último mês, média por mês e quantos itens estão na cesta.
- Gráfico com a variação de cada mês (barras para cima ou para baixo do zero) ou o acumulado (linha); tocar num mês
  mostra o detalhe dele.
- "O que mais pesou": os itens por impacto na cesta, com o preço de antes e de depois; tocar abre a Análise de preços
  do produto.
- A conta sai do histórico de preços (preço médio do mês por variante; mês sem registro repete o último preço) e pesa
  cada item pelo que foi gasto nele nos últimos 12 meses (`src/utils/inflacaoPessoal.ts`). A tela só lê.

**Orçamento** — pesquisa de preços na gôndola, sem gerar lançamento.

- Itens com quantidade (inclusive a granel), dados da pesquisa, comparativo de mercados e de variantes.
- Elege o mercado mais barato entre os que têm todos os itens; botão para limpar com confirmação.

### Aba Menu

**Menu** — quatro grupos e um cartão de preferências.

- Cadastros: categorias de lançamento, categorias de produto, marcas, empresas.
- Financeiro: assinaturas e parcelas, contas e cartões, tags de eventos.
- Preferências: tema e local padrão.
- Sistema: Integração. Zona de perigo: recriar o banco (com confirmação, guarda um backup automático e apaga tudo; se o
  backup falhar, nada é apagado).

**Categorias de lançamento** — categorias como Mercado e Transporte, em grupos; toque para editar. Cada saída pode
ter um limite mensal, que a aba Mês acompanha.

**Categorias de produto** e **Marcas** — cadastros simples: lista de cartões, botão + no header e modal de
formulário.

- O lápis edita o nome. Na categoria de produto (S19), renomear mantém os produtos ligados a ela.
- Excluir uma marca a tira do cadastro e do seletor; as variantes que já a usam continuam com ela. Excluir uma
  categoria a tira dos produtos; os produtos continuam.
- Nome repetido é recusado ("Já existe a marca "Camil"."), também ao criar a marca ou a categoria pelo formulário de
  produto.

**Empresas** — mercados e lojas, em ordem alfabética.

- Busca por nome ou CNPJ e filtro por categoria de lançamento (com "Sem categoria").
- Nome repetido é recusado ("Já existe a empresa "Bahamas".").
- Excluir tira a empresa do cadastro, do lançamento e da lista de compras; os lançamentos e o histórico de preços
  continuam com o nome dela.
- Cada empresa pode ser vinculada a várias categorias de lançamento. No novo lançamento, a categoria escolhida lista
  só as empresas dela (as outras voltam ao digitar o nome), e a empresa escolhida sugere a categoria.

**Assinaturas e parcelas** — resumo e lista de planos.

- Assinaturas são cadastradas aqui e já geram as cobranças do mês.
- Parcelamentos nascem no lançamento da compra e aqui só aparecem para acompanhar.
- Editar (só assinatura em andamento) muda valor, descrição, conta, categoria e empresa só nas cobranças que ainda
  não venceram: o "Já pago" não recomeça.
- Encerrar apaga só as cobranças futuras; excluir apaga todas.

**Contas** — resumo (saldo, reservas, aberto nos cartões) e uma seção por tipo: caixas, reservas, cartões, inativas.

- Aportar/resgatar em reservas (transferência entre contas) e extrato da reserva.
- "Rendeu": lança o rendimento do mês direto na reserva, sem passar pelo caixa; o extrato mostra "Rendeu neste mês".
- Conta com lançamentos é inativada em vez de excluída; o caixa padrão nunca sai.

**Faturas** — ciclos do cartão com status, vencimento e total; pagar escolhe a conta pagante.

**Tags** — tags de eventos ("Viagem julho", "Reforma") com quanto cada evento custou, somando todas as categorias.

- Cada cartão mostra o gasto, as entradas (reembolso, venda), quanto ainda vai vencer em parcelas, a quantidade de
  lançamentos e o período do evento (a compra parcelada conta pela data da compra). Eventos mais recentes primeiro.
- Tocar no cartão abre a busca filtrada pela tag; o + do header e o lápis criam e editam (nome e anotação opcional); a
  lixeira exclui a tag, e os lançamentos continuam sem ela.
- A tag vai para o lançamento no formulário ou arrastando o item na lista. Em parcela e assinatura ela vale para o plano
  inteiro, e as cobranças novas da assinatura herdam as tags.
- Os dados ficam nas tabelas `tags` e `transacoes_tags` (desde a migration 001; a 018 impede a mesma tag duas vezes no
  mesmo lançamento) e entram no backup em JSON.

**Importar extrato** — lê o OFX ou CSV do banco e confere cada linha com os lançamentos da conta (mesmo valor, até 3
dias de diferença).

- Cada linha sai como "Nova" (vira lançamento, com categoria sugerida pela descrição ou pela empresa), "Já lançada"
  (é só ligada ao lançamento que existe) ou "Já importada"; o usuário troca a ação em chips, ou ignora a linha.
- Importar grava tudo numa transação e guarda as linhas na tabela `extrato_linhas` (migration 024): importar o mesmo
  arquivo de novo não duplica, e as ignoradas não voltam.

**Integração** — quatro modos num seletor: Exportar (JSON cifrado para arquivo), Importar (validar e sobrescrever o
banco), API (`POST /sync`) e IA (`POST /ia/consultar`, com modo de raciocínio).

- O arquivo exportado sai cifrado com a senha de `EXPO_PUBLIC_SENHA_BACKUP` (scrypt + AES-256-GCM); sem a senha no
  app, o Exportar avisa e não gera. O Importar abre o backup cifrado com a senha do app e, se ela não abrir (backup de
  uma senha antiga), pede a senha; o JSON em claro dos backups antigos continua aceito.
- Exportar também tem "Criar backup no app", que grava uma cópia na pasta de backups do app, sem gerar arquivo e sem
  cifra.
- Importar começa pelos backups salvos no app (data e motivo de cada um); "Restaurar" pede confirmação e sobrescreve o
  banco com a cópia escolhida.

## Observações

**Atalhos do ícone e widget (F6).** Segurar o ícone do app mostra "Novo lançamento" (abre o formulário da Home),
"Nota por voz" (abre as Notas já ouvindo) e "Lista de compras". No Android há o widget "Saldo e gasto do mês", com o
saldo atual, o gasto do mês (os mesmos números da Home) e um "+" que abre o formulário. Os dois pedem o build nativo
com `expo-quick-actions` e `react-native-android-widget`; detalhes em [Base comum](telas/README.md).

As pendências encontradas neste relatório estão em [Tarefas](<Tarefas — Finance Diário.md>). Cada documento de
`docs/telas/` termina com uma seção Observações, com os pontos de atenção achados no código daquela tela.

Desde o RN 0.88 os tipos do React Native são a "Strict TypeScript API": refs de componente usam `TextInputInstance`,
`ScrollViewInstance` ou `HostInstance` (não mais `useRef<TextInput>`), e o `makeStyles` tem o próprio `EstilosNomeados`
no lugar do `StyleSheet.NamedStyles`, que deixou de existir.
