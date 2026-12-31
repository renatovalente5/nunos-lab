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
 * RAIZ=<pasta> prova outra construção. A do balcão é a provar-dois-toques-balcao.mjs, e o que têm em comum
 * está em dois-toques.mjs.
 */
import { CEDO, ECRAS, TARDE, correr, encurtar, telemovel } from './dois-toques.mjs';

const BASE = '/nunos-lab';
/** Onde cai o dedo, em px a contar do fundo do ecrã: o botão que confirma acaba entre os 16 e os 64. */
const ALTURAS = [20, 50, 80];
const DEDOS = [0.05, 0.5, 0.95];
/** A espera entre os dois toques, além do que cada um demora. A folha leva 450 ms a subir. */
const ESPERAS = [0, 120, 230, 430];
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

/** Corre na página, antes da app. */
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
  window.__ensaio = {
    folha,
    onde,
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
}

async function ensaiar(browser, raiz, [width, height]) {
  let pedidos = 0;
  let apagarResponde = 500; // recusa-se, para a mesma conta servir o par seguinte
  const t = await telemovel(browser, {
    raiz,
    base: BASE,
    ecra: [width, height],
    naPagina,
    api(metodo, caminho) {
      if (metodo === 'DELETE') {
        pedidos += 1;
        return apagarResponde === 204 ? [204] : [500, { erro: 'interno' }];
      }
      const corpo = { '/api/eu': EU, '/api/app': APP }[caminho];
      return corpo ? [200, corpo] : [404, { erro: 'nao_existe' }];
    },
  });
  const { p, erros, ensaio, tocar, limpar, segundo, desdeQueAbriu, fechar } = t;
  await t.ir('/conta');
  await p.getByRole('button', { name: 'Apagar a conta', exact: true }).waitFor();
  await t.sossegar();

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
          await p.waitForTimeout(encurtar(espera, vez));
          await tocar(ponto);
          const dois = await segundo();
          const ficou = await ensaio('aberta');
          await fechar();
          if (dois.entre <= CEDO) par = { ...dois, apagou: pedidos > 0, fechou: !ficou };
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
      await desdeQueAbriu(encurtar(400, vez));
      await tocar(await ensaio('meio', qual));
      const dois = await segundo();
      const ficou = await ensaio('aberta');
      await fechar();
      if (dois.entre <= CEDO && dois.onde === qual) cedo[qual] = pedidos > 0 || !ficou;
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

  // 4. Fechada com o Escape, o botão que confirma ainda tem o foco enquanto a folha desce: o Enter não conta.
  await abrir();
  await desdeQueAbriu(TARDE);
  await p.evaluate(() => {
    const botoes = [...window.__ensaio.folha().querySelectorAll('[role=button]')];
    botoes.find((b) => b.getAttribute('aria-label') !== 'Fechar').focus();
  });
  await p.keyboard.press('Escape');
  await p.keyboard.press('Enter');
  await t.saiuDaPagina(5000);
  const enter = pedidos === 0;

  // 5. Uma folha que não pergunta nada continua a responder logo.
  const lingua = '[role=dialog][aria-label="Linguagem"]';
  await p.getByRole('button', { name: /^Linguagem/ }).tap();
  await p.waitForSelector(lingua, { state: 'attached' });
  await tocar({ x: width / 2, y: 30 });
  const outra = await p.evaluate((q) => {
    const f = document.querySelector(q);
    return !f || getComputedStyle(f.parentElement).pointerEvents === 'none';
  }, lingua);
  await p.waitForSelector(lingua, { state: 'detached' });

  // 6. E a resposta a sério vai até ao fim: a conta apagada, sem sessão, e a app no cartão.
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

  await t.acabar();
  return { ecra: `${width}×${height}`, pares, cedo, tarde, escape, enter, outra, saiu, erros };
}

await correr('cliente', async (browser, raiz, certo) => {
  const ecras = await Promise.all(ECRAS.map((e) => ensaiar(browser, raiz, e)));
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
    ecras.every((e) => e.enter),
    'e, a fechar-se, já não ouve o Enter',
    em((e) => (e.enter ? [] : ['apagou a conta'])),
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
});
