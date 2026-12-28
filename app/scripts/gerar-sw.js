/**
 * Pós-build do PWA: lista os arquivos gerados em dist/ e grava essa lista no
 * service worker (dist/sw.js), para o app inteiro abrir sem internet desde a
 * primeira visita. O nome do cache muda a cada build -> atualizações chegam.
 *
 * Uso: npx expo export --platform web && node scripts/gerar-sw.js
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');
const IGNORAR = new Set(['/sw.js', '/metadata.json', '/index.html']);
// Das fontes de ícones, o app usa só a Ionicons.
const FONTE_NAO_USADA = /\/Fonts\/(?!Ionicons)[^/]+\.ttf$/;
// /abertura/: imagens que só o iOS usa ao abrir o app (uma por tamanho de tela); fora do cache offline.

function listar(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const completo = path.join(dir, e.name);
    return e.isDirectory() ? listar(completo) : [completo];
  });
}

const arquivos = listar(DIST)
  .map((f) => '/' + path.relative(DIST, f).split(path.sep).join('/'))
  .filter((f) => !IGNORAR.has(f) && !f.startsWith('/abertura/') && !FONTE_NAO_USADA.test(f))
  .sort();

const hash = crypto.createHash('sha256');
for (const f of arquivos) hash.update(f).update(fs.readFileSync(path.join(DIST, f)));
hash.update(fs.readFileSync(path.join(DIST, 'index.html')));
const versao = hash.digest('hex').slice(0, 12);

const swPath = path.join(DIST, 'sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
const antes = sw;
sw = sw.replace(/const CACHE = '[^']*';/, `const CACHE = 'financas-${versao}';`);
sw = sw.replace(/const ARQUIVOS = \[[^\]]*\];/, `const ARQUIVOS = ${JSON.stringify(arquivos)};`);
if (sw === antes) throw new Error('Marcadores CACHE/ARQUIVOS não encontrados em sw.js');
fs.writeFileSync(swPath, sw);

const kb = arquivos.reduce((t, f) => t + fs.statSync(path.join(DIST, f)).size, 0) / 1024;
console.log(`sw.js: ${arquivos.length} arquivos (${Math.round(kb)} KB) no cache financas-${versao}`);
