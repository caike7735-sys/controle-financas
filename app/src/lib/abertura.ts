/**
 * Tela de abertura (splash). No APK é a nativa (plugin expo-splash-screen no app.json);
 * no PWA é a `#abertura` do public/index.html. Fica visível até a primeira tela estar
 * completa, para não aparecer tela vazia, indicador de carregamento ou ícones faltando.
 */
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const web = Platform.OS === 'web';
let encerrada = false;

if (!web) {
  SplashScreen.preventAutoHideAsync().catch(() => {});
  SplashScreen.setOptions({ duration: 300, fade: true });
}

function encerrarAbertura() {
  if (encerrada) return;
  encerrada = true;
  if (!web) {
    SplashScreen.hide();
    return;
  }
  const fechar = () => (globalThis as { fecharAbertura?: () => void }).fecharAbertura?.();
  // Espera a fonte dos ícones (no máximo 1 s) para a tela já surgir completa.
  Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1000))]).then(fechar, fechar);
}

/** A tela que chama está completa quando `pronta` for true: encerra a abertura. */
export function useFimAbertura(pronta: boolean) {
  useEffect(() => {
    if (!pronta) return;
    const quadro = requestAnimationFrame(encerrarAbertura);
    return () => cancelAnimationFrame(quadro);
  }, [pronta]);
}

/** Garantia: telas que não avisam (formulários abertos direto) ou falha ao ler os dados não prendem a abertura. */
export function useLimiteAbertura(dadosProntos: boolean) {
  useEffect(() => {
    const limite = setTimeout(encerrarAbertura, dadosProntos ? 1500 : 8000);
    return () => clearTimeout(limite);
  }, [dadosProntos]);
}
