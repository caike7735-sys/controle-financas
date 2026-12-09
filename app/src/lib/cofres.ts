import { paraCentavos } from './formato';
import type { MovimentoCofre } from './types';

/** Saldo de cada cofre em centavos (guardar − retirar). */
export function saldosDosCofres(movimentos: MovimentoCofre[]): Record<string, number> {
  const saldos: Record<string, number> = {};
  for (const m of movimentos) {
    saldos[m.cofre_id] = (saldos[m.cofre_id] ?? 0) + (m.tipo === 'guardar' ? 1 : -1) * paraCentavos(m.valor);
  }
  return saldos;
}

/** Progresso 0..1 em relação à meta (null se não há meta). */
export function progresso(saldo: number, meta: string | null): number | null {
  if (!meta) return null;
  const alvo = paraCentavos(meta);
  return alvo > 0 ? Math.min(Math.max(saldo / alvo, 0), 1) : null;
}
