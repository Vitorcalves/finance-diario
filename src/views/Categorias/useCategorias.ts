import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useToast } from '../../components/ui';
import { v4 as uuidv4 } from 'uuid';
import {
  type Categoria,
  deleteCategoriaById,
  insertCategoria,
  listCategorias,
  updateCategoria,
} from '../../models/categorias';
import { NomeRepetidoError } from '../../models/nomeRepetido';

export type UseCategorias = {
  categorias: Categoria[];
  loading: boolean;
  /**
   * Cria a categoria ou, com `categoriaEditando`, troca o nome dela (os
   * produtos continuam ligados). Devolve `true` quando deu certo.
   */
  salvar: (nome: string, categoriaEditando: Categoria | null) => Promise<boolean>;
  deletar: (categoria: Categoria) => void;
};

/** Acesso ao cadastro de categorias. */
export function useCategorias(): UseCategorias {
  const toast = useToast();
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);

  const carregar = useCallback(async (): Promise<void> => {
    try {
      const categoriasDoBanco = await listCategorias();
      setCategorias(categoriasDoBanco);
    } catch (error: unknown) {
      console.error('Erro ao carregar categorias:', error);
      Alert.alert('Erro', 'Não foi possível carregar as categorias');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar]),
  );

  const salvar = useCallback(
    async (nome: string, categoriaEditando: Categoria | null): Promise<boolean> => {
      const nomeLimpo = nome.trim();

      if (!nomeLimpo) {
        Alert.alert('Erro', 'Nome da categoria é obrigatório');
        return false;
      }

      try {
        if (categoriaEditando) {
          await updateCategoria({ id: categoriaEditando.id, nome: nomeLimpo });
        } else {
          await insertCategoria({
            id: uuidv4(),
            nome: nomeLimpo,
            created_at: new Date().toISOString(),
          });
        }

        await carregar();
        toast.mostrar(categoriaEditando ? 'Categoria atualizada' : 'Categoria adicionada');
        return true;
      } catch (error: unknown) {
        if (error instanceof NomeRepetidoError) {
          Alert.alert('Nome repetido', error.message);
        } else {
          console.error('Erro ao salvar categoria:', error);
          Alert.alert('Erro', 'Não foi possível salvar a categoria');
        }

        return false;
      }
    },
    [carregar, toast],
  );

  const deletar = useCallback(
    (categoria: Categoria): void => {
      Alert.alert(
        'Excluir categoria',
        `Deseja excluir "${categoria.nome}"? Ela sai do cadastro e dos produtos em que está marcada. Os produtos continuam.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Excluir',
            style: 'destructive',
            onPress: (): void => {
              void (async (): Promise<void> => {
                try {
                  await deleteCategoriaById(categoria.id);
                  await carregar();
                  toast.mostrar('Categoria excluída');
                } catch (error: unknown) {
                  console.error('Erro ao deletar categoria:', error);
                  Alert.alert('Erro', 'Não foi possível excluir a categoria');
                }
              })();
            },
          },
        ],
      );
    },
    [carregar, toast],
  );

  return { categorias, loading, salvar, deletar };
}
