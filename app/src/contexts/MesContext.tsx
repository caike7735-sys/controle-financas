import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';

import { somarMeses } from '@/lib/assinaturas';
import { dataIso } from '@/lib/formato';
import { useDados } from './DadosContext';

interface MesValor {
  ano: number;
  mes: number; // 0-11
  mudarMes: (delta: number) => void;
}

const MesContext = createContext<MesValor | null>(null);

/** Mês selecionado, compartilhado entre Início e Extrato. */
export function MesProvider({ children }: { children: ReactNode }) {
  useDados(); // a cada sincronização confere de novo o mês (virada com o app aberto, relógio corrigido)
  const mesAtual = dataIso().slice(0, 7);
  const [escolhido, setEscolhido] = useState<string | null>(null); // null = acompanha o mês atual
  const mudarMes = useCallback(
    (delta: number) => {
      setEscolhido((m) => {
        const novo = somarMeses(m ?? mesAtual, delta);
        return novo === mesAtual ? null : novo;
      });
    },
    [mesAtual],
  );
  const [ano, mes] = (escolhido ?? mesAtual).split('-').map(Number);
  const valor = useMemo(() => ({ ano, mes: mes - 1, mudarMes }), [ano, mes, mudarMes]);
  return <MesContext.Provider value={valor}>{children}</MesContext.Provider>;
}

export function useMes(): MesValor {
  const ctx = useContext(MesContext);
  if (!ctx) throw new Error('useMes fora do MesProvider');
  return ctx;
}
