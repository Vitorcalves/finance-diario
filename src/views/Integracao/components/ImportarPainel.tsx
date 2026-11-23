import { View } from 'react-native';
import { Button, Text } from '../../../components/ui';
import type { BackupAutomatico } from '../../../models/backupAutomatico';
import { fontSize, makeStyles, spacing, useTheme } from '../../../theme';
import type { PedidoDeSenha, PreviaImportacao } from '../types';
import Aviso from './Aviso';
import BackupsAutomaticos from './BackupsAutomaticos';
import CaixaJson from './CaixaJson';
import ResumoTabelas from './ResumoTabelas';
import SenhaDoBackup from './SenhaDoBackup';

type ImportarPainelProps = {
  texto: string;
  onChangeTexto: (texto: string) => void;
  previa: PreviaImportacao | null;
  /** Enquanto o banco e sobrescrito. */
  carregando: boolean;
  /** Enquanto o texto e validado; no backup cifrado, inclui decifrar. */
  validando: boolean;
  onValidar: () => void;
  onImportar: () => void;
  onLimpar: () => void;
  /** Abre o seletor de arquivos do sistema e joga o conteúdo em `onChangeTexto`. */
  onEscolherArquivo: () => void;
  /** Preenchido quando o backup cifrado precisa de uma senha digitada. */
  pedidoDeSenha: PedidoDeSenha | null;
  senha: string;
  onChangeSenha: (senha: string) => void;
  onAbrirComSenha: () => void;
  /** Copias feitas antes das migrations; `null` enquanto a pasta e lida. */
  backupsAutomaticos: BackupAutomatico[] | null;
  erroBackupsAutomaticos: string | null;
  /** Nome do backup automatico sendo lido ou restaurado. */
  backupEmUso: string | null;
  onRestaurarBackup: (backup: BackupAutomatico) => void;
};

const formatarDataHora = (iso: string): string => {
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? iso : data.toLocaleString('pt-BR');
};

/**
 * Aba de importacao: restaura um backup automatico, ou cola/escolhe um arquivo
 * JSON (cifrado ou em claro), valida e sobrescreve o banco.
 */
export default function ImportarPainel({
  texto,
  onChangeTexto,
  previa,
  carregando,
  validando,
  onValidar,
  onImportar,
  onLimpar,
  onEscolherArquivo,
  pedidoDeSenha,
  senha,
  onChangeSenha,
  onAbrirComSenha,
  backupsAutomaticos,
  erroBackupsAutomaticos,
  backupEmUso,
  onRestaurarBackup,
}: ImportarPainelProps): React.ReactNode {
  const { sharedStyles } = useTheme();
  const styles = useStyles();
  const ocupado = carregando || validando;

  return (
    <View style={styles.painel}>
      <Aviso titulo="Substitui todo o banco">
        Os dados atuais são apagados e trocados pelos do JSON. Exporte um backup antes. Se algo
        falhar durante a carga, nada é gravado.
      </Aviso>

      <BackupsAutomaticos
        backups={backupsAutomaticos}
        erro={erroBackupsAutomaticos}
        emUso={backupEmUso}
        bloqueado={ocupado}
        onRestaurar={onRestaurarBackup}
      />

      {/* Atalho: escolhe um .json do dispositivo e preenche a caixa abaixo. */}
      <Button
        label="Escolher arquivo .json"
        variant="secondary"
        onPress={onEscolherArquivo}
        disabled={ocupado}
      />

      <CaixaJson
        valor={texto}
        onChangeText={onChangeTexto}
        placeholder="Cole aqui o JSON gerado na aba Exportar (ou escolha um arquivo acima)"
      />

      <View style={sharedStyles.actionsRow}>
        <Button
          label={validando ? 'Validando...' : 'Validar JSON'}
          variant="secondary"
          flex
          onPress={onValidar}
          disabled={ocupado || texto.trim().length === 0}
        />
        <Button
          label="Limpar"
          variant="secondary"
          flex
          onPress={onLimpar}
          disabled={ocupado || texto.length === 0}
        />
      </View>

      {pedidoDeSenha === null ? null : (
        <SenhaDoBackup
          pedido={pedidoDeSenha}
          senha={senha}
          onChangeSenha={onChangeSenha}
          abrindo={validando}
          bloqueado={carregando}
          onAbrir={onAbrirComSenha}
        />
      )}

      {previa !== null ? (
        <>
          <ResumoTabelas titulo="Registros que serão gravados" itens={previa.resumo} />

          <View style={styles.metadados}>
            <Text style={styles.metadado}>
              Origem exportada em {formatarDataHora(previa.exportadoEm)}
            </Text>
            <Text style={styles.metadado}>Schema {previa.schemaVersion}</Text>
            {previa.cifrado ? (
              <Text style={styles.metadado}>Backup cifrado, aberto com a senha</Text>
            ) : null}
          </View>

          <Button
            label={carregando ? 'Sobrescrevendo...' : 'Sobrescrever banco'}
            variant="danger"
            onPress={onImportar}
            disabled={carregando}
          />
        </>
      ) : pedidoDeSenha === null ? (
        <Text style={sharedStyles.sectionHint}>
          Valide o JSON para conferir o que será gravado antes de sobrescrever. O backup cifrado é
          aberto com a senha do app; se ela não abrir, a tela pede a senha usada na exportação.
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  painel: {
    gap: spacing.md,
  },
  metadados: {
    gap: 2,
  },
  metadado: {
    fontSize: fontSize.caption,
    color: colors.textSubtle,
  },
}));
