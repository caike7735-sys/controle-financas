import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORTA_API = 8000;

/**
 * Endereço da API:
 * 1. EXPO_PUBLIC_API_URL (produção / build).
 * 2. Em desenvolvimento: mesmo IP do PC que roda o Expo (Expo Go no celular) ou do navegador.
 */
function descobrirApiUrl(): string {
  const configurada = process.env.EXPO_PUBLIC_API_URL;
  if (configurada) return configurada.replace(/\/+$/, '');

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:${PORTA_API}`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${PORTA_API}`;
}

export const API_URL = descobrirApiUrl();
