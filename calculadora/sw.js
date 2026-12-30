/* Li Bakes, calculadora: permite abrir sem internet.
   Com internet vai sempre buscar a versão mais recente, por isso basta substituir os ficheiros no GitHub.
   Só trata desta pasta: não mexe no resto do site. */
const CAIXA = "li-calculadora-v1";
const FICHEIROS = ["./", "manual.html", "manifest.webmanifest", "apple-touch-icon.png", "icone-192.png", "icone-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CAIXA)
    .then((c) => c.addAll(FICHEIROS.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys()
    .then((l) => Promise.all(l.filter((n) => n.startsWith("li-calculadora-") && n !== CAIXA).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", function (e) {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(responder(e.request, url));
});
async function responder(pedido, url) {
  const c = await caches.open(CAIXA);
  const pagina = url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
  const chave = pagina ? "./" : pedido;
  try {
    const r = await Promise.race([
      fetch(url.href, { cache: "no-cache" }),
      new Promise((_, falha) => setTimeout(() => falha(new Error("rede lenta")), 4000)),
    ]);
    if (!r.ok) throw new Error("resposta " + r.status);
    c.put(chave, r.clone());
    return r;
  } catch (erro) {
    const g = await c.match(chave, { ignoreSearch: true });
    return g || fetch(pedido);
  }
}
