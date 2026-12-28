import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecuperarSenha } from '@/components/RecuperarSenha';
import { Botao, Campo, CampoSenha, Cartao, cores, Degrade, MensagemErro } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useFimAbertura } from '@/lib/abertura';
import { acordarServidor, ErroApi } from '@/lib/api';

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  useFimAbertura(true);
  const { entrar, cadastrar } = useAuth();
  const [modoCadastro, setModoCadastro] = useState(false);
  const [recuperando, setRecuperando] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [demorando, setDemorando] = useState(false);
  const timerDemora = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Já faz a 1ª chamada à API enquanto a pessoa digita (deixa o login mais rápido).
  useEffect(() => {
    acordarServidor();
    return () => {
      if (timerDemora.current) clearTimeout(timerDemora.current);
    };
  }, []);

  async function enviar() {
    const e = email.trim().toLowerCase();
    if (modoCadastro && !nome.trim()) return setErro('Informe seu nome');
    if (!EMAIL_VALIDO.test(e)) return setErro('Informe um e-mail válido');
    if (modoCadastro && senha.length < 8) return setErro('A senha precisa ter pelo menos 8 caracteres');
    if (!senha) return setErro('Informe a senha');

    setErro(null);
    setEnviando(true);
    timerDemora.current = setTimeout(() => setDemorando(true), 5000);
    try {
      if (modoCadastro) await cadastrar(nome.trim(), e, senha);
      else await entrar(e, senha);
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : 'Não foi possível continuar. Tente novamente.');
    } finally {
      if (timerDemora.current) clearTimeout(timerDemora.current);
      setDemorando(false);
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={s.tela}>
      <Degrade />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
          <View style={s.logo}>
            <Ionicons name="wallet" size={36} color="#FFFFFF" />
          </View>
          <Text style={s.titulo}>Controle de Finanças</Text>
          <Text style={s.subtitulo}>
            {recuperando ? 'Recupere o acesso à sua conta' : modoCadastro ? 'Crie sua conta' : 'Entre na sua conta'}
          </Text>

          {recuperando ? (
            <Cartao>
              <RecuperarSenha
                emailInicial={email.trim()}
                aoVoltar={(e) => {
                  setEmail(e);
                  setRecuperando(false);
                  setErro(null);
                }}
              />
            </Cartao>
          ) : (
            <>
              <Cartao>
                {modoCadastro && (
                  <Campo rotulo="Nome" value={nome} onChangeText={setNome} autoCapitalize="words" autoComplete="name" />
                )}
                <Campo
                  rotulo="E-mail"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  inputMode="email"
                />
                <CampoSenha
                  rotulo="Senha"
                  value={senha}
                  onChangeText={setSenha}
                  autoComplete={modoCadastro ? 'new-password' : 'current-password'}
                  onSubmitEditing={enviar}
                />
                {!modoCadastro && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setRecuperando(true);
                      setErro(null);
                    }}
                    hitSlop={8}
                    style={s.esqueci}
                  >
                    <Text style={s.esqueciTexto}>Esqueci minha senha</Text>
                  </Pressable>
                )}
                <MensagemErro texto={erro} />
                {demorando && <Text style={s.aviso}>Conectando ao servidor… isso pode levar alguns segundos.</Text>}
                <Botao titulo={modoCadastro ? 'Criar conta' : 'Entrar'} onPress={enviar} carregando={enviando} />
              </Cartao>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setModoCadastro(!modoCadastro);
                  setErro(null);
                }}
                style={s.alternar}
              >
                <Text style={s.alternarTexto}>
                  {modoCadastro ? 'Já tenho conta — entrar' : 'Não tem conta? Criar conta'}
                </Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.degradeInicio },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  conteudo: { flexGrow: 1, justifyContent: 'center', padding: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  titulo: { fontSize: 28, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
  subtitulo: { fontSize: 16, color: 'rgba(255,255,255,0.85)', textAlign: 'center', marginTop: 6, marginBottom: 24 },
  aviso: { color: cores.textoSuave, fontSize: 13, marginBottom: 12, textAlign: 'center' },
  esqueci: { alignSelf: 'flex-end', marginTop: -6, marginBottom: 14 },
  esqueciTexto: { color: cores.primaria, fontSize: 14, fontWeight: '700' },
  alternar: { padding: 16, alignItems: 'center' },
  alternarTexto: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
