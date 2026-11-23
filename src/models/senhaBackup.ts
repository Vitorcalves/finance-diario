/**
 * Senha que cifra o backup exportado em Integracao › Exportar.
 *
 * Unico ponto do app que le a variavel. O nome vai por extenso de proposito: o
 * Metro so troca `process.env.EXPO_PUBLIC_...` pelo valor quando a expressao
 * aparece inteira no codigo. `process.env[nome]` ou desestruturar o
 * `process.env` devolve `undefined` no app.
 *
 * O valor vem do `.env.local` (fora do git; modelo em `.env.example`) e entra
 * no bundle na hora do build: trocar a senha pede `npx expo start --clear` e,
 * no app instalado, um build novo.
 */
export const senhaDoBackup = (): string | null => {
  // Os tipos do Expo dao `any` a qualquer chave do `process.env`; como
  // `unknown`, o valor so e usado depois de conferido.
  const senha: unknown = process.env.EXPO_PUBLIC_SENHA_BACKUP;

  return typeof senha === 'string' && senha.trim() !== '' ? senha : null;
};
