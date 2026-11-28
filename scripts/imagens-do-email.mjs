/**
 * O logótipo do email do código (o Renato, 28 nov 2026): a palavra oficial (marca/originais, a nominativa),
 * com letras quase brancas num rectângulo PRETO puro de cantos redondos. O email mostra-a com
 * `mix-blend-mode: difference`: o preto puro desaparece (a diferença com o fundo é o próprio fundo), e as
 * letras ficam o contrário do fundo:
 * - pretas no creme do email claro: as letras são #FEFBF6, e o creme (#F4F1EC) menos elas dá #0A0A0A, o preto da
 *   marca;
 * - quase brancas quando o Gmail do iPhone, no modo escuro, escurece o fundo (o Renato: «o logo devia ser com as
 *   letras brancas e não com esse fundo branco sujo»).
 * Onde não há `mix-blend-mode` (o Outlook do Windows, o Gmail com contas que não são da Google), fica o
 * logótipo branco num cartão preto: nunca invisível.
 *
 * Escreve:
 * - a imagem em apps/cliente/public/email/nunos-lab.png. Vai com o site, e o email chama-a pela morada;
 * - o tamanho e a versão em apps/api/src/balcao/imagens-do-email.ts. A versão (`?v=`) muda com a imagem, e o
 *   Gmail, que guarda as imagens pela morada, não mostra a antiga.
 *
 * Primeiro ia DENTRO do email (anexo inline, cid:). O Email Sending da Cloudflare (em beta) mandou a parte da
 * imagem vazia na produção (28 nov 2026).
 *
 * Corre-se à mão quando a marca mudar, e publica-se o site ANTES da API:
 *   node scripts/imagens-do-email.mjs
 * Usa o sharp que o Expo já traz para o node_modules (como o imagens-do-passe.mjs).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PALAVRA = join(RAIZ, 'marca/originais/Nunos-lab_LG_NunosLab_V.Nominativa_White-2048x555.png');
const IMAGEM = join(RAIZ, 'apps/cliente/public/email/nunos-lab.png');
const SAIDA = join(RAIZ, 'apps/api/src/balcao/imagens-do-email.ts');

/** O tamanho no email (px) e a densidade da imagem (3×: nítida nos iPhones). */
const LARGURA = 240;
const ALTURA = 84;
const RAIO = 14;
const DENSIDADE = 3;
/** A palavra a 78 % da largura da imagem. */
const FRACCAO = 0.78;
/**
 * O fundo: preto PURO, que a «diferença» apaga. As letras: o creme do email (#F4F1EC) mais o preto da marca
 * (#0A0A0A), para a diferença com o creme dar exactamente o preto da marca.
 */
const FUNDO = '#000000';
const LETRAS = [0xfe, 0xfb, 0xf6];

const W = LARGURA * DENSIDADE;
const H = ALTURA * DENSIDADE;
const fundo = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" rx="${
    RAIO * DENSIDADE
  }" fill="${FUNDO}"/></svg>`,
);
// A palavra sem as margens transparentes do ficheiro original, à largura certa, na cor das letras: o desenho é o
// mesmo (o alfa do original), só a cor muda.
const recortada = await sharp(PALAVRA).trim({ threshold: 1 }).toBuffer();
const branca = await sharp(recortada)
  .resize({ width: Math.round(W * FRACCAO) })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const px = branca.data;
for (let i = 0; i < px.length; i += 4) {
  px[i] = LETRAS[0];
  px[i + 1] = LETRAS[1];
  px[i + 2] = LETRAS[2];
}
const letras = await sharp(px, {
  raw: { width: branca.info.width, height: branca.info.height, channels: 4 },
})
  .png()
  .toBuffer();
const png = await sharp(fundo)
  .composite([
    {
      input: letras,
      left: Math.round((W - branca.info.width) / 2),
      top: Math.round((H - branca.info.height) / 2),
    },
  ])
  .png({ palette: false, compressionLevel: 9 })
  .toBuffer();

mkdirSync(dirname(IMAGEM), { recursive: true });
writeFileSync(IMAGEM, png);
const versao = createHash('sha256').update(png).digest('hex').slice(0, 10);
writeFileSync(
  SAIDA,
  `/**
 * O logótipo do email do código, feito por scripts/imagens-do-email.mjs a partir da marca oficial: a palavra
 * em letras quase brancas num rectângulo preto puro, ${LARGURA} × ${ALTURA} px no email (a imagem tem ${DENSIDADE}×),
 * que o email mostra com mix-blend-mode: difference. A imagem está no site
 * (apps/cliente/public/email/nunos-lab.png); a versão muda com ela. Não se edita à mão: corre-se o script.
 */
export const LARGURA_DO_CABECALHO = ${LARGURA};
export const ALTURA_DO_CABECALHO = ${ALTURA};
export const VERSAO_DO_CABECALHO = '${versao}';
`,
);
console.log(`${IMAGEM}: ${W} × ${H} px, ${Math.round(png.length / 1024)} KB, versão ${versao}`);
