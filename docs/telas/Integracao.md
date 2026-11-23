# Integração

Aba **Menu** · rota `Integracao` (pilha `MenuStack`) · pasta `src/views/Integracao` · título "Integração",
subtítulo "Backup, API e perguntas sobre seus dados"

Voltar ao [Relatório de telas](<../Relatório de telas — Finance Diário.md>) · conceitos gerais em [Base comum](README.md)

## Para que serve

Tira e põe os dados do app. Quatro modos num seletor:

- **Exportar:** monta um JSON com todas as tabelas, cifrado com a senha do backup, para salvar como arquivo,
  compartilhar como texto ou copiar; ou grava um backup (sem cifra) na pasta do próprio app.
- **Importar:** restaura um backup salvo no app, ou valida um JSON colado/escolhido (cifrado ou em claro) e sobrescreve
  o banco inteiro.
- **API:** envia uma cópia do banco para a API de persistência (`POST /sync`).
- **IA:** pergunta, em linguagem natural, sobre os dados já enviados à API (`POST /ia/consultar`).

## Navegação

- **Entrada:** Menu › Sistema › Integração. O aviso do "Recriar banco" (Menu) aponta para Integração › Importar.
- **Saída:** voltar do header. O modo começa sempre em Exportar.

## Funcionalidades

### Exportar (`ExportarPainel`)

- **Gerar backup cifrado:** lê todas as tabelas, cifra o JSON com a senha do backup e mostra "Registros exportados"
  (contagem por tabela e total), a data de geração, o tamanho em caracteres e "Cifrado com a senha do backup (chave
  derivada em X s)". O que sai daqui, por qualquer caminho, é o envelope cifrado: o JSON em claro não é exportado.
- **Sem a senha no app:** o aviso "Senha do backup não configurada" explica como definir a
  `EXPO_PUBLIC_SENHA_BACKUP`, e o botão de gerar fica desabilitado. Ver "Backup cifrado", em Lógica.
- **Salvar arquivo .json:** grava `integracao-AAAA-MM-DD.json` no cache e abre a folha de compartilhamento do sistema
  ("Salvar em Arquivos", Drive...).
- **Compartilhar como texto:** manda o envelope como mensagem. Acima de 60 mil caracteres avisa que vários apps de
  mensagem cortam o texto e oferece salvar como arquivo.
- O envelope aparece numa caixa de texto selecionável (`CaixaJson`). Acima de 150 mil caracteres a caixa começa fechada
  ("Mostrar JSON na tela"), porque montar um texto enorme trava a tela.
- **Criar backup no app:** grava uma cópia na pasta de backups do app (no rodízio das 5 últimas), sem cifra e mesmo
  sem a senha configurada. Aviso: "Backup salvo no app. Para restaurar, use o modo Importar."

### Importar (`ImportarPainel` + `BackupsAutomaticos`)

- Aviso "Substitui todo o banco": os dados atuais são apagados e trocados pelos do JSON; se algo falhar na carga, nada
  é gravado.
- **Backups salvos no app:** as cópias da pasta de backups, da mais nova para a mais antiga, com a data e o motivo
  ("Antes de atualizar o banco (versão 17 → 18)", "Antes de recriar o banco", "Backup manual"). "Restaurar" lê a cópia,
  confirma ("Todos os dados atuais serão apagados e substituídos pelos N registro(s) do backup de DD/MM/AAAA HH:mm.
  Esta ação não pode ser desfeita.") e sobrescreve o banco. Sem cópias: "Nenhum backup salvo no app ainda.".
- **Escolher arquivo .json:** abre o seletor do sistema e põe o conteúdo na caixa.
- **Caixa de texto** para colar o JSON; **Validar JSON** ("Validando..." enquanto abre) e **Limpar**.
- **Backup cifrado:** o Validar reconhece o envelope e abre com a senha do app. Se ela não abrir, ou se o app não tem
  senha, aparece o cartão "Backup cifrado" (`SenhaDoBackup`), com o campo "Senha do backup" e o botão **Abrir backup**.
  O texto do cartão diz o motivo: app sem senha, senha do app que não abre (backup feito com uma senha antiga) ou
  senha digitada que não abre ("Confira a senha; se ela estiver certa, o arquivo foi alterado ou está incompleto").
- **JSON em claro** (backup antigo, cópia do app ou `GET /backup` da API): continua aceito, sem senha.
- Validado, aparece "Registros que serão gravados", a data de origem, o "Schema N" e, no cifrado, "Backup cifrado,
  aberto com a senha"; e o botão **Sobrescrever banco**, que confirma de novo antes de gravar. Qualquer edição no texto
  invalida a prévia, o pedido de senha e a senha digitada.
- Sucesso: "Banco restaurado com N registros".

### API (`ApiPainel`)

- **Endereço da API** (ex.: `http://192.168.0.10:8010`) e **Chave (X-API-Key)**, opcional e oculta. Os dois são
  gravados em `settings` a cada alteração.
- **Enviar banco para a API:** exporta o banco e faz `POST {url}/sync`. Mostra "Registros recebidos pela API", "Envio
  #N recebido em ..." e quantos registros; se a API ainda não espelha alguma tabela/coluna, lista as ignoradas. "O app
  só manda dados; nada é alterado aqui."

### IA (`IaPainel`)

- Precisa do endereço configurado na aba API ("Informe o endereço da API na aba API antes de perguntar.").
- **Pergunta** (ex.: "Quanto ainda falta pagar do tênis de corrida?") e a chave **Raciocinar antes de responder**
  ("Mais lento, porém mais preciso"; começa ligada).
- **Perguntar** faz `POST {url}/ia/consultar` com `{ pergunta, pensar, max_passos: 6 }`.
- Resposta: a pergunta, o texto (com `**negrito**`), o aviso de resposta cortada, o modelo, o tempo, os passos, as
  consultas, os tokens de entrada e saída e a hora. Seções recolhíveis: **Consultas executadas** (o SQL de cada uma,
  com linhas e tempo, ou o erro) e **Raciocínio do modelo**.
- **Limpar** apaga a pergunta e a resposta. Nada vai para o banco local.

## Arquivos

| Arquivo                              | Papel                                                        |
|--------------------------------------|--------------------------------------------------------------|
| `index.tsx`                          | Header, seletor dos 4 modos e o painel de cada um            |
| `useIntegracao.ts`                   | Estado e ações de exportar, importar, backups, API e IA      |
| `types.ts`                           | `ModoIntegracao`, `ResultadoExportacao`, `PreviaImportacao`, `PedidoDeSenha`, `ResultadoEnvioApi`, `ResultadoConsultaIa` |
| `components/ExportarPainel.tsx`      | Aviso de senha ausente, gerar, salvar, compartilhar, mostrar e criar backup |
| `components/ImportarPainel.tsx`      | Backups do app, arquivo, caixa, validar, pedir a senha e sobrescrever |
| `components/SenhaDoBackup.tsx`       | Cartão "Backup cifrado": motivo, campo da senha e "Abrir backup" |
| `components/Aviso.tsx`               | Caixa de alerta dos painéis Exportar e Importar              |
| `components/BackupsAutomaticos.tsx`  | Lista das cópias com "Restaurar"                             |
| `components/ApiPainel.tsx`           | Endereço, chave e envio                                      |
| `components/IaPainel.tsx`            | Pergunta, raciocínio, resposta e consultas                   |
| `components/CaixaJson.tsx`           | Área de texto monoespaçada (só leitura sem `onChangeText`)   |
| `components/ResumoTabelas.tsx`       | Contagem de registros por tabela                             |
| `components/arquivoJson.ts`          | Escolher arquivo (`expo-document-picker`) e salvar/compartilhar (`expo-sharing`) |

```
IntegracaoView
├── ScreenHeader (voltar)
└── KeyboardAvoidingScreen → ScrollComTeclado
    ├── SegmentedControl (Exportar | Importar | API | IA)
    └── ExportarPainel (Aviso, ResumoTabelas, CaixaJson)
        | ImportarPainel (Aviso, BackupsAutomaticos, CaixaJson, SenhaDoBackup, ResumoTabelas)
        | ApiPainel | IaPainel
```

## Lógica (`useIntegracao`)

- Na montagem: `getApiConfig()` e `listarBackupsAutomaticos()` (a lista é relida depois de criar um backup).
- `senhaConfigurada` → `senhaDoBackup() !== null` (a variável entra no bundle no build; não muda com o app aberto).
- `gerarExportacao` → sem senha, alerta e não exporta; com senha, `exportarBanco()` + `resumirBackup()` +
  `cifrarBackup(JSON.stringify(backup), senha)`. O JSON de dentro vai sem indentação; o envelope, com 2 espaços.
- `criarBackup` → `criarBackupManual()`.
- `validarImportacao` → `lerBackupCifrado(texto)`. Sem envelope, `analisarBackup(texto)` (só valida a forma, sem tocar
  no banco). Com envelope, `decifrarBackup(envelope, senhaDoBackup())` e depois o `analisarBackup`; app sem senha ou
  `SenhaIncorretaError` preenchem o `pedidoDeSenha`.
- `abrirComSenha` → o mesmo caminho, com a senha digitada. Ao abrir, a senha digitada é apagada do estado.
- O backup aberto fica guardado junto com a prévia. Se o texto mudar enquanto o backup é aberto, o resultado é
  descartado.
- `confirmarImportacao` → confirmação → `importarBanco(backup)`, com o mesmo objeto que a prévia mostrou (o envelope
  não é decifrado de novo).
- `restaurarBackupAutomatico` → `lerBackupAutomatico(copia)` → confirmação → `importarBanco(backup)`.
- `setApiConfig` → `saveApiConfig` (sem espaços nas pontas).
- `enviarParaApi` → `enviarParaApi(config)` de `sincronizacaoApi.ts`.
- `consultarIa` → `consultarIa(config, { pergunta, pensar, max_passos: MAX_PASSOS_PADRAO })`.

### Formato do backup (`src/models/backup.ts`)

- `{ formato: "finance-diario-backup", versao: 1, schema_version, exportado_em, tabelas: { nome: [linhas] } }`.
- As tabelas são lidas de `sqlite_master` (toda migration nova entra sozinha no backup); `migrations`,
  `sqlite_sequence` e `android_metadata` ficam de fora. A versão do schema é o id da última migration aplicada.
- **Validação da forma** (`analisarBackup`): texto vazio, JSON inválido, `formato` ou `versao` diferentes,
  `schema_version` ausente, `tabelas` ausente, tabela que não é lista, registro que não é objeto.
- **Validação contra o schema** (`importarBanco`, antes de escrever): recusa backup de versão mais nova do app, tabela
  ou coluna que não existe no banco e valor de tipo não suportado.
- **Carga:** desliga as chaves estrangeiras, apaga todas as tabelas, zera os contadores de `AUTOINCREMENT` e insere
  tudo numa transação, com `contas` e `faturas` antes das demais. Falha no meio desfaz tudo. O schema não muda.
- **Reparos de backup antigo:** sem `categorias_lancamento`, semeia as categorias padrão; antes da migration 015,
  recria o caixa padrão e deduz a natureza das transações; antes da 016, a cotação sem marca herda a variante do item.

### Backup cifrado (`src/models/backupCifrado.ts`)

- **Envelope** em JSON, que embrulha o texto do backup acima: `{ formato: "finance-diario-backup-cifrado", versao: 1,
  cifra: "aes-256-gcm", kdf: { algoritmo: "scrypt", N, r, p, sal }, nonce, dados }`. `sal` (16 bytes), `nonce` (12
  bytes) e `dados` (texto cifrado seguido da etiqueta de 16 bytes) vão em base64. Sal e nonce novos a cada arquivo:
  dois exports do mesmo banco, com a mesma senha, saem diferentes.
- **Chave:** 32 bytes, tirados da senha pelo scrypt. A senha passa antes pelo NFKC, para o mesmo acento digitado de
  dois jeitos dar a mesma chave. O custo dos arquivos novos fica em `SCRYPT_PADRAO` (N = 2^13, r = 8, p = 1; 8 MB de
  memória). Cada arquivo guarda os parâmetros com que foi feito, então mudar o padrão não quebra os antigos.
- **Calibrar:** o alvo é a derivação levar de 1 a 2 segundos no aparelho. O Exportar mostra o tempo depois de gerar:
  abaixo de 1 s, dobrar o N; acima de 2 s, cortar pela metade. O valor inicial saiu de uma medida no computador sem
  JIT (2^13 em 1,5 s) e ainda não foi conferido no aparelho (pendência da tarefa 12).
- **Cifra:** AES-256-GCM. A etiqueta autentica o arquivo: senha errada e arquivo alterado dão o mesmo
  `SenhaIncorretaError`, e nenhum dado sai sem a conferência passar. Trocar o N dentro do arquivo muda a chave, então
  não barateia a tentativa de adivinhar a senha.
- **Leitura** (`lerBackupCifrado`): devolve `null` quando o texto não é um envelope, e o chamador segue para o
  `analisarBackup`. Envelope com defeito sobe como `BackupInvalidoError`: versão ou algoritmo desconhecido, campo em
  base64 inválido ou de tamanho errado e parâmetros do scrypt fora do limite (N potência de 2 até 2^20, r e p até 16,
  memória de 128 × N × r até 512 MB). O limite impede que um arquivo com custo absurdo trave o app.
- **Bibliotecas:** `@noble/ciphers` e `@noble/hashes` 2.4.0, em JS puro: rodam no Hermes e nos testes em Node, sem
  build nativo. O aleatório vem do `crypto.getRandomValues` do `react-native-get-random-values`, importado no
  `index.ts`. O base64 é do próprio módulo (o Hermes não tem `Buffer`).
- **Na tela:** scrypt e AES rodam na thread do JavaScript, que fica presa por um ou dois segundos. O módulo devolve a
  vez ao loop de eventos antes de cada etapa, para o botão mostrar "Gerando..." ou "Validando..." antes da conta.
- **Fora do app:** só algoritmos padrão (RFC 7914 e NIST SP 800-38D). Com a senha, o arquivo abre com o `crypto` do
  Node (`scryptSync` e `aes-256-gcm`, com a etiqueta nos 16 últimos bytes de `dados`); o teste confere nos dois
  sentidos.

### Senha do backup (`src/models/senhaBackup.ts`)

- `senhaDoBackup()` é o único ponto do app que lê `process.env.EXPO_PUBLIC_SENHA_BACKUP`, escrito por extenso: o Metro
  só troca a expressão pelo valor quando ela aparece inteira no código. Vazia ou só com espaços conta como ausente.
- O valor vem do `.env.local`, na raiz do projeto e fora do git (modelo em `.env.example`; o `.gitignore` cobre `.env`
  e `.env*.local`). Ele entra no bundle na hora do build: trocar pede `npx expo start --clear` e, no app instalado, um
  build novo.
- **Cuidados:** variável `EXPO_PUBLIC_` vai dentro do bundle, então quem tiver o APK lê a senha: não compartilhar o
  APK nem gerar o build no EAS na nuvem com ela. Usar uma senha longa e aleatória e guardá-la fora do aparelho: sem
  ela o backup não abre. Ao trocar, guardar também a antiga: os arquivos já exportados continuam cifrados com ela, e
  o Importar pede a senha quando a do app não abre.
- **Fica em claro:** as 5 cópias de `backups/` (ao lado do banco, que também está em claro), o Auto Backup do Android
  e o `POST /sync`.

### Backups automáticos (`src/models/backupAutomatico.ts`)

- Pasta `backups/` dentro da pasta de documentos do app (o sistema não a limpa, como faz com o cache).
- Nome do arquivo: `2026-11-06T18-52-36-184Z_<motivo>.json` (data e hora UTC + motivo), então a ordem alfabética é a
  cronológica. Motivos: `migration-15-para-16`, `recriar-banco`, `manual`.
- Ficam as 5 últimas (`MAX_BACKUPS_AUTOMATICOS`): a cada cópia nova, as mais antigas saem. Erro ao gravar sobe e
  nenhuma antiga é apagada; erro ao apagar as antigas só gera um aviso no log.
- Quem grava: `backupAntesDasMigrations` (na abertura do app, quando há migration pendente; sem a cópia, nenhuma
  migration roda), `recriarBancoComBackup` (Menu) e `criarBackupManual` (esta tela).

### API (`src/models/sincronizacaoApi.ts`)

- `POST /sync` com o JSON em claro do `exportarBanco()` (o envio não passa pela cifra: a API precisa ler os dados); a
  API guarda a cópia e espelha as tabelas no Postgres. Nada volta para o banco do app por aqui: para trazer dados de
  volta, só o Importar (com o JSON de `GET /backup` da API, que entra em claro).
- `POST /ia/consultar`: a API responde consultando o espelho com um modelo de linguagem.
- Header `X-API-Key` só quando há chave; a URL perde as barras finais.
- Erros traduzidos: sem endereço ("Informe o endereco da API antes de enviar."), pergunta vazia, falha de conexão
  ("Nao foi possivel conectar em ... Confira o endereco e se a API esta no ar."), 401 ("A API recusou a chave
  (X-API-Key). Confira o campo Chave.") e outros HTTP (o `detail` da API ou "HTTP 500").

## Models e tabelas

| Função                                                         | Módulo                  | O que toca                          |
|----------------------------------------------------------------|-------------------------|-------------------------------------|
| `exportarBanco`, `resumirBackup`, `analisarBackup`, `importarBanco` | `backup.ts`        | todas as tabelas de dados           |
| `cifrarBackup`, `lerBackupCifrado`, `decifrarBackup`           | `backupCifrado.ts`      | nada (só o texto e a senha recebidos) |
| `senhaDoBackup`                                                | `senhaBackup.ts`        | `EXPO_PUBLIC_SENHA_BACKUP`          |
| `listarBackupsAutomaticos`, `lerBackupAutomatico`, `criarBackupManual` | `backupAutomatico.ts` | arquivos em `backups/`        |
| `enviarParaApi`, `consultarIa`                                 | `sincronizacaoApi.ts`   | rede (só lê o banco)                |
| `getApiConfig`, `saveApiConfig`                                | `settingsModel.ts`      | `settings` (`api_url`, `api_token`) |

## Testes

- `src/models/backup.test.ts`: export (schema, tabelas internas, descoberta pelo schema, resumo), round-trip (REAL,
  NULL, acentos, AUTOINCREMENT, FKs), sobrescrita, recusas antes de escrever, falha no meio e os reparos de backup
  antigo.
- `src/models/backupCifrado.test.ts`: forma do envelope, sal e nonce novos a cada arquivo, custo padrão, ida e volta
  (acentos, emoji e todos os restos de base64), senha errada, arquivo alterado ou cortado, acento composto ou
  separado na senha, envelope aberto e montado pelo `crypto` do Node, reconhecimento do envelope (JSON em claro, texto
  quebrado, chaves em outra ordem), recusas (versão, algoritmo, parâmetros do scrypt, base64) e o banco inteiro
  exportado, cifrado, decifrado e importado. Usa um custo baixo (N = 16) para não demorar.
- `src/models/senhaBackup.test.ts`: a variável definida, ausente, vazia e só com espaços.
- `src/models/backupAutomatico.test.ts`: gravação e rodízio, falhas, cópia antes das migrations, lista, leitura,
  recriar com backup e backup manual.
- `src/models/sincronizacaoApi.test.ts`: URL, requisições, erros, envio sem escrever no banco e a configuração em
  `settings`.

## Observações

- A chave da API fica gravada em texto puro na tabela `settings` e entra no backup. No arquivo exportado ela agora vai
  cifrada; nas cópias de `backups/` e no `POST /sync` continua em claro (S4 das Tarefas).
- Restaurar ou importar não grava uma cópia do banco atual antes: o aviso pede para exportar um backup antes.
- O custo do scrypt (`SCRYPT_PADRAO`) ainda não foi medido no aparelho, e o fluxo cifrado não foi testado no emulador
  nem no aparelho: só nos testes em Node e no bundle do Metro para Android (tarefa 12).
- A hora da exportação fica dentro do texto cifrado: o envelope não mostra de quando é o backup antes de abrir.
