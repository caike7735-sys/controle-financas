/** "Esqueci minha senha": 1) e-mail → 2) código de 6 dígitos + nova senha → já entra no app. */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Botao, Campo, CampoSenha, cores, MensagemErro } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { ErroApi } from '@/lib/api';

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ESPERA_REENVIO = 60; // segundos

export function RecuperarSenha({
  emailInicial,
  aoVoltar,
}: {
  emailInicial: string;
  aoVoltar: (email: string) => void;
}) {
  const { pedirCodigo, redefinirSenha } = useAuth();
  const [etapa, setEtapa] = useState<'email' | 'codigo'>('email');
  const [email, setEmail] = useState(emailInicial);
  const [codigo, setCodigo] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [espera, setEspera] = useState(0);

  // Contagem regressiva do "Reenviar código".
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const mensagem = (e: unknown) => (e instanceof ErroApi ? e.message : 'Não foi possível continuar. Tente novamente.');

  async function enviarCodigo(reenvio = false) {
    const e = email.trim().toLowerCase();
    if (!EMAIL_VALIDO.test(e)) return setErro('Informe um e-mail válido');
    setErro(null);
    setEnviando(true);
    try {
      await pedirCodigo(e);
      setEmail(e);
      setEtapa('codigo');
      setEspera(ESPERA_REENVIO);
      setAviso(reenvio ? 'Enviamos um novo código. Use o mais recente.' : null);
      if (reenvio) setCodigo('');
    } catch (err) {
      setErro(mensagem(err));
    } finally {
      setEnviando(false);
    }
  }

  async function salvar() {
    if (codigo.length !== 6) return setErro('Digite os 6 números do código');
    if (senha.length < 8) return setErro('A nova senha precisa ter pelo menos 8 caracteres');
    if (senha !== confirmar) return setErro('As senhas não são iguais');
    setErro(null);
    setEnviando(true);
    try {
      await redefinirSenha(email, codigo, senha); // sucesso: o app entra sozinho
    } catch (err) {
      setErro(mensagem(err));
      setEnviando(false);
    }
  }

  if (etapa === 'email') {
    return (
      <>
        <Titulo icone="key-outline" texto="Esqueceu a senha?" />
        <Text style={s.texto}>Sem problema. Digite o e-mail da sua conta e enviaremos um código de 6 números.</Text>
        <Campo
          rotulo="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          onSubmitEditing={() => enviarCodigo()}
          autoFocus={!email}
        />
        <MensagemErro texto={erro} />
        <Botao titulo="Enviar código" onPress={() => enviarCodigo()} carregando={enviando} />
        <Voltar onPress={() => aoVoltar(email)} />
      </>
    );
  }

  const senhasDiferentes = confirmar.length > 0 && senha !== confirmar;
  return (
    <>
      <Titulo icone="mail-unread-outline" texto="Confira seu e-mail" />
      <Text style={s.texto}>
        Enviamos um código para <Text style={s.destaque}>{email}</Text>. Ele vale por 15 minutos. Não achou? Veja também
        a caixa de spam.
      </Text>
      {aviso && <Text style={s.aviso}>{aviso}</Text>}

      <Text style={s.rotulo}>Código</Text>
      <TextInput
        value={codigo}
        onChangeText={(t) => setCodigo(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        placeholder="••••••"
        placeholderTextColor={cores.textoSuave}
        accessibilityLabel="Código de 6 números"
        autoFocus
        style={s.codigo}
      />

      <CampoSenha
        rotulo="Nova senha"
        value={senha}
        onChangeText={setSenha}
        autoComplete="new-password"
        placeholder="Mínimo 8 caracteres"
      />
      <CampoSenha
        rotulo="Repita a nova senha"
        value={confirmar}
        onChangeText={setConfirmar}
        autoComplete="new-password"
        onSubmitEditing={salvar}
      />
      {senhasDiferentes && <Text style={s.alerta}>As senhas ainda não são iguais</Text>}

      <MensagemErro texto={erro} />
      <Botao titulo="Salvar nova senha e entrar" onPress={salvar} carregando={enviando} />

      <View style={s.linhaAcoes}>
        <Pressable
          accessibilityRole="button"
          disabled={espera > 0 || enviando}
          onPress={() => enviarCodigo(true)}
          hitSlop={8}
        >
          <Text style={[s.acao, (espera > 0 || enviando) && { color: cores.textoSuave }]}>
            {espera > 0 ? `Reenviar código em ${espera}s` : 'Reenviar código'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setEtapa('email');
            setErro(null);
            setCodigo('');
          }}
          hitSlop={8}
        >
          <Text style={s.acao}>Trocar e-mail</Text>
        </Pressable>
      </View>
      <Voltar onPress={() => aoVoltar(email)} />
    </>
  );
}

function Titulo({ icone, texto }: { icone: keyof typeof Ionicons.glyphMap; texto: string }) {
  return (
    <View style={s.titulo}>
      <View style={s.iconeTitulo}>
        <Ionicons name={icone} size={22} color={cores.primaria} />
      </View>
      <Text style={s.tituloTexto}>{texto}</Text>
    </View>
  );
}

function Voltar({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={s.voltar}>
      <Ionicons name="arrow-back" size={16} color={cores.textoSuave} />
      <Text style={s.voltarTexto}>Voltar para o login</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  iconeTitulo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: cores.primariaClara,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tituloTexto: { fontSize: 18, fontWeight: '800', color: cores.texto },
  texto: { fontSize: 14, color: cores.textoSuave, lineHeight: 20, marginBottom: 14 },
  destaque: { color: cores.texto, fontWeight: '700' },
  aviso: { fontSize: 13, color: cores.receita, fontWeight: '600', marginBottom: 12 },
  rotulo: { fontSize: 14, color: cores.textoSuave, marginBottom: 6, fontWeight: '500' },
  codigo: {
    minHeight: 60,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: 12,
    backgroundColor: cores.cartao,
    color: cores.texto,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 10,
    textAlign: 'center',
    marginBottom: 14,
    fontVariant: ['tabular-nums'],
  },
  alerta: { fontSize: 13, color: cores.erro, marginTop: -8, marginBottom: 12 },
  linhaAcoes: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  acao: { fontSize: 14, fontWeight: '700', color: cores.primaria },
  voltar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18 },
  voltarTexto: { fontSize: 14, color: cores.textoSuave, fontWeight: '600' },
});
