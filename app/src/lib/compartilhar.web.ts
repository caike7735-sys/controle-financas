/** Celular (PWA): abre o menu Compartilhar, porque baixar pode falhar no app instalado do iPhone. Computador: baixa. */
export async function compartilharCsv(nome: string, csv: string): Promise<void> {
  const arquivo = new File([csv], nome, { type: 'text/csv' });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
    } catch (erro) {
      if ((erro as Error).name !== 'AbortError') throw erro; // AbortError: a pessoa fechou o menu
    }
    return;
  }
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
