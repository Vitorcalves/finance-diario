import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet, Button, Text, TextInput } from '../../../components/ui';
import type { Categoria } from '../../../models/categorias';
import { useTheme } from '../../../theme';

type CategoriaFormModalProps = {
  visivel: boolean;
  /** Categoria a renomear; `null` = categoria nova. */
  categoria: Categoria | null;
  onFechar: () => void;
  /** Devolve `true` quando a categoria foi salva, o que fecha o painel. */
  onSalvar: (nome: string, categoria: Categoria | null) => Promise<boolean>;
};

/**
 * Painel de cadastro e edicao de categoria.
 * A tela troca a `key` a cada abertura, entao o estado ja nasce certo.
 */
export default function CategoriaFormModal({
  visivel,
  categoria,
  onFechar,
  onSalvar,
}: CategoriaFormModalProps): React.ReactNode {
  const { sharedStyles } = useTheme();
  const [nome, setNome] = useState(categoria?.nome ?? '');
  const [salvando, setSalvando] = useState(false);

  const salvar = (): void => {
    void (async (): Promise<void> => {
      setSalvando(true);
      const salvou = await onSalvar(nome, categoria);
      setSalvando(false);

      if (salvou) {
        onFechar();
      }
    })();
  };

  return (
    <BottomSheet
      visivel={visivel}
      onFechar={onFechar}
      titulo={categoria ? 'Editar categoria' : 'Nova categoria'}
      subtitulo={categoria ? 'Os produtos continuam nesta categoria.' : undefined}
      rolavel={false}
      rodape={
        <View style={sharedStyles.actionsRow}>
          <Button label="Cancelar" variant="secondary" flex onPress={onFechar} />
          <Button label="Salvar" icon="checkmark" loading={salvando} flex onPress={salvar} />
        </View>
      }
    >
      <View style={sharedStyles.formGroup}>
        <Text style={sharedStyles.label}>Nome da categoria *</Text>
        <TextInput
          style={sharedStyles.input}
          placeholder="Ex.: Alimentação"
          value={nome}
          onChangeText={setNome}
          autoFocus={!categoria}
          returnKeyType="done"
          onSubmitEditing={salvar}
        />
      </View>
    </BottomSheet>
  );
}
