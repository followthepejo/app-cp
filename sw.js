// Guarda uma versão inteira do app no aparelho: abre sem internet e nunca mistura arquivos de versões diferentes.
// scripts/publicar.mjs troca VERSAO a cada publicação; o aparelho baixa a nova inteira e passa a usá-la.
// Outros apps no mesmo endereço têm os próprios caches: este só mexe nos que começam com "app-cp-".
const VERSAO = '908b354a1994';
const CACHE = `app-cp-${VERSAO}`;
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'manifest.webmanifest',
  'fontes/nunito-400.woff2', 'fontes/nunito-600.woff2', 'fontes/nunito-700.woff2',
  'icones/apple-180.png', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/mascara-512.png',
  'js/partida.js', 'js/app.js', 'js/erros.js', 'js/ui.js', 'js/util.js', 'js/loja.js', 'js/cofre-local.js', 'js/importar.js', 'js/excel.js', 'js/backup.js', 'js/arquivos.js',
  'js/regras/planos.js', 'js/regras/divisao.js', 'js/regras/resumo.js', 'js/regras/caixinha.js', 'js/regras/fornecedores.js',
  'js/sync/cripto.js', 'js/sync/github.js', 'js/sync/mesclar.js', 'js/sync/orquestrar.js', 'js/sync/ligacao.js',
  'js/telas/inicio.js', 'js/telas/meses.js', 'js/telas/lancar.js', 'js/telas/caixinha.js', 'js/telas/destinos.js', 'js/telas/lista.js', 'js/telas/pessoa.js', 'js/telas/ajustes.js', 'js/telas/versoes.js', 'js/telas/anexos.js', 'js/telas/visor.js'];

async function guardarTudo() {
  const c = await caches.open(CACHE);
  await c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'no-cache' })));
}
self.addEventListener('install', (e) => e.waitUntil(guardarTudo().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('app-cp-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(responder(e));
});
async function responder(e) {
  const c = await caches.open(CACHE);
  if (e.request.mode === 'navigate') {
    // se algo tiver apagado o cache (ex.: outro app do mesmo endereço), recompõe
    e.waitUntil(c.keys().then((k) => (k.length < ARQUIVOS.length - 1 ? guardarTudo() : null)).catch(() => {}));
  }
  // o leitor de PDF só é baixado quando se abre um PDF; a pasta tem a versão no nome e nunca muda
  if (e.request.url.startsWith(`${self.registration.scope}leitor/`)) return fetch(e.request);
  return (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request, { cache: 'no-cache' });
}
