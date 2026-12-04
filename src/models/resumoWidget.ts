import dayjs from 'dayjs';
import { projetarMes } from '../utils/projecaoMes';
import { listContasComSaldo, somarPorTipo } from './contas';
import { listTransacoes } from './transacoesModel';

/** O que o widget da tela inicial mostra (tarefa F6). */
export type ResumoWidget = {
  /** Soma dos caixas ativos, o "Saldo atual" da Home. */
  saldo: number;
  /** Gasto do mes ate hoje, o mesmo da Home (compra no cartao entra). */
  gastoMes: number;
  /** YYYY-MM-DD do dia em que o resumo foi calculado. */
  hoje: string;
};

/** Mesmas contas da Home, para o widget e a Home nunca mostrarem numeros diferentes. */
export const calcularResumoWidget = async (
  hoje: string = dayjs().format('YYYY-MM-DD'),
): Promise<ResumoWidget> => {
  const dia = dayjs(hoje);
  const [contas, transacoesMes] = await Promise.all([
    listContasComSaldo(hoje),
    listTransacoes(
      dia.startOf('month').format('YYYY-MM-DD'),
      dia.endOf('month').format('YYYY-MM-DD'),
      {
        fluxoGastos: true,
      },
    ),
  ]);
  const projecao = projetarMes(transacoesMes, {
    hoje,
    situacao: 'corrente',
    diasDecorridos: dia.date(),
    diasNoMes: dia.daysInMonth(),
  });

  return { saldo: somarPorTipo(contas).caixaDisponivel, gastoMes: projecao.gastoRealizado, hoje };
};
