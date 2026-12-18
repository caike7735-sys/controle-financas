import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { cores } from '@/components/ui';

/** Avatares disponíveis para as categorias (emoji: leve, sincroniza como texto). */
export const AVATARES = [
  '🛒', '🍔', '🍕', '☕', '🏠', '💡', '💧', '📱', '🌐', '🚗', '⛽', '🚌',
  '✈️', '🏋️', '💊', '🏥', '🎓', '📚', '🎮', '🎬', '🎵', '👕', '💄', '🐶',
  '🎁', '💰', '💳', '🏦', '📈', '🧾', '🔧', '🧹', '👶', '❤️', '⭐', '📦',
];

export function AvatarCategoria({ icone, cor, tamanho = 38 }: { icone?: string | null; cor: string; tamanho?: number }) {
  return (
    <View style={[s.avatar, { width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: `${cor}22` }]}>
      {icone ? (
        <Text style={{ fontSize: tamanho * 0.5 }}>{icone}</Text>
      ) : (
        <Ionicons name="pricetag" size={tamanho * 0.47} color={cor} />
      )}
    </View>
  );
}

export function SeletorAvatar({ valor, aoMudar }: { valor: string | null; aoMudar: (v: string | null) => void }) {
  const [aberto, setAberto] = useState(false);

  function escolher(v: string | null) {
    aoMudar(v);
    setAberto(false);
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: aberto }}
        accessibilityLabel={aberto ? 'Fechar avatares' : 'Escolher avatar'}
        onPress={() => setAberto((a) => !a)} style={s.botao}
      >
        <View style={s.atual}>
          {valor ? <Text style={s.emoji}>{valor}</Text> : <Ionicons name="pricetag-outline" size={18} color={cores.textoSuave} />}
        </View>
        <Text style={s.botaoTexto}>{valor ? 'Trocar avatar' : 'Escolher avatar'}</Text>
        <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={18} color={cores.textoSuave} />
      </Pressable>
      {aberto && (
        <View style={s.grade}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Sem avatar" onPress={() => escolher(null)}
            style={[s.opcao, valor === null && s.ativa]}
          >
            <Ionicons name="pricetag-outline" size={18} color={cores.textoSuave} />
          </Pressable>
          {AVATARES.map((a) => (
            <Pressable
              key={a} accessibilityRole="button" accessibilityLabel={`Avatar ${a}`} onPress={() => escolher(a)}
              style={[s.opcao, valor === a && s.ativa]}
            >
              <Text style={s.emoji}>{a}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  botao: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, marginTop: 10,
    paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 24, borderWidth: 1, borderColor: cores.borda,
  },
  atual: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundo },
  botaoTexto: { fontSize: 14, color: cores.texto, fontWeight: '600' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  opcao: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'transparent', backgroundColor: cores.fundo,
  },
  ativa: { borderColor: cores.primaria },
  emoji: { fontSize: 20 },
});
