/**
 * O que as provas dos DOIS TOQUES têm em comum (provar-dois-toques.mjs, da app dos clientes, e
 * provar-dois-toques-balcao.mjs): um telemóvel a fingir com a versão web exportada, a API inventada por
 * quem chama, e no fim a lista do que cumpre e do que não. Nada sai para a rede.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projecto = join(dirname(fileURLToPath(import.meta.url)), '..');
const sites = process.env.WEBSITES_DIR ?? join(homedir(), 'Websites');

export const ECRAS = [
  [320, 568],
  [360, 640],
  [390, 844],
];
/**
 * Uma pergunta não ouve toques nos primeiros 600 ms. Cedo conta-se do toque que a abriu, que é antes de ela
 * aparecer, e tarde de quando se vê na página, que é depois: assim nenhum dos dois fica na dúvida. Com a
 * máquina ocupada os toques atrasam-se; os que passam de CEDO não provam nada, e repetem-se.
 */
export const CEDO = 590;
export const TARDE = 620;
/** A espera antes do segundo toque: a cada tentativa um pouco menor, para o par sair seguido também com carga. */
export const encurtar = (espera, vez) => Math.max(0, espera - 60 * vez);

const ORIGEM = 'https://app.test'; // não existe: tudo o que a página pede é respondido aqui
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

/** Corre na página depois do `naPagina` de cada prova: guarda onde caiu cada toque e quando a pergunta se abriu. */
function vigiar() {
  const e = window.__ensaio;
  e.toques = [];
  e.abriuEm = 0;
  addEventListener(
    'click',
    (t) => e.toques.push({ ms: performance.now(), onde: e.onde(t.target) }),
    true,
  );
  let havia = false;
  new MutationObserver(() => {
    const ha = e.aberta();
    if (ha && !havia) e.abriuEm = performance.now();
    havia = ha;
  }).observe(document, { childList: true, subtree: true, attributes: true });
}

/**
 * Um telemóvel com a app em `raiz`. `api(metodo, caminho, corpo)` devolve [estado, json]; o `naPagina` corre
 * na página antes da app e deixa em `window.__ensaio` a `folha()` que pergunta, se está `aberta()`, e `onde(alvo)`.
 */
export async function telemovel(browser, { raiz, base, ecra: [width, height], api, naPagina }) {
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
  p.setDefaultTimeout(30_000); // com a máquina ocupada, uma página demora a abrir
  const erros = [];
  let aMudar = false;
  p.on('pageerror', (e) => {
    // Um pedido a meio na página que se deixa: o WebKit dá-o como erro dela.
    if (aMudar && e.message.includes('due to access control checks')) return;
    erros.push(`a página deu erro: ${e.message}`);
  });
  let aMeio = 0; // pedidos à API por responder
  let ultima = 0; // e quando foi a última resposta
  await contexto.route(
    () => true,
    async (r) => {
      const pedido = r.request();
      const u = new URL(pedido.url());
      if (u.pathname.startsWith('/api/')) {
        if (pedido.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
        aMeio += 1;
        const [status, json] = await api(pedido.method(), u.pathname, pedido.postDataJSON() ?? {});
        // A página pode ter saído dali entretanto: já ninguém espera pela resposta.
        await r.fulfill({ status, headers: CORS, ...(json && { json }) }).catch(() => {});
        aMeio -= 1;
        ultima = performance.now();
        return;
      }
      if (u.origin !== ORIGEM) return r.abort();
      const caminho = decodeURIComponent(u.pathname).replace(base, '');
      let f = join(raiz, caminho);
      if (!existsSync(f) || statSync(f).isDirectory())
        f = extname(caminho) ? null : join(raiz, 'index.html');
      return f
        ? r.fulfill({ body: readFileSync(f), contentType: TIPOS[extname(f)] ?? '' })
        : r.fulfill({ status: 404, body: '' });
    },
  );
  await p.addInitScript({ content: `(${naPagina})();\n(${vigiar})();` });

  const saiuDaPagina = (timeout) =>
    p.waitForFunction(() => !window.__ensaio.folha(), null, { timeout });
  /** Espera por uma coisa na página; se ela não aparecer, diz o que lá estava e onde caíram os toques. */
  const ate = (f, arg) =>
    p.waitForFunction(f, arg).catch(async (e) => {
      const havia = await p
        .evaluate(() => {
          const toques = window.__ensaio.toques.slice(-4).map((t) => t.onde);
          return `${document.body.innerText.slice(0, 300)}; os últimos toques: ${toques.join(', ')}`;
        })
        .catch(String);
      throw new Error(`${e.message}\nEm ${p.url()} havia: ${havia.replace(/\s+/g, ' ')}`);
    });
  const tocar = ({ x, y }) => p.touchscreen.tap(x, y);
  const limpar = () =>
    p.evaluate(() => {
      window.__ensaio.toques.length = 0;
      window.__ensaio.abriuEm = 0;
    });
  return {
    p,
    erros,
    acabar: () => contexto.close(),
    /** Abre uma página. Se a app também estava a mudar, a mudança dela interrompe esta: tenta-se outra vez. */
    async ir(caminho) {
      aMudar = true;
      for (let vez = 0; aMudar; vez += 1)
        await p.goto(`${ORIGEM}${base}${caminho}`).then(
          () => (aMudar = false),
          (e) => {
            if (vez === 4 || !e.message.includes('interrupted by another navigation')) throw e;
          },
        );
    },
    ate,
    /**
     * Espera que a API se cale e que os botões parem quietos: enquanto ela responde, e com a máquina ocupada
     * ainda depois, o que está na página muda de sítio, e um toque medido antes cai ao lado.
     */
    async sossegar() {
      let antes;
      let agora = null;
      while (agora !== antes) {
        while (aMeio || performance.now() - ultima < 250) await p.waitForTimeout(30);
        antes = agora;
        agora = await p.evaluate(() =>
          [...document.querySelectorAll('[role=button],[role=link]')]
            .map((b) => Object.values(b.getBoundingClientRect().toJSON()).map(Math.round))
            .join(' '),
        );
        if (agora !== antes) await p.waitForTimeout(100);
      }
    },
    ensaio: (f, ...args) => p.evaluate(([f, args]) => window.__ensaio[f](...args), [f, args]),
    tocar,
    limpar,
    /** Abre a pergunta com um toque só, em `onde()`. Um toque que se perca não prova nada: dá-se outro. */
    async abrir(onde) {
      for (let vez = 0; vez < 5; vez += 1) {
        await limpar();
        await tocar(await onde());
        const abriu = await p
          .waitForFunction(() => window.__ensaio.abriuEm, null, { timeout: 2000 })
          .catch(() => null);
        if (abriu) return;
      }
      throw new Error(`a pergunta não se abriu com um toque, em ${p.url()}`);
    },
    /** O toque número `n`: onde caiu e quanto tempo depois do anterior. Infinito, se algum se perdeu. */
    async segundo(n = 2) {
      await p
        .waitForFunction((n) => window.__ensaio.toques.length >= n && window.__ensaio.abriuEm, n, {
          timeout: 800,
        })
        .catch(() => {});
      return p.evaluate((n) => {
        const { toques, abriuEm } = window.__ensaio;
        const [um, dois] = toques.slice(n - 2);
        return { onde: dois?.onde, entre: dois && abriuEm ? dois.ms - um.ms : Infinity };
      }, n);
    },
    desdeQueAbriu: (ms) =>
      ate((ms) => window.__ensaio.abriuEm && performance.now() - window.__ensaio.abriuEm >= ms, ms),
    saiuDaPagina,
    /** Fecha a pergunta com o Escape, e espera que ela saia da página. */
    async fechar() {
      for (let vez = 0; vez < 5; vez += 1) {
        await p.keyboard.press('Escape');
        const saiu = await saiuDaPagina(1500).then(
          () => true,
          () => false,
        );
        if (saiu) return;
      }
      throw new Error('a folha não se fechou com o Escape');
    },
  };
}

/** Corre as tarefas (funções) com umas tantas ao mesmo tempo; os resultados vêm pela ordem delas. */
export async function porVagas(vagas, tarefas) {
  const feitas = [];
  const fila = [...tarefas.entries()];
  const vaga = async () => {
    for (let t = fila.shift(); t; t = fila.shift()) feitas[t[0]] = await t[1]();
  };
  await Promise.all(Array.from({ length: vagas }, vaga));
  return feitas;
}

/**
 * A prova de uma app, nos motores pedidos na linha de comandos e ao mesmo tempo. `provar(browser, raiz,
 * certo)` diz o que cumpre com `certo(cumpre, nome, detalhe)`. RAIZ=<pasta> prova outra construção. O
 * Playwright não vem no projecto: PLAYWRIGHT=<a pasta do pacote>, se não estiver no sítio do costume.
 */
export async function correr(app, provar) {
  const raiz = resolve(process.env.RAIZ ?? join(projecto, 'apps', app, 'dist'));
  if (!existsSync(join(raiz, 'index.html'))) {
    console.error(
      `Não há versão web em ${raiz}: corre antes «npm run exportar -w @nunos-lab/${app}».`,
    );
    process.exit(1);
  }
  const playwright = createRequire(import.meta.url)(
    process.env.PLAYWRIGHT ?? join(sites, 'carimbo/node_modules/playwright'),
  );
  const inicio = Date.now();
  console.log(
    `A provar ${raiz}, construída a ${statSync(join(raiz, 'index.html')).mtime.toLocaleString('pt-PT')}`,
  );
  const motores = (process.argv[2] ?? 'chromium,webkit').split(',').map(async (motor) => {
    const linhas = [`\n▸ ${motor} (${ECRAS.map((e) => e.join('×')).join(', ')})`];
    let mal = 0;
    const certo = (cumpre, nome, detalhe) => {
      if (!cumpre) mal += 1;
      linhas.push(`  ${cumpre ? '✓' : '✗'} ${nome}${cumpre ? '' : `\n      ${detalhe}`}`);
    };
    const browser = await playwright[motor].launch();
    try {
      await provar(browser, raiz, certo);
    } catch (e) {
      certo(false, 'a corrida chegou ao fim', String(e?.stack ?? e).slice(0, 1200));
    }
    await browser.close();
    return { linhas, mal };
  });
  let mal = 0;
  for (const m of await Promise.all(motores)) {
    console.log(m.linhas.join('\n'));
    mal += m.mal;
  }
  console.log(
    `\n${mal ? `${mal} erradas` : 'tudo certo'} (${Math.round((Date.now() - inicio) / 1000)} s)`,
  );
  process.exit(mal ? 1 : 0);
}
