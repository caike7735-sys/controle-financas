import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/AuthContext';
import { StatusSync, useDados } from '@/contexts/DadosContext';
import { useMes } from '@/contexts/MesContext';
import { MESES } from '@/lib/formato';
import { cores, Degrade } from './ui';

function infoStatus(status: StatusSync, pendentes: number): { icone: keyof typeof Ionicons.glyphMap; texto: string } {
  if (status === 'sincronizando') return { icone: 'sync', texto: 'Sincronizando…' };
  if (status === 'offline') {
    return { icone: 'cloud-offline-outline', texto: pendentes ? `Offline · ${pendentes} pendente(s) no aparelho` : 'Offline' };
  }
  if (status === 'erro') return { icone: 'alert-circle-outline', texto: 'Erro ao sincronizar · toque para tentar' };
  if (pendentes) return { icone: 'cloud-upload-outline', texto: `${pendentes} alteração(ões) para sincronizar` };
  return { icone: 'cloud-done-outline', texto: 'Sincronizado' };
}

/** Cabeçalho azul: status de sync (ou voltar), navegação por mês (ou título) e sair. */
export function Cabecalho({ titulo, comMes = false, aoVoltar }: { titulo?: string; comMes?: boolean; aoVoltar?: () => void }) {
  const insets = useSafeAreaInsets();
  const { sair } = useAuth();
  const { status, qtdPendentes, sincronizar } = useDados();
  const { ano, mes, mudarMes } = useMes();
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const info = infoStatus(status, qtdPendentes);

  function aoSair() {
    if (confirmarSaida) return sair();
    setConfirmarSaida(true);
    setTimeout(() => setConfirmarSaida(false), 5000);
  }

  return (
    <View style={[s.cabecalho, { paddingTop: insets.top + 10 }]}>
      <Degrade />
      <View style={s.linha}>
        {aoVoltar ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={aoVoltar} hitSlop={8} style={s.botaoIcone}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Sincronizar agora" onPress={sincronizar} hitSlop={8} style={s.botaoIcone}>
            <Ionicons name={info.icone} size={22} color="#FFFFFF" />
          </Pressable>
        )}

        {comMes ? (
          <View style={s.mes}>
            <Pressable accessibilityLabel="Mês anterior" onPress={() => mudarMes(-1)} hitSlop={10} style={s.botaoIcone}>
              <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
            </Pressable>
            <Text style={s.titulo}>
              {MESES[mes]}
              {ano !== new Date().getFullYear() ? ` ${ano}` : ''}
            </Text>
            <Pressable accessibilityLabel="Próximo mês" onPress={() => mudarMes(1)} hitSlop={10} style={s.botaoIcone}>
              <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : (
          <Text style={s.titulo}>{titulo}</Text>
        )}

        <Pressable accessibilityRole="button" accessibilityLabel="Sair da conta" onPress={aoSair} hitSlop={8} style={s.botaoIcone}>
          <Ionicons name="log-out-outline" size={22} color="#FFFFFF" />
        </Pressable>
      </View>
      <Text style={s.status} numberOfLines={1}>
        {confirmarSaida ? 'Toque de novo em ⟶ para sair da conta' : info.texto}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  cabecalho: { backgroundColor: cores.degradeInicio, paddingHorizontal: 12, paddingBottom: 44, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mes: { flexDirection: 'row', alignItems: 'center' },
  botaoIcone: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  titulo: { color: '#FFFFFF', fontSize: 19, fontWeight: '700', minWidth: 110, textAlign: 'center' },
  status: { color: 'rgba(255,255,255,0.85)', fontSize: 12, textAlign: 'center', marginTop: 2 },
});
