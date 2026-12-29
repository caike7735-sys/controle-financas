/**
 * Deixa o Node rodar as regras do app (`src/lib`) sem React Native: resolve o atalho `@/` e os imports sem
 * extensão, e troca o `expo` (só o UUID v5) e as cores por versões simples.
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const SRC = new URL('../src/', import.meta.url);
const modulo = (codigo) => `data:text/javascript,${encodeURIComponent(codigo)}`;

const FALSOS = {
  expo: modulo(`
    import { createHash } from 'node:crypto';
    export const uuid = {
      v5(nome, espaco) {
        const h = createHash('sha1').update(Buffer.from(espaco.replaceAll('-', ''), 'hex')).update(nome).digest();
        h[6] = (h[6] & 0x0f) | 0x50;
        h[8] = (h[8] & 0x3f) | 0x80;
        return h.toString('hex', 0, 16).replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
      },
    };
  `),
  '@/components/ui': modulo(`export const cores = { neutroGrafico: '#888888' };`),
};

registerHooks({
  resolve(nome, contexto, seguinte) {
    if (FALSOS[nome]) return { url: FALSOS[nome], shortCircuit: true };
    const local = nome.startsWith('@/') ? new URL(nome.slice(2), SRC) : null;
    const relativo = nome.startsWith('.') ? new URL(nome, contexto.parentURL) : null;
    const url = local ?? relativo;
    if (url && existsSync(fileURLToPath(`${url.href}.ts`))) return seguinte(`${url.href}.ts`, contexto);
    return seguinte(nome, contexto);
  },
});
