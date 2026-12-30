/* =========================================================================
   Li Bakes - logica da loja
   Sem dependencias. Conteudo e definicoes vivem em produtos.json.
   ========================================================================= */
"use strict";

/* ------------------------------------------------------------ 1. omissao */
var PADRAO = {
  loja: {
    nome: "Li Bakes",
    lema: "Doçaria feita em casa, pronta ao domingo.",
    sobre: "Faço tudo de raiz, em quantidades pequenas, com manteiga a sério e sem pressa. Há uma fornada por semana, para levantar ao domingo, e assim nada chega a ninguém com mais de um dia.",
    zona: "Levantamento em Samora Correia, combinado por mensagem.",
    localidade: "Samora Correia",
    whatsapp: "351900000000",
    instagram: "", facebook: "", email: "",
    semanas: 8, diaEntrega: 0, diaFecho: 3, horaFecho: 23,
    diasBloqueados: [], diasCheios: [],
    levantamento: true, entrega: false, moradaLevantamento: "", taxaEntrega: 0, entregaGratisAcima: 0,
    minimoEncomenda: 0, maximoProduto: 10, sinal: 30,
    pagamentos: "MB WAY, transferência ou numerário no levantamento",
    nif: "", livroReclamacoes: "",
    endpoint: "", pin: "", moeda: "EUR"
  },
  produtos: [],
  galeria: [],
  perguntas: [],
  testemunhos: []
};

var CHAVE_CFG = "libakes-config-v2";
var CHAVE_ENC = "libakes-encomendas-v2";
var CHAVE_CAR = "libakes-carrinho-v2";
var CHAVE_PIN = "libakes-pin-ok";
var CHAVE_LOJA = "libakes-equipamento-da-loja";
var CHAVE_GITHUB = "libakes-github";   /* chave de acesso: so neste navegador, nunca dentro de CFG */
var CHAVE_ENVIO = "libakes-envio";     /* publicacao enviada, a espera que o site mude */
var CHAVE_ENVIADO = "libakes-enviado"; /* cesto que ja seguiu por WhatsApp */
var CHAVE_APAGADAS = "libakes-encomendas-apagadas";
var PREVISUALIZACAO = false;           /* true so na copia de um ficheiro, que nao publica nada */

var CFG = JSON.parse(JSON.stringify(PADRAO));
var ENCOMENDAS = [];
var APAGADAS = {};           /* id -> quando, para uma copia antiga nao as ressuscitar */
var carrinho = {};
var abertos = {};
var dataEscolhida = null;
var modoEntrega = "levantamento";
var talaoAberto = null;
var ultimaEncomenda = null;
var abaGestao = "encomendas";
var semanaFolha = null;
var porPublicar = false;
var soVagas = false;         /* por publicar ha so a contagem de vagas, que vai sozinha */
var pilha = [];              /* dialogos abertos, do mais antigo para o mais recente */
var falhaCarregar = "";      /* "" | "disco" | "rede" | "conteudo" */
var basePublicada = null;    /* impressao do produtos.json em que as alteracoes locais assentam */
var divergiu = false;        /* o site publicado mudou entretanto */

/* --------------------------------------------------------- 2. utilitarios */
function $(s, raiz) { return (raiz || document).querySelector(s); }
function $$(s, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(s)); }
function id() { return Math.random().toString(36).slice(2, 9); }

function num(v) {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  var s = String(v == null ? "" : v).replace(/\s/g, "");
  if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");   /* 1.234,50 */
  var x = parseFloat(s);
  return isNaN(x) ? 0 : x;
}
var FORMATO_EUR = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
function eur(v) { return FORMATO_EUR.format(isFinite(v) ? v : 0); }
function fmtNum(v) { return v === null || v === undefined || v === "" ? "" : String(v).replace(".", ","); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function lista(v) {
  if (Array.isArray(v)) return v.filter(Boolean);
  return String(v || "").split(/[,;]/).map(function (s) { return s.trim(); }).filter(Boolean);
}
/* Adia uma accao ate haver uma pausa. `agora` executa ja o que estiver pendente
   (ao sair da pagina), `cancelar` deita-o fora. */
function adiar(fn, ms) {
  var t = null, pendente = null;
  function f() {
    var args = arguments;
    pendente = function () { fn.apply(null, args); };
    clearTimeout(t);
    t = setTimeout(f.agora, ms);
  }
  f.agora = function () { clearTimeout(t); var p = pendente; pendente = null; if (p) p(); };
  f.cancelar = function () { clearTimeout(t); pendente = null; };
  return f;
}

/* Redesenhar substitui os elementos e o foco do teclado perdia-se. Guarda-se
   como encontrar o elemento e devolve-se-lhe o foco a seguir. */
function chaveFoco(e) {
  if (!e || e === document.body || !e.dataset) return "";
  if (e.id) return "#" + e.id;
  var nomes = Object.keys(e.dataset);
  if (!nomes.length) return "";
  var pai = e.parentElement && e.parentElement.closest("[id]");
  return (pai ? "#" + pai.id + " " : "") + e.tagName.toLowerCase() + nomes.map(function (n) {
    return "[data-" + n + '="' + String(e.dataset[n]).replace(/["\\]/g, "\\$&") + '"]';
  }).join("");
}
function reporFoco(chave) {
  if (!chave || (document.activeElement && document.activeElement !== document.body)) return;
  var e = $(chave);
  if (e && e.disabled && e.dataset.menos) e = e.parentElement.querySelector("[data-mais]");
  if (e && !e.disabled) e.focus({ preventScroll: true });
}

/* datas ------------------------------------------------------------------ */
var DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
function masculino(i) { return i === 0 || i === 6; }
function artigoDia(i) { return (masculino(i) ? "o " : "a ") + DIAS[i]; }
function aoDia(i) { return (masculino(i) ? "ao " : "à ") + DIAS[i]; }
function noDia(i) { return (masculino(i) ? "no " : "na ") + DIAS[i]; }

function iso(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function deIso(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
function maisDias(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function hojeZero() { var h = new Date(); return new Date(h.getFullYear(), h.getMonth(), h.getDate()); }
var MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro",
  "outubro", "novembro", "dezembro"];
/* Escritas a mao: a forma curta do navegador varia ("27/09", "27 set", "27 de set."). */
function porExtenso(d, comAno) {
  if (isNaN(d)) return "data por indicar";
  return DIAS[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()] + (comAno ? " de " + d.getFullYear() : "");
}
function curta(d) { return isNaN(d) ? "?" : d.getDate() + " " + MESES[d.getMonth()].slice(0, 3); }
/* As frases comecam por maiuscula; os dias e os meses, a meio delas, nao. */
function maius(s) { s = String(s == null ? "" : s); return s.charAt(0).toUpperCase() + s.slice(1); }
function noDiaExtenso(d) { return (masculino(d.getDay()) ? "no " : "na ") + porExtenso(d); }
function dataValida(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !isNaN(deIso(s)); }
function diasEntre(a, b) { return Math.round((b - a) / 86400000); }

function diaEntrega() { var d = Math.round(num(CFG.loja.diaEntrega)); return d >= 0 && d <= 6 ? d : 0; }
function diaFecho() { var d = Math.round(num(CFG.loja.diaFecho)); return d >= 0 && d <= 6 ? d : 3; }
function horaFecho() { var h = Math.round(num(CFG.loja.horaFecho)); return h >= 0 && h <= 23 ? h : 23; }
function diasAntes() { return ((diaEntrega() - diaFecho() + 7) % 7) || 7; }

function fecho(entrega) {
  var q = maisDias(entrega, -diasAntes());
  q.setHours(horaFecho(), 59, 59, 999);
  return q;
}
function proximasDatas(quantas) {
  var d = hojeZero(), alvo = diaEntrega(), saida = [];
  d.setDate(d.getDate() + (((alvo - d.getDay() + 7) % 7) || 7));
  for (var i = 0; i < quantas; i++) { saida.push(new Date(d.getTime())); d = maisDias(d, 7); }
  return saida;
}
/* Datas que ainda aceitam encomenda. As "fornadas cheias" continuam a
   aparecer, marcadas como esgotadas, para o cliente perceber porque nao pode. */
function datasAbertas() {
  var agora = new Date();
  var limite = Math.max(1, Math.round(num(CFG.loja.semanas)) || 8);
  var bloqueados = CFG.loja.diasBloqueados || [];
  return proximasDatas(limite + 16).filter(function (d) {
    return agora <= fecho(d) && bloqueados.indexOf(iso(d)) < 0;
  }).slice(0, limite);
}
function estaCheia(chave) { return (CFG.loja.diasCheios || []).indexOf(chave) >= 0; }
function datasSelecionaveis() { return datasAbertas().filter(function (d) { return !estaCheia(iso(d)); }); }

/* Garante que a data escolhida ainda aceita encomendas. Corre antes de desenhar
   e outra vez ao enviar, porque a pagina pode ficar aberta para la do fecho. */
function acertarData() {
  var validas = datasSelecionaveis().map(iso);
  if (validas.indexOf(dataEscolhida) < 0) dataEscolhida = validas[0] || null;
  return dataEscolhida;
}

/* prazo minimo de cada produto -------------------------------------------- */
function prazoProduto(p) { return Math.max(0, Math.round(num(p.prazo))); }
function servePara(p, chave) {
  if (!chave) return true;
  if (Array.isArray(p.datas) && p.datas.length && p.datas.indexOf(chave) < 0) return false;
  return diasEntre(hojeZero(), deIso(chave)) >= prazoProduto(p);
}

/* ------------------------------------------------------ 3. carregar/guardar */
function aplicar(cfg) {
  var l = Object.assign({}, PADRAO.loja, (cfg && cfg.loja) || {});
  function comId(o, usados) {
    /* um produto juntado a mao, ou por um CMS, pode vir sem id */
    var base = String(o.id || limpaNome(o.nome)), novo = base, n = 2;
    while (usados[novo]) novo = base + "-" + n++;
    usados[novo] = true;
    o.id = novo;
    return o;
  }
  var idsProdutos = {};
  CFG = {
    loja: l,
    produtos: (cfg && Array.isArray(cfg.produtos) ? cfg.produtos : PADRAO.produtos)
      .filter(function (p) { return p && (p.id || p.nome); })
      .map(function (p) {
        comId(p, idsProdutos);
        if (Array.isArray(p.variantes)) {
          var idsSabores = {};
          p.variantes = p.variantes.filter(function (v) { return v && (v.id || v.nome); })
            .map(function (v) { return comId(v, idsSabores); });
        }
        return p;
      }),
    galeria: (cfg && Array.isArray(cfg.galeria) ? cfg.galeria : [])
      .filter(function (g) { return g && g.imagem; })
      .map(function (g) { g.id = String(g.id || id()); return g; }),
    perguntas: (cfg && Array.isArray(cfg.perguntas)) ? cfg.perguntas : [],
    testemunhos: (cfg && Array.isArray(cfg.testemunhos)) ? cfg.testemunhos : []
  };
}
function paraPublicar() {
  var c = { loja: CFG.loja, produtos: CFG.produtos, perguntas: CFG.perguntas, testemunhos: CFG.testemunhos };
  /* vazia nao vai: um produtos.json de antes da galeria continua a ser reconhecido como igual */
  if (CFG.galeria.length) c.galeria = CFG.galeria;
  return c;
}
function guardar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
  catch (e) { return false; }
}
var escreverCfg = adiar(function () {
  if (!guardar(CHAVE_CFG, { alterado: true, dados: CFG, base: basePublicada })) {
    avisar("Não consegui guardar: o armazenamento do navegador está cheio. Publique e retire fotografias pesadas.");
  }
}, 350);
function guardarCfg(deVagas) {
  soVagas = deVagas === true && (!porPublicar || soVagas);
  porPublicar = true; escreverCfg(); mostrarBotoesPublicar();
}
/* Uma encomenda que nao ficou gravada nao pode passar por registada. */
function guardarEnc() {
  if (guardar(CHAVE_ENC, ENCOMENDAS)) {
    guardar(CHAVE_APAGADAS, APAGADAS);
    acertarVagas();
    copiarDaquiAPouco();
    return true;
  }
  avisar("ATENÇÃO: a encomenda não ficou guardada, a memória deste navegador está cheia. " +
    "Em Definições, publique as fotografias e descarte as alterações locais.");
  return false;
}
function registarEncomenda(e) {
  if (ENCOMENDAS.some(function (x) { return x.id === e.id; })) { avisar("Esta encomenda já estava registada."); return false; }
  e.mudou = Date.now();
  delete APAGADAS[e.id];
  ENCOMENDAS.push(e);
  if (!guardarEnc()) { ENCOMENDAS.pop(); return false; }
  avisar("Encomenda registada.");
  return true;
}
function apagarEncomendas(quais) {
  var agora = Date.now();
  ENCOMENDAS = ENCOMENDAS.filter(function (x) {
    if (!quais(x)) return true;
    APAGADAS[x.id] = agora;
    return false;
  });
  guardarEnc();
}
/* O que o cliente envia foi escrito no telemovel dele: antes de registar compara-se
   com os precos, as datas e os limites da loja. */
function duvidas(e) {
  var d = [], dia = deIso(e.data), somas = {};
  if (e.data < iso(new Date())) d.push("A data, " + porExtenso(dia, true) + ", já passou.");
  else if (dia.getDay() !== diaEntrega()) d.push("A data, " + porExtenso(dia, true) + ", não é um dia de fornada.");
  else if ((CFG.loja.diasBloqueados || []).indexOf(e.data) >= 0) d.push("Fechou a data de " + porExtenso(dia) + ".");
  else if (estaCheia(e.data)) d.push("Marcou a fornada de " + porExtenso(dia) + " como cheia.");
  else if (new Date() > fecho(dia)) d.push("As encomendas para " + porExtenso(dia) + " já fecharam. Veja a que horas chegou a mensagem.");
  e.itens.forEach(function (i) {
    var par = produtoDoItem(i);
    if (!par) { d.push("“" + i.nome + "” não existe na lista de produtos."); return; }
    var certo = par.v ? precoVar(par.p, par.v) : num(par.p.preco);
    if (temPedido(par.p)) {
      var resto = i.nome.slice(par.p.nome.length + 2), tam = tamanhosDe(par.p).filter(function (x) { return !x.nome || resto === x.nome || resto.indexOf(x.nome + ",") === 0; })[0];
      if (!tam) { d.push("“" + i.nome + "” não corresponde a nenhum tamanho da lista."); return; }
      certo = tam.preco;
    }
    if (Math.abs(certo - num(i.preco)) > .005) d.push("“" + i.nome + "” vem a " + eur(num(i.preco)) + " e na loja custa " + eur(certo) + ".");
    somas[par.p.id] = (somas[par.p.id] || 0) + num(i.qtd);
  });
  Object.keys(somas).forEach(function (k) {
    var p = achar(k, ""), livres = vagas(p, e.data);
    if (somas[k] > maximoDe(p)) d.push("São " + somas[k] + " de “" + p.nome + "”, e o máximo por encomenda é " + maximoDe(p) + ".");
    if (somas[k] > livres) d.push("São " + somas[k] + " de “" + p.nome + "”, e para " + curta(dia) + (livres ? " só há " + livres + "." : " já não há vagas."));
  });
  return d;
}
function registarComCuidado(e, depois) {
  if (ENCOMENDAS.some(function (x) { return x.id === e.id; })) { avisar("Esta encomenda já estava registada."); return; }
  var d = duvidas(e);
  function sim() { if (registarEncomenda(e)) depois(); }
  if (!d.length) { sim(); return; }
  dialogoTexto("Confirme antes de registar", '<ul class="duvidas"><li>' + d.map(esc).join("</li><li>") + "</li></ul>" +
    '<button type="button" class="botao" id="confirma-sim">Registar mesmo assim</button>' +
    '<button type="button" class="botao linha" data-acao="fechar-dialogo">Não registar</button>');
  $("#confirma-sim").addEventListener("click", function () { fecharDialogo($("#velo-texto")); sim(); });
}
var guardarCarrinho = adiar(function () {
  guardar(CHAVE_CAR, { itens: carrinho, data: dataEscolhida, modo: modoEntrega });
}, 250);

function arrancar() {
  var local = null;
  try {
    local = JSON.parse(localStorage.getItem(CHAVE_CFG) || "null");
    ENCOMENDAS = JSON.parse(localStorage.getItem(CHAVE_ENC) || "[]");
    APAGADAS = JSON.parse(localStorage.getItem(CHAVE_APAGADAS) || "null") || {};
    var c = JSON.parse(localStorage.getItem(CHAVE_CAR) || "null");
    if (c && c.itens) { carrinho = c.itens; dataEscolhida = c.data || null; modoEntrega = c.modo || modoEntrega; }
  } catch (e) { ENCOMENDAS = []; }
  largarCestoEnviado();

  function pronto() {
    modoEntrega = modoPermitido(modoEntrega);
    desenharSite();
    document.documentElement.classList.remove("a-carregar");
    seguirEndereco();
    if (!pilha.length) tirarGuarda();
    if (equipamentoDaLoja()) copiarEncomendas();
  }
  var temLocal = !!(local && local.alterado && local.dados);
  if (temLocal) {
    aplicar(local.dados); porPublicar = true; basePublicada = local.base || null;
    pronto();
  }
  lerPublicado().then(function (j) {
    if (!temLocal) { esquecerEnvio(); basePublicada = impressao(j); aplicar(j); pronto(); return; }
    /* ha alteracoes neste equipamento: ja estao publicadas? mudou alguma coisa entretanto? */
    if (igualAoPublicado(j)) { esquecerEnvio(); largarLocais(j); return; }
    var env = envioPendente();
    if (env && impressao(j) === env.marca) { envioConcluido(j); return; }
    if (env && impressao(j) === basePublicada && Date.now() - env.quando < PRAZO_ESPERA) { esperarSite(env.marca, env.quando); return; }
    divergiu = !!basePublicada && impressao(j) !== basePublicada;
    if (divergiu) desenharFaixaLocal();
  }).catch(function (e) {
    if (temLocal) return;
    falhaCarregar = location.protocol === "file:" ? "disco" : e instanceof SyntaxError ? "conteudo" : "rede";
    console.error(falhaCarregar === "conteudo" ? "O produtos.json tem um erro de escrita:" : "Não abriu:", e);
    aplicar(PADRAO);
    pronto();
  });
}

function lerPublicado() {
  return fetch("produtos.json", { cache: "no-cache" }).then(function (r) {
    if (!r.ok) throw new Error("produtos.json: " + r.status);
    return r.json();
  });
}
function impressao(o) { return hashCurto(JSON.stringify(o)); }
function igualAoPublicado(j) {
  var p = JSON.stringify(j);
  return p === JSON.stringify(prepararPacote().copia) || p === JSON.stringify(paraPublicar());
}
/* O site publico ja tem tudo: deixa de fazer sentido uma versao so deste equipamento. */
function largarLocais(j) {
  escreverCfg.cancelar();
  try { localStorage.removeItem(CHAVE_CFG); } catch (e) {}
  porPublicar = false; soVagas = false; divergiu = false; basePublicada = impressao(j);
  aplicar(j); desenharSite();
  if ($("#painel-gestao").classList.contains("aberto")) desenharGestao();
}

/* Formas de recolha activas. A loja pode ter so levantamento, so entrega
   ao domicilio, ou as duas. */
function haLevantamento() { return CFG.loja.levantamento !== false; }
function haEntrega() { return CFG.loja.entrega === true; }
function modoPermitido(m) {
  if (m === "entrega" && haEntrega()) return "entrega";
  if (m === "levantamento" && haLevantamento()) return "levantamento";
  return haLevantamento() ? "levantamento" : "entrega";
}
/* Palavra a usar no site: com entrega ao domicilio fala-se de entrega,
   so com levantamento seria enganador. */
function palavraRecolha(maiuscula) {
  var p = haEntrega() ? "entrega" : "levantamento";
  return maiuscula ? p.charAt(0).toUpperCase() + p.slice(1) : p;
}

/* ------------------------------------------------------- 4. site publico */
function ativos() { return CFG.produtos.filter(function (p) { return p.ativo !== false; }); }
function variantes(p) { return temPedido(p) ? [] : (p.variantes || []).filter(function (v) { return v.ativo !== false; }); }
function precoVar(p, v) {
  return v.preco === "" || v.preco === null || v.preco === undefined ? num(p.preco) : num(v.preco);
}
/* O que o cliente escolhe num produto: sabores (cookies), tamanhos, ou as duas
   coisas juntas, a que se chama opcoes (brownie). */
var PALAVRAS = {
  sabores: { um: "sabor", varios: "sabores", de: "do ", deste: "deste ", o: "o ", este: "este ", novo: "Novo " },
  tamanhos: { um: "tamanho", varios: "tamanhos", de: "do ", deste: "deste ", o: "o ", este: "este ", novo: "Novo " },
  opcoes: { um: "opção", varios: "opções", de: "da ", deste: "desta ", o: "a ", este: "esta ", novo: "Nova " }
};
function palavras(p) { return PALAVRAS[p.opcoes] || PALAVRAS.sabores; }
/* "Cookies · Arando", mas "Brownie XL" e nao "Brownie · Brownie XL" */
function nomeCompleto(p, v, meio) {
  var n = String(v.nome || ""), base = String(p.nome || "");
  return base && (n + " ").toLowerCase().indexOf(base.toLowerCase() + " ") === 0 ? n : base + (meio || " · ") + n;
}
/* Caixa sortida: uma opcao com "sortida": 6 e uma caixa de 6 pecas que o cliente compoe
   com os outros sabores. No cesto a chave leva a composicao, "p1|v5|v1:2~v3:4", e o
   nome diz o que vai la dentro, para a loja nao ter de adivinhar. */
function pecasSortida(v) { var n = Math.round(num(v && v.sortida)); return n > 1 ? Math.min(n, 60) : 0; }
function saboresDaCaixa(p) { return variantes(p).filter(function (x) { return !pecasSortida(x); }); }
function lerComposicao(p, v, texto) {
  var soma = 0, falhou = false, partes = String(texto || "").split("~").map(function (x) {
    var m = x.match(/^(.+):(\d+)$/), sabor = m && saboresDaCaixa(p).filter(function (y) { return y.id === m[1]; })[0];
    if (!sabor) { falhou = true; return null; }
    soma += +m[2];
    return { v: sabor, n: +m[2] };
  });
  return falhou || soma !== pecasSortida(v) ? null : partes;
}
function nomeSortida(p, v, partes) {
  return nomeCompleto(p, v) + ": " + partes.map(function (x) { return x.n + " " + x.v.nome; }).join(", ");
}

/* Quantos se podem pedir: por encomenda, e por fornada contando as que a loja ja registou. */
function maximoDe(p) {
  var m = Math.round(num(p.maximo)), geral = Math.round(num(CFG.loja.maximoProduto));
  return m > 0 ? m : geral > 0 ? geral : Infinity;
}
function vagas(p, data) {
  var tecto = Math.round(num(p.porData));
  if (tecto <= 0 || !data) return Infinity;
  return Math.max(0, tecto - num(((CFG.loja.reservas || {})[data] || {})[p.id]));
}
function juntarAoCesto(chave) {
  var p = achar(chave.split("|")[0], "");
  if (!p) return false;
  var tem = qtdProduto(p), livres = vagas(p, dataEscolhida);
  if (tem >= livres) { avisar("Para " + curta(deIso(dataEscolhida)) + " só há " + livres + " de " + p.nome + ". Escolha outra data se precisar de mais."); return false; }
  if (tem >= maximoDe(p)) { avisar("O máximo por encomenda é " + maximoDe(p) + ". Para mais, fale comigo primeiro."); return false; }
  carrinho[chave] = (carrinho[chave] || 0) + 1;
  return true;
}
/* A contagem sai das encomendas registadas e segue no produtos.json, so com numeros. */
function acertarVagas() {
  var hoje = iso(new Date()), conta = {}, novo = {};
  ENCOMENDAS.forEach(function (e) {
    if (e.data < hoje) return;
    e.itens.forEach(function (i) {
      var par = produtoDoItem(i);
      if (!par || num(par.p.porData) <= 0) return;
      conta[e.data] = conta[e.data] || {};
      conta[e.data][par.p.id] = (conta[e.data][par.p.id] || 0) + num(i.qtd);
    });
  });
  Object.keys(conta).sort().forEach(function (d) {
    novo[d] = {};
    Object.keys(conta[d]).sort().forEach(function (k) { novo[d][k] = conta[d][k]; });
  });
  if (JSON.stringify(novo) === JSON.stringify(CFG.loja.reservas || {})) return;
  CFG.loja.reservas = novo;
  guardarCfg(true);
  desenharSite();
  if (soVagas && GITHUB && !PREVISUALIZACAO) publicarSite(false, true);
}

/* Sinal pedido para aceitar a encomenda, em percentagem do total. */
function sinal() { var n = num(CFG.loja.sinal); return n > 0 && n <= 100 ? n : 0; }
function valorSinal(total) { return Math.round(num(total) * sinal()) / 100; }

function faixaPreco(p) {
  var vs = variantes(p);
  var precos = temPedido(p) ? tamanhosDe(p).map(function (x) { return x.preco; })
    : vs.map(function (v) { return precoVar(p, v); });
  if (!precos.length) return { min: num(p.preco), varios: false };
  var mi = Math.min.apply(null, precos), ma = Math.max.apply(null, precos);
  return { min: mi, varios: ma > mi };
}

/* Pedido proprio (bolo de aniversario): em vez de quantidades, o cliente escolhe tamanho,
   massa e recheio e diz o que quer escrito. Segue numa mensagem so dele e o preco final e
   a loja que o da. As listas sao texto simples, para se mudarem na Gestao. */
function temPedido(p) { return p.pedido === true; }
function tamanhosDe(p) {
  var linhas = String(p.tamanhos || "").split(/\r?\n/).map(function (l) {
    var m = l.trim().match(/^(.+?)\s*[=:]\s*([\d.,]+)\s*€?$/);
    return m ? { nome: m[1], preco: num(m[2]) } : l.trim() ? { nome: l.trim(), preco: num(p.preco) } : null;
  }).filter(Boolean);
  return linhas.length ? linhas : [{ nome: "", preco: num(p.preco) }];
}
function minuscula(x) { x = String(x); return x.charAt(0).toLowerCase() + x.slice(1); }
/* domingos em que este produto ainda se pode pedir */
function datasDoPedido(p) {
  return p.esgotado === true ? [] : datasSelecionaveis().map(iso).filter(function (d) { return servePara(p, d) && vagas(p, d) > 0; });
}
/* pedido registado cujo preco a loja ainda nao acertou */
function porAcertar(e) {
  return !e.acertado && e.itens.some(function (i) { var par = produtoDoItem(i); return !!par && temPedido(par.p); });
}

function desenharSite() {
  var L = CFG.loja;
  acertarData();
  document.title = L.nome + " · Doçaria caseira" + (L.localidade ? " em " + L.localidade : "") + ", por encomenda";
  /* o "Li" ja esta desenhado no monograma, ao lado: escreve-se so o resto do nome */
  var resto = String(L.nome).replace(/^li\s+/i, "");
  $("#nav-nome").textContent = resto;
  $("#rodape-nome").textContent = resto;
  $("#lema").textContent = L.lema || "";
  $("#assinatura").textContent = palavraRecolha(true) + " " + aoDia(diaEntrega()) + (L.localidade ? ", em " + L.localidade : "");
  $("#sobre-texto").textContent = L.sobre || "";
  $("#sobre-titulo").textContent = "Feito de raiz, sem pressa";
  $("#rodape-entrega").textContent = L.zona || "";
  $("#nota-produtos").textContent = "Os preços são por " +
    "peça inteira, salvo indicação em contrário.";
  $("#nota-alergenios").innerHTML = "Tudo é feito na mesma cozinha, com cereais com glúten, ovos, leite, soja e " +
    "frutos de casca rija. " + '<a href="#alergenios" data-acao="ver-alergenios">Ver os alergénios de cada produto</a>.';

  $("#passo-1").textContent = "Escolhe o que quer e " + artigoDia(diaEntrega()) + " em que prefere " +
    (haEntrega() ? "receber" : "levantar") + ". Pode encomendar com semanas de antecedência.";
  $("#passo-2").textContent = "As encomendas de cada " + DIAS[diaEntrega()] + " fecham " +
    noDia(diaFecho()) + " anterior, às " + horaFecho() + "h59, para dar tempo de comprar tudo fresco.";
  $("#passo-3").textContent = "Envia o pedido, eu confirmo por mensagem e combinamos " +
    (haEntrega() ? "a entrega" : "o levantamento") + " e o pagamento" +
    (L.pagamentos ? " (" + L.pagamentos + ")" : "") + "." +
    (sinal() ? " A encomenda fica aceite com um sinal de " + fmtNum(sinal()) + "%." : "");
  $("#titulo-data").textContent = "Para que " + DIAS[diaEntrega()] + "?";

  desenharPilares();
  desenharRedes();
  desenharLegal();
  desenharProdutos();
  desenharGaleria();
  desenharDatas();
  desenharOpcoesEntrega();
  desenharResumo();
  desenharFaixa();
  desenharPerguntas();
  desenharTestemunhos();
  dadosEstruturados();
  desenharFaixaLocal();
  $("#lig-gestao").hidden = !(PREVISUALIZACAO || equipamentoDaLoja());
}

/* Quem gere a loja ve aqui a sua versao, nao a do publico. Sem este aviso
   parecia que o site ja tinha mudado. */
function desenharFaixaLocal() {
  var f = $("#faixa-local");
  f.hidden = !porPublicar;
  if (!porPublicar) return;
  f.innerHTML = '<div class="envolve"><span>' + (divergiu
    ? "Tem alterações por publicar neste equipamento, e o site público mudou entretanto."
    : "Está a ver alterações por publicar, guardadas só neste equipamento.") + "</span>" +
    '<button type="button" data-acao="abrir-gestao">Abrir a gestão</button>' +
    '<button type="button" data-acao="descartar-local">Voltar à versão publicada</button></div>';
}

function desenharPilares() {
  var L = CFG.loja;
  var pilares = [
    ["Uma fornada por semana", "Tudo é feito de raiz na véspera, em quantidades pequenas."],
    ["Só por encomenda", "Nada fica em montra à espera de comprador. Faz-se o que foi pedido."],
    [palavraRecolha(true) + " " + aoDia(diaEntrega()), L.zona || ""]
  ];
  $("#pilares").innerHTML = pilares.map(function (p) {
    return '<div class="pilar"><h3>' + esc(p[0]) + "</h3><p>" + esc(p[1]) + "</p></div>";
  }).join("");
}

function rede(url, nome, simbolo) {
  return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(nome) +
    '"><svg aria-hidden="true"><use href="#' + simbolo + '"/></svg></a>';
}
function telefoneVisivel(w) {
  var s = String(w || "").replace(/\D/g, "");
  if (s.indexOf("351") === 0) s = s.slice(3);
  return s.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
}
/* 912 345 678, 00351 912..., +351 912... : tudo da 351912345678 */
function numeroCompleto(n) {
  var s = String(n || "").replace(/\D/g, "").replace(/^00/, "");
  return /^[29]\d{8}$/.test(s) ? "351" + s : s;
}
function temWhatsapp() {
  var w = numeroCompleto(CFG.loja.whatsapp);
  return w.length >= 11 && w !== "351900000000" ? w : "";
}
/* So o endereco da rede social, sem a pagina da loja, nao serve a ninguem. */
function paginaPropria(url) {
  return /^https?:\/\/[^\/]+\/[^\/?#]/i.test(String(url || "").trim()) ? String(url).trim() : "";
}
function desenharRedes() {
  var L = CFG.loja, h = "";
  if (paginaPropria(L.instagram)) h += rede(paginaPropria(L.instagram), "Instagram", "s-instagram");
  if (paginaPropria(L.facebook)) h += rede(paginaPropria(L.facebook), "Facebook", "s-facebook");
  if (temWhatsapp()) h += rede("https://wa.me/" + temWhatsapp(), "WhatsApp", "s-whatsapp");
  if (L.email) h += rede("mailto:" + L.email, "Email", "s-email");
  $("#redes").innerHTML = h;
  var contactos = [];
  if (temWhatsapp()) contactos.push(telefoneVisivel(temWhatsapp()));
  if (L.email) contactos.push(L.email);
  $("#rodape-contacto").textContent = contactos.join("  ·  ");
}
function desenharLegal() {
  var L = CFG.loja, h = "";
  h += '<a href="#privacidade" data-acao="ver-privacidade">Privacidade</a>';
  h += '<a href="#alergenios" data-acao="ver-alergenios">Alergénios</a>';
  if (L.livroReclamacoes) {
    h += '<a href="' + esc(L.livroReclamacoes) + '" target="_blank" rel="noopener noreferrer">Livro de reclamações</a>';
  }
  if (L.nif) h += "<span>NIF " + esc(L.nif) + "</span>";
  h += "<span>© " + new Date().getFullYear() + " " + esc(L.nome) + "</span>";
  $("#legal").innerHTML = h;
}

function desenharFaixa() {
  var abertas = datasAbertas(), livres = datasSelecionaveis(), alvo = $("#faixa-fornada");
  if (!livres.length) {
    alvo.innerHTML = '<span class="conta">' + (abertas.length ? "As próximas fornadas estão completas."
      : "Encomendas temporariamente fechadas.") + "</span>";
    return;
  }
  var proxima = livres[0], q = fecho(proxima), saltou = iso(proxima) !== iso(abertas[0]);
  var horas = Math.ceil((q - new Date()) / 3600000), dias = Math.floor(horas / 24);
  var contagem = horas <= 1 ? "última hora" : horas < 48 ? "faltam " + horas + " horas" : "faltam " + dias + " dias";
  alvo.innerHTML =
    '<div class="peca"><span class="chave">' + (saltou ? "Próxima fornada com vagas" : "Próxima fornada") +
    "</span><b>" + esc(maius(porExtenso(proxima))) + "</b></div>" +
    '<div class="peca"><span class="chave">Encomendas até</span><span class="conta">' +
    esc(maius(porExtenso(q))) + ", " + horaFecho() + 'h59 <span class="urgente">(' + contagem + ")</span></span></div>";
}

function qtdProduto(p) {
  return itensCarrinho().reduce(function (s, i) { return s + (i.produto === p ? i.qtd : 0); }, 0);
}
function marcas(o) {
  return (o.novo ? '<span class="etiqueta nova">Nova fornada</span>' : "") +
    (o.destaque ? '<span class="etiqueta dest">Mais pedido</span>' : "");
}
function caixaFoto(o, classe, alt) {
  var h = '<div class="' + classe + (o.imagem ? '" data-lupa="' + esc(o.imagem) + '" title="Ver maior' : "") + '">';
  h += '<svg class="selo-vazio" aria-hidden="true"><use href="#s-marca"/></svg>';
  if (o.imagem) {
    h += '<img src="' + esc(o.imagem) + '" alt="' + esc(alt || o.nome) +
      '" loading="lazy" decoding="async" onerror="this.remove()">';
  }
  return h + "</div>";
}
function passo(chave, permitido, nome) {
  var q = carrinho[chave] || 0;
  return '<div class="passo' + (q ? "" : " zero") + '">' +
    '<button type="button" data-menos="' + chave + '" aria-label="Menos ' + esc(nome) + '"' + (q ? "" : " disabled") + ">&minus;</button>" +
    "<b>" + q + "</b>" +
    '<button type="button" data-mais="' + chave + '" aria-label="Mais ' + esc(nome) + '"' + (permitido ? "" : " disabled") + ">+</button></div>";
}

function desenharProdutos() {
  var produtos = ativos();
  if (!produtos.length) {
    $("#lista-produtos").innerHTML = "<p>" + (
      falhaCarregar === "disco" ? "Os navegadores não deixam ler o produtos.json quando o site é aberto diretamente do disco. " +
        "No endereço publicado a montra aparece."
      : falhaCarregar ? "Não consegui abrir a montra. Verifique a ligação à internet e tente outra vez."
      : "Ainda não há produtos publicados.") + "</p>" +
      (falhaCarregar === "rede" || falhaCarregar === "conteudo"
        ? '<button type="button" class="ver" data-acao="recarregar">Tentar outra vez</button>' : "");
    return;
  }
  var comFotos = produtos.some(function (p) {
    return p.imagem || variantes(p).some(function (v) { return v.imagem; });
  });
  $("#lista-produtos").className = "lista" + (comFotos ? "" : " sem-fotos");
  $("#lista-produtos").innerHTML = produtos.map(function (p) {
    var vs = variantes(p), pr = faixaPreco(p), q = qtdProduto(p), aberto = !!abertos[p.id];
    var disponivel = !motivoFora(p), livres = vagas(p, dataEscolhida), pedido = temPedido(p);
    if (pedido) { disponivel = datasDoPedido(p).length > 0; livres = Infinity; }
    var h = '<div class="produto' + (vs.length ? " com-sabores" : "") + (aberto ? " aberto" : "") + (disponivel ? "" : " indisponivel") + '">' +
      '<div class="item">' + (comFotos ? caixaFoto(p, "foto") : "") +
      '<div class="item-txt"><h3><button type="button" data-ficha="' + p.id +
      '" title="Ver ficha, ingredientes e alergénios">' + esc(p.nome) + "</button>" +
      marcas(p) + (prazoProduto(p) ? '<span class="etiqueta prazo">' + prazoProduto(p) + " dias de aviso</span>" : "") +
      (livres > 0 && livres <= 3 ? '<span class="etiqueta prazo">' + (livres === 1 ? "Resta 1" : "Restam " + livres) + " a " + esc(curta(deIso(dataEscolhida))) + "</span>" : "") + "</h3>" +
      (p.descricao ? "<p>" + esc(p.descricao) + "</p>" : "") + "</div>" +
      '<div class="item-dir"><div class="preco">' + (pr.varios ? "<small>Desde </small>" : "") + eur(pr.min) +
      (p.unidade ? " <small>/ " + esc(p.unidade) + "</small>" : "") + "</div>";
    if (p.esgotado === true) {
      h += '<span class="esgotado-txt">Esgotado</span>';
    } else if (pedido) {
      h += disponivel ? '<button type="button" class="ver" data-pedido="' + esc(p.id) + '">Fazer o pedido</button>'
        : '<span class="esgotado-txt">Sem datas</span>';
    } else if (!servePara(p, dataEscolhida)) {
      h += '<span class="esgotado-txt">' + (prazoProduto(p) ? "Precisa de " + prazoProduto(p) + " dias" : "Noutra data") + "</span>";
    } else if (!livres) {
      h += '<span class="esgotado-txt">Sem vagas a ' + esc(curta(deIso(dataEscolhida))) + "</span>";
    } else if (vs.length) {
      h += '<button type="button" class="ver" data-abrir="' + p.id + '" aria-expanded="' + (aberto ? "true" : "false") + '">' +
        (aberto ? "Fechar" : (q ? q + (q > 1 ? " escolhidos" : " escolhido") : "Ver " + palavras(p).varios)) + "</button>";
    } else {
      h += passo(p.id, true, p.nome);
    }
    h += "</div></div>";
    if (vs.length) {
      h += '<div class="sub' + (vs.length < 3 ? " poucos" : "") + '"><p class="dica-sabores"><b>' + esc(p.nome) +
        "</b> Escolha a quantidade de cada " + palavras(p).um + ".</p>" + vs.map(function (v) {
        var chave = p.id + "|" + v.id, caixa = pecasSortida(v), tem = caixa
          ? Object.keys(carrinho).some(function (c) { return c.indexOf(chave + "|") === 0 && carrinho[c] > 0; }) : carrinho[chave] > 0;
        return '<div class="sub-linha' + (tem ? " escolhido" : "") + '">' +
          (comFotos && v.imagem ? caixaFoto(v, "sub-foto", nomeCompleto(p, v, " ")) : "") +
          '<div class="sub-txt"><b>' + esc(v.nome) + "</b>" + marcas(v) +
          (v.descricao ? "<small>" + esc(v.descricao) + "</small>" : "") + "</div>" +
          '<div class="sub-preco">' + eur(precoVar(p, v)) + "</div>" +
          (caixa ? '<button type="button" class="ver" data-sortida="' + esc(chave) + '"' + (disponivel ? "" : " disabled") + ">" +
            (tem ? "Juntar outra" : "Escolher") + "</button>" : passo(chave, disponivel, nomeCompleto(p, v, " "))) + "</div>";
      }).join("") + "</div>";
    }
    return h + "</div>";
  }).join("");
  apontarSabores();
}
/* No computador os cartoes abrem por baixo da linha inteira. A seta diz de que
   produto sao, esteja ele na coluna da esquerda ou na da direita. */
function apontarSabores() {
  $$(".produto.aberto.com-sabores").forEach(function (e) {
    var botao = $(".ver", e), painel = $(".sub", e);
    if (!botao) return;
    var b = botao.getBoundingClientRect();
    painel.style.setProperty("--seta", Math.round(b.left + b.width / 2 - painel.getBoundingClientRect().left) + "px");
  });
}
window.addEventListener("resize", adiar(apontarSabores, 120));

/* Galeria: primeiro as fotografias soltas que a loja juntou, depois, se a loja
   quiser, as dos produtos. A mesma fotografia nunca aparece duas vezes. */
var LOTE_GALERIA = 15;
var galeriaToda = false;
function fotosGaleria() {
  var vistas = {}, fotos = [];
  function junta(src, legenda) {
    if (!src || vistas[src]) return;
    vistas[src] = true;
    fotos.push({ src: src, legenda: String(legenda || "").trim() });
  }
  CFG.galeria.forEach(function (g) { junta(g.imagem, g.legenda); });
  if (CFG.loja.galeriaProdutos !== false) {
    ativos().forEach(function (p) {
      junta(p.imagem, p.nome);
      variantes(p).forEach(function (v) { junta(v.imagem, nomeCompleto(p, v, ", ")); });
    });
  }
  return fotos;
}
/* so com fotografias de produtos, espera por quatro: menos do que isso parece um engano */
function galeriaVisivel(fotos) { return CFG.galeria.length > 0 || fotos.length >= 4; }
function desenharGaleria() {
  var fotos = fotosGaleria(), sec = $("#galeria"), mais = $("#galeria-mais");
  sec.hidden = !galeriaVisivel(fotos);
  $("#nav-galeria").hidden = sec.hidden;   /* sem galeria, o menu nao leva a lado nenhum */
  var aVista = galeriaToda ? fotos : fotos.slice(0, LOTE_GALERIA);
  $("#grelha-galeria").innerHTML = sec.hidden ? "" : aVista.map(function (f, i) {
    return '<button type="button" data-galeria="' + i + '" aria-label="Ampliar: ' + esc(f.legenda || "fotografia " + (i + 1)) + '">' +
      '<img src="' + esc(f.src) + '" alt="" loading="lazy" decoding="async"></button>';
  }).join("");
  mais.hidden = aVista.length === fotos.length;
  mais.textContent = "Ver as " + fotos.length + " fotografias";
}

function desenharDatas() {
  acertarData();
  var abertas = datasAbertas(), alvo = $("#datas");
  if (!abertas.length) {
    alvo.innerHTML = '<p class="mini">De momento não há datas abertas.</p>';
    return;
  }
  alvo.innerHTML = abertas.map(function (d) {
    var k = iso(d), cheia = estaCheia(k);
    return '<button type="button" class="data" data-data="' + k + '"' +
      ' aria-pressed="' + (k === dataEscolhida ? "true" : "false") + '"' + (cheia ? " disabled" : "") + ">" +
      '<span class="semana">' + esc(maius(DIAS[d.getDay()].split("-")[0])) + "</span>" +
      '<span class="dia">' + esc(curta(d)) + "</span>" +
      '<span class="fecha">' + (cheia ? "Fornada cheia" : "Fecha a " + esc(curta(fecho(d)))) + "</span></button>";
  }).join("");
}

function desenharOpcoesEntrega() {
  var L = CFG.loja, alvo = $("#opcoes-entrega");
  modoEntrega = modoPermitido(modoEntrega);
  if (!haLevantamento() || !haEntrega()) {
    alvo.innerHTML = "";
    $("#campo-morada").hidden = modoEntrega !== "entrega";
    return;
  }
  var taxa = num(L.taxaEntrega);
  var opcoes = [
    ["levantamento", "Levantamento", L.moradaLevantamento || "Combinado por mensagem"],
    ["entrega", "Entrega", taxa > 0 ? eur(taxa) + (num(L.entregaGratisAcima) > 0 ? ", grátis acima de " + eur(num(L.entregaGratisAcima)) : "") : "Sem custo"]
  ];
  alvo.innerHTML = opcoes.map(function (o) {
    return '<button type="button" class="opcao" data-modo="' + o[0] + '" aria-pressed="' +
      (modoEntrega === o[0] ? "true" : "false") + '"><b>' + esc(o[1]) + "</b><small>" + esc(o[2]) + "</small></button>";
  }).join("");
  $("#campo-morada").hidden = modoEntrega !== "entrega";
}

/* carrinho --------------------------------------------------------------- */
function motivoFora(p) {
  if (p.esgotado === true) return "está esgotado";
  if (!vagas(p, dataEscolhida)) return "já não tem vagas nesta data";
  if (servePara(p, dataEscolhida)) return "";
  return prazoProduto(p) ? "precisa de " + prazoProduto(p) + " dias de aviso" : "não se faz nesta data";
}
function itensCarrinho() {
  var saida = [];
  ativos().forEach(function (p) {
    var vs = variantes(p), fora = motivoFora(p);
    if (!vs.length && !temPedido(p) && carrinho[p.id] > 0) {
      saida.push({ chave: p.id, produto: p, nome: p.nome, preco: num(p.preco), qtd: carrinho[p.id], fora: fora });
    }
    vs.forEach(function (v) {
      var k = p.id + "|" + v.id;
      if (pecasSortida(v)) {
        Object.keys(carrinho).forEach(function (c) {
          var partes = c.indexOf(k + "|") === 0 && carrinho[c] > 0 && lerComposicao(p, v, c.slice(k.length + 1));
          if (partes) saida.push({ chave: c, produto: p, nome: nomeSortida(p, v, partes), preco: precoVar(p, v), qtd: carrinho[c], fora: fora });
        });
      } else if (carrinho[k] > 0) {
        saida.push({ chave: k, produto: p, nome: nomeCompleto(p, v), preco: precoVar(p, v), qtd: carrinho[k], fora: fora });
      }
    });
  });
  return saida;
}
function subtotal() {
  return itensCarrinho().reduce(function (s, i) { return s + i.preco * i.qtd; }, 0);
}
function taxaAplicada() {
  var L = CFG.loja;
  if (modoEntrega !== "entrega") return 0;
  var taxa = num(L.taxaEntrega), gratis = num(L.entregaGratisAcima);
  if (!taxa) return 0;
  if (gratis > 0 && subtotal() >= gratis) return 0;
  return taxa;
}
function total() { return subtotal() + taxaAplicada(); }

function desenharResumo() {
  var itens = itensCarrinho(), L = CFG.loja, h = "<h3>A sua encomenda</h3>";
  if (!itens.length) {
    h += '<p class="vazio-resumo">Ainda não escolheu nada. Use o botão + junto a cada produto.</p>';
  } else {
    h += "<ul>" + itens.map(function (i) {
      var corte = i.nome.indexOf(": ");   /* a composicao de uma caixa sortida vai em letra pequena */
      return "<li><span>" + (corte < 0 ? esc(i.nome) : esc(i.nome.slice(0, corte)) + '<small class="dentro">' + esc(i.nome.slice(corte + 2)) + "</small>") + (i.fora ? '<small class="fora">' + esc(maius(i.fora)) + "</small>" : "") +
        "</span>" + passo(i.chave, !i.fora, i.nome) + "<b>" + eur(i.preco * i.qtd) + "</b></li>";
    }).join("") + "</ul>" +
      '<button type="button" class="esvaziar" data-acao="esvaziar">Esvaziar</button>';
    if (taxaAplicada() > 0) {
      h += '<div class="linha-extra"><span>Entrega</span><span>' + eur(taxaAplicada()) + "</span></div>";
    } else if (modoEntrega === "entrega" && num(L.taxaEntrega) > 0) {
      h += '<div class="linha-extra"><span>Entrega</span><span>grátis</span></div>';
    }
  }
  var d = dataEscolhida ? deIso(dataEscolhida) : null;
  h += '<div class="total"><span>' + (d ? palavraRecolha(true) + " " + esc(noDiaExtenso(d)) : "Escolha a data") +
    "</span><b>" + eur(total()) + "</b></div>";
  if (sinal()) {
    h += '<p class="nota-sinal">Para aceitar a encomenda é pedido um sinal de ' + fmtNum(sinal()) + "%" +
      (itens.length ? ", <b>" + eur(valorSinal(total())) + "</b>" : "") + ". O resto paga-se " +
      (modoEntrega === "entrega" ? "na entrega" : "no levantamento") + ".</p>";
  }
  var minimo = num(L.minimoEncomenda);
  if (minimo > 0 && subtotal() > 0 && subtotal() < minimo) {
    h += '<p class="mini" style="margin-top:8px;color:var(--tijolo)">Encomenda mínima de ' + eur(minimo) +
      ". Faltam " + eur(minimo - subtotal()) + ".</p>";
  }
  if (temWhatsapp()) {
    h += '<button type="button" class="botao" data-acao="enviar">' +
      '<svg aria-hidden="true"><use href="#s-whatsapp"/></svg>Enviar pelo WhatsApp</button>' +
      '<button type="button" class="botao linha" data-acao="copiar">Copiar a encomenda</button>';
  } else {
    h += '<button type="button" class="botao" data-acao="copiar">Copiar a encomenda</button>';
  }
  h += '<p class="erro" id="erro-form" role="alert"></p><div id="pos-envio"></div>';
  $("#resumo").innerHTML = h;
  desenharBarra();
}

var MEDIA_ESTREITA = window.matchMedia ? window.matchMedia("(max-width: 940px)") : { matches: false };
function desenharBarra() {
  var barra = $("#barra-carrinho"), itens = itensCarrinho();
  var n = itens.reduce(function (s, i) { return s + i.qtd; }, 0);
  /* no ecra largo o resumo fixo ja mostra o total, a barra so estorvaria */
  var mostrar = n > 0 && MEDIA_ESTREITA.matches;
  barra.hidden = !mostrar;
  barra.classList.toggle("visivel", mostrar);
  document.body.classList.toggle("tem-barra", mostrar);
  $("#barra-total").textContent = eur(total());
  $("#barra-detalhe").textContent = n ? n + (n === 1 ? " artigo" : " artigos") +
    (dataEscolhida ? " · " + curta(deIso(dataEscolhida)) : "") : "sem artigos";
  $("#estado-carrinho").textContent = n
    ? "Encomenda: " + n + (n === 1 ? " artigo" : " artigos") + ", total " + eur(total()) + "."
    : "Encomenda vazia.";
}

function desenharPerguntas() {
  var sec = $("#perguntas"), qs = (CFG.perguntas || []).filter(function (q) { return q && q.p; });
  if (!qs.length) { sec.hidden = true; return; }
  sec.hidden = false;
  $("#lista-perguntas").innerHTML = qs.map(function (q) {
    return "<details><summary>" + esc(q.p) + '</summary><div class="resposta">' + esc(q.r || "") + "</div></details>";
  }).join("");
}
function desenharTestemunhos() {
  var sec = $("#testemunhos"), ts = (CFG.testemunhos || []).filter(function (t) { return t && t.texto; });
  if (!ts.length) { sec.hidden = true; return; }
  sec.hidden = false;
  $("#lista-testemunhos").innerHTML = ts.slice(0, 3).map(function (t) {
    return '<div class="testemunho"><p>' + esc(t.texto) + "</p>" +
      (t.autor ? "<cite>" + esc(t.autor) + "</cite>" : "") + "</div>";
  }).join("");
}

function dadosEstruturados() {
  var L = CFG.loja;
  var dados = {
    "@context": "https://schema.org",
    "@type": "Bakery",
    name: L.nome,
    description: L.sobre,
    image: location.origin + location.pathname.replace(/index\.html$/, "") + "partilha.jpg",
    address: { "@type": "PostalAddress", addressLocality: L.localidade || "Samora Correia", addressCountry: "PT" },
    areaServed: L.localidade || "Samora Correia",
    currenciesAccepted: "EUR",
    priceRange: "€€",
    makesOffer: ativos().slice(0, 12).map(function (p) {
      return {
        "@type": "Offer",
        itemOffered: { "@type": "Product", name: p.nome, description: p.descricao || "" },
        price: faixaPreco(p).min.toFixed(2),
        priceCurrency: "EUR",
        availability: p.esgotado ? "https://schema.org/OutOfStock" : "https://schema.org/PreOrder"
      };
    })
  };
  if (temWhatsapp()) dados.telephone = "+" + temWhatsapp();
  if (L.email) dados.email = L.email;
  var perfis = [paginaPropria(L.instagram), paginaPropria(L.facebook)].filter(Boolean);
  if (perfis.length) dados.sameAs = perfis;
  $("#dados-estruturados").textContent = JSON.stringify(dados);
}

/* ---------------------------------------------------------- 5. dialogos */
function focaveis(raiz) {
  return $$('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])', raiz)
    .filter(function (e) { return e.offsetParent !== null; });
}
/* Os dialogos podem abrir uns por cima dos outros (o talao sobre a gestao).
   A pilha sabe qual esta em cima e a quem devolver o foco. */
/* O botao "voltar" do telemovel fecha a janela de cima em vez de sair do site: enquanto
   houver janelas abertas ha uma entrada a mais no historico, a guarda. */
var guarda = !!(window.history && history.state && history.state.janela), aRecuar = false;
function porGuarda() {
  if (guarda || aRecuar) return;
  try { history.pushState({ janela: true }, ""); guarda = true; } catch (e) {}
}
function tirarGuarda() {
  /* espera um instante: fechar uma janela para abrir outra nao e sair */
  setTimeout(function () {
    if (pilha.length || !guarda || aRecuar) return;
    guarda = false; aRecuar = true;
    history.back();
  }, 0);
}
window.addEventListener("popstate", function () {
  if (aRecuar) { aRecuar = false; if (pilha.length) porGuarda(); return; }
  if (!guarda) return;
  guarda = false;
  fecharOdeCima();
  if (pilha.length) porGuarda();
});

function abrirDialogo(elem) {
  if (pilha.some(function (x) { return x.elem === elem; })) return;
  pilha.push({ elem: elem, antes: document.activeElement, chave: chaveFoco(document.activeElement) });
  elem.hidden = false;
  elem.classList.add("aberto");
  document.body.classList.add("travado");
  porGuarda();
  var alvo = elem.querySelector('[aria-selected="true"]') || focaveis(elem)[0];
  if (alvo) alvo.focus();
}
function fecharDialogo(elem) {
  var reg = pilha.filter(function (x) { return x.elem === elem; })[0];
  if (!reg) return;
  pilha = pilha.filter(function (x) { return x !== reg; });
  elem.classList.remove("aberto");
  elem.hidden = true;
  if (!pilha.length) {
    document.body.classList.remove("travado");
    document.body.classList.remove("a-imprimir");
    tirarGuarda();
  }
  var alvo = document.contains(reg.antes) ? reg.antes : (reg.chave ? $(reg.chave) : null);
  if (alvo && alvo.focus) alvo.focus({ preventScroll: true });
}
function fecharOdeCima() {
  var topo = pilha[pilha.length - 1];
  if (!topo) return;
  if (topo.elem.id === "painel-talao") fecharTalao();
  else if (topo.elem.id === "painel-gestao") fecharGestao();
  else fecharDialogo(topo.elem);
}
var temporizadorAviso = null;
function avisar(texto) {
  var el = $("#aviso");
  el.textContent = texto;
  el.classList.add("visivel");
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(function () { el.classList.remove("visivel"); }, 4200);
}
function dialogoTexto(titulo, html) {
  $("#texto-titulo").textContent = titulo;
  $("#texto-corpo").innerHTML = html;
  abrirDialogo($("#velo-texto"));
}
/* Confirmacao dentro da pagina: as janelas nativas do navegador falham em
   aplicacoes que abrem o site por dentro (Instagram, pre-visualizacoes). */
function confirmar(pergunta, botao, depois) {
  dialogoTexto("Confirmar", "<p>" + esc(pergunta) + "</p>" +
    '<button type="button" class="botao" id="confirma-sim">' + esc(botao) + "</button>" +
    '<button type="button" class="botao linha" data-acao="fechar-dialogo">Cancelar</button>');
  $("#confirma-sim").addEventListener("click", function () { fecharDialogo($("#velo-texto")); depois(); });
}
var lupaFotos = [], lupaPos = 0;
function abrirLupa(fotos, pos) {
  if (!fotos.length) return;
  lupaFotos = fotos;
  mostrarLupa(pos);
  abrirDialogo($("#lupa"));
}
function mostrarLupa(pos) {
  var n = lupaFotos.length;
  lupaPos = (pos + n) % n;
  var f = lupaFotos[lupaPos], conta = n > 1 ? (lupaPos + 1) + " de " + n : "";
  $("#lupa-img").src = f.src;
  $("#lupa-img").alt = f.legenda || "Fotografia da galeria";
  $("#lupa-legenda").textContent = f.legenda && conta ? f.legenda + " (" + conta + ")" : f.legenda || conta;
  $$(".lupa-passo").forEach(function (b) { b.hidden = n < 2; });
}

/* ---- pedido proprio ---- */
var pedidoAberto = null;
function escolhas(titulo, nome, valores, marcado) {
  if (!valores.length) return "";
  return '<fieldset class="escolhas"><legend>' + esc(titulo) + "</legend>" + valores.map(function (v, i) {
    return '<label class="ficha-escolha"><input type="radio" name="' + nome + '" value="' + i + '"' + (i === marcado ? " checked" : "") + "><span>" + v + "</span></label>";
  }).join("") + "</fieldset>";
}
function abrirPedido(idProduto) {
  var p = achar(idProduto, "");
  if (!p) return;
  var datas = datasDoPedido(p), tams = tamanhosDe(p), consente = $("#f-consente").checked;
  if (!datas.length) return;
  pedidoAberto = p;
  function campo(rot, idc, tipo, extra, dica, valor) {
    return '<label class="campo"><span>' + rot + '</span><input type="' + tipo + '" id="' + idc + '" ' + extra + ' value="' + esc(valor || "") + '">' +
      (dica ? '<span class="mini">' + dica + "</span>" : "") + "</label>";
  }
  dialogoTexto(p.nome, '<form id="form-pedido" novalidate>' +
    (tams[0].nome ? escolhas("Para quantas pessoas", "pd-tamanho", tams.map(function (x) { return esc(x.nome) + ", desde " + eur(x.preco).replace(/,00(?=\D|$)/, ""); }), 0) : "") +
    escolhas("Massa", "pd-massa", lista(p.massas).map(esc), -1) +
    escolhas("Recheio", "pd-recheio", lista(p.recheios).map(esc), -1) +
    campo("O que escrever no bolo", "pd-dizeres", "text", 'maxlength="30"', "Opcional, até 30 letras") +
    campo("Tema ou cores", "pd-tema", "text", 'maxlength="120"', "Opcional. Pode juntar uma fotografia na conversa do WhatsApp") +
    campo("Alergias", "pd-alergias", "text", 'maxlength="120"', "Se não houver, deixe vazio") +
    '<label class="campo"><span>Para que ' + DIAS[diaEntrega()] + '</span><select id="pd-data">' + datas.map(function (d) {
      return '<option value="' + d + '"' + (d === dataEscolhida ? " selected" : "") + ">" + esc(maius(porExtenso(deIso(d)))) + "</option>";
    }).join("") + "</select></label>" +
    campo("Nome", "pd-nome", "text", 'autocomplete="name" placeholder="Como se chama"', "", $("#f-nome").value) +
    campo("Telemóvel", "pd-tel", "tel", 'autocomplete="tel" inputmode="tel" placeholder="9xx xxx xxx"', "", $("#f-tel").value) +
    '<label class="consente"><input type="checkbox" id="pd-consente"' + (consente ? " checked" : "") + "><span>Autorizo que o meu nome e contacto sejam usados apenas para tratar deste pedido.</span></label>" +
    '<p class="nota-sinal">O preço final é confirmado por mensagem.' + (sinal() ? " O pedido fica aceite com um sinal de " + fmtNum(sinal()) + "%." : "") + "</p>" +
    '<p class="erro" id="pd-erro" role="alert"></p>' +
    '<button type="submit" class="botao">' + (temWhatsapp() ? "Pedir pelo WhatsApp" : "Copiar o pedido") + "</button></form>");
}
function enviarPedido() {
  var p = pedidoAberto, massas = lista(p.massas), recheios = lista(p.recheios), tams = tamanhosDe(p);
  function erro(texto, campo) { $("#pd-erro").textContent = texto; if (campo && $(campo)) $(campo).focus(); }
  function qual(nome) { var x = $('input[name="' + nome + '"]:checked'); return x ? +x.value : -1; }
  function valor(idc) { return $(idc).value.trim(); }
  var tam = tams[Math.max(0, qual("pd-tamanho"))], massa = massas[qual("pd-massa")], recheio = recheios[qual("pd-recheio")];
  erro("");
  if (massas.length && !massa) return erro("Escolha a massa.", 'input[name="pd-massa"]');
  if (recheios.length && !recheio) return erro("Escolha o recheio.", 'input[name="pd-recheio"]');
  if (datasDoPedido(p).indexOf(valor("#pd-data")) < 0) return erro("Essa data já fechou. Escolha outra.", "#pd-data");
  if (!valor("#pd-nome")) return erro("Falta o nome.", "#pd-nome");
  if (valor("#pd-tel").replace(/\D/g, "").length < 9) return erro("O telemóvel parece incompleto.", "#pd-tel");
  if (!$("#pd-consente").checked) return erro("Falta autorizar o uso do nome e do contacto para tratar do pedido.", "#pd-consente");
  var partes = [tam.nome, massa ? "massa de " + minuscula(massa) : "", recheio ? "recheio de " + minuscula(recheio) : ""].filter(Boolean);
  var base = {
    nome: valor("#pd-nome"), telefone: valor("#pd-tel"), data: valor("#pd-data"), modo: "levantamento", morada: "", taxa: 0,
    notas: [["Escrever no bolo", "#pd-dizeres"], ["Tema ou cores", "#pd-tema"], ["Alergias", "#pd-alergias"]]
      .map(function (x) { return valor(x[1]) ? x[0] + ": " + valor(x[1]) : ""; }).filter(Boolean).join("\n"),
    itens: [{ id: p.id, nome: p.nome + (partes.length ? ": " + partes.join(", ") : ""), preco: tam.preco, qtd: 1 }]
  };
  var codigo = codificar(paraCompacto(base));
  var e = Object.assign({}, base, { id: hashCurto(codigo), codigo: codigo, total: tam.preco, estado: "nova", criado: new Date().toISOString() });
  var texto = textoEncomenda(e), w = temWhatsapp(), url = "https://wa.me/" + w + "?text=" + encodeURIComponent(texto);
  ultimaEncomenda = e;
  /* quem encomendar mais alguma coisa nao volta a escrever o nome */
  $("#f-nome").value = base.nome; $("#f-tel").value = base.telefone;
  if (w) { publicarNoEndpoint(e, texto); window.open(url, "_blank", "noopener"); } else copiar(texto);
  $("#texto-corpo").innerHTML = '<div class="ok-envio" role="status">' + (w ? "Falta carregar em enviar no WhatsApp." : "Pedido copiado. Cole-o numa mensagem para a " + esc(CFG.loja.nome) + ".") +
    " Respondo com o preço final" + (sinal() ? " e, com o sinal de " + fmtNum(sinal()) + "%, o pedido fica aceite." : ".") + "</div>" +
    (w ? '<a class="botao linha" href="' + esc(url) + '" target="_blank" rel="noopener">O WhatsApp não abriu? Toque aqui</a>' : "") + botoesDepois() +
    '<button type="button" class="botao" data-acao="fechar-dialogo">Voltar aos produtos</button>';
}

/* ---- compor uma caixa sortida ---- */
var caixa = null;   /* { p, v, qtd: { idSabor: n } } */
function abrirCaixa(chave) {
  var k = chave.split("|"), p = achar(k[0], ""), v = achar(k[0], k[1]);
  if (!p || !v || !pecasSortida(v)) return;
  caixa = { p: p, v: v, qtd: {} };
  dialogoTexto(v.nome, "");
  desenharCaixa();
  var b = $("#texto-corpo button:not(:disabled)");
  if (b) b.focus();
}
function pecasNaCaixa() { return Object.keys(caixa.qtd).reduce(function (s, k) { return s + caixa.qtd[k]; }, 0); }
function desenharCaixa() {
  var n = pecasSortida(caixa.v), tem = pecasNaCaixa(), faltam = n - tem;
  $("#texto-corpo").innerHTML = '<p class="caixa-conta" role="status"><b>' + tem + " de " + n + "</b> " +
    (faltam > 1 ? "Faltam " + faltam + "." : faltam === 1 ? "Falta 1." : "A caixa está completa.") + "</p>" +
    '<div class="caixa-lista">' + saboresDaCaixa(caixa.p).map(function (x) {
      var q = caixa.qtd[x.id] || 0;
      return '<div class="caixa-linha"><span><b>' + esc(x.nome) + "</b>" + (x.descricao ? "<small>" + esc(x.descricao) + "</small>" : "") + "</span>" +
        '<div class="passo' + (q ? "" : " zero") + '"><button type="button" data-cx="-' + esc(x.id) + '" aria-label="Menos ' + esc(x.nome) + '"' + (q ? "" : " disabled") + ">&minus;</button>" +
        "<b>" + q + '</b><button type="button" data-cx="+' + esc(x.id) + '" aria-label="Mais ' + esc(x.nome) + '"' + (faltam ? "" : " disabled") + ">+</button></div></div>";
    }).join("") + "</div>" +
    '<button type="button" class="botao" data-acao="juntar-caixa"' + (faltam ? " disabled" : "") + ">Juntar à encomenda, " + eur(precoVar(caixa.p, caixa.v)) + "</button>" +
    '<button type="button" class="botao linha" data-acao="caixa-por-mim">Um pouco de tudo</button>';
}
function mexerNaCaixa(ordem) {
  var k = ordem.slice(1), q = (caixa.qtd[k] || 0) + (ordem.charAt(0) === "+" ? 1 : -1);
  if (q < 0 || (ordem.charAt(0) === "+" && pecasNaCaixa() >= pecasSortida(caixa.v))) return;
  caixa.qtd[k] = q;
  desenharCaixa();
}
function caixaPorMim() {
  var sabores = saboresDaCaixa(caixa.p), n = pecasSortida(caixa.v);
  caixa.qtd = {};
  for (var i = 0; i < n && sabores.length; i++) { var k = sabores[i % sabores.length].id; caixa.qtd[k] = (caixa.qtd[k] || 0) + 1; }
  desenharCaixa();
}
function juntarCaixa() {
  if (pecasNaCaixa() !== pecasSortida(caixa.v)) return;
  var chave = caixa.p.id + "|" + caixa.v.id + "|" + saboresDaCaixa(caixa.p).filter(function (x) { return caixa.qtd[x.id] > 0; })
    .map(function (x) { return x.id + ":" + caixa.qtd[x.id]; }).join("~");
  if (!juntarAoCesto(chave)) return;
  guardarCarrinho(); desenharProdutos(); desenharResumo();
  fecharDialogo($("#velo-texto"));
  avisar("Caixa junta à encomenda.");
}

function alergeniosDe(p, v) {
  return lista(p.alergenios).concat(v ? lista(v.alergenios) : []).filter(function (a, i, todos) {
    return todos.map(function (x) { return x.toLowerCase(); }).indexOf(a.toLowerCase()) === i;
  });
}
/* Ate quem faz os bolos confirmar a lista, o site nao a da como certa. */
function confirmado(p) { return p.alergeniosOk === true && lista(p.alergenios).length > 0; }
var AVISO_COZINHA = "Tudo é feito na mesma cozinha doméstica, onde se usam cereais com glúten, ovos, leite, soja, " +
  "frutos de casca rija e sementes de sésamo. Não é possível garantir ausência de vestígios.";

function abrirFicha(idProduto) {
  var p = CFG.produtos.filter(function (x) { return x.id === idProduto; })[0];
  if (!p) return;
  var vs = variantes(p), pr = faixaPreco(p), al = lista(p.alergenios);
  var h = "";
  if (p.imagem) h += '<img class="ficha-foto" src="' + esc(p.imagem) + '" alt="' + esc(p.nome) + '">';
  if (p.descricao) h += '<p class="lede">' + esc(p.descricao) + "</p>";
  h += '<div class="ficha-bloco"><h4>Preço</h4><p>' + (pr.varios ? "Desde " : "") + eur(pr.min) +
    (p.unidade ? " por " + esc(p.unidade) : "") + "</p></div>";
  if (p.ingredientes) h += '<div class="ficha-bloco"><h4>Ingredientes</h4><p>' + esc(p.ingredientes) + "</p></div>";
  h += '<div class="ficha-bloco"><h4>Alergénios</h4>' +
    (confirmado(p) ? "" : '<p class="por-confirmar">' + (al.length ? "Lista por confirmar." : "Por indicar.") +
      " Se tem alergias, pergunte antes de encomendar.</p>") +
    (al.length ? '<div class="alergenios"><span class="alergenio">' + al.map(esc).join('</span><span class="alergenio">') + "</span></div>" : "") +
    '<p class="mini" style="margin-top:8px">' + AVISO_COZINHA + "</p></div>";
  if (temPedido(p) && tamanhosDe(p)[0].nome) {
    h += '<div class="ficha-bloco"><h4>Tamanhos</h4><ul style="margin:0;padding-left:18px">' + tamanhosDe(p).map(function (x) {
      return "<li>" + esc(x.nome) + ", desde " + eur(x.preco) + "</li>";
    }).join("") + "</ul></div>";
  }
  if (p.conservacao) h += '<div class="ficha-bloco"><h4>Conservação</h4><p>' + esc(p.conservacao) + "</p></div>";
  if (prazoProduto(p)) {
    h += '<div class="ficha-bloco"><h4>Aviso prévio</h4><p>Este produto precisa de ' + prazoProduto(p) +
      " dias de antecedência.</p></div>";
  }
  if (vs.length) {
    h += '<div class="ficha-bloco"><h4>' + maius(palavras(p).varios) + '</h4><ul style="margin:0;padding-left:18px">' +
      vs.map(function (v) {
        var extra = lista(v.alergenios);
        return "<li>" + esc(v.nome) + ", " + eur(precoVar(p, v)) +
          (v.descricao ? '<br><span class="mini">' + esc(v.descricao) + "</span>" : "") +
          (extra.length ? '<br><span class="mini">Contém ainda: ' + esc(extra.join(", ")) + "</span>" : "") + "</li>";
      }).join("") + "</ul></div>";
  }
  h += '<button type="button" class="botao" data-acao="fechar-dialogo">Voltar à montra</button>';
  $("#ficha-titulo").textContent = p.nome;
  $("#ficha-corpo").innerHTML = h;
  abrirDialogo($("#velo-ficha"));
}

function textoPrivacidade() {
  var L = CFG.loja;
  return "<p>Quando faz uma encomenda, " + esc(L.nome) + " recebe o seu nome, o seu telemóvel, a data, os produtos e as " +
    "notas que escrever. Servem só para preparar a encomenda e falar consigo sobre ela.</p>" +
    "<p>A mensagem segue pela aplicação que usar (por exemplo o WhatsApp) e fica nessa aplicação e no equipamento de quem " +
    "gere a loja, que pode guardar uma cópia de segurança privada no GitHub, até ser apagada." + (String(L.endpoint || "").trim()
      ? " Ao carregar em enviar, segue também uma cópia para a caixa de encomendas da loja." : "") +
    " Não há conta neste site, nem publicidade, nem estatísticas de visitas.</p>" +
    "<p>Os produtos que escolhe ficam guardados no seu navegador, para não os perder se sair da página.</p>" +
    "<p>Pode pedir a qualquer momento para ver, corrigir ou apagar os seus dados" +
    (L.email ? ", escrevendo para " + esc(L.email) : ", pelo mesmo contacto onde encomendou") + ".</p>" +
    '<button type="button" class="botao" data-acao="fechar-dialogo">Percebi</button>';
}
function textoAlergenios() {
  function linha(nome, al, ok) {
    return "<tr><td>" + esc(nome) + "</td><td>" + (al.length ? esc(maius(al.join(", "))) : "Por indicar") +
      (ok ? "" : '<br><span class="por-confirmar">Por confirmar</span>') + "</td></tr>";
  }
  var linhas = ativos().map(function (p) {
    return linha(p.nome, lista(p.alergenios), confirmado(p)) + variantes(p).filter(function (v) {
      return lista(v.alergenios).length;
    }).map(function (v) { return linha(nomeCompleto(p, v), alergeniosDe(p, v), confirmado(p)); }).join("");
  }).join("");
  return '<table class="tab-alergenios">' + linhas + "</table>" +
    '<p class="mini" style="margin-top:14px">' + AVISO_COZINHA + " Em caso de alergia grave, fale comigo antes de encomendar.</p>" +
    '<button type="button" class="botao" data-acao="fechar-dialogo">Fechar</button>';
}

/* ------------------------------------------------------- 6. encomendar */
function validar() {
  var L = CFG.loja;
  function erro(msg, campo) { return { msg: msg, campo: campo || "" }; }
  var antes = dataEscolhida;
  acertarData();
  if (antes && antes !== dataEscolhida) {
    desenharDatas(); desenharProdutos(); desenharResumo(); desenharFaixa();
    return erro("As encomendas para " + porExtenso(deIso(antes)) + " já fecharam. " +
      (dataEscolhida ? "Passei para " + porExtenso(deIso(dataEscolhida)) + ", confirme se serve." : ""));
  }
  if (!dataEscolhida) return erro("Não há datas abertas para encomendar.");
  var itens = itensCarrinho();
  if (!itens.length) return erro("Escolha pelo menos um produto.");
  var fora = itens.filter(function (i) { return i.fora; });
  if (fora.length) return erro("“" + fora[0].nome + "” " + fora[0].fora + ". Retire-o ou escolha outra data.");
  var demais = ativos().map(function (p) {
    var q = qtdProduto(p), livres = vagas(p, dataEscolhida);
    if (q > livres) return "Para " + curta(deIso(dataEscolhida)) + " só há " + livres + " de " + p.nome + ". Reduza a quantidade ou escolha outra data.";
    return q > maximoDe(p) ? "O máximo de " + p.nome + " por encomenda é " + maximoDe(p) + ". Para mais, fale comigo primeiro." : "";
  }).filter(Boolean)[0];
  if (demais) return erro(demais);
  var minimo = num(L.minimoEncomenda);
  if (minimo > 0 && subtotal() < minimo) return erro("A encomenda mínima é de " + eur(minimo) + ".");
  if (!$("#f-nome").value.trim()) return erro("Falta o nome.", "#f-nome");
  if ($("#f-tel").value.replace(/\D/g, "").length < 9) return erro("O telemóvel parece incompleto.", "#f-tel");
  if (modoEntrega === "entrega" && !$("#f-morada").value.trim()) return erro("Falta a morada de entrega.", "#f-morada");
  if (!$("#f-consente").checked) return erro("Falta autorizar o uso do nome e do contacto para tratar da encomenda.", "#f-consente");
  return null;
}
function mostrarErro(erro) {
  $$("#form-encomenda [aria-invalid]").forEach(function (e) { e.removeAttribute("aria-invalid"); });
  $("#erro-form").textContent = erro ? erro.msg : "";
  if (!erro) return;
  avisar(erro.msg);
  if (erro.campo) { $(erro.campo).setAttribute("aria-invalid", "true"); $(erro.campo).focus(); }
}

function construirEncomenda() {
  var itens = itensCarrinho().map(function (i) {
    return { id: i.chave, nome: i.nome, preco: i.preco, qtd: i.qtd };
  });
  var base = {
    nome: $("#f-nome").value.trim(),
    telefone: $("#f-tel").value.trim(),
    data: dataEscolhida,
    modo: modoEntrega,
    morada: modoEntrega === "entrega" ? $("#f-morada").value.trim() : "",
    notas: $("#f-notas").value.trim(),
    itens: itens,
    taxa: taxaAplicada()
  };
  var codigo = codificar(paraCompacto(base));
  return Object.assign({}, base, {
    id: hashCurto(codigo), codigo: codigo, total: total(),
    estado: "nova", criado: new Date().toISOString()
  });
}
function textoEncomenda(e) {
  var L = CFG.loja, t = "Encomenda " + L.nome + "\n";
  t += "Nome: " + e.nome + "\n";
  t += "Telefone: " + e.telefone + "\n";
  t += palavraRecolha(true) + ": " + porExtenso(deIso(e.data), true) + " [" + e.data + "]\n";
  t += "Recolha: " + (e.modo === "entrega" ? "entrega em " + (e.morada || "morada a combinar") : "levantamento") + "\n";
  t += "Itens:\n";
  e.itens.forEach(function (i) { t += "- " + i.qtd + " x " + i.nome + " (" + eur(i.preco) + ")\n"; });
  if (num(e.taxa) > 0) t += "Entrega: " + eur(num(e.taxa)) + "\n";
  var falta = porAcertar(e);
  t += (falta ? "Total a partir de: " : "Total: ") + eur(num(e.total)) + "\n";
  if (falta) t += "Preço final por confirmar.\n";
  else if (sinal()) t += "Sinal para aceitar (" + fmtNum(sinal()) + "%): " + eur(valorSinal(e.total)) + "\n";
  t += "Notas: " + (e.notas || "-") + "\n";
  t += "Talão: " + enderecoBase() + "#enc=" + e.codigo + "\n";
  return t;
}

function enviarEncomenda(acao) {
  var erro = validar();
  mostrarErro(erro);
  if (erro) return;

  var e = construirEncomenda(), texto = textoEncomenda(e), w = temWhatsapp();
  ultimaEncomenda = e;
  if (acao === "copiar" || !w) {
    copiar(texto);
    mostrarPosEnvio("Encomenda copiada. Cole-a numa mensagem para a " + esc(CFG.loja.nome) +
      ". " + soFicaAceite());
    lembrarCestoEnviado();
    return;
  }
  publicarNoEndpoint(e, texto);
  var url = "https://wa.me/" + w + "?text=" + encodeURIComponent(texto);
  window.open(url, "_blank", "noopener");
  lembrarCestoEnviado();
  mostrarPosEnvio("Falta carregar em enviar no WhatsApp. " + soFicaAceite(),
    '<a class="botao linha" href="' + esc(url) + '" target="_blank" rel="noopener">O WhatsApp não abriu? Toque aqui</a>');
}
function soFicaAceite() {
  return "A encomenda só fica aceite depois da minha resposta" + (sinal() ? " e do sinal de " + fmtNum(sinal()) + "%." : ".");
}
function botoesDepois() {
  return '<button type="button" class="botao linha" data-acao="talao-cliente">Ver o meu talão</button>' +
    '<button type="button" class="botao linha" data-acao="calendario">Juntar ao calendário</button>';
}
function mostrarPosEnvio(msg, extra) {
  $("#pos-envio").innerHTML = '<div class="ok-envio" role="status">' + msg + "</div>" +
    '<button type="button" class="botao" data-acao="ja-enviei">Já enviei, esvaziar o cesto</button>' + (extra || "") + botoesDepois();
}
/* O site nao tem como saber se o cliente carregou em enviar no WhatsApp. Se ele nao disser
   nada, o cesto que ja seguiu esvazia-se sozinho ao voltar mais tarde. */
function lembrarCestoEnviado() { guardar(CHAVE_ENVIADO, { quando: Date.now(), cesto: JSON.stringify(carrinho) }); }
function largarCestoEnviado() {
  var x = lerGuardado(CHAVE_ENVIADO);
  if (!x) return false;
  if (x.cesto !== JSON.stringify(carrinho)) { esquecer(CHAVE_ENVIADO); return false; }
  if (Date.now() - num(x.quando) < 7200000) return false;
  esquecer(CHAVE_ENVIADO);
  carrinho = {};
  guardarCarrinho();
  return true;
}
/* Copia opcional para um formulario (Formspree, Google Apps Script). Vai como um
   formulario normal, que e o que esses servicos aceitam sem autorizacao previa. */
var enviadas = {};
function publicarNoEndpoint(e, texto) {
  var url = String(CFG.loja.endpoint || "").trim();
  if (!/^https:\/\//i.test(url) || enviadas[e.id]) return;
  enviadas[e.id] = true;
  fetch(url, {
    method: "POST", mode: "no-cors", keepalive: true,
    body: new URLSearchParams({
      _subject: "Encomenda de " + e.nome + " para " + porExtenso(deIso(e.data)),
      nome: e.nome, telefone: e.telefone, data: e.data, total: eur(num(e.total)), mensagem: texto
    })
  }).catch(function () { delete enviadas[e.id]; });
}
function ficheiroCalendario(e) {
  var d = deIso(e.data), fim = maisDias(d, 1);
  function z(x) { return iso(x).replace(/-/g, ""); }
  function limpo(s) { return String(s).replace(/([\\;,])/g, "\\$1"); }
  var linhas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Li Bakes//PT", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", "UID:" + e.id + "@libakes", "DTSTAMP:" + z(new Date()) + "T090000Z",
    "DTSTART;VALUE=DATE:" + z(d), "DTEND;VALUE=DATE:" + z(fim),
    "SUMMARY:" + limpo((e.modo === "entrega" ? "Entrega" : "Levantar encomenda") + " " + CFG.loja.nome),
    "DESCRIPTION:" + limpo(e.itens.map(function (i) { return i.qtd + "x " + i.nome; }).join(", ")),
    "END:VEVENT", "END:VCALENDAR"
  ];
  descarregar(linhas.join("\r\n"), "li-bakes-" + e.data + ".ics", "text/calendar");
}

function copiar(t) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(function () { avisar("Copiado."); }).catch(function () { copiarAntigo(t); });
    return;
  }
  copiarAntigo(t);
}
function copiarAntigo(t) {
  var ta = document.createElement("textarea");
  ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select();
  var ok = false;
  try { ok = document.execCommand("copy"); } catch (e) {}
  avisar(ok ? "Copiado." : "O navegador não deixou copiar.");
  ta.remove();
}
function guardarFicheiro(blob, nome) {
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
}
/* No site publicado no GitHub corre o caminho normal. Dentro de uma pagina
   alojada no claude.ai a descarga directa e inerte, e ha uma via propria. */
function descarregar(texto, nome, tipo) {
  var blob = texto instanceof Blob ? texto : new Blob([texto], { type: tipo || "application/json" });
  if (window.claude && typeof window.claude.use === "function") {
    window.claude.use("downloads").then(function (d) {
      if (!d) return guardarFicheiro(blob, nome);
      d.save({ filename: nome, data: blob }).catch(function (e) {
        if (e && e.code === "declined") return;
        avisar("Não consegui entregar o ficheiro " + nome + " nesta pré-visualização.");
      });
    }).catch(function () { guardarFicheiro(blob, nome); });
    return;
  }
  guardarFicheiro(blob, nome);
}

/* --------------------------------------------------------------- 7. talao */
function hashCurto(s) {
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return "e" + h.toString(36);
}
function codificar(o) {
  var txt = JSON.stringify(o);
  var bin = typeof TextEncoder !== "undefined"
    ? Array.prototype.map.call(new TextEncoder().encode(txt), function (b) { return String.fromCharCode(b); }).join("")
    : unescape(encodeURIComponent(txt));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function descodificar(s) {
  try {
    var b = s.replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    var bin = atob(b), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var txt = typeof TextDecoder !== "undefined" ? new TextDecoder().decode(bytes) : decodeURIComponent(escape(bin));
    return JSON.parse(txt);
  } catch (e) { return null; }
}
function paraCompacto(e) {
  var c = {
    n: e.nome, t: e.telefone, d: e.data, m: e.modo, a: e.morada || "", o: e.notas || "",
    x: num(e.taxa) || 0,
    i: e.itens.map(function (i) { return [i.nome, i.qtd, i.preco]; })
  };
  if (e.acertado) c.f = 1;   /* preco final, ja dado pela loja */
  return c;
}
function deCompacto(c, chave) {
  if (!c || !c.n || !dataValida(c.d) || !Array.isArray(c.i)) return null;
  var itens = c.i.filter(Array.isArray).map(function (x) {
    return { id: "", nome: String(x[0]), qtd: Math.max(0, Math.round(num(x[1]))), preco: num(x[2]) };
  }).filter(function (x) { return x.qtd > 0; });
  if (!itens.length) return null;
  var soma = itens.reduce(function (s, i) { return s + i.preco * i.qtd; }, 0);
  return {
    id: hashCurto(chave || JSON.stringify(c)), codigo: chave || "", nome: String(c.n), telefone: String(c.t || ""),
    data: c.d, modo: c.m === "entrega" ? "entrega" : "levantamento", morada: String(c.a || ""), notas: String(c.o || ""),
    itens: itens, taxa: num(c.x), total: soma + num(c.x), acertado: c.f === 1, estado: "nova", criado: new Date().toISOString()
  };
}
function enderecoBase() { return location.origin + location.pathname; }

function talaoHTML(e) {
  var sub = e.itens.reduce(function (s, i) { return s + num(i.preco) * num(i.qtd); }, 0);
  var L = CFG.loja;
  var h = '<div class="tal"><div class="tal-topo"><span>Talão de encomenda</span><span>' +
    esc(String(e.id || "").slice(1, 6).toUpperCase()) + "</span></div>" +
    '<div class="tal-marca">' + esc(L.nome) + "</div>" +
    '<div class="tal-sub">' + (e.data ? (e.modo === "entrega" ? "Entrega " : "Levantar ") + esc(noDiaExtenso(deIso(e.data))) : "") + "</div>" +
    '<div class="tal-info"><b>' + esc(e.nome) + "</b></div>" +
    (e.telefone ? '<div class="tal-info">' + esc(e.telefone) + "</div>" : "") +
    (e.modo === "entrega" ? '<div class="tal-info">Entrega: ' + esc(e.morada || "morada a combinar") + "</div>"
      : '<div class="tal-info">Levantamento' + (L.moradaLevantamento ? ": " + esc(L.moradaLevantamento) : "") + "</div>") +
    '<table class="tal-tab">';
  e.itens.forEach(function (i) {
    h += "<tr><td>" + num(i.qtd) + " &times; " + esc(i.nome) + "<small>" + eur(num(i.preco)) + " cada</small></td>" +
      "<td>" + eur(num(i.preco) * num(i.qtd)) + "</td></tr>";
  });
  h += "</table>" + '<div class="tal-soma"><span>Subtotal</span><b>' + eur(sub) + "</b></div>";
  if (num(e.taxa) > 0) h += '<div class="tal-soma"><span>Entrega</span><b>' + eur(num(e.taxa)) + "</b></div>";
  h += '<div class="tal-soma total"><span>' + (porAcertar(e) ? "A partir de" : "Total") + "</span><b>" + eur(num(e.total) || sub + num(e.taxa)) + "</b></div>";
  if (porAcertar(e)) h += '<div class="tal-notas">Preço final por confirmar.' + (sinal() ? " Sinal de " + fmtNum(sinal()) + "% desse preço." : "") + "</div>";
  else if (sinal()) h += '<div class="tal-soma"><span>Sinal de ' + fmtNum(sinal()) + "%</span><b>" + eur(valorSinal(num(e.total) || sub + num(e.taxa))) + "</b></div>";
  if (e.notas && e.notas !== "-") h += '<div class="tal-notas">' + esc(e.notas) + "</div>";
  h += '<div class="tal-rodape">' + esc(L.nome) + (L.zona ? "<br>" + esc(L.zona) : "") +
    (L.pagamentos ? "<br>" + esc(L.pagamentos) : "") + "<br>Não serve de fatura</div></div>";
  return h;
}
function abrirTalao(e, dono) {
  if (!e) return;
  var jaTem = ENCOMENDAS.some(function (x) { return x.id === e.id; });
  var h = talaoHTML(e) + '<div class="tal-bts">' +
    '<button type="button" class="bt forte" data-acao="imprimir-talao">Imprimir talão</button>' +
    '<button type="button" class="bt" data-acao="copiar-ligacao">Copiar ligação</button>';
  if (dono && jaTem) h += '<span class="bt">Já está registada</span>';
  else if (dono && equipamentoDaLoja()) h += '<button type="button" class="bt" data-acao="registar-enc">Registar na gestão</button>';
  h += "</div>";
  talaoAberto = e;
  $("#conteudo-talao").innerHTML = h;
  abrirDialogo($("#painel-talao"));
}
function fecharTalao() {
  /* a gestao, por baixo, redesenha-se primeiro para o foco voltar a um botao que ainda existe */
  if ($("#painel-gestao").classList.contains("aberto")) desenharGestao();
  fecharDialogo($("#painel-talao"));
  talaoAberto = null;
}
/* #gestao e #enc=... abrem janelas. O endereco limpa-se logo, para o "voltar" nao as reabrir. */
function seguirEndereco() {
  var h = location.hash;
  if (h !== "#gestao" && h.indexOf("#enc=") !== 0) {
    var sec = /^#[a-z-]+$/.test(h) && $(h);
    if (sec) sec.scrollIntoView({ block: "start" });
    return;
  }
  try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
  if (h === "#gestao") { if (talaoAberto) fecharTalao(); abrirGestao(); return; }
  var bruto = h.slice(5), e = deCompacto(descodificar(bruto), bruto);
  if (!e) { avisar("Esta ligação de encomenda não é válida."); return; }
  abrirTalao(e, true);
}

/* -------------------------------------------------------------- 8. gestao */
/* O cliente recebe a mesma ligacao do talao que a loja. So nos equipamentos
   onde a gestao ja foi aberta e que aparece o botao de registar. */
/* Um equipamento passa a ser da loja quando se abre nele a Gestao. So a partir dai
   aparecem a ligacao no rodape e o botao de registar encomendas. */
function equipamentoDaLoja() {
  try { return localStorage.getItem(CHAVE_LOJA) === "1"; } catch (e) { return false; }
}
function entrarComoLoja(depois) {
  function entrar() {
    try { localStorage.setItem(CHAVE_LOJA, "1"); } catch (e) {}
    $("#lig-gestao").hidden = false;
    /* pede ao navegador para nao apagar os dados deste site */
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    depois();
  }
  if (desbloqueado()) entrar(); else pedirPin(entrar);
}
function abrirGestao() {
  entrarComoLoja(function () {
    abrirDialogo($("#painel-gestao"));
    desenharGestao();
  });
}
function fecharGestao() {
  fecharDialogo($("#painel-gestao"));
}
function desbloqueado() {
  if (!String(CFG.loja.pin || "").trim()) return true;
  try { return sessionStorage.getItem(CHAVE_PIN) === String(CFG.loja.pin); } catch (e) { return false; }
}
function digerir(texto) {
  if (window.crypto && crypto.subtle && window.isSecureContext) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode("libakes:" + texto)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, "0"); }).join("").slice(0, 32);
    });
  }
  return Promise.resolve(hashCurto("libakes:" + texto));
}
function pedirCodigo(titulo, texto, depois) {
  dialogoTexto(titulo, '<form id="form-codigo"><p>' + texto + "</p>" +
    '<label class="campo"><span>Código</span><input type="password" id="f-codigo" autocomplete="off"></label>' +
    '<p class="erro" id="erro-codigo" role="alert"></p><button type="submit" class="botao">Continuar</button></form>');
  $("#f-codigo").focus();
  $("#form-codigo").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = $("#f-codigo").value.trim();
    if (v) digerir(v).then(depois);
  });
}
function pedirPin(depois) {
  pedirCodigo("Gestão da loja", "Escreva o código de acesso.", function (h) {
    if (h !== String(CFG.loja.pin)) {
      $("#erro-codigo").textContent = "Código errado.";
      $("#f-codigo").select();
      return;
    }
    try { sessionStorage.setItem(CHAVE_PIN, h); } catch (e) {}
    fecharDialogo($("#velo-texto"));
    depois();
  });
}

function encomendasPorData() {
  var mapa = {};
  ENCOMENDAS.forEach(function (e) { (mapa[e.data] = mapa[e.data] || []).push(e); });
  return mapa;
}
function desenharGestao() {
  $$("#abas-gestao button").forEach(function (b) {
    b.setAttribute("aria-selected", b.dataset.aba === abaGestao ? "true" : "false");
    /* no telemovel os separadores deslizam: o activo tem de estar a vista */
    if (b.dataset.aba === abaGestao) b.parentElement.scrollLeft = b.offsetLeft - b.parentElement.offsetLeft - 60;
  });
  var h = '<div class="aviso" id="aviso-publicar" role="status" hidden></div>' + avisoChave();
  if (abaGestao === "encomendas") h += gestaoEncomendas();
  else if (abaGestao === "semana") h += gestaoSemana();
  else if (abaGestao === "produtos") h += gestaoProdutos();
  else if (abaGestao === "galeria") h += gestaoGaleria();
  else if (abaGestao === "conteudo") h += gestaoConteudo();
  else h += gestaoDefinicoes();
  $("#conteudo-gestao").innerHTML = h;
  mostrarEnvio();
  mostrarCopia();
}

var ESTADOS = ["nova", "confirmada", "paga", "entregue"];
function gestaoEncomendas() {
  var h = '<div class="aviso" id="estado-copia" role="status" hidden></div><div class="cartao"><h3>Registar encomenda recebida</h3>' +
    '<p class="mini">Cole aqui a mensagem que o cliente enviou e carregue em juntar. ' +
    "Se a mensagem trouxer a ligação do talão, basta abri-la e registar com um toque.</p>" +
    '<textarea id="colar-enc" rows="5" placeholder="Encomenda Li Bakes&#10;Nome: ...&#10;Telefone: ...&#10;Levantamento: ... [2027-01-10]&#10;Itens:&#10;- 2 x Cookies (9,00 €)"></textarea>' +
    '<div class="bts" style="margin-top:10px"><button type="button" class="bt forte" data-acao="importar-enc">Juntar encomenda</button>' +
    '<button type="button" class="bt" data-acao="exportar-csv">Exportar CSV</button></div></div>';

  var mapa = encomendasPorData(), datas = Object.keys(mapa).sort();
  if (!datas.length) return h + '<div class="cartao"><p class="mini">Ainda não há encomendas registadas.</p></div>';

  var hoje = iso(new Date());
  var futuras = datas.filter(function (k) { return k >= hoje; }), passadas = datas.filter(function (k) { return k < hoje; });
  h += '<div class="cartao"><h3>Por levantar</h3>' +
    (sinal() ? '<p class="mini">Nova: falta o sinal. Confirmada: o sinal chegou. Paga: está tudo pago.</p>' : "") +
    (futuras.length ? futuras.map(function (k) { return blocoDia(k, mapa[k]); }).join("") : '<p class="mini">Nada por levantar.</p>') + "</div>";
  if (passadas.length) {
    h += '<details class="cartao"><summary>Semanas anteriores (' + passadas.length + ")</summary>" +
      passadas.reverse().map(function (k) { return blocoDia(k, mapa[k]); }).join("") + "</details>";
  }
  return h;
}
function acertarPreco(e) {
  var item = e.itens.filter(function (i) { var par = produtoDoItem(i); return !!par && temPedido(par.p); })[0];
  if (!item) return;
  dialogoTexto("Preço final", '<form id="form-preco"><p>' + esc(item.nome) + "</p>" + (e.notas ? '<p class="mini" style="white-space:pre-line">' + esc(e.notas) + "</p>" : "") +
    '<label class="campo"><span>Preço final, em euros</span><input type="text" inputmode="decimal" id="f-preco" value="' + esc(fmtNum(item.preco)) + '"></label>' +
    '<p class="erro" id="erro-preco" role="alert"></p><button type="submit" class="botao">Guardar</button></form>');
  $("#f-preco").focus(); $("#f-preco").select();
  $("#form-preco").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = num($("#f-preco").value);
    if (!(v > 0)) { $("#erro-preco").textContent = "Escreva o preço, por exemplo 65."; return; }
    item.preco = v;
    e.total = e.itens.reduce(function (s, i) { return s + num(i.preco) * num(i.qtd); }, 0) + num(e.taxa);
    e.acertado = true; e.mudou = Date.now(); e.codigo = codificar(paraCompacto(e));
    if (!guardarEnc()) return;
    fecharDialogo($("#velo-texto")); desenharGestao();
    avisar(sinal() ? "Preço guardado. Já pode pedir o sinal." : "Preço guardado.");
  });
}
function resposta(e, est) {
  var ola = "Olá " + String(e.nome).split(" ")[0] + ", ", dia = porExtenso(deIso(e.data)), tot = num(e.total);
  var falta = Math.round((tot - valorSinal(tot)) * 100) / 100;
  if (est === "nova" && sinal()) {
    return ola + "recebi a sua encomenda para " + dia + ". Total: " + eur(tot) + ". Para a aceitar peço um sinal de " +
      fmtNum(sinal()) + "%, " + eur(valorSinal(tot)) + ". Assim que o receber, confirmo.";
  }
  if (est === "confirmada" && sinal()) {
    return ola + "recebi o sinal e a sua encomenda para " + dia + " está confirmada. Total: " + eur(tot) + ", falta pagar " + eur(falta) + ".";
  }
  return ola + "a sua encomenda para " + dia + " está confirmada" + (est === "paga" ? " e paga" : "") + ". Total: " + eur(tot) + ".";
}
function blocoDia(k, deste) {
  var tot = deste.reduce(function (s, e) { return s + num(e.total); }, 0);
  return '<div class="etiqueta-data">' + esc(maius(porExtenso(deIso(k)))) + " &middot; " + deste.length +
    " encomenda" + (deste.length > 1 ? "s" : "") + " &middot; " + eur(tot) + "</div>" + deste.map(function (e) {
    var est = ESTADOS.indexOf(e.estado) >= 0 ? e.estado : "nova", tel = numeroCompleto(e.telefone);
    var falta = porAcertar(e);
    return '<div class="enc"><div><div class="quem">' + esc(e.nome) + (falta ? ' <span class="etiqueta prazo">Preço por acertar</span>' : "") + "</div>" +
      '<div class="det">' + esc(e.telefone) + " &middot; " +
      e.itens.map(function (i) { return num(i.qtd) + " &times; " + esc(i.nome); }).join(", ") +
      (e.modo === "entrega" ? " &middot; entrega" : "") + "</div>" +
      (e.morada ? '<div class="notas">' + esc(e.morada) + "</div>" : "") +
      (e.notas && e.notas !== "-" ? '<div class="notas">' + esc(e.notas) + "</div>" : "") + "</div>" +
      '<div class="dir"><div class="preco">' + eur(num(e.total)) + "</div>" +
      '<div class="bts" style="justify-content:flex-end;margin-top:6px">' +
      '<select class="estado ' + est + '" data-sel="estado" data-id="' + esc(e.id) + '" aria-label="Estado da encomenda de ' + esc(e.nome) + '">' +
      ESTADOS.map(function (s) { return '<option value="' + s + '"' + (s === est ? " selected" : "") + ">" + maius(s) + "</option>"; }).join("") + "</select>" +
      (falta ? '<button type="button" class="bt forte" data-acao="acertar-preco" data-id="' + esc(e.id) + '">Acertar preço</button>' : "") +
      (tel.length >= 11 && !falta ? '<a class="bt" target="_blank" rel="noopener" href="https://wa.me/' + tel + "?text=" +
        encodeURIComponent(resposta(e, est)) + '">' + (est === "nova" && sinal() ? "Pedir sinal" : "Responder") + "</a>" : "") +
      '<button type="button" class="bt" data-acao="ver-talao" data-id="' + esc(e.id) + '">Talão</button>' +
      '<button type="button" class="x" data-acao="apagar-enc" data-id="' + esc(e.id) + '" aria-label="Apagar a encomenda de ' + esc(e.nome) + '">&times;</button>' +
      "</div></div></div>";
  }).join("");
}

function gestaoSemana() {
  var mapa = encomendasPorData(), datas = Object.keys(mapa).sort();
  var opcoes = datas.slice();
  datasAbertas().map(iso).forEach(function (d) { if (opcoes.indexOf(d) < 0) opcoes.push(d); });
  opcoes.sort();
  if (!semanaFolha || opcoes.indexOf(semanaFolha) < 0) {
    var hoje = iso(new Date());
    semanaFolha = datas.filter(function (d) { return d >= hoje; })[0] ||
      opcoes.filter(function (d) { return d >= hoje; })[0] || opcoes[opcoes.length - 1] || null;
  }
  if (!semanaFolha) return '<div class="cartao"><p class="mini">Ainda não há datas para preparar.</p></div>';

  var deste = mapa[semanaFolha] || [], totais = {}, valor = 0;
  deste.forEach(function (e) {
    valor += num(e.total);
    e.itens.forEach(function (i) { totais[i.nome] = (totais[i.nome] || 0) + num(i.qtd); });
  });

  var h = '<div class="cartao"><h3>Preparar a fornada</h3>' +
    '<label class="campo" style="max-width:340px"><span>Fornada de</span><select data-sel="semana">' +
    opcoes.map(function (d) {
      return '<option value="' + d + '"' + (d === semanaFolha ? " selected" : "") + ">" +
        esc(maius(porExtenso(deIso(d)))) + " (" + ((mapa[d] || []).length) + ")</option>";
    }).join("") + "</select></label>" +
    '<div class="bts"><button type="button" class="bt forte" data-acao="imprimir-semana">Folha de produção</button>' +
    '<button type="button" class="bt" data-acao="imprimir-taloes">Talões (' + deste.length + ")</button>" +
    '<button type="button" class="bt" data-acao="imprimir-etiquetas">Etiquetas das caixas</button>' +
    '<button type="button" class="bt" data-acao="alternar-cheia" data-id="' + esc(semanaFolha) + '">' +
    (estaCheia(semanaFolha) ? "Reabrir esta fornada" : "Marcar fornada cheia") + "</button></div></div>";

  h += '<div class="cartao"><h3>A fazer</h3>';
  var nomes = Object.keys(totais).sort();
  if (!nomes.length) h += '<p class="mini">Sem encomendas para esta data.</p>';
  else h += nomes.map(function (n) {
    return '<div class="enc"><div class="quem">' + esc(n) + '</div><div class="preco">' + totais[n] + "</div></div>";
  }).join("");
  pecasPorSabor(deste).forEach(function (x) {
    h += '<div class="etiqueta-data">' + esc(x.nome) + ", em unidades</div>" + Object.keys(x.conta).sort().map(function (n) {
      return '<div class="enc"><div class="quem">' + esc(n) + '</div><div class="preco">' + x.conta[n] + "</div></div>";
    }).join("");
  });
  h += '<p class="mini" style="margin-top:12px">' + deste.length + " encomenda" + (deste.length === 1 ? "" : "s") +
    " &middot; " + eur(valor) + "</p></div>";
  return h;
}

function visto(idProd, idVar, campo, ligado, rotulo) {
  return '<label class="interruptor"><input type="checkbox" data-sel="marca" data-campo="' + campo +
    '" data-id="' + esc(idProd) + '"' + (idVar ? ' data-var="' + esc(idVar) + '"' : "") +
    (ligado ? " checked" : "") + "> " + rotulo + "</label>";
}
function achar(idProd, idVar) {
  var p = CFG.produtos.filter(function (x) { return x.id === idProd; })[0];
  if (!p) return null;
  if (!idVar) return p;
  return (p.variantes || []).filter(function (x) { return x.id === idVar; })[0] || null;
}
function campoTexto(p, campo, rotulo, marcador, classe) {
  return '<label class="campo-mini ' + (classe || "") + '"><span>' + esc(rotulo) + "</span>" +
    '<input type="text" data-prod="' + esc(p.id) + '" data-campo="' + campo +
    '" value="' + esc(p[campo] == null ? "" : p[campo]) + '" placeholder="' + esc(marcador) + '"></label>';
}
function campoNum(p, campo, rotulo, marcador, classe) {
  return '<label class="campo-mini ' + (classe || "") + '"><span>' + esc(rotulo) + "</span>" +
    '<input type="text" inputmode="decimal" data-prod="' + esc(p.id) + '" data-campo="' + campo +
    '" data-num="1" value="' + esc(fmtNum(p[campo])) + '" placeholder="' + esc(marcador) + '"></label>';
}

function campoSabor(p, v, campo, marcador) {
  return '<input class="var-extra" type="text" data-prod="' + esc(p.id) + '" data-var="' + esc(v.id) + '" data-campo="' + campo +
    '" value="' + esc(Array.isArray(v[campo]) ? v[campo].join(", ") : v[campo] || "") + '" placeholder="' + esc(marcador) +
    '" aria-label="' + esc(marcador) + '">';
}

function gestaoProdutos() {
  var h = '<div class="cartao"><h3>Produtos</h3>' +
    '<p class="mini">A fotografia é cortada em quadrado e reduzida automaticamente, por isso pode usar a que saiu do ' +
    "telemóvel. Um produto com sabores ou tamanhos mostra o preço como “desde”. O campo de dias de aviso serve para o que " +
    "precisar de encomenda antecipada. O máximo por fornada conta com as encomendas que registar: quando se esgota, o " +
    "site deixa de aceitar esse produto nessa data (0 é sem limite). Enquanto não marcar “alergénios confirmados”, o site diz ao cliente que a lista " +
    "está por confirmar.</p>";
  CFG.produtos.forEach(function (p, pos) {
    var ehDados = String(p.imagem || "").indexOf("data:") === 0;
    var vs = p.variantes || [], pal = palavras(p);
    h += '<div class="prod-cartao">' + caixaFoto(p, "prod-foto") + '<div class="prod-campos">' +
      campoTexto(p, "nome", "Nome", "Nome do produto", "largo") +
      campoTexto(p, "descricao", "Descrição", "Uma linha, aparece na montra", "largo") +
      campoTexto(p, "ingredientes", "Ingredientes", "Opcional, aparece na ficha do produto", "largo") +
      campoTexto(p, "alergenios", "Alergénios", "Glúten, ovo, leite, separados por vírgula", "largo") +
      campoTexto(p, "conservacao", "Conservação", "Como guardar e quanto tempo dura", "largo") +
      campoNum(p, "preco", "Preço", "0,00") +
      campoTexto(p, "unidade", "Unidade", "Caixa, bolo") +
      campoNum(p, "prazo", "Dias de aviso", "0") +
      campoNum(p, "maximo", "Máximo por encomenda", String(CFG.loja.maximoProduto || "Sem limite")) +
      campoNum(p, "porData", "Máximo por fornada", "Sem limite") +
      '<div class="prod-rodape">' +
      '<label class="bt">' + (p.imagem ? "Trocar foto" : "Escolher foto") +
      '<input type="file" accept="image/*" hidden data-sel="foto" data-id="' + esc(p.id) + '"></label>' +
      (p.imagem ? '<button type="button" class="bt" data-acao="tirar-foto" data-id="' + esc(p.id) + '">Retirar foto</button>' : "") +
      (ehDados ? '<span class="mini">' + Math.round(p.imagem.length * 0.75 / 1024) + " KB</span>" : "") +
      (!ehDados ? '<input type="text" style="flex:1 1 140px;padding:8px 10px" data-prod="' + esc(p.id) +
        '" data-campo="imagem" value="' + esc(p.imagem || "") + '" placeholder="ou fotos/cookies.jpg">' : "") +
      '<span class="ordem"><button type="button" class="x" data-acao="subir-prod" data-id="' + esc(p.id) + '" aria-label="Subir ' + esc(p.nome) + '"' +
      (pos ? "" : " disabled") + '>&uarr;</button><button type="button" class="x" data-acao="descer-prod" data-id="' + esc(p.id) + '" aria-label="Descer ' +
      esc(p.nome) + '"' + (pos < CFG.produtos.length - 1 ? "" : " disabled") + ">&darr;</button>" +
      '<button type="button" class="x" data-acao="apagar-prod" data-id="' + esc(p.id) + '" aria-label="Apagar ' + esc(p.nome) + '">&times;</button></span></div>' +
      '<div class="prod-marcas"><span>Marcadores</span>' +
      visto(p.id, "", "ativo", p.ativo !== false, "Visível") +
      visto(p.id, "", "novo", !!p.novo, "Nova fornada") +
      visto(p.id, "", "destaque", !!p.destaque, "Mais pedido") +
      visto(p.id, "", "esgotado", !!p.esgotado, "Esgotado") +
      visto(p.id, "", "alergeniosOk", p.alergeniosOk === true, "Alergénios confirmados") +
      visto(p.id, "", "pedido", temPedido(p), "Pedido próprio") + "</div>";
    if (temPedido(p)) {
      h += '<div class="sabores pedido-campos"><p class="mini">O cliente escolhe o tamanho, a massa e o recheio e envia um pedido à parte. O preço final é acertado em Encomendas.</p>' +
        '<label class="campo-mini largo"><span>Tamanhos e preços, um por linha</span><textarea rows="4" data-prod="' + esc(p.id) + '" data-campo="tamanhos" placeholder="10 pessoas = 50">' +
        esc(p.tamanhos || "") + "</textarea></label>" +
        campoTexto(p, "massas", "Massas, separadas por vírgula", "Chocolate, Baunilha", "largo") +
        campoTexto(p, "recheios", "Recheios, separados por vírgula", "Doce de ovo, Brigadeiro", "largo") + "</div></div></div>";
      return;
    }

    h += '<div class="sabores"><div class="sabores-topo"><select data-sel="opcoes" data-id="' + esc(p.id) +
      '" aria-label="O que o cliente escolhe neste produto">' + Object.keys(PALAVRAS).map(function (k) {
        return '<option value="' + k + '"' + (PALAVRAS[k] === pal ? " selected" : "") + ">" + maius(PALAVRAS[k].varios) + "</option>";
      }).join("") + "</select>" +
      '<button type="button" class="bt" data-acao="novo-sabor" data-id="' + esc(p.id) + '">Juntar ' + pal.um + "</button></div>";
    if (!vs.length) h += '<p class="mini" style="margin:0">Sem opções. O produto é vendido tal como está.</p>';
    vs.forEach(function (v) {
      h += '<div class="var-linha"><label class="var-foto" title="Foto ' + pal.de + pal.um + '">' +
        (v.imagem ? '<img src="' + esc(v.imagem) + '" alt="">' : '<span class="mais">+</span>') +
        '<input type="file" accept="image/*" hidden data-sel="foto" data-id="' + esc(p.id) + '" data-var="' + esc(v.id) + '"></label>' +
        '<input class="var-nome" aria-label="Nome ' + pal.de + pal.um + '" type="text" data-prod="' + esc(p.id) + '" data-var="' + esc(v.id) +
        '" data-campo="nome" value="' + esc(v.nome) + '" placeholder="Nome ' + pal.de + pal.um + '">' +
        '<input class="var-preco" aria-label="Preço ' + pal.de + pal.um + '" type="text" inputmode="decimal" data-prod="' + esc(p.id) + '" data-var="' + esc(v.id) +
        '" data-campo="preco" value="' + esc(fmtNum(v.preco)) + '" placeholder="' + esc(fmtNum(p.preco)) + '">' +
        visto(p.id, v.id, "ativo", v.ativo !== false, "Visível") +
        visto(p.id, v.id, "novo", !!v.novo, "Nova fornada") +
        (v.imagem ? '<button type="button" class="bt" data-acao="tirar-foto" data-id="' + esc(p.id) +
          '" data-var="' + esc(v.id) + '">Sem foto</button>' : "") +
        '<button type="button" class="x" data-acao="apagar-sabor" data-id="' + esc(p.id) + '" data-var="' + esc(v.id) +
        '" aria-label="Apagar ' + pal.o + pal.um + " " + esc(v.nome) + '">&times;</button>' +
        '<label class="var-sortida">Caixa sortida: <input type="text" inputmode="numeric" data-prod="' + esc(p.id) + '" data-var="' + esc(v.id) +
        '" data-campo="sortida" data-num="1" value="' + esc(pecasSortida(v) || "") + '" placeholder="não" aria-label="Peças da caixa sortida ' + esc(v.nome) + '"> peças</label>' +
        campoSabor(p, v, "descricao", "Descrição " + pal.de + pal.um) + campoSabor(p, v, "alergenios", "Alergénios só " + pal.deste + pal.um) + "</div>";
    });
    h += "</div></div></div>";
  });
  return h + '<div class="bts" style="margin-top:14px"><button type="button" class="bt forte" data-acao="novo-prod">Juntar produto</button></div></div>';
}

function gestaoGaleria() {
  var g = CFG.galeria, visivel = galeriaVisivel(fotosGaleria());
  var h = '<div class="cartao"><h3>Galeria</h3>' +
    '<p class="mini">Fotografias soltas, que não precisam de pertencer a um produto: uma caixa pronta a levar, a bancada, ' +
    "uma fornada a sair do forno. Pode escolher várias de uma vez. São reduzidas automaticamente e aparecem no site por " +
    "esta ordem, em quadrado. Ao tocar, o cliente vê a fotografia inteira com a legenda.</p>" +
    '<div class="bts"><label class="bt forte">Juntar fotografias' +
    '<input type="file" accept="image/*" multiple hidden data-sel="galeria"></label>' +
    '<label class="interruptor"><input type="checkbox" data-sel="booleano" data-campo="galeriaProdutos"' +
    (CFG.loja.galeriaProdutos !== false ? " checked" : "") + "> Mostrar também as fotografias dos produtos</label></div>";
  if (!g.length) {
    h += '<p class="mini" style="margin:14px 0 0">Ainda não há fotografias soltas. ' + (visivel
      ? "Por agora a galeria mostra só as dos produtos." : "A secção aparece no site assim que juntar a primeira.") + "</p>";
  } else {
    h += '<div class="gal-grelha">' + g.map(function (f, i) {
      var n = i + 1, ref = '" data-id="' + esc(f.id) + '" aria-label="';
      return '<div class="gal-item"><img src="' + esc(f.imagem) + '" alt="" loading="lazy" decoding="async">' +
        '<input type="text" data-conteudo="galeria" data-indice="' + i + '" data-campo="legenda" value="' + esc(f.legenda || "") +
        '" placeholder="Legenda (opcional)" aria-label="Legenda da fotografia ' + n + '">' +
        '<div class="gal-botoes"><button type="button" class="x" data-acao="gal-antes' + ref + "Passar a fotografia " + n + ' para antes"' +
        (i ? "" : " disabled") + '>&larr;</button><button type="button" class="x" data-acao="gal-depois' + ref + "Passar a fotografia " + n +
        ' para depois"' + (n < g.length ? "" : " disabled") + '>&rarr;</button><button type="button" class="x" data-acao="gal-tirar' + ref +
        "Retirar a fotografia " + n + '">&times;</button></div></div>';
    }).join("") + "</div>";
  }
  return h + "</div>";
}

function gestaoConteudo() {
  var h = '<div class="cartao"><h3>Perguntas frequentes</h3>' +
    '<p class="mini">Aparecem no fim do site, em lista que abre e fecha. Deixe vazio para esconder a secção.</p>';
  (CFG.perguntas || []).forEach(function (q, i) {
    h += '<div class="var-linha"><input type="text" style="flex:1 1 220px;width:auto" data-conteudo="perguntas" data-indice="' + i +
      '" data-campo="p" value="' + esc(q.p || "") + '" placeholder="Pergunta">' +
      '<input type="text" style="flex:2 1 300px;width:auto" data-conteudo="perguntas" data-indice="' + i +
      '" data-campo="r" value="' + esc(q.r || "") + '" placeholder="Resposta">' +
      '<button type="button" class="x" data-acao="apagar-conteudo" data-lista="perguntas" data-indice="' + i +
      '" aria-label="Apagar">&times;</button></div>';
  });
  h += '<div class="bts" style="margin-top:10px"><button type="button" class="bt" data-acao="nova-pergunta">Juntar pergunta</button></div></div>';

  h += '<div class="cartao"><h3>Testemunhos</h3><p class="mini">Até três aparecem no site. Use só com autorização de quem escreveu.</p>';
  (CFG.testemunhos || []).forEach(function (t, i) {
    h += '<div class="var-linha"><input type="text" style="flex:2 1 300px;width:auto" data-conteudo="testemunhos" data-indice="' + i +
      '" data-campo="texto" value="' + esc(t.texto || "") + '" placeholder="O que disseram">' +
      '<input type="text" style="flex:1 1 150px;width:auto" data-conteudo="testemunhos" data-indice="' + i +
      '" data-campo="autor" value="' + esc(t.autor || "") + '" placeholder="Quem">' +
      '<button type="button" class="x" data-acao="apagar-conteudo" data-lista="testemunhos" data-indice="' + i +
      '" aria-label="Apagar">&times;</button></div>';
  });
  return h + '<div class="bts" style="margin-top:10px"><button type="button" class="bt" data-acao="novo-testemunho">Juntar testemunho</button></div></div>';
}

function blocoDatas() {
  var fechadas = (CFG.loja.diasBloqueados || []).slice();
  var cheias = (CFG.loja.diasCheios || []).slice();
  var candidatas = proximasDatas(16).map(iso);
  fechadas.concat(cheias).forEach(function (k) { if (candidatas.indexOf(k) < 0) candidatas.push(k); });
  candidatas.sort();
  var hoje = iso(new Date());
  var h = '<div class="bloco-datas"><span>Datas</span>' +
    '<p class="mini" style="margin:0 0 9px">Um toque marca a fornada como cheia (continua visível, mas esgotada). ' +
    "Dois toques fecham a data por completo (desaparece). Três voltam ao início.</p><div class=\"fichas\">";
  h += candidatas.map(function (k) {
    var classe = fechadas.indexOf(k) >= 0 ? " fechada" : (cheias.indexOf(k) >= 0 ? " fechada" : "");
    var estado = fechadas.indexOf(k) >= 0 ? "fechada" : (cheias.indexOf(k) >= 0 ? "cheia" : "aberta");
    return '<button type="button" class="ficha' + classe + (k < hoje ? " passada" : "") +
      '" data-acao="ciclo-data" data-id="' + k + '" title="' + esc(porExtenso(deIso(k), true)) + " · " + estado + '">' +
      esc(curta(deIso(k))) + (estado === "cheia" ? " ·" : "") + "</button>";
  }).join("");
  h += "</div>";
  if (cheias.length || fechadas.length) {
    h += '<p class="mini" style="margin:9px 0 0">' +
      (cheias.length ? "Cheias: " + cheias.sort().map(function (k) { return esc(curta(deIso(k))); }).join(", ") + ". " : "") +
      (fechadas.length ? "Fechadas: " + fechadas.sort().map(function (k) { return esc(curta(deIso(k))); }).join(", ") + "." : "") + "</p>";
  }
  return h + "</div>";
}

function gestaoDefinicoes() {
  var L = CFG.loja;
  function campo(rot, nome, valor, dica, tipo) {
    return '<label class="campo"><span>' + rot + "</span>" +
      (tipo === "area"
        ? '<textarea data-loja="' + nome + '">' + esc(valor || "") + "</textarea>"
        : '<input type="text" data-loja="' + nome + '"' + (tipo === "num" ? ' data-num="1"' : "") +
          ' value="' + esc(tipo === "num" ? fmtNum(valor) : (valor || "")) + '">') +
      (dica ? '<span class="mini" style="font-weight:400;margin-top:4px">' + dica + "</span>" : "") + "</label>";
  }
  var h = '<div class="cartao"><h3>A loja</h3><div class="grelha2">' +
    campo("Nome", "nome", L.nome) + campo("Frase de entrada", "lema", L.lema) +
    campo("Localidade", "localidade", L.localidade) + "</div>" +
    campo("Texto de apresentação", "sobre", L.sobre, "", "area") +
    campo("Onde e como se recolhe", "zona", L.zona) + "</div>";

  h += '<div class="cartao"><h3>Contactos e redes</h3><div class="grelha2">' +
    campo("WhatsApp", "whatsapp", L.whatsapp, "O telemóvel da loja, por exemplo 912 345 678") +
    campo("Instagram", "instagram", L.instagram, "Endereço completo da página, por exemplo https://www.instagram.com/libakes") +
    campo("Facebook", "facebook", L.facebook, "Deixe vazio para esconder") +
    campo("Email", "email", L.email, "Opcional") + "</div></div>";

  var opcaoDia = function (nome, atual) {
    return '<select data-sel="dia" data-campo="' + nome + '">' + DIAS.map(function (d, i) {
      return '<option value="' + i + '"' + (i === atual ? " selected" : "") + ">" + d + "</option>";
    }).join("") + "</select>";
  };
  h += '<div class="cartao"><h3>Calendário</h3><div class="grelha2">' +
    '<label class="campo"><span>Dia da fornada</span>' + opcaoDia("diaEntrega", diaEntrega()) + "</label>" +
    '<label class="campo"><span>Encomendas fecham</span>' + opcaoDia("diaFecho", diaFecho()) + "</label>" +
    campo("Hora de fecho", "horaFecho", L.horaFecho, "0 a 23. Fecha a essa hora e 59 minutos", "num") +
    campo("Semanas visíveis", "semanas", L.semanas, "Quantas datas aparecem ao cliente", "num") + "</div>" +
    blocoDatas() +
    '<p class="mini" style="margin:14px 0 0">Regra em uso: fornada ' + aoDia(diaEntrega()) +
    ", encomendas fecham " + noDia(diaFecho()) + " anterior às " + horaFecho() + "h59. " +
    "Se mudar os dias, reveja também a frase de entrada e as perguntas frequentes.</p></div>";

  h += '<div class="cartao"><h3>Recolha e pagamento</h3>' +
    '<div class="bts" style="margin-bottom:12px">' +
    '<label class="interruptor"><input type="checkbox" data-sel="booleano" data-campo="levantamento"' +
    (L.levantamento !== false ? " checked" : "") + "> Levantamento</label>" +
    '<label class="interruptor"><input type="checkbox" data-sel="booleano" data-campo="entrega"' +
    (L.entrega === true ? " checked" : "") + "> Entrega ao domicílio</label></div>" +
    '<p class="mini" style="margin:0 0 12px">Com as duas ligadas, o cliente escolhe. Com uma só, o site nem ' +
    "pergunta. Os campos de taxa e de entrega grátis só contam quando a entrega está ligada.</p>" +
    '<div class="grelha2">' +
    campo("Local de levantamento", "moradaLevantamento", L.moradaLevantamento, "Aparece ao cliente e no talão") +
    campo("Taxa de entrega", "taxaEntrega", L.taxaEntrega, "0 para não cobrar", "num") +
    campo("Entrega grátis acima de", "entregaGratisAcima", L.entregaGratisAcima, "0 para desligar", "num") +
    campo("Encomenda mínima", "minimoEncomenda", L.minimoEncomenda, "0 para desligar", "num") +
    campo("Sinal para aceitar, em %", "sinal", L.sinal, "0 para não pedir sinal", "num") +
    campo("Máximo de cada produto por encomenda", "maximoProduto", L.maximoProduto, "0 para não limitar. Cada produto pode ter o seu", "num") + "</div>" +
    campo("Formas de pagamento", "pagamentos", L.pagamentos, "Texto livre, aparece no site e no talão") + "</div>";

  h += '<div class="cartao"><h3>Obrigações legais</h3>' +
    '<p class="mini">Vazio, não aparece no site. Quando a loja estiver registada, a ligação ao livro de reclamações ' +
    "eletrónico passa a ser obrigatória e tem de estar visível para quem vende bens ao público, incluindo por meios " +
    "digitais. Nessa altura cole aqui a ligação da página da loja.</p>" +
    '<div class="grelha2">' +
    campo("Livro de reclamações", "livroReclamacoes", L.livroReclamacoes, "Ligação da plataforma") +
    campo("NIF", "nif", L.nif, "Opcional, aparece no rodapé") + "</div></div>";

  h += '<div class="cartao"><h3>Avançado</h3><div class="grelha2">' +
    campo("Receber cópia das encomendas em", "endpoint", L.endpoint,
      "Opcional. Endereço de um formulário (Formspree, Google Apps Script). Vazio: nada é enviado.") + "</div>" +
    '<div class="bts"><button type="button" class="bt" data-acao="definir-pin">' +
    (L.pin ? "Trocar código de acesso" : "Proteger a gestão com código") + "</button>" +
    (L.pin ? '<button type="button" class="bt" data-acao="tirar-pin">Retirar código</button>' : "") + "</div>" +
    '<p class="mini" style="margin-top:8px">O código só afasta curiosos: num site estático não substitui uma senha a sério.</p></div>';

  var usado = 0;
  try { usado = (localStorage.getItem(CHAVE_CFG) || "").length + (localStorage.getItem(CHAVE_ENC) || "").length; } catch (e) {}
  var porCento = Math.min(100, Math.round(usado / 50000));
  h += '<div class="cartao" id="cartao-publicar"><h3>Publicar</h3>' +
    '<p class="mini">O que muda na gestão fica só neste equipamento até ser publicado.</p>' + (GITHUB ? publicarLigado() : ligarGithubHTML()) +
    "<details" + (GITHUB ? "" : " open") + "><summary>Publicar à mão, com um pacote</summary>" +
    '<p class="mini" style="margin-top:8px">Descarregue o pacote, descompacte-o e envie para o GitHub o produtos.json e a pasta fotos.</p>' +
    '<div class="bts">' +
    '<button type="button" class="bt" data-acao="publicar-pacote">Descarregar pacote (zip)</button>' +
    '<button type="button" class="bt" data-acao="publicar-json">Só produtos.json</button>' +
    '<button type="button" class="bt" data-acao="copiar-json">Copiar conteúdo</button>' +
    '<button type="button" class="bt" data-acao="marcar-publicado">Já publiquei</button></div></details>' +
    '<div class="medidor" style="margin-top:18px"><i style="width:' + porCento + '%"></i></div>' +
    '<p class="mini">Espaço usado neste navegador: cerca de ' + Math.round(usado / 1024) + " KB de 5000 KB. Publicar as fotografias liberta-o.</p>" +
    '<div class="bts" style="margin-top:10px">' +
    '<button type="button" class="bt perigo" data-acao="descartar-local">Descartar alterações locais</button></div></div>';

  h += '<div class="cartao"><h3>Cópia das encomendas</h3>' +
    '<p class="mini">' + (temCopia() ? "A cópia automática está ligada a <b>" + esc(GITHUB.copia) + "</b>, um repositório privado. Se trocar de equipamento, ligue-o " +
      "com o mesmo repositório e as encomendas voltam."
      : "As encomendas ficam guardadas só neste navegador, que as pode apagar. Para terem cópia automática, ligue o GitHub em Publicar e indique o repositório das encomendas. " +
      "Até lá, guarde uma cópia à mão todas as semanas.") + "</p>" +
    '<div class="bts"><button type="button" class="bt" data-acao="exportar-enc">Guardar cópia</button>' +
    '<label class="bt">Juntar cópia<input type="file" accept="application/json,.json" hidden data-sel="importar-enc"></label>' +
    '<button type="button" class="bt perigo" data-acao="limpar-antigas">Apagar encomendas antigas</button></div></div>';
  return h;
}

/* ------------------------------------------------------ 9. accoes gestao */
function acaoGestao(a, el) {
  var alvo;
  switch (a) {
    case "novo-prod":
      CFG.produtos.push({ id: id(), nome: "Novo produto", descricao: "", preco: 0, unidade: "unidade", imagem: "", ativo: true });
      guardarCfg(); desenharGestao(); desenharSite(); break;

    case "apagar-prod":
      confirmar("Apagar este produto? Para o esconder por uns tempos basta desligar “visível”.", "Apagar", function () {
        CFG.produtos = CFG.produtos.filter(function (p) { return p.id !== el.dataset.id; });
        guardarCfg(); desenharGestao(); desenharSite();
      });
      break;

    case "subir-prod": case "descer-prod": {
      var de = CFG.produtos.map(function (p) { return p.id; }).indexOf(el.dataset.id), para = de + (a === "subir-prod" ? -1 : 1);
      if (de < 0 || para < 0 || para >= CFG.produtos.length) return;
      CFG.produtos.splice(para, 0, CFG.produtos.splice(de, 1)[0]);
      guardarCfg(); desenharSite(); desenharGestao(); break;
    }

    case "novo-sabor":
      alvo = achar(el.dataset.id, "");
      if (alvo) {
        alvo.variantes = alvo.variantes || [];
        alvo.variantes.push({ id: id(), nome: palavras(alvo).novo + palavras(alvo).um, descricao: "", preco: "", imagem: "", ativo: true, novo: true });
        guardarCfg(); desenharSite(); desenharGestao();
      }
      break;

    case "apagar-sabor":
      alvo = achar(el.dataset.id, "");
      if (alvo) confirmar("Apagar " + palavras(alvo).este + palavras(alvo).um + "?", "Apagar", function () {
        alvo.variantes = (alvo.variantes || []).filter(function (v) { return v.id !== el.dataset.var; });
        guardarCfg(); desenharSite(); desenharGestao();
      });
      break;

    case "tirar-foto":
      alvo = achar(el.dataset.id, el.dataset.var || "");
      if (alvo) { alvo.imagem = ""; guardarCfg(); desenharSite(); desenharGestao(); }
      break;

    case "gal-antes": case "gal-depois": {
      var onde = CFG.galeria.map(function (g) { return g.id; }).indexOf(el.dataset.id), novo = onde + (a === "gal-antes" ? -1 : 1);
      if (onde < 0 || novo < 0 || novo >= CFG.galeria.length) return;
      CFG.galeria.splice(novo, 0, CFG.galeria.splice(onde, 1)[0]);
      guardarCfg(); desenharSite(); desenharGestao(); break;
    }
    case "gal-tirar":
      confirmar("Retirar esta fotografia da galeria?", "Retirar", function () {
        CFG.galeria = CFG.galeria.filter(function (g) { return g.id !== el.dataset.id; });
        guardarCfg(); desenharSite(); desenharGestao();
      });
      break;

    case "ciclo-data": {
      var k = el.dataset.id;
      var cheias = (CFG.loja.diasCheios || []).slice();
      var fechadas = (CFG.loja.diasBloqueados || []).slice();
      if (cheias.indexOf(k) < 0 && fechadas.indexOf(k) < 0) cheias.push(k);
      else if (cheias.indexOf(k) >= 0) { cheias.splice(cheias.indexOf(k), 1); fechadas.push(k); }
      else fechadas.splice(fechadas.indexOf(k), 1);
      CFG.loja.diasCheios = cheias; CFG.loja.diasBloqueados = fechadas;
      guardarCfg(); desenharSite(); desenharGestao();
      break;
    }
    case "alternar-cheia": {
      var c = (CFG.loja.diasCheios || []).slice(), ch = el.dataset.id, pos = c.indexOf(ch);
      if (pos >= 0) c.splice(pos, 1); else c.push(ch);
      CFG.loja.diasCheios = c; guardarCfg(); desenharSite(); desenharGestao();
      break;
    }
    case "nova-pergunta":
      CFG.perguntas = (CFG.perguntas || []).concat([{ p: "Nova pergunta", r: "" }]);
      guardarCfg(); desenharSite(); desenharGestao(); break;
    case "novo-testemunho":
      CFG.testemunhos = (CFG.testemunhos || []).concat([{ texto: "", autor: "" }]);
      guardarCfg(); desenharSite(); desenharGestao(); break;
    case "apagar-conteudo": {
      var nome = el.dataset.lista, i = +el.dataset.indice;
      CFG[nome] = (CFG[nome] || []).filter(function (_, j) { return j !== i; });
      guardarCfg(); desenharSite(); desenharGestao(); break;
    }

    case "importar-enc": {
      var e = interpretar($("#colar-enc").value);
      if (!e) { avisar("Não consegui ler essa mensagem. Precisa pelo menos das linhas Nome e Itens."); return; }
      registarComCuidado(e, desenharGestao);
      break;
    }
    case "apagar-enc":
      confirmar("Apagar esta encomenda?", "Apagar", function () {
        apagarEncomendas(function (x) { return x.id === el.dataset.id; }); desenharGestao();
      });
      break;

    case "acertar-preco":
      alvo = ENCOMENDAS.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (alvo) acertarPreco(alvo);
      break;

    case "ver-talao":
      alvo = ENCOMENDAS.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (alvo) abrirTalao(alvo, false);
      break;

    case "imprimir-semana": montarFolha(); imprimir(); break;
    case "imprimir-taloes": {
      var doDia = ENCOMENDAS.filter(function (x) { return x.data === semanaFolha; });
      if (!doDia.length) { avisar("Não há encomendas registadas para esta data."); return; }
      $("#folha").innerHTML = doDia.map(talaoHTML).join("");
      imprimir(); break;
    }
    case "imprimir-etiquetas": if (montarEtiquetas()) imprimir(); break;
    case "imprimir-talao":
      if (talaoAberto) { $("#folha").innerHTML = talaoHTML(talaoAberto); imprimir(); }
      break;
    case "copiar-ligacao":
      if (talaoAberto) copiar(enderecoBase() + "#enc=" + (talaoAberto.codigo || codificar(paraCompacto(talaoAberto))));
      break;
    case "registar-enc":
      entrarComoLoja(function () {
        var e = talaoAberto;
        if (e) registarComCuidado(e, function () { abrirTalao(e, true); });
      });
      break;
    case "talao-cliente": if (ultimaEncomenda) abrirTalao(ultimaEncomenda, false); break;
    case "calendario": if (ultimaEncomenda) ficheiroCalendario(ultimaEncomenda); break;

    case "publicar-site": publicarSite(false); break;
    case "copiar-ja": copiarEncomendas(); break;
    case "desligar-github":
      confirmar("Desligar este equipamento do GitHub? A chave é apagada daqui e o botão Publicar deixa de funcionar neste navegador.", "Desligar", function () {
        GITHUB = null; esquecer(CHAVE_GITHUB); envio = { fase: "", texto: "" }; desenharGestao();
        avisar("Desligado. Para anular a chave de vez, apague-a também no GitHub.");
      });
      break;

    case "publicar-json":
      if (prepararPacote().ficheiros.length > 1) {
        avisar("Tem fotografias novas. Use o pacote, que as leva como ficheiros à parte."); return;
      }
      descarregar(JSON.stringify(paraPublicar(), null, 2), "produtos.json"); break;
    case "publicar-pacote": publicarPacote(); break;
    case "copiar-json":
      copiar(JSON.stringify(prepararPacote().copia, null, 2)); break;
    case "marcar-publicado":
      lerPublicado().then(function (j) {
        if (igualAoPublicado(j)) { largarLocais(j); avisar("Confirmado: o site público já tem estas alterações."); return; }
        avisar("O site público ainda não tem estas alterações. O GitHub demora um a três minutos, tente daqui a pouco.");
      }).catch(function () { avisar("Não consegui ler o site publicado. Tente outra vez."); });
      break;
    case "descartar-local":
      confirmar("Descartar as alterações deste equipamento e voltar ao que está publicado?", "Descartar", function () {
        lerPublicado().then(largarLocais).catch(function () { avisar("Não consegui ler o site publicado. Tente outra vez."); });
      });
      break;

    case "definir-pin":
      pedirCodigo("Código de acesso", "Escolha um código para entrar na gestão. Só passa a valer para todos depois de publicar.", function (hh) {
        CFG.loja.pin = hh;
        try { sessionStorage.setItem(CHAVE_PIN, hh); } catch (err) {}
        guardarCfg(); fecharDialogo($("#velo-texto")); desenharGestao(); avisar("Código definido. Não se esqueça de publicar.");
      });
      break;
    case "tirar-pin":
      CFG.loja.pin = "";
      try { sessionStorage.removeItem(CHAVE_PIN); } catch (err) {}
      guardarCfg(); desenharGestao(); break;

    case "exportar-enc":
      descarregar(JSON.stringify(ENCOMENDAS, null, 2), "encomendas-" + iso(new Date()) + ".json"); break;
    case "exportar-csv": exportarCSV(); break;
    case "limpar-antigas":
      confirmar("Apagar todas as encomendas de semanas anteriores a hoje?", "Apagar", function () {
        var limite = iso(new Date());
        apagarEncomendas(function (x) { return x.data < limite; }); desenharGestao();
      });
      break;
  }
}

function exportarCSV() {
  var linhas = [["data", "nome", "telefone", "recolha", "morada", "itens", "total", "estado", "notas"]];
  ENCOMENDAS.slice().sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); }).forEach(function (e) {
    linhas.push([e.data, e.nome, e.telefone, e.modo || "", e.morada || "",
      e.itens.map(function (i) { return i.qtd + "x " + i.nome; }).join(" | "),
      String(num(e.total).toFixed(2)).replace(".", ","), e.estado || "nova", e.notas || ""]);
  });
  var csv = "\uFEFF" + linhas.map(function (l) {
    return l.map(function (c) {
      var s = String(c);
      if (/^[=@\t\r]|^[+-](?![\d\s])/.test(s)) s = "'" + s;     /* o Excel nao pode ler isto como formula */
      return '"' + s.replace(/"/g, '""') + '"';
    }).join(";");
  }).join("\r\n");
  descarregar(csv, "encomendas-" + iso(new Date()) + ".csv", "text/csv;charset=utf-8");
}

function interpretar(texto) {
  if (!texto || !texto.trim()) return null;
  /* a ligacao do talao traz a encomenda exacta: e sempre preferivel ao texto */
  var lig = texto.match(/#enc=([\w-]+)/), daLigacao = lig && deCompacto(descodificar(lig[1]), lig[1]);
  if (daLigacao) return daLigacao;
  /* as notas sao texto livre do cliente e podem ter linhas parecidas com as outras */
  var partes = texto.split(/^notas?[ \t]*:/im), notas = (partes.slice(1).join("Notas:").split(/^tal[ãa]o[ \t]*:/im)[0] || "").trim();
  texto = partes[0];
  var e = { id: id(), nome: "", telefone: "", data: "", modo: "levantamento", morada: "", itens: [],
    total: 0, taxa: 0, notas: notas === "-" ? "" : notas, estado: "nova", criado: new Date().toISOString() };
  texto.split(/\r?\n/).forEach(function (l) {
    var t = l.trim(), m;
    if ((m = t.match(/^nome\s*:\s*(.+)$/i))) e.nome = m[1].trim();
    else if ((m = t.match(/^(?:telefone|telem[óo]vel|contacto)\s*:\s*(.+)$/i))) e.telefone = m[1].trim();
    else if ((m = t.match(/^recolha\s*:\s*(.+)$/i))) {
      e.modo = /entrega/i.test(m[1]) ? "entrega" : "levantamento";
      var mm = m[1].match(/entrega em (.+)$/i);
      if (mm) e.morada = mm[1].trim();
    }
    else if ((m = t.match(/\[(\d{4}-\d{2}-\d{2})\]/))) e.data = m[1];
    else if ((m = t.match(/^(?:entrega|levantamento)\s*:\s*([\d.,]+)\s*€/i))) e.taxa = num(m[1]);
    else if ((m = t.match(/^[-•*]\s*(\d+)\s*[x×]\s*(.+?)\s*\(([\d.,]+)\s*€?\)/i))) {
      e.itens.push({ id: "", nome: m[2].trim(), preco: num(m[3]), qtd: num(m[1]) });
    } else if ((m = t.match(/^[-•*]\s*(\d+)\s*[x×]\s*(.+)$/i))) {
      var nomeProd = m[2].trim();
      var p = CFG.produtos.filter(function (x) { return String(x.nome).toLowerCase() === nomeProd.toLowerCase(); })[0];
      e.itens.push({ id: p ? p.id : "", nome: nomeProd, preco: p ? num(p.preco) : 0, qtd: num(m[1]) });
    }
  });
  if (!e.nome || !e.itens.length) return null;
  if (!e.data) {
    var abertas = datasSelecionaveis();
    e.data = abertas.length ? iso(abertas[0]) : iso(new Date());
  }
  e.total = e.itens.reduce(function (s, i) { return s + i.preco * i.qtd; }, 0) + num(e.taxa);
  e.id = hashCurto(JSON.stringify(paraCompacto(e)));     /* a mesma mensagem da sempre o mesmo id */
  return e;
}

/* ----------------------------------------------------- 10. impressao */
/* So com esta classe e que a impressao troca a pagina pela folha. Assim, quem
   imprimir o site pelo menu do navegador recebe o site e nao uma pagina em branco. */
function imprimir() {
  if (window.claude) { avisar("Aqui é só uma pré-visualização: a impressão funciona no site publicado."); return; }
  document.body.classList.add("a-imprimir");
  window.print();
}
function montarFolha() {
  var deste = ENCOMENDAS.filter(function (e) { return e.data === semanaFolha; });
  var totais = {}, valor = 0;
  deste.forEach(function (e) {
    valor += num(e.total);
    e.itens.forEach(function (i) { totais[i.nome] = (totais[i.nome] || 0) + num(i.qtd); });
  });
  var h = '<div class="f-topo"><span>' + esc(CFG.loja.nome) + " &middot; Folha de produção</span><span>" +
    new Date().toLocaleDateString("pt-PT") + "</span></div>";
  h += "<h1>Fornada de " + esc(porExtenso(deIso(semanaFolha), true)) + "</h1>";
  h += '<p style="margin:0 0 4px">' + deste.length + " encomenda" + (deste.length === 1 ? "" : "s") +
    " &middot; " + eur(valor) + "</p>";
  h += '<h2>A fazer</h2><table class="f-tab">';
  var nomes = Object.keys(totais).sort();
  if (!nomes.length) h += "<tr><td>Sem encomendas para esta data.</td><td></td></tr>";
  nomes.forEach(function (n) { h += "<tr><td>" + esc(n) + "</td><td>" + totais[n] + "</td></tr>"; });
  h += "</table>";
  pecasPorSabor(deste).forEach(function (x) {
    h += "<h2>" + esc(x.nome) + ', em unidades</h2><table class="f-tab">' + Object.keys(x.conta).sort().map(function (n) {
      return "<tr><td>" + esc(n) + "</td><td>" + x.conta[n] + "</td></tr>";
    }).join("") + "</table>";
  });
  h += "<h2>Encomendas</h2>";
  deste.forEach(function (e) {
    h += '<div class="f-enc"><b><span class="f-caixa"></span>' + esc(e.nome) + "</b> &middot; " + esc(e.telefone) +
      '<div class="f-det">' + e.itens.map(function (i) { return i.qtd + " &times; " + esc(i.nome); }).join(" &middot; ") +
      "  &middot;  " + eur(num(e.total)) + (e.modo === "entrega" ? "  &middot;  ENTREGA " + esc(e.morada || "") : "") + "</div>" +
      (e.notas ? '<div class="f-det"><i>' + esc(e.notas) + "</i></div>" : "") + "</div>";
  });
  h += '<p class="f-rodape">Encomendas aceites até ' + esc(porExtenso(fecho(deIso(semanaFolha)))) + ".</p>";
  $("#folha").innerHTML = h;
}
/* "Bolo de cenoura" nao pode ir buscar os alergenios de um produto chamado "Bolo". */
function produtoDoItem(i) {
  var achado = null, nome = String(i.nome);
  CFG.produtos.forEach(function (p) {
    if (nome === p.nome || (temPedido(p) && nome.indexOf(p.nome + ": ") === 0)) achado = achado || { p: p, v: null };
    (p.variantes || []).forEach(function (v) {
      var n = nomeCompleto(p, v);
      if (nome === n) achado = { p: p, v: v };
      else if (pecasSortida(v) && nome.indexOf(n + ": ") === 0) achado = { p: p, v: v, partes: partesDoNome(p, nome.slice(n.length + 2)) };
    });
  });
  return achado;
}
function partesDoNome(p, texto) {
  return texto.split(/, (?=\d+ )/).map(function (x) {
    var m = x.match(/^(\d+) (.+)$/), v = m && (p.variantes || []).filter(function (y) { return y.nome === m[2]; })[0];
    return m ? { n: +m[1], nome: m[2], v: v || null } : null;
  }).filter(Boolean);
}
/* A fornada conta-se em pecas: caixas de um so sabor mais o que vai nas caixas sortidas. */
function pecasPorSabor(encomendas) {
  var saida = [];
  CFG.produtos.forEach(function (p) {
    var caixaV = (p.variantes || []).filter(pecasSortida)[0], conta = {}, ha = false;
    if (!caixaV) return;
    encomendas.forEach(function (e) {
      e.itens.forEach(function (i) {
        var par = produtoDoItem(i);
        if (!par || par.p !== p || !par.v) return;
        ha = true;
        if (par.partes) par.partes.forEach(function (x) { conta[x.nome] = (conta[x.nome] || 0) + x.n * num(i.qtd); });
        else conta[par.v.nome] = (conta[par.v.nome] || 0) + pecasSortida(caixaV) * num(i.qtd);
      });
    });
    if (ha) saida.push({ nome: p.nome, conta: conta });
  });
  return saida;
}
function montarEtiquetas() {
  var deste = ENCOMENDAS.filter(function (e) { return e.data === semanaFolha; });
  if (!deste.length) { avisar("Não há encomendas para esta data."); return false; }
  var cartoes = [], porConfirmar = {};
  deste.forEach(function (e) {
    e.itens.forEach(function (i) {
      var par = produtoDoItem(i), p = par && par.p, al = p ? alergeniosDe(p, par.v) : [];
      if (p && par.partes) par.partes.forEach(function (x) {
        if (x.v) alergeniosDe(p, x.v).forEach(function (y) { if (al.indexOf(y) < 0) al.push(y); });
      });
      if (!p || !confirmado(p)) porConfirmar[i.nome] = true;
      for (var n = 0; n < num(i.qtd); n++) {
        cartoes.push('<div class="etq"><b>' + esc(CFG.loja.nome) + "</b>" + esc(i.nome) +
          "<br>" + esc(e.nome) + " · " + esc(curta(deIso(e.data))) +
          (p && confirmado(p) ? "<br>Contém: " + esc(al.join(", ")) : "<br>Alergénios: ______________") +
          (p && p.conservacao ? "<br>" + esc(p.conservacao) : "") + "</div>");
      }
    });
  });
  $("#folha").innerHTML = '<div class="grelha-etq">' + cartoes.join("") + "</div>";
  if (Object.keys(porConfirmar).length) avisar("Etiquetas sem alergénios, por confirmar: " + Object.keys(porConfirmar).join(", ") + ".");
  return true;
}

/* --------------------------------------------------------- 11. fotografias */
/* Reduz a fotografia e devolve-a em JPEG. Nos produtos e cortada em quadrado, na
   galeria fica inteira. Devolve "" se o navegador nao a conseguir ler. */
function lerFoto(ficheiro, quadrado, depois) {
  function processar(fonte, larg, alt) {
    var c = document.createElement("canvas"), ctx, dados = "";
    var lado = Math.min(larg, alt), w = quadrado ? lado : larg, h = quadrado ? lado : alt;
    var escala = Math.min(1, (quadrado ? 1000 : 1200) / Math.max(w, h));
    try {
      c.width = Math.max(1, Math.round(w * escala)); c.height = Math.max(1, Math.round(h * escala));
      ctx = c.getContext("2d");
      ctx.fillStyle = "#FFF8E7"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(fonte, (larg - w) / 2, (alt - h) / 2, w, h, 0, 0, c.width, c.height);
      dados = c.toDataURL("image/jpeg", 0.72);
    } catch (e) {}
    depois(dados.indexOf("data:image/jpeg") === 0 ? dados : "");
  }
  function viaLeitor() {
    var leitor = new FileReader();
    leitor.onerror = function () { depois(""); };
    leitor.onload = function () {
      var img = new Image();
      img.onload = function () { processar(img, img.width, img.height); };
      img.onerror = function () { depois(""); };
      img.src = String(leitor.result);
    };
    leitor.readAsDataURL(ficheiro);
  }
  if (window.createImageBitmap) {
    createImageBitmap(ficheiro, { imageOrientation: "from-image" })
      .then(function (bmp) { processar(bmp, bmp.width, bmp.height); }, viaLeitor);
  } else { viaLeitor(); }
}
function escolherFoto(idProduto, idVar, ficheiro) {
  lerFoto(ficheiro, true, function (dados) {
    var alvo = achar(idProduto, idVar);
    if (!dados) { avisar("Não consegui ler essa imagem."); return; }
    if (!alvo) return;
    alvo.imagem = dados;
    guardarCfg(); desenharSite(); desenharGestao();
    avisar("Fotografia atualizada.");
  });
}
/* O navegador guarda cerca de 5 MB, e as encomendas vivem no mesmo sitio: a galeria
   para antes do limite, para nunca impedir o registo de uma encomenda. */
var LIMITE_GALERIA = 4200000;
function juntarGaleria(ficheiros) {
  var total = ficheiros.length, juntas = 0, falhas = 0, cheio = false;
  var usado = JSON.stringify(CFG).length + JSON.stringify(ENCOMENDAS).length;
  function acabar() {
    if (juntas) { guardarCfg(); desenharSite(); desenharGestao(); }
    var texto = juntas === 1 ? "Juntei 1 fotografia." : juntas ? "Juntei " + juntas + " fotografias." : "";
    if (cheio) texto += (juntas ? " As outras não couberam: publique estas e junte depois o resto."
      : "Já não há espaço neste navegador. Publique as fotografias que tem e junte depois estas.");
    else if (falhas) texto += (texto ? " " : "") + (falhas === 1 ? "Não consegui ler 1 imagem." : "Não consegui ler " + falhas + " imagens.");
    avisar(texto.trim());
  }
  function seguinte() {
    if (cheio || !ficheiros.length) { acabar(); return; }
    lerFoto(ficheiros.shift(), false, function (dados) {
      if (!dados) falhas++;
      else if (usado + dados.length > LIMITE_GALERIA) cheio = true;
      else { CFG.galeria.push({ id: id(), imagem: dados, legenda: "" }); usado += dados.length; juntas++; }
      seguinte();
    });
  }
  if (total > 1) avisar("A preparar " + total + " fotografias.");
  seguinte();
}

/* ------------------------------------------------------------ 12. pacote */
var TABELA_CRC = (function () {
  var t = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(u8) {
  var c = 0xFFFFFFFF;
  for (var i = 0; i < u8.length; i++) c = TABELA_CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function bytesDeTexto(s) { return new TextEncoder().encode(s); }
function bytesDeDataURL(url) {
  var bin = atob(String(url).split(",")[1] || "");
  var u = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
/* ZIP sem compressao: as fotografias ja sao JPEG, nao havia nada a ganhar. */
function fazerZip(ficheiros) {
  var partes = [], central = [], deslocamento = 0, agora = new Date();
  var hora = ((agora.getHours() << 11) | (agora.getMinutes() << 5) | Math.floor(agora.getSeconds() / 2)) & 0xFFFF;
  var dia = (((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate()) & 0xFFFF;
  ficheiros.forEach(function (f) {
    var nome = bytesDeTexto(f.nome), crc = crc32(f.dados), tam = f.dados.length;
    var lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true); lh.setUint16(10, hora, true); lh.setUint16(12, dia, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, tam, true); lh.setUint32(22, tam, true);
    lh.setUint16(26, nome.length, true); lh.setUint16(28, 0, true);
    partes.push(new Uint8Array(lh.buffer), nome, f.dados);

    var ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, hora, true); ch.setUint16(14, dia, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, tam, true); ch.setUint32(24, tam, true);
    ch.setUint16(28, nome.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true);
    ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true);
    ch.setUint32(42, deslocamento, true);
    central.push(new Uint8Array(ch.buffer), nome);
    deslocamento += 30 + nome.length + tam;
  });
  var tamCentral = central.reduce(function (s, p) { return s + p.length; }, 0);
  var fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, ficheiros.length, true); fim.setUint16(10, ficheiros.length, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, deslocamento, true);
  return new Blob(partes.concat(central, [new Uint8Array(fim.buffer)]), { type: "application/zip" });
}
function limpaNome(s) {
  return String(s || "foto").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "foto";
}
/* O que vai para o GitHub: o produtos.json e as fotografias novas como ficheiros. */
function prepararPacote() {
  var copia = JSON.parse(JSON.stringify(paraPublicar())), ficheiros = [], usados = {};
  function cada(fn) {
    copia.produtos.forEach(function (p) {
      fn(p, p.nome);
      (p.variantes || []).forEach(function (v) { fn(v, nomeCompleto(p, v, "-")); });
    });
    (copia.galeria || []).forEach(function (g) { fn(g, "galeria-" + (g.legenda || "")); });
  }
  /* os nomes das fotografias ja publicadas ficam reservados, para uma nova nao as substituir */
  cada(function (o) { var m = String(o.imagem || "").match(/^fotos\/(.+)\.jpg$/); if (m) usados[m[1]] = true; });
  cada(function (o, rotulo) {
    if (String(o.imagem || "").indexOf("data:") !== 0) return;
    /* o conteudo entra no nome: foto trocada e ficheiro novo, e ninguem ve a antiga guardada */
    var nome = limpaNome(rotulo) + "-" + hashCurto(o.imagem).slice(1, 6);
    if (!usados[nome]) ficheiros.push({ nome: "fotos/" + nome + ".jpg", dados: bytesDeDataURL(o.imagem), base64: o.imagem.split(",")[1] });
    usados[nome] = true;
    o.imagem = "fotos/" + nome + ".jpg";
  });
  ficheiros.unshift({ nome: "produtos.json", dados: bytesDeTexto(JSON.stringify(copia, null, 2)) });
  return { copia: copia, ficheiros: ficheiros };
}
function publicarPacote() {
  try {
    descarregar(fazerZip(prepararPacote().ficheiros), "li-bakes-" + iso(new Date()) + ".zip", "application/zip");
    avisar("Pacote pronto. Descompacte e envie os ficheiros para o GitHub.");
  } catch (e) {
    avisar("Não consegui criar o pacote.");
  }
}

/* ----------------------------------------------- 12b. publicar no GitHub */
/* A chave e criada pela loja, serve so para este repositorio e fica so neste
   navegador. Nunca entra em CFG, por isso nao pode ir no produtos.json nem no pacote,
   e so e enviada para api.github.com. */
var GITHUB = lerGuardado(CHAVE_GITHUB);      /* { repo: "dono/nome", chave: "...", ate: "2027-12-29" } */
var envio = { fase: "", texto: "" };         /* fase: "" | enviar | espera | demora | erro */
var PRAZO_ESPERA = 600000;
var temporizadorEnvio = null;

function lerGuardado(chave) { try { return JSON.parse(localStorage.getItem(chave) || "null"); } catch (e) { return null; } }
function esquecer(chave) { try { localStorage.removeItem(chave); } catch (e) {} }
function esquecerEnvio() { esquecer(CHAVE_ENVIO); }
function envioPendente() {
  var e = lerGuardado(CHAVE_ENVIO);
  return e && e.marca ? e : null;
}

/* "dono/nome", o endereco no GitHub ou o endereco do site: vai dar tudo ao mesmo */
function lerRepo(texto) {
  var t = String(texto || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[?#].*$/, "");
  var site = t.match(/^([a-z0-9-]+)\.github\.io(?:\/([^\/]*))?/i);
  if (site) return site[1] + "/" + (site[2] && !/\.html?$/i.test(site[2]) ? site[2] : site[1] + ".github.io");
  var p = t.replace(/^github\.com\//i, "").split("/");
  var dono = p[0] || "", nome = (p[1] || "").replace(/\.git$/i, "");
  return /^[\w-]+$/.test(dono) && /^[\w.-]+$/.test(nome) && !/^\.+$/.test(nome) ? dono + "/" + nome : "";
}
function repoProvavel() {
  return /\.github\.io$/i.test(location.hostname) ? lerRepo(location.hostname + location.pathname) : "";
}

/* erro com uma frase que se pode mostrar a quem gere a loja */
function falha(texto) { var e = new Error(texto); e.legivel = true; return e; }
function falhaDeRede() { var e = falha("Não consegui falar com o GitHub. Verifique a ligação à internet."); e.rede = true; return e; }
function falhaGithub(estado, resposta, repo) {
  var dito = String((resposta && resposta.message) || ""), e;
  if (estado === 401) e = "A chave do GitHub não é válida ou já acabou. Crie outra nas Definições.";
  else if (estado === 429 || /rate limit/i.test(dito)) e = "O GitHub pediu para esperar. Tente outra vez daqui a uns minutos.";
  else if (estado === 403) e = "A chave não tem autorização para escrever em " + repo + ". Ao criá-la, escolha esse repositório e ponha Contents em Read and write.";
  else if (estado === 404) e = "Não encontrei o repositório " + repo + ". Confirme o nome, e se a chave foi criada para ele.";
  else if (estado === 409 || estado === 422) e = "O GitHub recusou a alteração. Se alguém publicou ao mesmo tempo, tente outra vez.";
  else if (estado >= 500) e = "O GitHub está com problemas. Tente outra vez daqui a pouco.";
  else e = "O GitHub respondeu com um erro (" + estado + ").";
  e = falha(e); e.estado = estado;
  return e;
}
function pedirGithub(ligacao, metodo, caminho, corpo) {
  var cabecalhos = { Authorization: "Bearer " + ligacao.chave, Accept: "application/vnd.github+json" };
  if (corpo) cabecalhos["Content-Type"] = "application/json";
  var travao = window.AbortController ? new AbortController() : null;
  var relogio = travao ? setTimeout(function () { travao.abort(); }, 90000) : null;
  return fetch("https://api.github.com/repos/" + ligacao.repo + caminho, {
    method: metodo, headers: cabecalhos, body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: travao ? travao.signal : undefined
  }).then(function (r) {
    return r.json().catch(function () { return null; }).then(function (j) {
      clearTimeout(relogio);
      if (!r.ok) throw falhaGithub(r.status, j, ligacao.repo);
      if (!j) throw falhaDeRede();
      return j;
    });
  }, function () {
    clearTimeout(relogio);
    throw falhaDeRede();
  });
}
/* Onde esta o site: ramo, ultimo commit e lista de ficheiros. */
function verRepositorio(ligacao) {
  var v = { ficheiros: {} };
  return pedirGithub(ligacao, "GET", "").then(function (r) {
    v.ramo = r.default_branch || "main";
    return pedirGithub(ligacao, "GET", "/git/ref/heads/" + encodeURIComponent(v.ramo));
  }).then(function (r) {
    v.commit = r.object.sha;
    return pedirGithub(ligacao, "GET", "/git/commits/" + v.commit);
  }).then(function (c) {
    v.arvore = c.tree.sha;
    return pedirGithub(ligacao, "GET", "/git/trees/" + v.arvore + "?recursive=1");
  }).then(function (t) {
    (t.tree || []).forEach(function (f) { v.ficheiros[f.path] = f.sha; });
    if (!v.ficheiros["produtos.json"]) {
      throw falha("Não encontrei o produtos.json em " + ligacao.repo + ". Confirme se é este o repositório do site.");
    }
    return v;
  });
}

/* Vai tudo num so commit: ou muda tudo, ou nao muda nada. */
function publicarSite(forcar, sozinho) {
  if (envio.fase === "enviar" || envio.fase === "espera") return;
  if (PREVISUALIZACAO) { avisar("Isto é uma pré-visualização, não publica nada. O botão funciona no endereço verdadeiro do site."); return; }
  if (!GITHUB) {
    abaGestao = "definicoes"; desenharGestao();
    $("#cartao-publicar").scrollIntoView({ block: "start" });
    avisar("Falta ligar este equipamento ao GitHub. Só se faz uma vez.");
    return;
  }
  if (falhaCarregar) { avisar("O site não carregou bem. Recarregue a página antes de publicar."); return; }
  escreverCfg.agora();
  var ligacao = GITHUB, pacote = prepararPacote(), marca = impressao(pacote.copia), v, incerto = false;
  var fotos = pacote.ficheiros.slice(1), novos = [], pendente = envioPendente();
  mudarEnvio("enviar", "A preparar.");
  verRepositorio(ligacao).then(function (x) {
    v = x;
    return pedirGithub(ligacao, "GET", "/git/blobs/" + v.ficheiros["produtos.json"]);
  }).then(function (b) {
    var la = "";
    try { la = impressao(JSON.parse(new TextDecoder().decode(bytesDeDataURL("," + b.content)))); } catch (e) {}
    if (la === marca) return true;                 /* ja la esta: falta so o site mudar */
    if (!forcar && la !== basePublicada && !(pendente && la === pendente.marca)) {
      var erro = new Error("mudou"); erro.mudou = true; throw erro;
    }
    fotos = fotos.filter(function (f) { return !v.ficheiros[f.nome]; });
    return fotos.reduce(function (antes, f, i) {
      return antes.then(function () {
        mudarEnvio("enviar", "A enviar a fotografia " + (i + 1) + " de " + fotos.length + ".");
        return pedirGithub(ligacao, "POST", "/git/blobs", { content: f.base64, encoding: "base64" });
      }).then(function (r) { novos.push({ path: f.nome, mode: "100644", type: "blob", sha: r.sha }); });
    }, Promise.resolve()).then(function () {
      mudarEnvio("enviar", "A gravar.");
      novos.unshift({ path: "produtos.json", mode: "100644", type: "blob", content: JSON.stringify(pacote.copia, null, 2) + "\n" });
      return pedirGithub(ligacao, "POST", "/git/trees", { base_tree: v.arvore, tree: novos });
    }).then(function (t) {
      return pedirGithub(ligacao, "POST", "/git/commits", {
        message: "Atualização pela Gestão da loja, " + iso(new Date()), tree: t.sha, parents: [v.commit]
      });
    }).then(function (c) {
      return pedirGithub(ligacao, "PATCH", "/git/refs/heads/" + encodeURIComponent(v.ramo), { sha: c.sha, force: false })
        .catch(function (e) { incerto = !!e.rede; throw e; });
    });
  }).then(function () {
    var agora = Date.now();
    guardar(CHAVE_ENVIO, { marca: marca, quando: agora });
    esperarSite(marca, agora);
  }).catch(function (e) {
    if (e.mudou) {
      mudarEnvio("", "");
      if (sozinho) { soVagas = false; return; }
      confirmar("O site público mudou depois de começar estas alterações, talvez a partir de outro equipamento. Se publicar, o que mudou lá perde-se.",
        "Publicar mesmo assim", function () { publicarSite(true); });
      return;
    }
    mudarEnvio("erro", incerto
      ? "A ligação falhou no último passo e não sei se chegou a seguir. Carregue outra vez em Publicar, não há perigo de repetir."
      : (e.legivel ? e.message : "Algo correu mal a falar com o GitHub.") + " O site continua como estava e as suas alterações estão guardadas aqui.");
  });
}
function esperarSite(marca, desde) {
  mudarEnvio("espera", "");
  clearTimeout(temporizadorEnvio);
  temporizadorEnvio = setTimeout(function () {
    fetch("produtos.json?v=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; }).then(function (j) {
        if (j && impressao(j) === marca) { envioConcluido(j); return; }
        if (Date.now() - desde < PRAZO_ESPERA) { esperarSite(marca, desde); return; }
        mudarEnvio("demora", "");
      });
  }, 8000);
}
function envioConcluido(j) {
  esquecerEnvio();
  envio = { fase: "", texto: "" };
  if (!porPublicar || igualAoPublicado(j)) largarLocais(j);
  else {
    /* entretanto ja se mexeu noutra coisa: fica por publicar, mas a partir da versao nova */
    basePublicada = impressao(j); divergiu = false;
    guardarCfg(soVagas); desenharFaixaLocal();
    if (soVagas) { publicarSite(false, true); return; }
  }
  mostrarEnvio();
  avisar("Publicado. Os clientes já veem as alterações.");
}

function mudarEnvio(fase, texto) { envio = { fase: fase, texto: texto || "" }; mostrarEnvio(); }
function mostrarBotoesPublicar() {
  var ocupado = envio.fase === "enviar" || envio.fase === "espera";
  $$('[data-acao="publicar-site"]').forEach(function (b) {
    b.textContent = envio.fase === "enviar" ? "A publicar" : envio.fase === "espera" ? "Quase pronto" : "Publicar";
    b.disabled = ocupado || (!porPublicar && b.id !== "publicar-topo");
  });
  $("#publicar-topo").hidden = !porPublicar && !ocupado;
}
function mostrarEnvio() {
  mostrarBotoesPublicar();
  var a = $("#aviso-publicar"), h = "";
  if (!a) return;
  if (envio.fase === "enviar") h = "<b>A publicar.</b> " + esc(envio.texto) + " Não feche esta página.";
  else if (envio.fase === "espera") h = "<b>Enviado.</b> O GitHub está a atualizar o site, o que demora um a três minutos. Já pode fechar esta página.";
  else if (envio.fase === "demora") {
    h = "<b>O GitHub recebeu as alterações, mas o site ainda não mudou.</b> Espere mais um pouco e recarregue a página. Se continuar assim, veja o " +
      (GITHUB ? '<a href="https://github.com/' + esc(GITHUB.repo) + '/actions" target="_blank" rel="noopener noreferrer">estado no GitHub</a>.' : "estado no GitHub.");
  } else if (envio.fase === "erro") h = "<b>Não foi publicado.</b> " + esc(envio.texto);
  else if (porPublicar) {
    h = divergiu
      ? "<b>O site público mudou depois de começar estas alterações.</b> Se publicar agora, o que mudou lá perde-se. " +
        "Anote o que alterou aqui, volte à versão publicada e repita as alterações."
      : "Tem alterações guardadas só neste equipamento. Carregue em <b>Publicar</b>, em cima, para os clientes as verem.";
  }
  a.innerHTML = h;
  a.hidden = !h;
}
function avisoChave() {
  if (!GITHUB || !dataValida(GITHUB.ate)) return "";
  var faltam = diasEntre(hojeZero(), deIso(GITHUB.ate));
  if (faltam > 21) return "";
  return '<div class="aviso">' + (faltam < 0 ? "<b>A chave do GitHub já acabou.</b>"
    : "<b>A chave do GitHub acaba " + (faltam === 0 ? "hoje" : faltam === 1 ? "amanhã" : "daqui a " + faltam + " dias") + ".</b>") +
    " Em Definições, desligue este equipamento e ligue-o outra vez com uma chave nova.</div>";
}

function publicarLigado() {
  return '<p>Ligado a <b>' + esc(GITHUB.repo) + "</b>." + (GITHUB.copia ? " Encomendas copiadas para <b>" + esc(GITHUB.copia) + "</b>."
    : " Sem cópia automática das encomendas: para a ter, desligue e volte a ligar com o repositório das encomendas.") + (dataValida(GITHUB.ate) ? " A chave acaba a " + esc(porExtenso(deIso(GITHUB.ate), true)
    .replace(/^[^,]+, /, "")) + "." : "") + "</p>" +
    '<div class="bts"><button type="button" class="bt forte" data-acao="publicar-site">Publicar</button>' +
    '<button type="button" class="bt" data-acao="desligar-github">Desligar este equipamento</button></div>' +
    '<p class="mini" style="margin:10px 0 16px">' + (CFG.loja.pin ? "" : "Quem abrir este navegador pode publicar. Convém proteger a gestão com um código, em Avançado. ") +
    'As chaves criadas veem-se e apagam-se <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener noreferrer">nesta página do GitHub</a>.</p>';
}
function ligarGithubHTML() {
  var repo = repoProvavel(), nome = repo.split("/")[1], daquiAUmAno = iso(maisDias(hojeZero(), 365));
  var off = PREVISUALIZACAO ? " disabled" : "";
  return '<div class="ligar"><h4>Ligar ao GitHub, uma só vez</h4>' +
    (PREVISUALIZACAO ? '<p class="por-confirmar">Isto é uma pré-visualização: não cole aqui nenhuma chave. Faça-o no endereço verdadeiro do site.</p>' : "") +
    '<ol><li>Crie o <a href="https://github.com/new?name=li-bakes-encomendas&amp;visibility=private&amp;description=C%C3%B3pia%20das%20encomendas" target="_blank" ' +
    'rel="noopener noreferrer">repositório das encomendas</a>, com a conta da loja. Confirme que está em <b>Private</b> e carregue em <b>Create repository</b>. É lá que fica a cópia automática.</li>' +
    '<li>Abra a <a href="https://github.com/settings/personal-access-tokens/new?name=Li%20Bakes%20site&amp;description=Publicar%20a%20partir%20da%20Gest%C3%A3o' +
    '&amp;expires_in=365&amp;contents=write" target="_blank" rel="noopener noreferrer">página da chave no GitHub</a>, com a conta da loja. O nome, o prazo de um ano e a permissão já vão preenchidos.</li>' +
    "<li>Em <b>Repository access</b>, escolha <b>Only select repositories</b> e, na lista, os dois: " + (nome ? "<b>" + esc(nome) + "</b>" : "o do site") + " e <b>li-bakes-encomendas</b>.</li>" +
    "<li>Em <b>Permissions</b>, confirme que <b>Contents</b> está em <b>Read and write</b>.</li>" +
    "<li>Carregue em <b>Generate token</b> e copie a chave, que começa por github_pat_.</li>" +
    "<li>Cole-a aqui e carregue em <b>Ligar</b>.</li></ol>" +
    '<form id="form-github" autocomplete="off"><div class="grelha2">' +
    '<label class="campo"><span>Repositório do site</span><input type="text" id="gh-repo" value="' + esc(repo) + '" placeholder="conta/repositório" autocapitalize="off" spellcheck="false"' + off + "></label>" +
    '<label class="campo"><span>Repositório das encomendas</span><input type="text" id="gh-copia" value="' + (repo ? esc(repo.split("/")[0]) + "/li-bakes-encomendas" : "") +
    '" placeholder="conta/li-bakes-encomendas" autocapitalize="off" spellcheck="false"' + off + '><span class="mini">Tem de ser privado. Vazio, se não quiser cópia automática.</span></label>' +
    '<label class="campo"><span>Chave</span><input type="password" id="gh-chave" placeholder="github_pat_" autocomplete="off"' + off + "></label>" +
    '<label class="campo"><span>A chave acaba a</span><input type="date" id="gh-ate" value="' + daquiAUmAno + '"' + off + '><span class="mini">Serve para o avisar a tempo. Vazio, se não tiver prazo.</span></label></div>' +
    '<p class="erro" id="gh-erro" role="alert"></p>' +
    '<button type="submit" class="bt forte" id="gh-ligar"' + off + ">Ligar</button></form>" +
    '<p class="mini" style="margin:12px 0 16px">A chave fica só neste navegador e não vai para o site nem para o pacote. Não a envie por mensagem nem a use em equipamentos partilhados.</p></div>';
}
function ligarGithub() {
  var ligacao = { repo: lerRepo($("#gh-repo").value), chave: $("#gh-chave").value.trim(), ate: $("#gh-ate").value };
  var textoCopia = $("#gh-copia").value.trim();
  function erro(texto, campo) { $("#gh-erro").textContent = texto; if (campo) $(campo).focus(); }
  erro("");
  if (PREVISUALIZACAO) return;
  if (!ligacao.repo) { erro("Escreva o repositório como conta/nome, por exemplo libakes/site.", "#gh-repo"); return; }
  if (textoCopia) {
    ligacao.copia = lerRepo(textoCopia);
    if (!ligacao.copia) { erro("Escreva o repositório das encomendas como conta/nome, ou deixe-o vazio.", "#gh-copia"); return; }
    if (ligacao.copia.toLowerCase() === ligacao.repo.toLowerCase()) { erro("As encomendas não podem ir para o repositório do site, que é público. Use outro, privado.", "#gh-copia"); return; }
  }
  if (/^gh[a-z]_/.test(ligacao.chave)) { erro("Essa chave é do tipo antigo, que dá acesso a todos os repositórios da conta. Crie uma pela ligação do passo 1.", "#gh-chave"); return; }
  if (!/^github_pat_\w{10,}$/.test(ligacao.chave)) { erro("Isso não parece uma chave completa. Começa por github_pat_ e é comprida.", "#gh-chave"); return; }
  var b = $("#gh-ligar");
  b.disabled = true; b.textContent = "A confirmar";
  verRepositorio(ligacao).then(function () {
    /* escrever um pedaco solto, que nao entra no site, e a unica forma de saber se a chave deixa publicar */
    return pedirGithub(ligacao, "POST", "/git/blobs", { content: "Li Bakes", encoding: "utf-8" });
  }).then(function () {
    return ligacao.copia ? trocarCopia({ repo: ligacao.copia, chave: ligacao.chave }, 3) : null;
  }).then(function () {
    GITHUB = ligacao;
    if (ligacao.copia) mudarCopia("ok");
    var ficou = guardar(CHAVE_GITHUB, ligacao);
    desenharGestao();
    avisar(ficou ? ligacao.copia ? "Ligado. Já pode publicar, e as encomendas têm cópia automática." : "Ligado. A partir de agora basta carregar em Publicar." : "Ligado, mas só até fechar esta página: o navegador não deixou guardar a chave.");
  }).catch(function (e) {
    var texto = e.legivel ? e.message : "Algo correu mal a falar com o GitHub. Tente outra vez.";
    if (!document.contains(b)) { avisar(texto); return; }
    b.disabled = false; b.textContent = "Ligar";
    erro(texto.replace(" Crie outra nas Definições.", " Confirme se a copiou inteira."));
  });
}
window.addEventListener("beforeunload", function (ev) { if (envio.fase === "enviar") { ev.preventDefault(); ev.returnValue = ""; } });

/* ------------------------------------- 12c. copia automatica das encomendas */
/* O navegador pode apagar o que guarda (o Safari fa-lo ao fim de sete dias sem visitas), por
   isso as encomendas vivem tambem num repositorio privado da loja. Cada alteracao junta as
   duas listas: serve de copia e poe varios equipamentos de acordo. */
var FICHEIRO_COPIA = "encomendas.json";
var copia = { fase: "", texto: "", quando: 0 };   /* fase: "" | copiar | ok | erro */
var copiaPrivada = "", aCopiar = false, copiarOutraVez = false, relogioCopia = null;
function temCopia() { return !!(GITHUB && GITHUB.copia) && !PREVISUALIZACAO; }
function idade(e) { return num(e.mudou) || Date.parse(e.criado) || 0; }

function juntarListas(la) {
  var todas = {}, apagadas = {}, velhas = Date.now() - 200 * 86400000;
  [APAGADAS, la.apagadas || {}].forEach(function (m) {
    Object.keys(m).forEach(function (k) { if (num(m[k]) > velhas) apagadas[k] = Math.max(num(m[k]), apagadas[k] || 0); });
  });
  (Array.isArray(la.encomendas) ? la.encomendas : []).concat(ENCOMENDAS).forEach(function (e) {
    if (!e || !e.id || !dataValida(e.data) || !Array.isArray(e.itens)) return;
    if (apagadas[e.id] >= idade(e) && apagadas[e.id]) return;
    if (!todas[e.id] || idade(e) >= idade(todas[e.id])) todas[e.id] = e;
  });
  var ordem = {};
  Object.keys(apagadas).sort().forEach(function (k) { if (!todas[k]) ordem[k] = apagadas[k]; });
  return { versao: 1, encomendas: Object.keys(todas).sort().map(function (k) { return todas[k]; }), apagadas: ordem };
}
function base64DeTexto(s) {
  var u = bytesDeTexto(s), b = "";
  for (var i = 0; i < u.length; i += 8192) b += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
  return btoa(b);
}
function confirmarPrivado(ligacao) {
  if (copiaPrivada === ligacao.repo) return Promise.resolve();
  return pedirGithub(ligacao, "GET", "").then(function (r) {
    if (r.private !== true) {
      throw falha("O repositório " + ligacao.repo + " é público e as encomendas têm nomes e telemóveis. Torne-o privado, em Settings, e tente outra vez.");
    }
    copiaPrivada = ligacao.repo;
  });
}
function lerCopia(ligacao) {
  return pedirGithub(ligacao, "GET", "/contents/" + FICHEIRO_COPIA).then(function (f) {
    return f.content ? f : pedirGithub(ligacao, "GET", "/git/blobs/" + f.sha).then(function (b) { return { sha: f.sha, content: b.content }; });
  }).then(function (f) {
    var dados;
    try { dados = JSON.parse(new TextDecoder().decode(bytesDeDataURL("," + f.content))); } catch (e) { dados = null; }
    if (!dados || !Array.isArray(dados.encomendas)) throw falha("O ficheiro " + FICHEIRO_COPIA + " em " + ligacao.repo + " está estragado. Não lhe mexi.");
    return { sha: f.sha, dados: dados };
  }, function (e) {
    if (e.estado === 404) return { sha: "", dados: {} };
    throw e;
  });
}
function trocarCopia(ligacao, vezes) {
  return confirmarPrivado(ligacao).then(function () { return lerCopia(ligacao); }).then(function (la) {
    var junto = juntarListas(la.dados), antes = JSON.stringify(ENCOMENDAS.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }));
    if (antes !== JSON.stringify(junto.encomendas)) {
      ENCOMENDAS = junto.encomendas; APAGADAS = junto.apagadas;
      guardar(CHAVE_ENC, ENCOMENDAS); guardar(CHAVE_APAGADAS, APAGADAS);
      acertarVagas();
      var foco = document.activeElement;
      if ($("#painel-gestao").classList.contains("aberto") && /^(encomendas|semana)$/.test(abaGestao) && !(foco && /^(INPUT|TEXTAREA|SELECT)$/.test(foco.tagName))) desenharGestao();
    }
    if (la.sha && JSON.stringify(junto) === JSON.stringify(la.dados)) return;
    var corpo = { message: "Encomendas, " + new Date().toLocaleString("pt-PT"), content: base64DeTexto(JSON.stringify(junto, null, 1)) };
    if (la.sha) corpo.sha = la.sha;
    return pedirGithub(ligacao, "PUT", "/contents/" + FICHEIRO_COPIA, corpo).catch(function (e) {
      /* outro equipamento gravou no mesmo instante: le outra vez e junta */
      if ((e.estado === 409 || e.estado === 422) && vezes > 1) return trocarCopia(ligacao, vezes - 1);
      throw e;
    });
  });
}
function copiarEncomendas() {
  if (!temCopia()) return;
  if (aCopiar) { copiarOutraVez = true; return; }
  aCopiar = true;
  clearTimeout(relogioCopia);
  mudarCopia("copiar");
  trocarCopia({ repo: GITHUB.copia, chave: GITHUB.chave }, 3).then(function () {
    aCopiar = false;
    mudarCopia("ok");
    if (copiarOutraVez) { copiarOutraVez = false; copiarEncomendas(); }
  }, function (e) {
    aCopiar = false; copiarOutraVez = false;
    mudarCopia("erro", e.legivel ? e.message : "Algo correu mal a falar com o GitHub.");
    relogioCopia = setTimeout(copiarEncomendas, 60000);
  });
}
var copiarDaquiAPouco = adiar(function () { copiarEncomendas(); }, 1200);
window.addEventListener("online", function () { if (copia.fase === "erro") copiarEncomendas(); });

function mudarCopia(fase, texto) {
  copia = { fase: fase, texto: texto || "", quando: fase === "ok" ? Date.now() : copia.quando };
  mostrarCopia();
}
function mostrarCopia() {
  var a = $("#estado-copia"), h;
  if (!a) return;
  if (!temCopia()) {
    h = "<b>As encomendas estão só neste navegador, que as pode apagar.</b> Ligue a cópia automática em Definições, Publicar.";
  } else if (copia.fase === "erro") {
    h = "<b>Há encomendas por copiar.</b> " + esc(copia.texto) + ' Estão guardadas aqui e volto a tentar daqui a um minuto. <button type="button" class="bt" data-acao="copiar-ja">Tentar já</button>';
  } else if (copia.fase === "ok") {
    var d = new Date(copia.quando);
    h = "Cópia automática feita às " + d.getHours() + "h" + ("0" + d.getMinutes()).slice(-2) + ".";
  } else h = "A copiar as encomendas para o GitHub.";
  a.innerHTML = h;
  a.classList.toggle("calmo", temCopia() && copia.fase !== "erro");
  a.hidden = false;
}

/* -------------------------------------------------------------- 13. eventos */
function ligarRevelacao() {
  document.documentElement.classList.add("com-revelacao");
  if (!window.IntersectionObserver) { $$(".revela").forEach(function (e) { e.classList.add("vista"); }); return; }
  var obs = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add("vista"); obs.unobserve(en.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: .08 });
  $$(".revela").forEach(function (e) { obs.observe(e); });
}

document.addEventListener("click", function (ev) {
  var foco = chaveFoco(document.activeElement);
  tratarClique(ev);
  reporFoco(foco);
});
function tratarClique(ev) {
  var lupa = ev.target.closest("[data-lupa]");
  if (lupa) {
    var img = lupa.querySelector("img");
    abrirLupa([{ src: lupa.dataset.lupa, legenda: img ? img.alt : "" }], 0);
    return;
  }
  var daGaleria = ev.target.closest("[data-galeria]");
  if (daGaleria) { abrirLupa(fotosGaleria(), +daGaleria.dataset.galeria); return; }
  var lig = ev.target.closest('a[href^="#"]');
  if (lig) {
    var alvoHref = lig.getAttribute("href");
    if (alvoHref === "#gestao") { ev.preventDefault(); abrirGestao(); return; }
    if (alvoHref !== "#" && !lig.dataset.acao) {
      var destino = document.querySelector(alvoHref);
      if (destino) {
        ev.preventDefault();
        destino.scrollIntoView({ block: "start" });
        destino.tabIndex = -1; destino.focus({ preventScroll: true });
        return;
      }
    }
  }
  var el = ev.target.closest("[data-mais],[data-menos],[data-data],[data-abrir],[data-acao],[data-aba],[data-ficha],[data-modo],[data-sortida],[data-cx],[data-pedido]");
  if (!el) return;

  if (el.dataset.ficha) { abrirFicha(el.dataset.ficha); return; }
  if (el.dataset.abrir) { abertos[el.dataset.abrir] = !abertos[el.dataset.abrir]; desenharProdutos(); return; }
  if (el.dataset.pedido) { abrirPedido(el.dataset.pedido); return; }
  if (el.dataset.sortida) { abrirCaixa(el.dataset.sortida); return; }
  if (el.dataset.cx) { mexerNaCaixa(el.dataset.cx); return; }
  if (el.dataset.mais) {
    juntarAoCesto(el.dataset.mais);
    guardarCarrinho(); desenharProdutos(); desenharResumo(); return;
  }
  if (el.dataset.menos) {
    var k = el.dataset.menos;
    carrinho[k] = Math.max(0, (carrinho[k] || 0) - 1);
    if (!carrinho[k]) delete carrinho[k];
    guardarCarrinho(); desenharProdutos(); desenharResumo(); return;
  }
  if (el.dataset.data) {
    dataEscolhida = el.dataset.data;
    guardarCarrinho(); desenharDatas(); desenharProdutos(); desenharResumo(); return;
  }
  if (el.dataset.modo) {
    modoEntrega = el.dataset.modo;
    guardarCarrinho(); desenharOpcoesEntrega(); desenharResumo(); return;
  }
  if (el.dataset.aba) { abaGestao = el.dataset.aba; desenharGestao(); return; }

  var a = el.dataset.acao;
  switch (a) {
    case "enviar": case "copiar": enviarEncomenda(a); return;
    case "ir-encomendar": {
      var sec = $("#encomendar");
      if (sec) sec.scrollIntoView({ block: "start" });
      return;
    }
    case "ver-privacidade": ev.preventDefault(); dialogoTexto("Os seus dados", textoPrivacidade()); return;
    case "ver-alergenios": ev.preventDefault(); dialogoTexto("Alergénios", textoAlergenios()); return;
    case "juntar-caixa": juntarCaixa(); return;
    case "caixa-por-mim": caixaPorMim(); return;
    case "esvaziar": case "outra-encomenda": case "ja-enviei":
      carrinho = {}; esquecer(CHAVE_ENVIADO);
      $("#f-notas").value = "";
      guardarCarrinho(); desenharProdutos(); desenharResumo();
      if (a === "outra-encomenda") $("#produtos").scrollIntoView({ block: "start" });
      if (a === "ja-enviei") $("#pos-envio").innerHTML = '<div class="ok-envio" role="status">Encomenda enviada. Vou responder-lhe pela mesma conversa.</div>' +
        botoesDepois() + '<button type="button" class="botao linha" data-acao="outra-encomenda">Fazer outra encomenda</button>';
      return;
    case "recarregar": location.reload(); return;
    case "abrir-gestao": abrirGestao(); return;
    case "fechar-dialogo": fecharDialogo(el.closest(".velo")); return;
    case "fechar-lupa": fecharDialogo($("#lupa")); return;
    case "lupa-antes": mostrarLupa(lupaPos - 1); return;
    case "lupa-depois": mostrarLupa(lupaPos + 1); return;
    case "galeria-mais": {
      galeriaToda = true; desenharGaleria();
      var nova = $('[data-galeria="' + LOTE_GALERIA + '"]');
      if (nova) nova.focus({ preventScroll: true });
      return;
    }
    case "fechar-gestao": fecharGestao(); return;
    case "fechar-talao": fecharTalao(); return;
  }
  acaoGestao(a, el);
}

document.addEventListener("keydown", function (ev) {
  var topo = pilha[pilha.length - 1];
  if (!topo) return;
  if (ev.key === "Escape") { fecharOdeCima(); return; }
  if (topo.elem.id === "lupa" && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) {
    ev.preventDefault();
    mostrarLupa(lupaPos + (ev.key === "ArrowLeft" ? -1 : 1));
    return;
  }
  if (ev.key !== "Tab") return;
  var aberto = topo.elem;
  var alvos = focaveis(aberto);
  if (!alvos.length) return;
  var primeiro = alvos[0], ultimo = alvos[alvos.length - 1];
  if (ev.shiftKey && document.activeElement === primeiro) { ev.preventDefault(); ultimo.focus(); }
  else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primeiro.focus(); }
});

$$(".velo,.lupa").forEach(function (v) {
  v.addEventListener("click", function (ev) { if (ev.target === v) fecharDialogo(v); });
});

/* no telemovel, passar o dedo muda de fotografia */
var toqueLupa = null;
$("#lupa").addEventListener("touchstart", function (ev) {
  toqueLupa = ev.touches.length === 1 ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY } : null;
}, { passive: true });
$("#lupa").addEventListener("touchend", function (ev) {
  if (!toqueLupa || lupaFotos.length < 2) return;
  var dx = ev.changedTouches[0].clientX - toqueLupa.x, dy = ev.changedTouches[0].clientY - toqueLupa.y;
  toqueLupa = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) mostrarLupa(lupaPos + (dx > 0 ? -1 : 1));
}, { passive: true });

var guardarSite = adiar(function () { desenharSite(); }, 400);
/* fechar o separador logo a seguir a escrever nao pode perder a ultima alteracao */
function guardarJa() { escreverCfg.agora(); guardarCarrinho.agora(); }
window.addEventListener("pagehide", guardarJa);
document.addEventListener("input", function (ev) {
  var t = ev.target, alvo;
  if (t.dataset.prod) {
    alvo = achar(t.dataset.prod, t.dataset.var || "");
    if (!alvo) return;
    if (t.dataset.campo === "preco" && t.dataset.var) alvo.preco = t.value.trim() === "" ? "" : num(t.value);
    else alvo[t.dataset.campo] = t.dataset.num ? num(t.value) : t.value;
    guardarCfg(); guardarSite();
    if (t.dataset.campo === "porData") acertarVagas();
  } else if (t.dataset.conteudo) {
    var arr = CFG[t.dataset.conteudo] || [];
    if (arr[+t.dataset.indice]) { arr[+t.dataset.indice][t.dataset.campo] = t.value; guardarCfg(); guardarSite(); }
  } else if (t.dataset.loja) {
    CFG.loja[t.dataset.loja] = t.dataset.num ? num(t.value) : t.value;
    guardarCfg(); guardarSite();
  }
});

document.addEventListener("change", function (ev) {
  var foco = chaveFoco(document.activeElement);
  tratarMudanca(ev);
  reporFoco(foco);
});
function tratarMudanca(ev) {
  var t = ev.target, sel = t.dataset.sel, alvo;
  if (!sel) return;
  if (sel === "marca") {
    alvo = achar(t.dataset.id, t.dataset.var || "");
    if (alvo) { alvo[t.dataset.campo] = t.checked; guardarCfg(); desenharSite(); desenharGestao(); }
  } else if (sel === "booleano") {
    CFG.loja[t.dataset.campo] = t.checked;
    guardarCfg(); desenharSite(); desenharGestao();
  } else if (sel === "foto" && t.files && t.files[0]) {
    escolherFoto(t.dataset.id, t.dataset.var || "", t.files[0]);
    t.value = "";
  } else if (sel === "galeria" && t.files && t.files.length) {
    juntarGaleria(Array.prototype.slice.call(t.files));
    t.value = "";
  } else if (sel === "opcoes") {
    alvo = achar(t.dataset.id, "");
    if (alvo) {
      if (t.value !== "sabores" && PALAVRAS[t.value]) alvo.opcoes = t.value; else delete alvo.opcoes;
      guardarCfg(); desenharSite(); desenharGestao();
    }
  } else if (sel === "dia") {
    CFG.loja[t.dataset.campo] = num(t.value);
    guardarCfg(); desenharSite(); desenharGestao();
  } else if (sel === "estado") {
    alvo = ENCOMENDAS.filter(function (x) { return x.id === t.dataset.id; })[0];
    if (alvo) { alvo.estado = t.value; alvo.mudou = Date.now(); guardarEnc(); desenharGestao(); }
  } else if (sel === "semana") {
    semanaFolha = t.value; desenharGestao();
  } else if (sel === "importar-enc" && t.files && t.files[0]) {
    var leitor = new FileReader();
    leitor.onload = function () {
      try {
        var j = JSON.parse(String(leitor.result));
        if (!Array.isArray(j)) throw new Error("formato");
        var tidas = {}, novas = 0;
        ENCOMENDAS.forEach(function (x) { tidas[x.id] = true; });
        j.forEach(function (x) {
          if (!x || !x.id || tidas[x.id] || !dataValida(x.data) || !Array.isArray(x.itens)) return;
          tidas[x.id] = true; x.mudou = Date.now(); delete APAGADAS[x.id]; ENCOMENDAS.push(x); novas++;
        });
        if (guardarEnc()) avisar(novas === 1 ? "Juntei 1 encomenda." : "Juntei " + novas + " encomendas.");
        desenharGestao();
      } catch (err) { avisar("Este ficheiro não é uma cópia válida."); }
    };
    leitor.readAsText(t.files[0]);
    t.value = "";
  }
}

$("#form-encomenda").addEventListener("submit", function (ev) { ev.preventDefault(); enviarEncomenda("enviar"); });
document.addEventListener("submit", function (ev) { 
  if (ev.target.id === "form-github") { ev.preventDefault(); ligarGithub(); }
  if (ev.target.id === "form-pedido") { ev.preventDefault(); enviarPedido(); }
});

window.addEventListener("hashchange", function () {
  if (location.hash === "#gestao" || location.hash.indexOf("#enc=") === 0) seguirEndereco();
});

if (MEDIA_ESTREITA.addEventListener) MEDIA_ESTREITA.addEventListener("change", desenharBarra);
else if (MEDIA_ESTREITA.addListener) MEDIA_ESTREITA.addListener(desenharBarra);

var ultimoScroll = 0;
window.addEventListener("scroll", function () {
  var y = window.pageYOffset;
  if (Math.abs(y - ultimoScroll) < 8) return;
  ultimoScroll = y;
  $("#nav").classList.toggle("deslocada", y > 12);
}, { passive: true });

/* As datas mudam com o relogio e a pagina pode ficar aberta dias a fio. */
function refrescarDatas() {
  if (pilha.length) return;
  var antes = dataEscolhida, foco = chaveFoco(document.activeElement);
  desenharDatas(); desenharFaixa();
  if (antes !== dataEscolhida) { desenharProdutos(); desenharResumo(); }
  reporFoco(foco);
}
setInterval(refrescarDatas, 600000);
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") { guardarJa(); return; }
  if (!pilha.length && largarCestoEnviado()) { desenharProdutos(); desenharResumo(); }
  refrescarDatas();
  if (Date.now() - copia.quando > 60000 && equipamentoDaLoja()) copiarEncomendas();
});

ligarRevelacao();
arrancar();
