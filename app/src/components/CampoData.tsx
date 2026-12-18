/** Campo de data com calendário: toca, escolhe o dia no mês desejado, pronto (sem digitar). */
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { cores, escuroAtivo } from '@/components/ui';
import { dataIso, MESES } from '@/lib/formato';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dd = (n: number) => String(n).padStart(2, '0');
const iso = (a: number, m: number, d: number) => `${a}-${dd(m + 1)}-${dd(d)}`;

/** "2026-12-15" → "terça, 15 de dezembro de 2026" */
function dataPorExtenso(valor: string): string {
  const [a, m, d] = valor.split('-').map(Number);
  const dia = new Date(a, m - 1, d).getDay();
  return `${DIAS_SEMANA[dia]}, ${d} de ${MESES[m - 1].toLowerCase()} de ${a}`;
}

export function CampoData({
  rotulo,
  valor,
  onChange,
  minimo,
  atalhos = true,
  dica,
}: {
  rotulo: string;
  valor: string; // "AAAA-MM-DD"
  onChange: (iso: string) => void;
  minimo?: string; // dias antes ficam bloqueados
  atalhos?: boolean; // chips "Hoje" / "Ontem"
  dica?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const hoje = dataIso();
  const ontem = dataIso(-1);
  const relativo = valor === hoje ? 'Hoje · ' : valor === ontem ? 'Ontem · ' : '';

  return (
    <View style={s.campo}>
      <Text style={s.rotulo}>{rotulo}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${rotulo}: ${dataPorExtenso(valor)}. Toque para escolher no calendário`}
        onPress={() => setAberto(true)}
        style={({ pressed }) => [s.botaoCampo, pressed && { borderColor: cores.primaria }]}
      >
        <Ionicons name="calendar-outline" size={20} color={cores.primaria} />
        <Text style={s.textoCampo} numberOfLines={1}>
          {relativo}
          {dataPorExtenso(valor)}
        </Text>
        <Ionicons name="chevron-down" size={18} color={cores.textoSuave} />
      </Pressable>
      {dica ? <Text style={s.dica}>{dica}</Text> : null}
      {atalhos && (
        <View style={s.atalhos}>
          <Atalho texto="Hoje" ativo={valor === hoje} onPress={() => onChange(hoje)} />
          {(!minimo || ontem >= minimo) && (
            <Atalho texto="Ontem" ativo={valor === ontem} onPress={() => onChange(ontem)} />
          )}
        </View>
      )}
      {aberto && (
        <Calendario
          valor={valor}
          minimo={minimo}
          aoEscolher={(d) => {
            onChange(d);
            setAberto(false);
          }}
          aoFechar={() => setAberto(false)}
        />
      )}
    </View>
  );
}

function Atalho({ texto, ativo, onPress }: { texto: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      hitSlop={6}
      style={[s.atalho, ativo && { backgroundColor: cores.primaria, borderColor: cores.primaria }]}
    >
      <Text style={[s.atalhoTexto, ativo && { color: '#FFFFFF' }]}>{texto}</Text>
    </Pressable>
  );
}

function Calendario({
  valor,
  minimo,
  aoEscolher,
  aoFechar,
}: {
  valor: string;
  minimo?: string;
  aoEscolher: (iso: string) => void;
  aoFechar: () => void;
}) {
  const [va, vm] = valor.split('-').map(Number);
  const [ano, setAno] = useState(va);
  const [mes, setMes] = useState(vm - 1);
  const [escolhendoMes, setEscolhendoMes] = useState(false);
  const hoje = dataIso();

  const primeiroDia = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const celulas: (number | null)[] = [
    ...Array<null>(primeiroDia).fill(null),
    ...Array.from({ length: diasNoMes }, (_, i) => i + 1),
  ];
  while (celulas.length % 7) celulas.push(null);

  const mudarMes = (delta: number) => {
    const d = new Date(ano, mes + delta, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth());
  };
  const minMes = minimo ? minimo.slice(0, 7) : null;
  const podeVoltar = !minMes || iso(ano, mes, 1).slice(0, 7) > minMes;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={aoFechar}>
      <Pressable style={s.fundoModal} onPress={aoFechar} accessibilityLabel="Fechar calendário">
        <Pressable style={s.painel} onPress={() => {}}>
          <View style={s.topo}>
            <BotaoSeta
              icone="chevron-back"
              rotulo="Mês anterior"
              desativado={!podeVoltar}
              onPress={() => mudarMes(-1)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Escolher mês e ano"
              onPress={() => setEscolhendoMes((v) => !v)}
              style={s.tituloMes}
              hitSlop={6}
            >
              <Text style={s.tituloTexto}>
                {MESES[mes]} {ano}
              </Text>
              <Ionicons name={escolhendoMes ? 'chevron-up' : 'chevron-down'} size={16} color={cores.textoSuave} />
            </Pressable>
            <BotaoSeta icone="chevron-forward" rotulo="Próximo mês" onPress={() => mudarMes(1)} />
          </View>

          {escolhendoMes ? (
            <View>
              <View style={s.linhaAno}>
                <BotaoSeta
                  icone="remove"
                  rotulo="Ano anterior"
                  onPress={() => setAno(ano - 1)}
                  desativado={!!minMes && ano - 1 < Number(minMes.slice(0, 4))}
                />
                <Text style={s.tituloTexto}>{ano}</Text>
                <BotaoSeta icone="add" rotulo="Próximo ano" onPress={() => setAno(ano + 1)} />
              </View>
              <View style={s.gradeMeses}>
                {MESES.map((nome, i) => {
                  const bloqueado = !!minMes && iso(ano, i, 1).slice(0, 7) < minMes;
                  const ativo = i === mes;
                  return (
                    <Pressable
                      key={nome}
                      accessibilityRole="button"
                      accessibilityState={{ selected: ativo, disabled: bloqueado }}
                      disabled={bloqueado}
                      onPress={() => {
                        setMes(i);
                        setEscolhendoMes(false);
                      }}
                      style={[s.celulaMes, ativo && { backgroundColor: cores.primaria }, bloqueado && { opacity: 0.3 }]}
                    >
                      <Text style={[s.textoMes, ativo && { color: '#FFFFFF' }]}>{nome.slice(0, 3)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : (
            <>
              <View style={s.linhaSemana}>
                {SEMANA.map((d, i) => (
                  <Text key={i} style={s.diaSemana}>
                    {d}
                  </Text>
                ))}
              </View>
              <View style={s.grade}>
                {celulas.map((d, i) => {
                  if (d === null) return <View key={i} style={s.celula} />;
                  const data = iso(ano, mes, d);
                  const selecionado = data === valor;
                  const ehHoje = data === hoje;
                  const bloqueado = !!minimo && data < minimo;
                  return (
                    <Pressable
                      key={i}
                      accessibilityRole="button"
                      accessibilityLabel={dataPorExtenso(data)}
                      accessibilityState={{ selected: selecionado, disabled: bloqueado }}
                      disabled={bloqueado}
                      onPress={() => aoEscolher(data)}
                      style={s.celula}
                    >
                      {({ pressed }) => (
                        <View
                          style={[
                            s.bolinha,
                            ehHoje && { borderColor: cores.primaria, borderWidth: 1.5 },
                            selecionado && { backgroundColor: cores.primaria, borderColor: cores.primaria },
                            pressed && !selecionado && { backgroundColor: cores.primariaClara },
                          ]}
                        >
                          <Text
                            style={[
                              s.textoDia,
                              selecionado && { color: '#FFFFFF', fontWeight: '800' },
                              ehHoje && !selecionado && { color: cores.primaria, fontWeight: '800' },
                              bloqueado && { opacity: 0.3 },
                            ]}
                          >
                            {d}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <View style={s.rodape}>
            <Pressable
              accessibilityRole="button"
              disabled={!!minimo && hoje < minimo}
              onPress={() => aoEscolher(hoje)}
              hitSlop={8}
            >
              <Text style={[s.acao, !!minimo && hoje < minimo && { opacity: 0.3 }]}>Hoje</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={aoFechar} hitSlop={8}>
              <Text style={[s.acao, { color: cores.textoSuave }]}>Cancelar</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function BotaoSeta({
  icone,
  rotulo,
  onPress,
  desativado,
}: {
  icone: keyof typeof Ionicons.glyphMap;
  rotulo: string;
  onPress: () => void;
  desativado?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      disabled={desativado}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [s.seta, { opacity: desativado ? 0.3 : pressed ? 0.6 : 1 }]}
    >
      <Ionicons name={icone} size={20} color={cores.texto} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  campo: { marginBottom: 14 },
  rotulo: { fontSize: 14, color: cores.textoSuave, marginBottom: 6, fontWeight: '500' },
  botaoCampo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: cores.borda,
    backgroundColor: cores.cartao,
  },
  textoCampo: { flex: 1, fontSize: 16, color: cores.texto, fontWeight: '600' },
  dica: { fontSize: 13, color: cores.textoSuave, marginTop: 6 },
  atalhos: { flexDirection: 'row', gap: 8, marginTop: 8 },
  atalho: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: cores.borda,
    backgroundColor: cores.cartao,
  },
  atalhoTexto: { fontSize: 14, color: cores.texto, fontWeight: '600' },
  fundoModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  painel: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: cores.cartao,
    borderRadius: 20,
    padding: 16,
    borderWidth: escuroAtivo ? 1 : 0,
    borderColor: cores.borda,
  },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  tituloMes: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 8 },
  tituloTexto: { fontSize: 17, fontWeight: '700', color: cores.texto },
  seta: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cores.primariaClara,
  },
  linhaSemana: { flexDirection: 'row' },
  diaSemana: {
    width: '14.2857%',
    textAlign: 'center',
    fontSize: 12,
    color: cores.textoSuave,
    fontWeight: '700',
    paddingVertical: 4,
  },
  grade: { flexDirection: 'row', flexWrap: 'wrap' },
  celula: { width: '14.2857%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  bolinha: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  textoDia: { fontSize: 15, color: cores.texto, fontVariant: ['tabular-nums'] },
  linhaAno: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 30,
  },
  gradeMeses: { flexDirection: 'row', flexWrap: 'wrap' },
  celulaMes: { width: '33.33%', paddingVertical: 14, alignItems: 'center', borderRadius: 12 },
  textoMes: { fontSize: 15, color: cores.texto, fontWeight: '600' },
  rodape: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingHorizontal: 6 },
  acao: { fontSize: 15, fontWeight: '700', color: cores.primaria },
});
