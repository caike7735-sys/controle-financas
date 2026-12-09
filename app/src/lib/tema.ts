/**
 * Tema claro/escuro. A escolha é lida de forma síncrona ao abrir o app (as cores
 * são fixadas nos estilos); ao trocar, o app é recarregado.
 */
import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Appearance, Platform } from 'react-native';

export type Tema = 'claro' | 'escuro';

const CHAVE = 'tema';
const web = Platform.OS === 'web';

function lerPreferencia(): Tema | null {
  try {
    const v = web ? globalThis.localStorage?.getItem(CHAVE) : SecureStore.getItem(CHAVE);
    return v === 'claro' || v === 'escuro' ? v : null;
  } catch {
    return null;
  }
}

/** Preferência salva; sem preferência, segue o tema do aparelho. */
export const temaAtual: Tema = lerPreferencia() ?? (Appearance.getColorScheme() === 'dark' ? 'escuro' : 'claro');

export async function trocarTema(tema: Tema): Promise<void> {
  if (web) {
    globalThis.localStorage?.setItem(CHAVE, tema);
    window.location.reload();
    return;
  }
  await SecureStore.setItemAsync(CHAVE, tema);
  await reloadAppAsync();
}
