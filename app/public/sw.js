/* Service worker do Controle de Finanças (PWA).
 * - Páginas: versão salva primeiro (abre na hora, sem tela branca esperando a rede). Versão nova:
 *   o navegador baixa o sw.js novo em segundo plano e ela aparece na abertura seguinte.
 * - Arquivos estáticos (JS com hash, fontes, ícones): cache primeiro.
 * - API (outro domínio): nunca passa pelo cache — os dados offline ficam no app.
 */
// Preenchidos no build por scripts/gerar-sw.js (versão + todos os arquivos do app).
const CACHE = 'financas-dev';
const ARQUIVOS = [];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(['/', ...ARQUIVOS]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const nomes = await caches.keys();
      // Mantém também a versão anterior: o app que já está aberto ainda pode pedir arquivos dela.
      const antigos = nomes.filter((n) => n !== CACHE);
      await Promise.all(antigos.slice(0, -1).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API e outros domínios: direto na rede
  if (url.pathname.startsWith('/baixar/')) return; // download do APK (redirecionamento): nunca passa pelo cache

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match('/')) || fetch(req);
      })(),
    );
    return;
  }

  // Estáticos: cache primeiro, rede como reserva (e guarda para a próxima vez).
  event.respondWith(
    (async () => {
      const salvo = await caches.match(req);
      if (salvo) return salvo;
      const resp = await fetch(req);
      if (resp.ok) (await caches.open(CACHE)).put(req, resp.clone());
      return resp;
    })(),
  );
});
