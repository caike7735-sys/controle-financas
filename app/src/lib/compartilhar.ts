import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

/** Android: grava o arquivo na área temporária do app e abre o menu Compartilhar. */
export async function compartilharCsv(nome: string, csv: string): Promise<void> {
  const arquivo = new File(Paths.cache, nome);
  arquivo.create({ overwrite: true });
  await arquivo.write(csv);
  await shareAsync(arquivo.uri, { mimeType: 'text/csv', dialogTitle: 'Exportar para planilha' });
}
