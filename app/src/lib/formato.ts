export const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** "123.45" -> 12345 (centavos, sem erro de ponto flutuante na soma) */
export function paraCentavos(valor: string): number {
  return Math.round(parseFloat(valor) * 100);
}

/** 12345 -> "123.45" (formato da API) */
export function centavosParaValor(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

/** 123456 -> "1.234,56" */
export function formatarCentavos(centavos: number): string {
  const abs = Math.abs(centavos);
  const inteiro = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimal = (abs % 100).toString().padStart(2, '0');
  return `${centavos < 0 ? '-' : ''}${inteiro},${decimal}`;
}

export function formatarMoeda(centavos: number): string {
  const texto = formatarCentavos(centavos);
  return texto.startsWith('-') ? `-R$ ${texto.slice(1)}` : `R$ ${texto}`;
}

/** Data local de hoje, pela hora do servidor (ou deslocada em dias), em "AAAA-MM-DD" */
export function dataIso(deslocamentoDias = 0): string {
  const d = new Date(Date.now() + desvioRelogio);
  d.setDate(d.getDate() + deslocamentoDias);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** "AAAA-MM-DD" -> "DD/MM/AAAA" */
export function isoParaBr(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** Diferença entre o relógio do servidor e o do aparelho (ms), medida a cada sincronização. */
let desvioRelogio = 0;
const TOLERANCIA_RELOGIO_MS = 5000; // diferença pequena é só a demora da rede

export function ajustarRelogio(desvio: number): void {
  desvioRelogio = desvio;
}

/** Quanto somar ao relógio do aparelho para chegar à hora do servidor (0 se estiver certo). */
export function calcularDesvio(horaServidor: string, horaAparelho = Date.now()): number {
  const desvio = new Date(horaServidor).getTime() - horaAparelho;
  return Math.abs(desvio) > TOLERANCIA_RELOGIO_MS ? desvio : 0;
}

/** Agora, pela hora do servidor: um celular com a hora errada não ganha nem perde conflitos por isso. */
export function agoraIso(): string {
  return new Date(Date.now() + desvioRelogio).toISOString();
}
