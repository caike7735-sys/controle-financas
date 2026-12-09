import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';

interface MesValor {
  ano: number;
  mes: number; // 0-11
  mudarMes: (delta: number) => void;
}

const MesContext = createContext<MesValor | null>(null);

/** Mês selecionado, compartilhado entre Início e Extrato. */
export function MesProvider({ children }: { children: ReactNode }) {
  const [atual, setAtual] = useState(() => {
    const d = new Date();
    return { ano: d.getFullYear(), mes: d.getMonth() };
  });
  const mudarMes = useCallback((delta: number) => {
    setAtual(({ ano, mes }) => {
      const d = new Date(ano, mes + delta, 1);
      return { ano: d.getFullYear(), mes: d.getMonth() };
    });
  }, []);
  const valor = useMemo(() => ({ ...atual, mudarMes }), [atual, mudarMes]);
  return <MesContext.Provider value={valor}>{children}</MesContext.Provider>;
}

export function useMes(): MesValor {
  const ctx = useContext(MesContext);
  if (!ctx) throw new Error('useMes fora do MesProvider');
  return ctx;
}
