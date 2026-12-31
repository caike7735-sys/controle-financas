import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

import { AreaSegura } from '@/components/AreaSegura';
import { Botao, Carregando, cores, escuroAtivo } from '@/components/ui';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { DadosProvider, useDados } from '@/contexts/DadosContext';
import { useLimiteAbertura } from '@/lib/abertura';

// Telas empilhadas (formulários): no escuro, cabeçalho da cor do fundo; no claro, azul.
const fundoCabecalho = escuroAtivo ? cores.barraNavegacao : cores.primaria;

function Navegacao() {
  const { sessao, carregando } = useAuth();
  const { pronto, falhaLeitura, tentarLer } = useDados();
  useLimiteAbertura(!carregando && (!sessao || pronto || falhaLeitura));
  if (carregando) return <Carregando />;
  if (sessao && falhaLeitura) {
    return (
      <View style={s.falha}>
        <Text style={s.falhaTexto}>
          Não foi possível ler os dados salvos neste aparelho. Nada foi apagado. Libere espaço, se a memória estiver
          cheia, e tente de novo.
        </Text>
        <Botao titulo="Tentar de novo" onPress={tentarLer} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={sessao || escuroAtivo ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: fundoCabecalho },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: cores.fundo },
        }}
      >
        <Stack.Protected guard={!!sessao}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="transacao" options={{ title: 'Transação' }} />
          <Stack.Screen name="divida" options={{ title: 'Dívida' }} />
          <Stack.Screen name="pessoa" options={{ title: 'Pessoa' }} />
          <Stack.Screen name="cofre" options={{ title: 'Cofre' }} />
          <Stack.Screen name="fixo" options={{ title: 'Conta fixa' }} />
        </Stack.Protected>
        <Stack.Protected guard={!sessao}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AreaSegura>
      <AuthProvider>
        <DadosProvider>
          <Navegacao />
        </DadosProvider>
      </AuthProvider>
    </AreaSegura>
  );
}

const s = StyleSheet.create({
  falha: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: cores.fundo },
  falhaTexto: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: cores.texto },
});
