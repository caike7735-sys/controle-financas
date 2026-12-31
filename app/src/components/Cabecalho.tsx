import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/AuthContext';
import { StatusSync, useDados } from '@/contexts/DadosContext';
import { useMes } from '@/contexts/MesContext';
import { useFimAbertura } from '@/lib/abertura';
import { MESES } from '@/lib/formato';
import { cores, Degrade } from './ui';

/**
 * Nuvem do cabeçalho: com certinho = tudo salvo na nuvem; com ponto laranja = há algo só no aparelho.
 * O texto completo fica no rótulo de acessibilidade (leitor de tela) e na dica ao passar o mouse.
 */
function infoStatus(
  status: StatusSync,
  pendentes: number,
  falhaGravacao: boolean,
): {
  icone: keyof typeof Ionicons.glyphMap;
  texto: string;
  pendente: boolean;
} {
  if (falhaGravacao)
    return {
      icone: 'warning-outline',
      texto: 'Não foi possível salvar no aparelho. Libere espaço e não feche o app sem internet',
      pendente: true,
    };
  if (status === 'sincronizando')
    return { icone: 'cloud-upload-outline', texto: 'Salvando na nuvem…', pendente: false };
  if (status === 'offline') {
    return {
      icone: 'cloud-offline-outline',
      texto: pendentes ? `Sem internet: ${pendentes} alteração(ões) salvas só no aparelho` : 'Sem internet',
      pendente: pendentes > 0,
    };
  }
  if (status === 'erro')
    return {
      icone: 'cloud-offline-outline',
      texto: 'Erro ao salvar na nuvem. Toque para tentar de novo',
      pendente: true,
    };
  if (pendentes)
    return {
      icone: 'cloud-upload-outline',
      texto: `${pendentes} alteração(ões) salvas só no aparelho`,
      pendente: true,
    };
  return { icone: 'cloud-done', texto: 'Tudo salvo na nuvem', pendente: false };
}

function Nuvem() {
  const { status, qtdPendentes, falhaGravacao, sincronizar } = useDados();
  const info = infoStatus(status, qtdPendentes, falhaGravacao);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${info.texto}. Toque para salvar agora`}
      onPress={sincronizar}
      hitSlop={8}
      style={({ pressed }) => [s.botaoIcone, { opacity: pressed ? 0.6 : 1 }]}
      {...({ title: info.texto } as object)}
    >
      <Ionicons name={info.icone} size={24} color="#FFFFFF" />
      {info.pendente && <View style={s.ponto} />}
    </Pressable>
  );
}

/** Cabeçalho azul: status de sync (ou voltar), navegação por mês (ou título) e sair. */
export function Cabecalho({
  titulo,
  comMes = false,
  aoVoltar,
}: {
  titulo?: string;
  comMes?: boolean;
  aoVoltar?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { sair } = useAuth();
  const { pronto } = useDados();
  useFimAbertura(pronto);
  const { ano, mes, mudarMes } = useMes();
  const [confirmarSaida, setConfirmarSaida] = useState(false);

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
          <View style={s.grupo}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              onPress={aoVoltar}
              hitSlop={8}
              style={s.botaoIcone}
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </Pressable>
            <Nuvem />
          </View>
        ) : (
          <Nuvem />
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
          <Text style={[s.titulo, (titulo?.length ?? 0) > 16 && s.tituloLongo]}>{titulo}</Text>
        )}

        <View style={[s.grupo, aoVoltar && { width: 80, justifyContent: 'flex-end' }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmarSaida ? 'Toque de novo para sair da conta' : 'Sair da conta'}
            onPress={aoSair}
            hitSlop={8}
            style={[s.botaoIcone, confirmarSaida && s.sairConfirmar]}
          >
            <Ionicons name="log-out-outline" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
      {confirmarSaida && (
        <Text style={s.aviso} numberOfLines={1}>
          Toque de novo em ⟶ para sair da conta
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  cabecalho: { backgroundColor: cores.degradeInicio, paddingHorizontal: 12, paddingBottom: 44, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mes: { flexDirection: 'row', alignItems: 'center' },
  botaoIcone: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  titulo: { color: '#FFFFFF', fontSize: 19, fontWeight: '700', minWidth: 110, textAlign: 'center' },
  tituloLongo: { fontSize: 15 }, // cabe numa linha em celular estreito
  grupo: { flexDirection: 'row', alignItems: 'center' },
  ponto: {
    position: 'absolute',
    top: 7,
    right: 5,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FBBF24',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  sairConfirmar: { backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 20 },
  aviso: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 34,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
});
