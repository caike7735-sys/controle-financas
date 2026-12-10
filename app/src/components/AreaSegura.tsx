import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

type Margens = { top: number; right: number; bottom: number; left: number };

/** Lê as margens do entalhe/tracinho direto do CSS (env(safe-area-inset-*)). */
function medirCss(): Margens {
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;' +
    'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);' +
    'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left)';
  document.body.appendChild(el);
  const c = window.getComputedStyle(el);
  const m = {
    top: parseFloat(c.paddingTop) || 0,
    right: parseFloat(c.paddingRight) || 0,
    bottom: parseFloat(c.paddingBottom) || 0,
    left: parseFloat(c.paddingLeft) || 0,
  };
  el.remove();
  return m;
}

/** App instalado no iPhone (tela de início): se o iOS informar 0, usa as medidas padrão. */
function comPadraoDoIphone(m: Margens): Margens {
  const ios = /iPhone|iPod/.test(navigator.userAgent);
  const instalado =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches;
  if (!ios || !instalado) return m;
  const comEntalhe = Math.max(window.screen.width, window.screen.height) >= 812;
  return {
    ...m,
    top: Math.max(m.top, comEntalhe ? 47 : 20),
    bottom: Math.max(m.bottom, comEntalhe ? 34 : 0),
  };
}

function medir(): Margens {
  return comPadraoDoIphone(medirCss());
}

/**
 * No navegador/PWA, garante as margens de entalhe e do tracinho de "home" do iPhone
 * para cabeçalhos e barra de abas (a biblioteca às vezes informa 0 no app instalado).
 * No Android/iOS nativo não faz nada.
 */
export function AreaSegura({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return <AreaSeguraWeb>{children}</AreaSeguraWeb>;
}

function AreaSeguraWeb({ children }: { children: ReactNode }) {
  const lib = useSafeAreaInsets();
  const [css, setCss] = useState<Margens>(medir);

  useEffect(() => {
    const atualizar = () => setCss(medir());
    window.addEventListener('resize', atualizar);
    window.addEventListener('orientationchange', atualizar);
    // O iOS às vezes só informa as margens depois que o app termina de abrir.
    const timers = [setTimeout(atualizar, 300), setTimeout(atualizar, 1500)];
    return () => {
      window.removeEventListener('resize', atualizar);
      window.removeEventListener('orientationchange', atualizar);
      timers.forEach(clearTimeout);
    };
  }, []);

  const valor = useMemo(
    () => ({
      top: Math.max(lib.top, css.top),
      right: Math.max(lib.right, css.right),
      bottom: Math.max(lib.bottom, css.bottom),
      left: Math.max(lib.left, css.left),
    }),
    [lib.top, lib.right, lib.bottom, lib.left, css.top, css.right, css.bottom, css.left],
  );

  return <SafeAreaInsetsContext.Provider value={valor}>{children}</SafeAreaInsetsContext.Provider>;
}
