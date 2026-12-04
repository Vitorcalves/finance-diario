# Importar extrato

Aba **Menu** · rota `ImportarExtrato` (pilha `MenuStack`) · pasta `src/views/ImportarExtrato` · título "Importar
extrato", subtítulo "Conferir o OFX ou CSV do banco"

Voltar ao [Relatório de telas](<../Relatório de telas — Finance Diário.md>) · conceitos gerais em [Base comum](README.md)

## Para que serve

Lê o extrato exportado pelo banco (OFX ou CSV) e confere cada linha com o que já está lançado na conta: o que falta
vira lançamento com um toque, o que já existe é só ligado à linha, e o resto pode ser ignorado. Importar o mesmo
arquivo de novo não duplica nada (tarefa F2).

## Navegação

- **Entrada:** Menu › Financeiro › Importar extrato.
- Voltar do header.

## Funcionalidades

### Conta e arquivo

- **Conta do extrato:** chips com caixas, cartões e reservas ativos.
- **Escolher arquivo (OFX ou CSV):** abre o seletor de arquivos do sistema. O texto é lido em UTF-8 e, se não for
  UTF-8 válido, em Latin-1 (os OFX brasileiros costumam vir em `CHARSET:1252`).
- OFX de cartão (`CREDITCARDMSGSRSV1`) com uma conta que não é cartão selecionada: a tela troca para o primeiro
  cartão.
- Resumo: nome do arquivo, formato, número de linhas e "N novas · N já lançadas · N já importadas", mais os avisos da
  leitura (linhas puladas, como saldo do dia ou valor zero).
- **CSV:** "Inverter sinais" para a fatura de cartão que exporta gastos positivos. No app, gasto é negativo.

### Leitura (`src/utils/extratoBancario.ts`)

- **OFX 1 (SGML) e OFX 2 (XML):** cada `<STMTTRN>` vira uma linha com `DTPOSTED`, `TRNAMT` e `MEMO`/`NAME`. O id da
  linha é o `FITID` do banco (`ofx:<FITID>`).
- **CSV:** acha a linha de cabeçalho (pula títulos antes dela), aceita `;`, `,` ou tabulação, valor em uma coluna ou
  em Crédito/Débito separados, datas `dd/mm/aaaa`, `aaaa-mm-dd` e `dd-mm-aaaa`, e cabeçalho em português ou inglês
  (o CSV do Nubank, por exemplo). Usa a coluna "Identificador" quando existe.
- Sem id do banco, o id é gerado com data, centavos e descrição (`gerado:...#n`); duas linhas iguais no mesmo arquivo
  ganham `#1` e `#2`.

### Conferência (`src/utils/conferenciaExtrato.ts`)

| Situação       | Quando                                                                                   | Ação inicial |
|----------------|------------------------------------------------------------------------------------------|--------------|
| Já importada   | O id da linha já foi gravado numa importação anterior desta conta                        | (nenhuma)    |
| Já lançada     | Há um lançamento na conta com o mesmo valor e até 3 dias de diferença, ainda não ligado   | É o mesmo    |
| Nova           | Nada parecido                                                                            | Lançar       |

- Cada lançamento do app casa com no máximo uma linha (dois cafés de R$ 5 no extrato pedem dois no app); entre os
  candidatos fica o de data mais próxima.
- A transferência que chega na conta conta como positiva; o registro da compra parcelada fica de fora (quem mexe no
  saldo são as parcelas).
- Extrato de cartão: o que entra (pagamento da fatura, estorno) começa em "Ignorar".
- Linha nova sugere categoria e empresa: a mesma descrição lançada antes repete as dela; senão, a empresa cujo nome
  aparece na descrição do banco ("COMPRA CARTAO PADARIA SAO JOSE" acha "Padaria São José"), com a categoria que a
  empresa sugere.

### Cartão da linha (`LinhaExtratoCard`)

- Descrição, data, situação colorida e valor (entradas em verde, com "+").
- Linha já lançada: "No app: descrição · data" do lançamento encontrado.
- Ação em chips: **É o mesmo** (só na já lançada), **Lançar** (ou "Lançar outro") e **Ignorar**. Linha já importada
  fica esmaecida e sem chips.
- Em "Lançar", a linha mostra a categoria (e a empresa); tocar abre o painel de categorias do tipo da linha, com "Sem
  categoria".

### Importar

- Botão do rodapé: "Importar: N lançar, N ligar, N ignorar" ("Nada novo para importar" quando não há o que gravar).
- Tudo ou nada, numa transação (`importarExtrato`, `src/models/extrato.ts`): "Lançar" cria o lançamento pelo mesmo
  `registrarLancamento` do formulário (no cartão, na fatura do ciclo); "É o mesmo" só liga a linha; "Ignorar" guarda a
  linha para ela não voltar como nova.
- Aviso "Extrato importado: N lançados, N ligados, N ignorados"; a tela confere de novo, e as linhas viram "Já
  importada". Erro: "Não foi possível importar o extrato. Nada foi gravado."

## Dados

Tabela `extrato_linhas` (migration 024): `conta_id`, `id_extrato` (chave das duas), `acao` (`lancado`, `vinculado` ou
`ignorado`), `transacao_id` (o lançamento criado ou ligado; apagar o lançamento apaga a linha, e ela volta como nova),
`data`, `valor`, `descricao` e `created_at`. A tabela própria guarda também as linhas ignoradas, que não têm
lançamento.

## Arquivos

- `index.tsx`: tela, cabeçalho, lista e painel de categorias.
- `useImportarExtrato.ts`: contas, leitura do arquivo, conferência e importação.
- `arquivoExtrato.ts`: seletor de arquivo (`expo-document-picker`) e leitura em Base64.
- `components/LinhaExtratoCard.tsx`.
