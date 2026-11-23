import { View } from 'react-native';
import { Button, Text, TextInput } from '../../../components/ui';
import { fontSize, makeStyles, useTheme } from '../../../theme';
import type { PedidoDeSenha } from '../types';

type SenhaDoBackupProps = {
  /** Por que a senha esta sendo pedida; escolhe a explicacao. */
  pedido: PedidoDeSenha;
  senha: string;
  onChangeSenha: (senha: string) => void;
  /** Enquanto a senha digitada e testada. */
  abrindo: boolean;
  /** Bloqueia o campo e o botao, ex.: durante a sobrescrita do banco. */
  bloqueado: boolean;
  onAbrir: () => void;
};

const EXPLICACAO: Record<PedidoDeSenha, string> = {
  sem_senha_no_app:
    'Este backup está cifrado, e o app foi gerado sem a senha do backup. Informe a senha usada ' +
    'na exportação.',
  senha_do_app_nao_abre:
    'A senha atual do app não abriu este backup. Ele deve ter sido feito com uma senha antiga: ' +
    'informe a senha usada na exportação.',
  senha_incorreta:
    'Essa senha não abriu o backup. Confira a senha; se ela estiver certa, o arquivo foi ' +
    'alterado ou está incompleto.',
};

/**
 * Pedido de senha do Importar, para o backup cifrado que a senha do app nao
 * abre. A senha digitada fica so na memoria da tela.
 */
export default function SenhaDoBackup({
  pedido,
  senha,
  onChangeSenha,
  abrindo,
  bloqueado,
  onAbrir,
}: SenhaDoBackupProps): React.ReactNode {
  const { colors, sharedStyles } = useTheme();
  const styles = useStyles();
  const ocupado = abrindo || bloqueado;
  const podeAbrir = !ocupado && senha.length > 0;

  return (
    <View style={sharedStyles.card}>
      <Text style={sharedStyles.sectionTitle}>Backup cifrado</Text>
      <Text style={pedido === 'senha_incorreta' ? styles.erro : sharedStyles.sectionHint}>
        {EXPLICACAO[pedido]}
      </Text>

      <View>
        <Text style={sharedStyles.label}>Senha do backup</Text>
        <TextInput
          style={sharedStyles.input}
          value={senha}
          onChangeText={onChangeSenha}
          placeholder="Senha usada na exportação"
          placeholderTextColor={colors.textSubtle}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          editable={!ocupado}
          returnKeyType="done"
          onSubmitEditing={(): void => {
            if (podeAbrir) onAbrir();
          }}
        />
      </View>

      <Button
        label={abrindo ? 'Abrindo...' : 'Abrir backup'}
        onPress={onAbrir}
        loading={abrindo}
        disabled={!abrindo && !podeAbrir}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  erro: {
    fontSize: fontSize.caption,
    color: colors.danger,
  },
}));
