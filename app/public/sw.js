/* Service worker do Controle de Finanças (PWA).
 * - Páginas: rede primeiro; sem internet, usa a última versão salva do app.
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
      await Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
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
    // Rede primeiro (pega atualizações); offline -> app salvo.
    event.respondWith(
      (async () => {
        try {
          const resp = await fetch(req);
          const cache = await caches.open(CACHE);
          cache.put('/', resp.clone());
          return resp;
        } catch {
          return (await caches.match('/')) || Response.error();
        }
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
