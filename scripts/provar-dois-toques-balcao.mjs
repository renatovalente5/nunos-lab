#!/usr/bin/env node
/**
 * DOIS TOQUES SEGUIDOS no balcão (31 dez 2026). Antes de anular um carimbo ou um uso do saldo, e antes de
 * sair do aparelho, o balcão pergunta numa folha que sobe do fundo, e o botão que faz pára por baixo do dedo
 * que a abriu: dois toques em «Anular carimbo» anulavam-no sem ninguém ler a pergunta. O «Carimbar na mesma»
 * também pergunta, no sítio do «Carimbar»: dois toques davam outro carimbo.
 *
 * Aqui dão-se dois toques no mesmo ponto de cada botão que abre uma pergunta: nenhum pedido pode sair, e ela
 * tem de ficar à vista. Depois um toque em cada resposta (cedo não conta, passados os 600 ms conta), e dois
 * toques em cada resposta: o segundo não pode carregar no que está por trás da folha.
 *
 * E onde ninguém pergunta, mas o segundo toque também cai num botão que faz: na ficha e no vale abertos com
 * um toque (o «Procurar», o código escrito), na entrega que sobe para o sítio da que se fez, e por trás do
 * «Concluir» da folha do saldo.
 *
 * Corre na versão web exportada, com o barbeiro e o cliente inventados e a API a fingir: nada sai para a
 * rede. Um minuto a minuto e meio:
 *
 *   npm run exportar -w @nunos-lab/balcao
 *   node scripts/provar-dois-toques-balcao.mjs [chromium,webkit]
 *
 * RAIZ=<pasta> prova outra construção.
 */
import { CEDO, ECRAS, TARDE, correr, encurtar, porVagas, telemovel } from './dois-toques.mjs';

const BASE = '/nunos-lab/balcao';
const ATRASO = 80; // o que a API demora a responder, em ms
const DEMORAS = [ATRASO, 250, 400];

const agora = Math.floor(Date.now() / 1000);
const CODIGO = 'ENSA107M';
const CARTAO = { id: 1, numero: 1, objectivo: 10, recompensa: 'Corte', carimbos: 3, meio: null };
const USO = {
  movimentoId: 9,
  valor: 100,
  quando: agora - 60,
  pessoa: 'Rita Ensaio',
  podeAnular: true,
};
const LOJA = { morada: '', telefone: '', marcar: '', lat: null, lng: null };
const EU = {
  pessoa: {
    id: 3,
    nome: 'Rita Ensaio',
    email: null,
    papel: 'dono',
    lojaId: null,
    parceiroId: null,
    activo: true,
    criadoEm: agora,
  },
  sessao: 1,
  lojas: [
    { ...LOJA, id: 1, nome: 'Ensaio 1', ordem: 1 },
    { ...LOJA, id: 2, nome: 'Ensaio 2', ordem: 2 },
  ],
  programa: { objectivo: 10, recompensa: 'Corte', porDia: 1, aniversario: '' },
  parceiro: null,
};
const HOJE = {
  dia: new Date().toISOString().slice(0, 10),
  carimbos: 1,
  novos: 0,
  recompensas: 0,
  ultimos: [
    {
      id: 31,
      quando: agora - 60,
      cliente: 'Cliente Ensaio',
      clienteId: 7,
      codigo: CODIGO,
      pessoa: 'Rita Ensaio',
      pessoaId: 3,
      anulavelAte: agora + 600,
      loja: 'Ensaio 1',
      carimbos: 3,
      objectivo: 10,
      anulado: false,
      repetido: false,
      recompensa: false,
    },
  ],
};
/** Carimbado hoje há um minuto, pela Rita ou pelo cliente no QR do balcão. */
const carimbadoHoje = (peloQr = false) => ({
  carimbos: 1,
  ultimo: { id: 31, quando: agora - 60, pessoa: peloQr ? null : 'Rita Ensaio', peloQr },
  entregue: null,
});
const ficha = (mais) => ({
  cliente: {
    id: 7,
    codigo: CODIGO,
    nome: 'Cliente Ensaio',
    criadoEm: agora - 86400 * 90,
    cortes: 3,
    aniversario: false,
  },
  cartao: CARTAO,
  recompensas: [],
  ultima: null,
  hoje: { carimbos: 0, ultimo: null, entregue: null },
  prenda: null,
  prendaEntregue: null,
  premiosAMeio: [],
  premioAMeioEntregue: null,
  saldo: { valor: 0, usadoHoje: null },
  ...mais,
});
const premioAMeio = (cartaoId) => ({
  cartaoId,
  carimbos: 5,
  recompensa: `Produto Ensaio ${cartaoId}`,
});
/** Com tudo por entregar: quatro botões que fazem logo. */
const FICHA_CHEIA = ficha({
  recompensas: [{ cartaoId: 1, recompensa: 'Corte' }],
  prenda: 'Prenda Ensaio',
  premiosAMeio: [premioAMeio(1)],
});
const PROCURADOS = Array.from({ length: 14 }, (_, id) => ({
  id,
  codigo: CODIGO,
  nome: `Cliente Ensaio ${id}`,
  email: null,
  carimbos: 3,
  objectivo: 10,
  ultimo: null,
}));
const VALE = {
  cliente: { id: 7, codigo: CODIGO, nome: 'Cliente', activo: true, diasDasVantagens: 60 },
  vantagens: [1, 2].map((id) => ({
    id,
    destaque: '-10%',
    titulo: `Vantagem Ensaio ${id}`,
    detalhe: '',
    limitePorCliente: 1,
    periodoDoLimite: 'mes',
    motivo: 'ok',
    usadas: 0,
  })),
};
const API_DO_PARCEIRO = {
  'GET /eu': () => [
    200,
    {
      ...EU,
      pessoa: { ...EU.pessoa, papel: 'parceiro', parceiroId: 1 },
      parceiro: { id: 1, nome: 'Parceiro Ensaio' },
    },
  ],
  [`GET /ficha-parceiro/${CODIGO}`]: () => [200, VALE],
  'POST /validar': () => [
    200,
    { vale: { id: 1, quando: agora, destaque: '-10%', titulo: 'Vantagem Ensaio' }, ficha: VALE },
  ],
};
/** Os botões que fazem logo, sem perguntar, e o pedido que cada um manda. */
const ACTOS = {
  'Entregar a prenda': '/prenda',
  'Entregar o prémio': '/usar-premio-a-meio',
  'Entregar: corte': '/usar-recompensa',
  Carimbar: '/carimbar',
  Validar: '/validar',
};
const CARIMBADO = {
  carimboId: 40,
  cartao: { ...CARTAO, carimbos: 4 },
  completo: false,
  recompensa: null,
  premioAMeio: null,
  anulavelAte: agora + 600,
  cupao: null,
};

/** Corre na página, antes da app. */
function naPagina() {
  localStorage.setItem('nunoslab:balcao:sessao', 'ensaio');
  const botoes = (e) => [...e.querySelectorAll('[role=button]')];
  const nome = (b) => b.getAttribute('aria-label') || b.textContent.trim();
  /** A pergunta é a folha que tem um «Cancelar»; a do saldo, que pode estar por baixo dela, não o tem. */
  const folha = () =>
    [...document.querySelectorAll('[role=dialog][aria-label]')].find((f) =>
      botoes(f).some((b) => nome(b) === 'Cancelar'),
    );
  const ponto = (e, x = 0.5, y = 0.5) => {
    const c = e.getBoundingClientRect();
    return { x: c.x + c.width * x, y: c.y + c.height * y };
  };
  /** Um botão fora da pergunta a que o dedo chegue. */
  const botao = (qual) =>
    botoes(document).find((b) => {
      const { x, y } = ponto(b);
      return (
        nome(b) === qual && !folha()?.contains(b) && b.contains(document.elementFromPoint(x, y))
      );
    });
  window.__ensaio = {
    folha,
    botao,
    /** A descer, a folha ainda está na página mas já não responde. */
    aberta() {
      const f = folha();
      return !!f && getComputedStyle(f.parentElement).pointerEvents !== 'none';
    },
    onde(alvo) {
      const f = folha();
      const b = alvo.closest('[role=button]');
      if (f?.contains(alvo)) return b ? nome(b) : 'texto';
      if (f?.parentElement.closest('[role=dialog]')?.contains(alvo)) return 'véu';
      return `página${b ? ` › ${nome(b)}` : ''}`;
    },
    noBotao(qual, x, y) {
      const b = botao(qual);
      if (!b) throw new Error(`em ${location.pathname} não se chega ao «${qual}»`);
      return ponto(b, x, y);
    },
    naResposta: (qual, x, y) =>
      qual === 'véu'
        ? { x: innerWidth / 2, y: 30 }
        : ponto(
            botoes(folha()).find((b) => nome(b) === qual),
            x,
            y,
          ),
    aoFundo() {
      for (const e of document.querySelectorAll('*'))
        if (/auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = e.scrollHeight;
    },
    /** Quando se viu cada botão pela primeira vez. */
    vistos: {},
    haQuanto: (qual) => performance.now() - window.__ensaio.vistos[qual],
  };
  new MutationObserver(() => {
    const { vistos } = window.__ensaio;
    for (const b of botoes(document)) vistos[nome(b)] ??= performance.now();
  }).observe(document, { childList: true, subtree: true, characterData: true });
}

/** O telemóvel do balcão: `api` são as respostas que mudam em cada ensaio; `tirarPedidos()` diz o que ele mandou fazer. */
async function balcao(browser, raiz, ecra, api, atraso = ATRASO) {
  const respostas = {
    'GET /eu': () => [200, EU],
    'GET /hoje': () => [200, HOJE],
    'GET /entrar/formas': () => [200, { email: false }],
    [`GET /ficha/${CODIGO}`]: () => [200, ficha()],
    'POST /carimbar': () => [200, CARIMBADO],
    'POST /anular': () => [200, {}],
    'POST /anular-saldo': () => [200, {}],
    'POST /sair': () => [204],
    'POST /usar-recompensa': () => [200, {}],
    ...api,
  };
  const pedidos = [];
  const t = await telemovel(browser, {
    raiz,
    base: BASE,
    ecra,
    naPagina,
    async api(metodo, caminho, corpo) {
      const c = caminho.replace('/api/balcao', '');
      if (metodo !== 'GET') pedidos.push(corpo.confirmar ? `${c} na mesma` : c);
      await new Promise((f) => setTimeout(f, atraso));
      return respostas[`${metodo} ${c}`]?.(corpo) ?? [404, { erro: 'nao_existe' }];
    },
  });
  const { p } = t;
  return {
    ...t,
    tirarPedidos: () => pedidos.splice(0).join(' e '),
    /** Espera que passem `ms` desde que se viu o botão. */
    passaram: (qual, ms) =>
      t.ate(
        ([qual, ms]) => window.__ensaio.vistos[qual] && window.__ensaio.haQuanto(qual) >= ms,
        [qual, ms],
      ),
    /** O último toque: onde caiu, quanto tempo depois do anterior, e quanto depois de se ver o botão. */
    ultimo: (qual) =>
      p.evaluate((qual) => {
        const { toques, vistos } = window.__ensaio;
        const [um, dois] = [toques.at(-2), toques.at(-1)];
        return { onde: dois?.onde, entre: dois?.ms - um?.ms, ms: dois?.ms - vistos[qual] };
      }, qual),
  };
}

const FOLHA_DO_SALDO = '[role=dialog][aria-label="Usar saldo"]';
/** A folha do saldo com 1 € acabado de usar: o «Anular» e o «Concluir», e por trás o «Carimbar na mesma». */
const API_DO_SALDO = {
  [`GET /ficha/${CODIGO}`]: () => [
    200,
    ficha({ hoje: carimbadoHoje(), saldo: { valor: 300, usadoHoje: null } }),
  ],
  'POST /usar-saldo': () => [
    200,
    {
      ...ficha({ hoje: carimbadoHoje(), saldo: { valor: 200, usadoHoje: USO } }),
      usoFeito: { movimentoId: 9, valor: 100, quando: agora },
    },
  ],
};
async function usarUmEuro({ p, ate }) {
  await ate(() => window.__ensaio.botao('Usar saldo'));
  await p.getByRole('button', { name: 'Usar saldo', exact: true }).tap();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Usar 1 €', exact: true }).tap();
  await p.getByRole('button', { name: 'Concluir', exact: true }).waitFor();
  await p.waitForTimeout(500);
}

/**
 * As perguntas da folha: o botão que as abre, o que faz a resposta e o pedido que ela manda. Com
 * `porBaixo`, as respostas param por baixo do dedo que as abriu; `alturas`, `dedos` e `esperas` são os pares
 * de toques, no botão e em ms.
 */
const PERGUNTAS = [
  {
    nome: '«Anular carimbo», na linha do «Hoje»',
    caminho: `/ficha/${CODIGO}?carimbo=31`,
    abre: 'Anular carimbo',
    faz: 'Anular',
    pedido: '/anular',
    ecras: ECRAS,
    esperas: [0, 120, 230, 430],
    porBaixo: true,
  },
  {
    nome: '«Sair deste aparelho», na Conta',
    caminho: '/conta',
    abre: 'Sair deste aparelho',
    faz: 'Sair',
    pedido: '/sair',
    // Só no ecrã mais baixo é que a linha, a última da página, chega ao sítio das respostas.
    ecras: ECRAS.slice(0, 1),
    aoFundo: true,
    alturas: [0.75, 0.9],
    esperas: [120, 230, 330, 430],
    porBaixo: true,
  },
  {
    nome: '«Anular» do carimbo do QR, na ficha',
    caminho: `/ficha/${CODIGO}?lida=1`,
    api: { [`GET /ficha/${CODIGO}`]: () => [200, ficha({ hoje: carimbadoHoje(true) })] },
    abre: 'Anular',
    faz: 'Anular',
    pedido: '/anular',
  },
  {
    nome: '«Anular» do saldo usado, na ficha',
    caminho: `/ficha/${CODIGO}?lida=1`,
    api: {
      [`GET /ficha/${CODIGO}`]: () => [
        200,
        ficha({ hoje: carimbadoHoje(), saldo: { valor: 200, usadoHoje: USO } }),
      ],
    },
    abre: 'Anular',
    faz: 'Anular',
    pedido: '/anular-saldo',
  },
  {
    nome: '«Anular» do saldo usado, na folha do saldo',
    caminho: `/ficha/${CODIGO}?lida=1`,
    api: API_DO_SALDO,
    antes: usarUmEuro,
    abre: 'Anular',
    faz: 'Anular',
    pedido: '/anular-saldo',
    esperas: [230, 330, 430],
    porBaixo: true,
  },
];

async function perguntar(browser, raiz, { q, ecra, umToque }) {
  const t = await balcao(browser, raiz, ecra, q.api);
  const { p, erros, ensaio, tocar, limpar, segundo, desdeQueAbriu, tirarPedidos } = t;

  const preparar = async () => {
    await t.ir(q.caminho);
    await q.antes?.(t);
    await t.ate((abre) => window.__ensaio.botao(abre), q.abre);
    await t.sossegar();
    if (q.aoFundo) await ensaio('aoFundo');
    tirarPedidos();
  };
  /** Fecha a pergunta e diz o que se mandou fazer entretanto; se foi alguma coisa, recomeça do princípio. */
  const acabar = async () => {
    if (await ensaio('aberta')) await t.fechar();
    else await t.saiuDaPagina(5000);
    const feito = tirarPedidos();
    if (feito) await preparar();
    return feito;
  };
  const abrir = () => t.abrir(() => ensaio('noBotao', q.abre));
  /** Repete até os toques saírem seguidos: com a máquina ocupada atrasam-se, e aí não provam nada. */
  const seguidos = async (nome, f) => {
    for (let vez = 0; vez < 6; vez += 1) {
      const r = await f(vez);
      if (r.entre <= CEDO) return r;
    }
    erros.push(`${nome}: os toques não saíram seguidos`);
    return null;
  };
  await preparar();

  // 1. Dois toques no mesmo ponto do botão que abre a pergunta.
  const pares = [];
  for (const y of q.alturas ?? [0.25, 0.75])
    for (const x of q.dedos ?? [0.2, 0.9])
      for (const espera of q.esperas ?? [60, 300]) {
        const par = await seguidos(`dedo a ${x} e ${y}, ${espera} ms`, async (vez) => {
          const ponto = await ensaio('noBotao', q.abre, x, y);
          await limpar();
          await tocar(ponto);
          await p.waitForTimeout(encurtar(espera, vez));
          await tocar(ponto);
          const dois = await segundo();
          const ficou = await ensaio('aberta');
          return { ...dois, fechou: !ficou, feito: await acabar() };
        });
        if (par) pares.push(par);
      }

  // 2. Dois toques numa resposta: conta o primeiro, e o segundo não carrega no que está por trás.
  const respostas = [];
  for (const [r, y, espera] of [
    ['Cancelar', 0.25, 60],
    ['Cancelar', 0.75, 200],
    ['Cancelar', 0.25, 330],
    ['Cancelar', 0.75, 430],
    [q.faz, 0.25, 200],
    [q.faz, 0.75, 400],
  ]) {
    const par = await seguidos(`dois toques em ${r}, ${espera} ms`, async (vez) => {
      await abrir();
      await desdeQueAbriu(TARDE);
      const ponto = await ensaio('naResposta', r, 0.5, y);
      await tocar(ponto);
      await p.waitForTimeout(encurtar(espera, vez));
      await tocar(ponto);
      const dois = await segundo(3);
      await p.waitForTimeout(60);
      return { ...dois, feito: await acabar() };
    });
    if (par) respostas.push({ ...par, r, mal: par.feito !== (r === q.faz ? q.pedido : '') });
  }

  // 3. Um toque só em cada resposta: cedo não conta, com a folha já assente conta. O Escape não é um toque:
  // fecha sempre, também antes dos 600 ms.
  const cedo = {};
  const tarde = {};
  for (const r of umToque ? [q.faz, 'Cancelar', 'Fechar', 'véu'] : []) {
    const um = await seguidos(`um toque cedo em ${r}`, async (vez) => {
      await abrir();
      await desdeQueAbriu(encurtar(400, vez));
      await tocar(await ensaio('naResposta', r));
      const dois = await segundo();
      const ficou = await ensaio('aberta');
      const feito = await acabar();
      return { entre: dois.onde === r ? dois.entre : Infinity, contou: !!feito || !ficou };
    });
    cedo[r] = um?.contou === false;
    await abrir();
    await desdeQueAbriu(TARDE);
    await tocar(await ensaio('naResposta', r));
    await segundo();
    const ficou = await ensaio('aberta');
    const feito = await acabar();
    tarde[r] = !ficou && feito === (r === q.faz ? q.pedido : '');
  }
  let escape;
  for (let vez = 0; umToque && vez < 6 && escape === undefined; vez += 1) {
    await abrir();
    await desdeQueAbriu(150);
    await p.keyboard.press('Escape');
    const [ficou, ms] = await p.evaluate(() => [
      window.__ensaio.aberta(),
      performance.now() - window.__ensaio.abriuEm,
    ]);
    const feito = await acabar();
    if (ms < 600) escape = !ficou && !feito;
  }

  await t.acabar();
  return { ecra: ecra.join('×'), umToque, pares, respostas, cedo, tarde, escape: !!escape, erros };
}

/**
 * Anulado o carimbo, uma segunda pergunta («Devolver também…?») abre-se no mesmo sítio 350 ms depois de a API
 * responder: também se lê. Conforme o `atraso` da API, a folha da primeira ainda lá está, está a sair ou já saiu.
 */
async function segundaPergunta(browser, raiz, ecra, atraso) {
  const usadoHoje = ficha({ hoje: carimbadoHoje(), saldo: { valor: 200, usadoHoje: USO } });
  const api = { [`GET /ficha/${CODIGO}`]: () => [200, usadoHoje] };
  const t = await balcao(browser, raiz, ecra, api, atraso);
  const { p, ensaio, tocar, limpar, desdeQueAbriu, tirarPedidos } = t;
  let cedo = 'os toques não saíram seguidos';
  let tarde = '';
  for (let vez = 0; vez < 6 && !tarde; vez += 1) {
    await t.ir(`/ficha/${CODIGO}?carimbo=31`);
    await t.ate(() => window.__ensaio.botao('Anular carimbo'));
    await t.sossegar();
    tirarPedidos();
    await t.abrir(() => ensaio('noBotao', 'Anular carimbo'));
    await desdeQueAbriu(TARDE);
    const ponto = await ensaio('naResposta', 'Anular');
    await limpar();
    await tocar(ponto);
    await desdeQueAbriu(200);
    await tocar(ponto);
    const { onde, ms } = await p.evaluate(() => {
      const { toques, abriuEm } = window.__ensaio;
      return { onde: toques.at(-1).onde, ms: toques.at(-1).ms - abriuEm };
    });
    await p.waitForTimeout(100);
    const ficou = await ensaio('aberta');
    const feito = tirarPedidos();
    if (ms > CEDO || onde !== 'Devolver') continue;
    cedo =
      feito === '/anular' && ficou
        ? ''
        : `saiu ${feito}, e a pergunta ${ficou ? 'ficou' : 'fechou'}`;
    if (cedo) break;
    await desdeQueAbriu(TARDE);
    await tocar(await ensaio('naResposta', 'Devolver'));
    await p.waitForFunction(() => !location.pathname.includes('/ficha/')).catch(() => {});
    tarde = tirarPedidos();
  }
  await t.acabar();
  if (!cedo && tarde !== '/anular-saldo')
    cedo = `lida, um toque não a devolveu: saiu ${tarde || 'nada'}`;
  return { mal: cedo && `com a API a ${atraso} ms: ${cedo}`, erros: t.erros };
}

/** «Carimbar na mesma»: o botão que pergunta, no sítio do «Carimbar». */
async function naMesma(browser, raiz, ecra) {
  let jaHoje = false;
  const t = await balcao(browser, raiz, ecra, {
    [`GET /ficha/${CODIGO}`]: () => [200, ficha(jaHoje ? { hoje: carimbadoHoje() } : {})],
    // Com a ficha já aberta, o cliente carimbou-se pelo QR do balcão: a API recusa, e a ficha pergunta.
    'POST /carimbar': (corpo) =>
      corpo.confirmar
        ? [200, CARIMBADO]
        : [409, { erro: 'limite_do_dia', ultimo: carimbadoHoje(true).ultimo }],
  });
  const { p, erros, ensaio, tocar, passaram, ultimo, tirarPedidos } = t;
  const abrir = async (qual) => {
    await t.ir(`/ficha/${CODIGO}?lida=1`);
    await t.ate((qual) => window.__ensaio.botao(qual), qual);
    tirarPedidos();
  };
  const NA_MESMA = 'Carimbar na mesma';

  // 1. Dois toques em «Carimbar»: o primeiro é recusado, e o segundo não responde ao aviso.
  const pares = [];
  for (const x of [0.2, 0.9])
    for (const espera of [0, 130, 240, 430])
      for (let vez = 0; vez < 6; vez += 1) {
        await abrir('Carimbar');
        const ponto = await ensaio('noBotao', 'Carimbar', x);
        await tocar(ponto);
        await p.waitForTimeout(encurtar(espera, vez));
        await tocar(ponto);
        await passaram(NA_MESMA, 0);
        await p.waitForTimeout(60);
        const { onde, ms } = await ultimo(NA_MESMA);
        if (ms > CEDO) continue;
        pares.push({ ms, onde, feito: tirarPedidos() });
        break;
      }

  /** Um toque no «Carimbar na mesma», já com tempo de o ler. */
  const lerETocar = async () => {
    await passaram(NA_MESMA, TARDE);
    tirarPedidos();
    await tocar(await ensaio('noBotao', NA_MESMA));
    await p.getByText('4 de 10', { exact: true }).waitFor();
    return tirarPedidos();
  };

  // 2. Lido o aviso, um toque carimba na mesma.
  await abrir('Carimbar');
  await tocar(await ensaio('noBotao', 'Carimbar'));
  const lido = await lerETocar();

  // 3. A ficha que se abre já a perguntar: um toque que vinha do ecrã de trás também não responde.
  jaHoje = true;
  let logo;
  for (let vez = 0; vez < 6 && logo === undefined; vez += 1) {
    await abrir(NA_MESMA);
    await tocar(await ensaio('noBotao', NA_MESMA));
    await p.waitForTimeout(60);
    const { ms } = await ultimo(NA_MESMA);
    if (ms <= CEDO) logo = tirarPedidos();
  }
  await abrir(NA_MESMA);
  const depois = await lerETocar();

  // 4. Sem nada a perguntar, o «Carimbar» responde logo, como dantes.
  jaHoje = false;
  let semPergunta;
  for (let vez = 0; vez < 6 && semPergunta === undefined; vez += 1) {
    await abrir('Carimbar');
    await tocar(await ensaio('noBotao', 'Carimbar'));
    await p.waitForTimeout(60);
    const { ms } = await ultimo('Carimbar');
    if (ms <= CEDO) semPergunta = tirarPedidos();
  }
  await t.acabar();
  return { ecra: ecra.join('×'), pares, lido, logo, depois, semPergunta, erros };
}

/**
 * A ficha aberta com um toque, numa linha do «Procurar» ou no «Abrir» do código escrito, e o vale do parceiro:
 * os botões deles aparecem por baixo do dedo que os abriu. O segundo toque dá-se mal se vê o botão, e um pouco
 * depois. A primeira ficha vem da API; as seguintes já estão guardadas, e aparecem logo.
 */
async function aoAbrir(browser, raiz, { ecra, parceiro }) {
  const t = await balcao(
    browser,
    raiz,
    ecra,
    parceiro
      ? API_DO_PARCEIRO
      : {
          'GET /clientes': () => [200, PROCURADOS],
          [`GET /ficha/${CODIGO}`]: () => [200, FICHA_CHEIA],
          'POST /prenda': () => [200, FICHA_CHEIA],
          'POST /usar-premio-a-meio': () => [200, FICHA_CHEIA],
        },
  );
  const { p, erros, ensaio, tocar, limpar, passaram, ultimo, tirarPedidos } = t;

  const casos = [];
  if (!parceiro) {
    await t.ir(`/ficha/${CODIGO}`);
    await t.ate(() => window.__ensaio.botao('Carimbar'));
    await t.sossegar();
    const altos = await p.evaluate(
      (actos) =>
        actos.filter((a) => window.__ensaio.botao(a)).map((a) => [a, window.__ensaio.noBotao(a)]),
      Object.keys(ACTOS),
    );
    let naLista = false;
    for (const [acto, ponto] of altos)
      casos.push({
        como: 'Procurar',
        acto,
        async chegar() {
          if (naLista) await tocar(await ensaio('noBotao', 'Fechar'));
          else {
            await t.ir('/clientes');
            await p.locator('input').fill('ensaio');
          }
          naLista = true;
          await t.ate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[role=link]'), ponto);
          return ponto;
        },
      });
  }
  casos.push({
    como: 'código escrito',
    acto: parceiro ? 'Validar' : 'Carimbar',
    async chegar() {
      await t.ir('/ler');
      await p.locator('input').fill(CODIGO);
      await t.ate(() => window.__ensaio.botao('Abrir'));
      await t.sossegar();
      return ensaio('noBotao', 'Abrir');
    },
  });

  const pares = [];
  const tarde = [];
  for (const { como, acto, chegar } of casos) {
    /** Um toque que abre, e outro no mesmo ponto `espera` ms depois de se ver o botão. */
    const abrirETocar = async (espera) => {
      const ponto = await chegar();
      tirarPedidos();
      await limpar();
      await p.evaluate(() => (window.__ensaio.vistos = {}));
      await tocar(ponto);
      await passaram(acto, espera);
      await tocar(ponto);
      await p.waitForTimeout(150);
      return { ...(await ultimo(acto)), feito: tirarPedidos() };
    };
    for (const espera of [0, 250]) {
      let par;
      for (let vez = 0; vez < 6 && !par; vez += 1) {
        const r = await abrirETocar(encurtar(espera, vez));
        if (r.ms <= CEDO && r.onde === `página › ${acto}`) par = { ...r, como, acto };
      }
      if (par) pares.push(par);
      else erros.push(`${como}, ${acto}: o segundo toque não caiu no botão`);
    }
    // Com tempo de ver o que se abriu, cada botão responde.
    const { feito } = await abrirETocar(TARDE);
    if (feito !== ACTOS[acto]) tarde.push(`${como}, ${acto}: saiu ${feito || 'nada'}`);
  }
  await t.acabar();
  return { ecra: ecra.join('×'), pares, tarde, erros };
}

/**
 * Feita uma entrega, a ficha encolhe e a seguinte sobe para o sítio dela: da prenda de anos para o prémio a
 * meio, e de um prémio a meio para o do outro cartão. Também quando a API a recusa, por outra pessoa já a ter
 * feito, e a ficha se lê de novo. O segundo toque dá-se já com a ficha mudada, e não pode entregar as duas. O
 * cartão foi lido pela câmara: aí a ficha responde logo, mas só até à primeira entrega.
 */
async function aoEntregar(browser, raiz, ecra) {
  const PREMIO = 'Entregar o prémio';
  let prenda;
  let premios;
  let recusada;
  const actual = () => [
    200,
    ficha({
      prenda: prenda ? 'Prenda Ensaio' : null,
      prendaEntregue: prenda ? null : { quando: agora, pessoa: 'Rita Ensaio' },
      premiosAMeio: premios.map(premioAMeio),
    }),
  ];
  const t = await balcao(browser, raiz, ecra, {
    [`GET /ficha/${CODIGO}`]: actual,
    'POST /prenda': () => {
      prenda = false;
      return recusada ? [409, { erro: 'prenda_entregue' }] : actual();
    },
    'POST /usar-premio-a-meio': () => (premios.shift(), actual()),
  });
  const { p, erros, ensaio, tocar, limpar, ultimo, tirarPedidos } = t;
  /** Entrega a primeira, espera que a ficha mude, e `espera` ms depois toca outra vez no mesmo ponto. */
  const entregar = async (caso, espera) => {
    [prenda, premios, recusada] = [caso.prenda, [...caso.premios], caso.recusada];
    await t.ir(`/ficha/${CODIGO}?lida=1`);
    await t.ate((abre) => window.__ensaio.botao(abre), caso.primeira);
    await t.sossegar();
    tirarPedidos();
    const ponto = await ensaio('noBotao', caso.primeira, 0.5, 0.95);
    await limpar();
    await tocar(ponto);
    await t.ate((texto) => document.body.innerText.includes(texto), caso.muda);
    await p.waitForTimeout(espera);
    await tocar(ponto);
    await p.waitForTimeout(150);
    return { ...(await ultimo(PREMIO)), feito: tirarPedidos() };
  };
  const PRENDA = {
    como: 'Entregar a prenda',
    primeira: 'Entregar a prenda',
    muda: 'Prenda de anos entregue',
    prenda: true,
    premios: [1],
    pedido: '/prenda',
  };
  const CASOS = [
    PRENDA,
    { ...PRENDA, como: 'Entregar a prenda, já entregue por outra pessoa', recusada: true },
    {
      como: PREMIO,
      primeira: PREMIO,
      muda: 'produto Ensaio 2',
      prenda: false,
      premios: [1, 2],
      pedido: '/usar-premio-a-meio',
    },
  ];
  const pares = [];
  const tarde = [];
  for (const caso of CASOS) {
    for (const espera of [0, 200]) {
      let par;
      for (let vez = 0; vez < 6 && !par; vez += 1) {
        const r = await entregar(caso, encurtar(espera, vez));
        if (r.entre <= CEDO && r.onde === `página › ${PREMIO}`)
          par = { ...r, como: caso.como, feito: r.feito === caso.pedido ? '' : r.feito };
      }
      if (par) pares.push(par);
      else erros.push(`${caso.como}: o segundo toque não caiu no «${PREMIO}»`);
    }
    const { feito } = await entregar(caso, TARDE);
    if (feito !== `${caso.pedido} e /usar-premio-a-meio`)
      tarde.push(`${caso.como}: saiu ${feito || 'nada'}`);
  }
  await t.acabar();
  return { ecra: ecra.join('×'), pares, tarde, erros };
}

/**
 * «Concluir», na folha do saldo: ela não pergunta nada, mas por trás está o «Carimbar na mesma». O segundo
 * toque não lhe chega, e passados os 600 ms a página volta a responder.
 */
async function aoConcluir(browser, raiz, ecra) {
  const t = await balcao(browser, raiz, ecra, API_DO_SALDO);
  const { p, erros, ensaio, tocar, limpar, ultimo, tirarPedidos } = t;
  let naFicha = false;
  /** Dois toques no «Concluir», o segundo `espera` ms depois do primeiro; sem ela, só saída a folha. */
  const concluir = async (x, espera) => {
    if (!naFicha) await t.ir(`/ficha/${CODIGO}?lida=1`);
    await usarUmEuro(t);
    tirarPedidos();
    const ponto = await ensaio('noBotao', 'Concluir', x);
    await limpar();
    await tocar(ponto);
    if (espera === undefined)
      await p.waitForSelector(FOLHA_DO_SALDO, { state: 'detached', timeout: 3000 }).catch(() => {});
    else await p.waitForTimeout(espera);
    await tocar(ponto);
    await p.waitForTimeout(150);
    const feito = tirarPedidos();
    naFicha = !feito;
    return { ...(await ultimo('Concluir')), feito };
  };
  const pares = [];
  for (const x of [0.2, 0.8])
    for (const espera of [200, 330, 430]) {
      let par;
      for (let vez = 0; vez < 6 && !par; vez += 1) {
        const r = await concluir(x, encurtar(espera, vez));
        if (r.entre <= CEDO) par = r;
      }
      if (par) pares.push(par);
      else erros.push(`«Concluir», ${espera} ms: os toques não saíram seguidos`);
    }
  const { feito } = await concluir(0.5);
  await t.acabar();
  return { ecra: ecra.join('×'), pares, depois: feito, erros };
}

/** A folha do saldo não pergunta nada: continua a fechar logo. */
async function outraFolha(browser, raiz, ecra) {
  const t = await balcao(browser, raiz, ecra, {
    [`GET /ficha/${CODIGO}`]: () => [200, ficha({ saldo: { valor: 300, usadoHoje: null } })],
  });
  const { p } = t;
  await t.ir(`/ficha/${CODIGO}?lida=1`);
  await p.getByRole('button', { name: 'Usar saldo', exact: true }).tap();
  await p.waitForSelector(FOLHA_DO_SALDO, { state: 'attached' });
  await t.tocar({ x: ecra[0] / 2, y: 30 });
  const fechou = await p.evaluate((q) => {
    const f = document.querySelector(q);
    return !f || getComputedStyle(f.parentElement).pointerEvents === 'none';
  }, FOLHA_DO_SALDO);
  await t.acabar();
  return { fechou, erros: t.erros };
}

await correr('balcao', async (browser, raiz, certo) => {
  const meio = ECRAS[1];
  // A folha é a mesma em todas: os toques sós provam-se num ecrã, e só onde ela pára por baixo do dedo.
  const trabalhos = PERGUNTAS.flatMap((q) =>
    (q.ecras ?? [meio]).map((ecra, i) => ({ q, ecra, umToque: !!q.porBaixo && i === 0 })),
  );
  const feitos = await porVagas(5, [
    ...trabalhos.map((trabalho) => () => perguntar(browser, raiz, trabalho)),
    ...ECRAS.map((ecra) => () => naMesma(browser, raiz, ecra)),
    ...DEMORAS.map((atraso) => () => segundaPergunta(browser, raiz, meio, atraso)),
    ...ECRAS.map((ecra) => () => aoAbrir(browser, raiz, { ecra })),
    // Só no ecrã mais baixo é que um «Validar» fica no sítio do «Abrir».
    () => aoAbrir(browser, raiz, { ecra: ECRAS[0], parceiro: true }),
    // No mais alto a prenda sai numa linha só, e o prémio sobe até ao botão dela.
    () => aoEntregar(browser, raiz, ECRAS[2]),
    () => aoConcluir(browser, raiz, meio),
    () => outraFolha(browser, raiz, meio),
  ]);
  const erros = feitos.flatMap((f) => f.erros);
  const outra = feitos.pop();
  const concluido = feitos.pop();
  const entregue = feitos.pop();
  const vale = feitos.pop();
  const abertas = feitos.splice(-ECRAS.length);
  const segundas = feitos.splice(-DEMORAS.length);
  const naMesmaEm = feitos.splice(-ECRAS.length);

  const conta = (l) =>
    Object.entries(Object.groupBy(l, (x) => x.onde))
      .sort((a, b) => b[1].length - a[1].length)
      .map(([onde, x]) => `${x.length} em ${onde}`)
      .join(', ');
  const tempos = (l, qual) => {
    const ms = l.map((x) => Math.round(x[qual])).sort((a, b) => a - b);
    return `${l.length} pares, ${ms[0]} a ${ms.at(-1)} ms`;
  };
  const linhas = (l) => l.flat().join('\n      ');

  for (const q of PERGUNTAS) {
    const ensaios = feitos.filter((_, i) => trabalhos[i].q === q);
    const pares = ensaios.flatMap((e) => e.pares);
    const mal = (f, que) =>
      ensaios.map((e) => {
        const l = e.pares.filter(f);
        const [menor] = l.map((x) => Math.round(x.entre)).sort((a, b) => a - b);
        return l.length
          ? [`${e.ecra}: ${que} em ${l.length} de ${e.pares.length}, a partir de ${menor} ms`]
          : [];
      });
    const respondeu = linhas([
      ...mal((x) => x.feito, 'respondeu'),
      ...mal((x) => x.fechou, 'fechou-se'),
    ]);
    certo(
      !respondeu,
      `${q.nome}: dois toques só abrem a pergunta (${tempos(pares, 'entre')}; o segundo caiu ${conta(pares)})`,
      respondeu,
    );
    // Sem isto a prova não provava nada: nalguns pares o segundo toque tem de cair mesmo numa resposta.
    if (q.porBaixo) {
      const nas = pares.filter((x) => [q.faz, 'Cancelar'].includes(x.onde)).length;
      certo(nas >= 4 * ensaios.length, '   o segundo toque caiu nas respostas', `só ${nas} pares`);
    }
    const nao = (quando) =>
      ensaios.map((e) =>
        Object.entries(e[quando])
          .filter(([, bem]) => !bem)
          .map(([r]) => `${e.ecra}: ${quando}, ${r} não cumpre`),
      );
    const um = linhas([
      ...nao('cedo'),
      ...nao('tarde'),
      ...ensaios.map((e) => (e.escape || !e.umToque ? [] : [`${e.ecra}: o Escape não a fechou`])),
    ]);
    if (ensaios.some((e) => e.umToque))
      certo(
        !um,
        '   antes dos 600 ms nenhuma resposta conta, nem o véu; depois contam, e o Escape fecha sempre',
        um,
      );
    const atras = linhas(
      ensaios.map((e) =>
        e.respostas
          .filter((x) => x.mal)
          .map(
            (x) =>
              `${e.ecra}: dois toques em ${x.r} (${Math.round(x.entre)} ms, o segundo em ${x.onde}): saiu ${x.feito || 'nada'}`,
          ),
      ),
    );
    certo(!atras, '   dois toques numa resposta não carregam no que está por trás', atras);
  }

  const segunda = linhas(segundas.map((s) => (s.mal ? [s.mal] : [])));
  certo(
    !segunda,
    `a segunda pergunta, «Devolver», não responde ao toque que confirmou a primeira, e lida devolve (API a ${DEMORAS.join(', ')} ms)`,
    segunda,
  );

  const pares = naMesmaEm.flatMap((e) => e.pares);
  const outroCarimbo = linhas(
    naMesmaEm.map((e) => {
      const l = e.pares.filter((x) => x.feito !== '/carimbar');
      return l.length ? [`${e.ecra}: deu outro carimbo em ${l.length} de ${e.pares.length}`] : [];
    }),
  );
  certo(
    !outroCarimbo && pares.length === 8 * ECRAS.length,
    `«Carimbar» recusado: dois toques não respondem ao «Carimbar na mesma» (${pares.length} pares; o segundo caiu ${conta(pares)})`,
    outroCarimbo || 'faltam pares seguidos',
  );
  const em = (qual, bom) =>
    linhas(naMesmaEm.map((e) => (e[qual] === bom ? [] : [`${e.ecra}: saiu ${e[qual] || 'nada'}`])));
  certo(
    !em('lido', '/carimbar na mesma'),
    '   e lido o aviso, um toque carimba',
    em('lido', '/carimbar na mesma'),
  );
  certo(
    !em('logo', ''),
    '   a ficha que se abre já a perguntar não responde nos primeiros 600 ms',
    em('logo', ''),
  );
  certo(
    !em('depois', '/carimbar na mesma'),
    '   e depois responde',
    em('depois', '/carimbar na mesma'),
  );
  certo(
    !em('semPergunta', '/carimbar'),
    'sem nada a perguntar, o «Carimbar» responde logo, como dantes',
    em('semPergunta', '/carimbar'),
  );

  for (const [nome, ensaios] of [
    ['a ficha aberta do «Procurar» ou com o código escrito: o segundo toque não faz nada', abertas],
    ['o vale aberto com o código escrito: o segundo toque não valida nada', [vale]],
    ['feita uma entrega, o segundo toque não faz a que sobe para o sítio dela', [entregue]],
  ]) {
    const pares = ensaios.flatMap((e) => e.pares);
    const fez = linhas(
      ensaios.map((e) =>
        e.pares
          .filter((x) => x.feito)
          .map((x) => `${e.ecra}, ${x.como}: saiu ${x.feito}, a ${Math.round(x.entre)} ms`),
      ),
    );
    certo(!fez, `${nome} (${tempos(pares, 'entre')}; caiu ${conta(pares)})`, fez);
    const calados = linhas(ensaios.map((e) => e.tarde.map((x) => `${e.ecra}, ${x}`)));
    certo(!calados, '   e passados os 600 ms cada botão responde', calados);
  }

  const porTras = linhas([
    concluido.pares
      .filter((x) => x.feito)
      .map((x) => `${concluido.ecra}: saiu ${x.feito}, a ${Math.round(x.entre)} ms`),
  ]);
  certo(
    !porTras,
    `«Concluir», na folha do saldo: dois toques não carregam no que está por trás (${tempos(concluido.pares, 'entre')}; o segundo caiu ${conta(concluido.pares)})`,
    porTras,
  );
  certo(
    concluido.depois === '/carimbar na mesma',
    '   e passados os 600 ms a página volta a responder',
    `saiu ${concluido.depois || 'nada'}`,
  );
  certo(
    outra.fechou,
    'uma folha que não pergunta (a do saldo) fecha logo, como dantes',
    'não fechou',
  );
  certo(
    !erros.length,
    'sem erros na página nem pares por dar',
    [...new Set(erros)].join('\n      '),
  );
});
