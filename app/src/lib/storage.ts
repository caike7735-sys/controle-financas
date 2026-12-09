import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { Sessao } from './types';

const CHAVE_SESSAO = 'sessao';
const web = Platform.OS === 'web';

// Sessão (token): SecureStore no Android/iOS nativo; armazenamento do navegador no PWA.
export async function lerSessao(): Promise<Sessao | null> {
  const bruto = web ? await AsyncStorage.getItem(CHAVE_SESSAO) : await SecureStore.getItemAsync(CHAVE_SESSAO);
  try {
    return bruto ? (JSON.parse(bruto) as Sessao) : null;
  } catch {
    return null;
  }
}

export async function salvarSessao(sessao: Sessao): Promise<void> {
  const bruto = JSON.stringify(sessao);
  if (web) await AsyncStorage.setItem(CHAVE_SESSAO, bruto);
  else await SecureStore.setItemAsync(CHAVE_SESSAO, bruto);
}

export async function apagarSessao(): Promise<void> {
  if (web) await AsyncStorage.removeItem(CHAVE_SESSAO);
  else await SecureStore.deleteItemAsync(CHAVE_SESSAO);
}

// Dados financeiros locais, separados por usuário.
export async function lerDados<T>(usuarioId: string): Promise<T | null> {
  const bruto = await AsyncStorage.getItem(`dados:${usuarioId}`);
  try {
    return bruto ? (JSON.parse(bruto) as T) : null;
  } catch {
    return null;
  }
}

export async function salvarDados(usuarioId: string, dados: unknown): Promise<void> {
  await AsyncStorage.setItem(`dados:${usuarioId}`, JSON.stringify(dados));
}
