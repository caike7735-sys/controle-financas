import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** API publicada (Render, HTTPS). */
const API_PRODUCAO = 'https://controle-financas-api-10c3.onrender.com';
const PORTA_API_LOCAL = 8000;

/**
 * Endereço da API:
 * 1. EXPO_PUBLIC_API_URL, se definida (ex.: no arquivo app/.env).
 * 2. App final (APK / PWA publicado): API de produção.
 * 3. Desenvolvimento sem .env: API local no PC que roda o Expo (porta 8000).
 */
function descobrirApiUrl(): string {
  const configurada = process.env.EXPO_PUBLIC_API_URL;
  if (configurada) return configurada.replace(/\/+$/, '');
  if (!__DEV__) return API_PRODUCAO;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:${PORTA_API_LOCAL}`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${PORTA_API_LOCAL}`;
}

export const API_URL = descobrirApiUrl();
