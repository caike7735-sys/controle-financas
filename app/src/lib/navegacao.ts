import { Href, router } from 'expo-router';

/** Volta para a tela anterior (ou para `destino`, se o app foi aberto direto nesta tela). */
export function voltar(destino: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(destino);
}
