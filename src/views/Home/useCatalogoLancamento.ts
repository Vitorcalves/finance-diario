import { useCallback, useState } from 'react';
import {
  type CategoriaLancamento,
  listCategoriasLancamento,
  ultimaCategoriaPorEmpresa,
} from '../../models/categoriasLancamento';
import { type Conta, listContasPorTipo } from '../../models/contas';
import { type Empresa, listCategoriasPorEmpresa, listEmpresas } from '../../models/empresas';
import { listMarcas, type Marca } from '../../models/marcas';
import { deleteModelo, listModelos, type ModeloLancamento } from '../../models/modelosLancamento';
import { listProdutos, type Produto } from '../../models/produtos';
import { listProdutoVariantes, type ProdutoVariantes } from '../../models/produtoVariantes';
import { listTags, type Tag } from '../../models/tags';
import { listLancamentosRecentes } from '../../models/transacoesModel';
import { agruparDescricoes, type DescricaoUsada } from '../../utils/sugestoesDescricao';

export type CatalogoLancamento = {
  /** Empresas, produtos e variantes ativos: o que da para escolher num lancamento novo. */
  empresas: Empresa[];
  produtos: Produto[];
  variantes: ProdutoVariantes[];
  /** Com as excluidas: so dao nome as variantes, nao ha seletor de marca aqui. */
  marcas: Marca[];
  categorias: CategoriaLancamento[];
  /** Contas caixa e cartao ativas: para onde (ou para qual fatura) o dinheiro vai. */
  contas: Conta[];
  /** Categoria usada por ultimo em cada empresa, para sugerir ao escolher a empresa. */
  categoriaPorEmpresa: Map<string, string>;
  /**
   * Categorias vinculadas a cada empresa no cadastro: com a categoria
   * escolhida, o seletor de empresa lista so as dela.
   */
  categoriasDaEmpresa: Map<string, string[]>;
  /** Tags de evento, em ordem alfabetica. */
  tags: Tag[];
  /** Descricoes ja lancadas, para o autocompletar da descricao (tarefa F4). */
  descricoes: DescricaoUsada[];
  /** Modelos de lancamento (tarefa F3), o mais usado primeiro. */
  modelos: ModeloLancamento[];
  /** Apaga o modelo e o tira da lista. */
  removerModelo: (id: string) => Promise<void>;
  /** Poe na lista uma tag criada agora no formulario, sem recarregar tudo. */
  incluirTag: (tag: Tag) => void;
  /** Recarrega os cadastros - chamado ao abrir o formulario. */
  carregar: () => void;
};

/** Cadastros auxiliares usados pelo formulario de lancamento. */
export function useCatalogoLancamento(): CatalogoLancamento {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [variantes, setVariantes] = useState<ProdutoVariantes[]>([]);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [categorias, setCategorias] = useState<CategoriaLancamento[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [categoriaPorEmpresa, setCategoriaPorEmpresa] = useState<Map<string, string>>(new Map());
  const [categoriasDaEmpresa, setCategoriasDaEmpresa] = useState<Map<string, string[]>>(new Map());
  const [tags, setTags] = useState<Tag[]>([]);
  const [descricoes, setDescricoes] = useState<DescricaoUsada[]>([]);
  const [modelos, setModelos] = useState<ModeloLancamento[]>([]);

  const carregar = useCallback((): void => {
    void (async (): Promise<void> => {
      try {
        const [
          empresasDoBanco,
          produtosDoBanco,
          variantesDoBanco,
          marcasDoBanco,
          categoriasDoBanco,
          caixasDoBanco,
          cartoesDoBanco,
          categoriaPorEmpresaDoBanco,
          categoriasDaEmpresaDoBanco,
          tagsDoBanco,
          recentesDoBanco,
          modelosDoBanco,
        ] = await Promise.all([
          listEmpresas(),
          listProdutos(),
          listProdutoVariantes(),
          // Com as excluidas: a variante que ja usa a marca continua com ela no rotulo.
          listMarcas({ comExcluidos: true }),
          listCategoriasLancamento(),
          listContasPorTipo('caixa'),
          listContasPorTipo('cartao'),
          ultimaCategoriaPorEmpresa(),
          listCategoriasPorEmpresa(),
          listTags(),
          listLancamentosRecentes(),
          listModelos(),
        ]);

        setEmpresas(empresasDoBanco);
        setProdutos(produtosDoBanco);
        setVariantes(variantesDoBanco);
        setMarcas(marcasDoBanco);
        setCategorias(categoriasDoBanco);
        setContas([...caixasDoBanco, ...cartoesDoBanco]);
        setCategoriaPorEmpresa(categoriaPorEmpresaDoBanco);
        setCategoriasDaEmpresa(categoriasDaEmpresaDoBanco);
        setTags(tagsDoBanco);
        setDescricoes(agruparDescricoes(recentesDoBanco));
        setModelos(modelosDoBanco);
      } catch (error: unknown) {
        console.error('Erro ao carregar dados do lancamento', error);
      }
    })();
  }, []);

  const incluirTag = useCallback((tag: Tag): void => {
    setTags((atuais) =>
      [...atuais.filter((atual) => atual.id !== tag.id), tag].sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }),
      ),
    );
  }, []);

  const removerModelo = useCallback(async (id: string): Promise<void> => {
    await deleteModelo(id);
    setModelos((atuais) => atuais.filter((modelo) => modelo.id !== id));
  }, []);

  return {
    empresas,
    produtos,
    variantes,
    marcas,
    categorias,
    contas,
    categoriaPorEmpresa,
    categoriasDaEmpresa,
    tags,
    descricoes,
    modelos,
    removerModelo,
    incluirTag,
    carregar,
  };
}
