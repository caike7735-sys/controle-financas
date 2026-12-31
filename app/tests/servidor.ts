/** Servidor de mentira para as simulações: as mesmas regras do `POST /sync` da API (backend/app/routers/sync.py). */
import { COLECOES, type MapaGenerico, porColecao, type Registro } from '../src/lib/estado';
import type { NomeColecao, RespostaSync } from '../src/lib/types';

const ms = (iso: string) => new Date(iso).getTime();

export class Servidor {
  versao = 0;
  dados = porColecao(() => ({}) as MapaGenerico);
  versoes = new Map<string, number>();

  async sincronizar(desde: number, enviados: Record<NomeColecao, Registro[]>, agora: number): Promise<RespostaSync> {
    if (COLECOES.some((c) => enviados[c].length)) this.versao++;
    for (const c of COLECOES) {
      for (const r of enviados[c]) {
        const salvo = this.dados[c][r.id];
        const quando = Math.min(ms(r.modificado_em), agora);
        this.versoes.set(r.id, this.versao);
        if (salvo && quando < ms(salvo.modificado_em) && ms(salvo.modificado_em) <= agora) continue;
        this.dados[c][r.id] = { ...r, modificado_em: new Date(quando).toISOString() };
      }
    }
    const novos = Object.fromEntries(
      COLECOES.map((c) => [c, Object.values(this.dados[c]).filter((r) => this.versoes.get(r.id)! > desde)]),
    );
    const resposta = { versao: this.versao, reset: false, ignorados: [], agora: new Date(agora).toISOString() };
    return { ...resposta, ...novos } as RespostaSync;
  }
}
