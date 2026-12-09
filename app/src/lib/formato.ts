export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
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
  const inteiro = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimal = (abs % 100).toString().padStart(2, '0');
  return `${centavos < 0 ? '-' : ''}${inteiro},${decimal}`;
}

export function formatarMoeda(centavos: number): string {
  const texto = formatarCentavos(centavos);
  return texto.startsWith('-') ? `-R$ ${texto.slice(1)}` : `R$ ${texto}`;
}

/** Data local de hoje (ou deslocada em dias) em "AAAA-MM-DD" */
export function dataIso(deslocamentoDias = 0): string {
  const d = new Date();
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

/** "DD/MM/AAAA" -> "AAAA-MM-DD" ou null se inválida */
export function brParaIso(br: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  if (!m) return null;
  const [, dd, mm, aaaa] = m;
  const d = new Date(Number(aaaa), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(aaaa) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) {
    return null;
  }
  return `${aaaa}-${mm}-${dd}`;
}

/** Máscara enquanto digita: "09122026" -> "09/12/2026" */
export function mascararData(texto: string): string {
  const n = texto.replace(/\D/g, '').slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
}

export function agoraIso(): string {
  return new Date().toISOString();
}

/** Rótulo curto para eixos: 1500000 -> "15 mil" */
export function formatarCompacto(centavos: number): string {
  const reais = centavos / 100;
  if (reais >= 1_000_000) return `${(reais / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} mi`;
  if (reais >= 1000) return `${(reais / 1000).toFixed(1).replace('.', ',').replace(',0', '')} mil`;
  return `${Math.round(reais)}`;
}
