#!/usr/bin/env node
/**
 * DOIS TOQUES SEGUIDOS em «Apagar a conta» (30 dez 2026). A folha que pergunta sobe do fundo, e o botão
 * que confirma pára por baixo do dedo que a abriu: dois toques seguidos apagavam a conta sem ninguém ler
 * a pergunta. Aqui dão-se dois toques no mesmo ponto da linha, com o dedo a várias alturas do ecrã, à
 * esquerda, ao meio e à direita: nenhum pedido pode sair e a pergunta tem de ficar à vista. Depois, com a
 * folha já assente, um toque tem de confirmar, e o fechar e o véu têm de fechar.
 *
 * Corre na versão web exportada, com uma conta inventada e a API a fingir: nada sai para a rede. Cerca de
 * um minuto:
 *
 *   npm run exportar -w @nunos-lab/cliente
 *   node scripts/provar-dois-toques.mjs [chromium,webkit]
 *
 * RAIZ=<pasta> prova outra construção. O Playwright não vem no projecto: PLAYWRIGHT=<a pasta do pacote>,
 * se não estiver no sítio do costume.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projecto = join(dirname(fileURLToPath(import.meta.url)), '..');
const sites = process.env.WEBSITES_DIR ?? join(homedir(), 'Websites');
const playwright = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT ?? join(sites, 'carimbo/node_modules/playwright'),
);
const RAIZ = resolve(process.env.RAIZ ?? join(projecto, 'apps/cliente/dist'));
const MOTORES = (process.argv[2] ?? 'chromium,webkit').split(',');

const ORIGEM = 'https://app.test'; // não existe: tudo o que a página pede é respondido aqui
const BASE = '/nunos-lab';
const ECRAS = [
  [320, 568],
  [360, 640],
  [390, 844],
];
/** Onde cai o dedo, em px a contar do fundo do ecrã: o botão que confirma acaba entre os 16 e os 64. */
const ALTURAS = [20, 50, 80];
const DEDOS = [0.05, 0.5, 0.95];
/** A espera entre os dois toques, além do que cada um demora. A folha leva 450 ms a subir. */
const ESPERAS = [0, 120, 230, 430];
/**
 * A pergunta não ouve toques nos primeiros 600 ms. Cedo conta-se do toque que a abriu, que é antes de ela
 * aparecer, e tarde de quando se vê na página, que é depois: assim nenhum dos dois fica na dúvida. Com a
 * máquina ocupada os toques atrasam-se; os que passam de CEDO não provam nada, e repetem-se.
 */
const CEDO = 590;
const TARDE = 620;
const RESPOSTAS = ['confirmar', 'fechar', 'véu'];

const agora = Math.floor(Date.now() / 1000);
const PROGRAMA = { objectivo: 10, recompensa: 'Corte', meio: null };
const EU = {
  id: 7,
  demo: false,
  codigo: 'ENSAIO7',
  nome: 'Rita Ensaio',
  aniversario: null,
  lojaId: null,
  criadoEm: agora - 86400 * 30,
  cortes: 0,
  cartao: { numero: 1, carimbos: 0, objectivo: 10, desde: agora - 86400, meio: null },
  recompensas: [],
  premiosAMeio: [],
  visitas: [],
  formas: [
    { id: 1, tipo: 'google', email: 'rita.ensaio@example.com', emailOculto: false, desde: agora },
  ],
  sessoes: [{ id: 1, aparelho: 'Ensaio', criadaEm: agora, vistaEm: agora, actual: true }],
  provaRecente: true,
  programa: PROGRAMA,
  activo: false,
  vales: [],
  wallet: { apple: false, google: false, appleNaCarteira: false },
  cupoes: [],
  codigosDasVantagens: {},
  prenda: null,
};
const APP = {
  hoje: new Date().toISOString().slice(0, 10),
  barbearia: { nome: 'Ensaio', lojas: [], telefone: '', instagram: '', site: '' },
  aviso: null,
  avisoAte: null,
  categorias: [],
  parceiros: [],
  programa: PROGRAMA,
};
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': '*',
};

/** Corre na página, antes da app: guarda onde caiu cada toque e a hora a que a pergunta apareceu. */
function naPagina() {
  localStorage.setItem('nunoslab:sessao', 'ensaio');
  const NOME = 'Apagar a conta';
  const botoes = (e) => [...e.querySelectorAll('[role=button]')];
  const folha = () => document.querySelector(`[role=dialog][aria-label="${NOME}"]`);
  const linha = () =>
    botoes(document).find((b) => b.textContent.trim() === NOME && !b.closest('[role=dialog]'));
  /** A descer, a folha ainda está na página mas já não responde. */
  const aberta = (f) => !!f && getComputedStyle(f.parentElement).pointerEvents !== 'none';
  const onde = (alvo) => {
    const f = folha();
    if (f?.contains(alvo)) {
      const b = botoes(f).find((x) => x.contains(alvo));
      return !b ? 'texto' : b.getAttribute('aria-label') === 'Fechar' ? 'fechar' : 'confirmar';
    }
    return alvo.closest('[role=dialog]') ? 'véu' : 'página';
  };
  const e = {
    toques: [],
    abriuEm: 0,
    folha,
    aberta: () => aberta(folha()),
    /** Rola até a linha ficar por baixo do dedo; devolve o ponto, ou nada se o dedo não lhe chega. */
    pousar(doFundo, parte) {
      const l = linha();
      let rolo = l.parentElement;
      while (rolo && !/auto|scroll/.test(getComputedStyle(rolo).overflowY))
        rolo = rolo.parentElement;
      const y = innerHeight - doFundo;
      const antes = l.getBoundingClientRect();
      if (rolo) rolo.scrollTop += antes.y + antes.height / 2 - y;
      const c = l.getBoundingClientRect();
      const x = c.x + c.width * parte;
      return l.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    },
    /** O meio de um botão da folha, ou um ponto do véu. */
    meio(qual) {
      if (qual === 'véu') return { x: innerWidth / 2, y: 30 };
      const nome = qual === 'fechar' ? 'Fechar' : NOME;
      const b = botoes(folha()).find((x) => x.getAttribute('aria-label') === nome);
      const c = b.getBoundingClientRect();
      return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
    },
  };
  window.__ensaio = e;
  addEventListener(
    'click',
    (t) => e.toques.push({ ms: performance.now(), onde: onde(t.target) }),
    true,
  );
  let havia = false;
  new MutationObserver(() => {
    const ha = aberta(folha());
    if (ha && !havia) e.abriuEm = performance.now();
    havia = ha;
  }).observe(document, { childList: true, subtree: true, attributes: true });
}

async function ensaiar(browser, [width, height]) {
  const contexto = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: 'pt-PT',
    timezoneId: 'Europe/Lisbon',
    serviceWorkers: 'block',
  });
  const p = await contexto.newPage();
  p.setDefaultTimeout(10_000);
  const erros = [];
  p.on('pageerror', (e) => erros.push(`a página deu erro: ${e.message}`));

  let pedidos = 0;
  let apagarResponde = 500; // recusa-se, para a mesma conta servir o par seguinte
  await contexto.route(
    () => true,
    (r) => {
      const u = new URL(r.request().url());
      const metodo = r.request().method();
      if (u.pathname.startsWith('/api/')) {
        if (metodo === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
        if (metodo === 'DELETE') {
          pedidos += 1;
          return apagarResponde === 204
            ? r.fulfill({ status: 204, headers: CORS })
            : r.fulfill({ status: 500, headers: CORS, json: { erro: 'interno' } });
        }
        const corpo = { '/api/eu': EU, '/api/app': APP }[u.pathname];
        return r.fulfill({
          status: corpo ? 200 : 404,
          headers: CORS,
          json: corpo ?? { erro: 'nao_existe' },
        });
      }
      if (u.origin !== ORIGEM) return r.abort();
      const caminho = decodeURIComponent(u.pathname).replace(BASE, '');
      let f = join(RAIZ, caminho);
      if (!existsSync(f) || statSync(f).isDirectory())
        f = extname(caminho) ? null : join(RAIZ, 'index.html');
      return f
        ? r.fulfill({ body: readFileSync(f), contentType: TIPOS[extname(f)] ?? '' })
        : r.fulfill({ status: 404, body: '' });
    },
  );
  await p.addInitScript(naPagina);
  await p.goto(`${ORIGEM}${BASE}/conta`);
  await p.getByRole('button', { name: 'Apagar a conta', exact: true }).waitFor();
  await p.waitForTimeout(300);

  const ensaio = (f, ...args) => p.evaluate(([f, args]) => window.__ensaio[f](...args), [f, args]);
  const tocar = ({ x, y }) => p.touchscreen.tap(x, y);
  const saiuDaPagina = (timeout) =>
    p.waitForFunction(() => !window.__ensaio.folha(), null, { timeout });
  const fechar = async () => {
    for (let vez = 0; vez < 5; vez += 1) {
      await p.keyboard.press('Escape');
      if (
        await saiuDaPagina(1500).then(
          () => true,
          () => false,
        )
      )
        return;
    }
    throw new Error('a folha não se fechou com o Escape');
  };
  const limpar = () =>
    p.evaluate(() => {
      window.__ensaio.toques.length = 0;
      window.__ensaio.abriuEm = 0;
    });
  /** O segundo toque: onde caiu e quanto tempo depois do que abriu a pergunta. Se algum se perder, repete-se. */
  const segundo = async () => {
    await p
      .waitForFunction(() => window.__ensaio.toques.length > 1 && window.__ensaio.abriuEm, null, {
        timeout: 800,
      })
      .catch(() => {});
    return p.evaluate(() => {
      const { toques, abriuEm } = window.__ensaio;
      const [um, dois] = toques;
      return { onde: dois?.onde, entre: dois && abriuEm ? dois.ms - um.ms : Infinity };
    });
  };
  const desdeQueAbriu = (ms) =>
    p.waitForFunction(
      (ms) => window.__ensaio.abriuEm && performance.now() - window.__ensaio.abriuEm >= ms,
      ms,
    );

  // 1. Dois toques no mesmo ponto.
  const pares = [];
  for (const doFundo of ALTURAS)
    for (const dedo of DEDOS)
      for (const espera of ESPERAS) {
        const nome = `a ${doFundo} px do fundo, dedo a ${dedo * 100} %, ${espera} ms`;
        let par = null;
        for (let vez = 0; vez < 6 && !par; vez += 1) {
          const ponto = await ensaio('pousar', doFundo, dedo);
          if (!ponto) break;
          await limpar();
          pedidos = 0;
          await tocar(ponto);
          if (espera) await p.waitForTimeout(espera);
          await tocar(ponto);
          const t = await segundo();
          const ficou = await ensaio('aberta');
          await fechar();
          if (t.entre <= CEDO) par = { ...t, apagou: pedidos > 0, fechou: !ficou };
        }
        if (par) pares.push(par);
        else erros.push(`${nome}: não saiu nenhum par seguido`);
      }

  // 2. Um toque só em cada resposta: cedo não conta, com a folha já assente conta.
  const cedo = {};
  const tarde = {};
  const abrir = async () => {
    await limpar();
    pedidos = 0;
    await tocar(await ensaio('pousar', 50, 0.5));
  };
  for (const qual of RESPOSTAS) {
    for (let vez = 0; vez < 6 && cedo[qual] === undefined; vez += 1) {
      await abrir();
      await desdeQueAbriu(400);
      await tocar(await ensaio('meio', qual));
      const t = await segundo();
      const ficou = await ensaio('aberta');
      await fechar();
      if (t.entre <= CEDO && t.onde === qual) cedo[qual] = pedidos > 0 || !ficou;
    }
    await abrir();
    await desdeQueAbriu(TARDE);
    await tocar(await ensaio('meio', qual));
    await segundo();
    const ficou = await ensaio('aberta');
    await fechar();
    tarde[qual] = qual === 'confirmar' ? pedidos === 1 && ficou : pedidos === 0 && !ficou;
  }

  // 3. O Escape não é um toque: fecha sempre, também antes dos 600 ms.
  await abrir();
  await desdeQueAbriu(150);
  await p.keyboard.press('Escape');
  const escape = await p.evaluate(
    () => !window.__ensaio.aberta() && performance.now() - window.__ensaio.abriuEm < 600,
  );
  await fechar();

  // 4. Uma folha que não pergunta nada continua a responder logo.
  const lingua = '[role=dialog][aria-label="Linguagem"]';
  await p.getByRole('button', { name: /^Linguagem/ }).tap();
  await p.waitForSelector(lingua, { state: 'attached' });
  await tocar({ x: width / 2, y: 30 });
  const outra = await p.evaluate((q) => {
    const f = document.querySelector(q);
    return !f || getComputedStyle(f.parentElement).pointerEvents === 'none';
  }, lingua);
  await p.waitForSelector(lingua, { state: 'detached' });

  // 5. E a resposta a sério vai até ao fim: a conta apagada, sem sessão, e a app no cartão.
  apagarResponde = 204;
  await abrir();
  await desdeQueAbriu(TARDE);
  await tocar(await ensaio('meio', 'confirmar'));
  const saiu = await p
    .waitForFunction(
      (casa) =>
        location.pathname.startsWith(casa) && localStorage.getItem('nunoslab:sessao') === null,
      `${BASE}/cartao`,
    )
    .then(() => true)
    .catch(() => false);

  await contexto.close();
  return { ecra: `${width}×${height}`, pares, cedo, tarde, escape, outra, saiu, erros };
}

async function provar(motor) {
  const linhas = [];
  let mal = 0;
  const certo = (cond, nome, detalhe) => {
    if (!cond) mal += 1;
    linhas.push(`  ${cond ? '✓' : '✗'} ${nome}${cond ? '' : `\n      ${detalhe}`}`);
  };
  const browser = await playwright[motor].launch();
  try {
    const ecras = await Promise.all(ECRAS.map((e) => ensaiar(browser, e)));
    const em = (f) => ecras.flatMap((e) => f(e).map((x) => `${e.ecra}: ${x}`)).join('\n      ');
    const pares = ecras.flatMap((e) => e.pares);
    const entre = (l) => l.map((x) => Math.round(x.entre)).sort((a, b) => a - b);
    /** Por ecrã, quantos pares deram mal e com que intervalo menor. */
    const quais = (f) =>
      em((e) => {
        const l = e.pares.filter(f);
        return l.length ? [`${l.length} de ${e.pares.length}, a partir de ${entre(l)[0]} ms`] : [];
      });
    const tempos = entre(pares);

    certo(
      !quais((x) => x.apagou),
      `dois toques seguidos não apagam a conta (${pares.length} pares, ${tempos[0]} a ${tempos.at(-1)} ms)`,
      quais((x) => x.apagou),
    );
    certo(
      !quais((x) => x.fechou),
      'e a pergunta fica à vista',
      quais((x) => x.fechou),
    );
    // Sem isto a prova não provava nada: o segundo toque tem de cair mesmo no botão que confirma.
    const no = (l, onde) => l.filter((x) => x.onde === onde).length;
    certo(
      ecras.every((e) => no(e.pares, 'confirmar') >= 6),
      `o segundo toque caiu ${['confirmar', 'fechar', 'véu', 'texto', 'página'].map((o) => `${no(pares, o)} no ${o}`).join(', ')}`,
      em((e) => [`${no(e.pares, 'confirmar')} no confirmar`]),
    );
    const respostas = (quando, bom) =>
      em((e) =>
        RESPOSTAS.filter((q) => e[quando][q] !== bom).map(
          (q) => `${q} ${e[quando][q] === undefined ? 'sem um toque a tempo' : 'não cumpre'}`,
        ),
      );
    certo(
      !respostas('cedo', false),
      'antes dos 600 ms, nem o confirmar, nem o fechar, nem o véu respondem',
      respostas('cedo', false),
    );
    certo(
      !respostas('tarde', true),
      'passados os 600 ms, um toque confirma, e o fechar e o véu fecham',
      respostas('tarde', true),
    );
    certo(
      ecras.every((e) => e.escape),
      'o Escape fecha-a sempre',
      em((e) => (e.escape ? [] : ['não fechou'])),
    );
    certo(
      ecras.every((e) => e.outra),
      'uma folha que não pergunta (a língua) fecha logo, como dantes',
      em((e) => (e.outra ? [] : ['não fechou'])),
    );
    certo(
      ecras.every((e) => e.saiu),
      'confirmada, a sessão sai do aparelho e a app vai para o cartão',
      em((e) => (e.saiu ? [] : ['não saiu'])),
    );
    const erros = em((e) => e.erros);
    certo(!erros, 'sem erros na página nem pares por dar', erros);
  } catch (e) {
    certo(false, 'a corrida chegou ao fim', String(e?.stack ?? e).slice(0, 700));
  }
  await browser.close();
  return { titulo: `\n▸ ${motor} (${ECRAS.map((e) => e.join('×')).join(', ')})`, linhas, mal };
}

if (!existsSync(join(RAIZ, 'index.html'))) {
  console.error(
    `Não há versão web em ${RAIZ}: corre antes «npm run exportar -w @nunos-lab/cliente».`,
  );
  process.exit(1);
}
const inicio = Date.now();
console.log(
  `A provar ${RAIZ}, construída a ${statSync(join(RAIZ, 'index.html')).mtime.toLocaleString('pt-PT')}`,
);
const motores = await Promise.all(MOTORES.map(provar));
for (const m of motores) console.log([m.titulo, ...m.linhas].join('\n'));
const mal = motores.reduce((n, m) => n + m.mal, 0);
console.log(
  `\n${mal ? `${mal} erradas` : 'tudo certo'} (${Math.round((Date.now() - inicio) / 1000)} s)`,
);
process.exit(mal ? 1 : 0);
