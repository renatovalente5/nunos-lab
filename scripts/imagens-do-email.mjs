/**
 * O logótipo do email do código (o Renato, 28 nov 2026: «tens de meter o logo do Nuno's Lab» e, depois do
 * rectângulo preto, «ficava melhor o logo em preto»): a palavra oficial (marca/originais, a nominativa
 * branca) pintada a preto da marca, sobre o creme do email. Escreve apps/api/src/balcao/imagens-do-email.ts.
 *
 * A imagem vai DENTRO do email (anexo «inline», cid:), e não por uma morada: chega com o email, sem pedir
 * nada a nenhum servidor (nem dizer quando se abriu), e o Outlook não a esconde.
 *
 * O creme vai pintado na imagem, com cantos redondos e transparentes por fora: no email claro é igual ao
 * fundo e não se vê. O Gmail do iPhone, no modo escuro, troca as cores do email mas não as das imagens: uma
 * palavra preta sem fundo ficava preta sobre preto. Assim fica um cartão creme com a palavra.
 * O PNG é a cores verdadeiras (sem paleta), para o creme ser exactamente o do email.
 *
 * Corre-se à mão quando a marca mudar:
 *   node scripts/imagens-do-email.mjs
 * Usa o sharp que o Expo já traz para o node_modules (como o imagens-do-passe.mjs).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PALAVRA = join(RAIZ, 'marca/originais/Nunos-lab_LG_NunosLab_V.Nominativa_White-2048x555.png');
const SAIDA = join(RAIZ, 'apps/api/src/balcao/imagens-do-email.ts');

/** O tamanho no email (px) e a densidade da imagem (3×: nítida nos iPhones). */
const LARGURA = 240;
const ALTURA = 84;
const RAIO = 14;
const DENSIDADE = 3;
/** A palavra a 78 % da largura da imagem. */
const FRACCAO = 0.78;
/** O creme do fundo do email e o preto da marca (os mesmos do email.ts). */
const CREME = '#F4F1EC';
const PRETO = 0x0a;

const W = LARGURA * DENSIDADE;
const H = ALTURA * DENSIDADE;
const fundo = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" rx="${
    RAIO * DENSIDADE
  }" fill="${CREME}"/></svg>`,
);
// A palavra sem as margens transparentes do ficheiro original, à largura certa, e a preto: o desenho é o
// mesmo (o alfa do original), só a cor muda.
const recortada = await sharp(PALAVRA).trim({ threshold: 1 }).toBuffer();
const branca = await sharp(recortada)
  .resize({ width: Math.round(W * FRACCAO) })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const px = branca.data;
for (let i = 0; i < px.length; i += 4) {
  px[i] = PRETO;
  px[i + 1] = PRETO;
  px[i + 2] = PRETO;
}
const preta = await sharp(px, {
  raw: { width: branca.info.width, height: branca.info.height, channels: 4 },
})
  .png()
  .toBuffer();
const png = await sharp(fundo)
  .composite([
    {
      input: preta,
      left: Math.round((W - branca.info.width) / 2),
      top: Math.round((H - branca.info.height) / 2),
    },
  ])
  .png({ palette: false, compressionLevel: 9 })
  .toBuffer();

writeFileSync(
  SAIDA,
  `/**
 * O logótipo do email do código, feito por scripts/imagens-do-email.mjs a partir da marca oficial: a palavra
 * a preto sobre o creme do email, ${LARGURA} × ${ALTURA} px no email (a imagem tem ${DENSIDADE}×). O creme é o do
 * fundo (não se vê no email claro; no escuro do Gmail fica um cartão). Não se edita à mão: corre-se o script.
 */
export const LARGURA_DO_CABECALHO = ${LARGURA};
export const ALTURA_DO_CABECALHO = ${ALTURA};
export const CABECALHO_DO_EMAIL =
  '${png.toString('base64')}';
`,
);
console.log(`${SAIDA}: ${W} × ${H} px, ${Math.round(png.length / 1024)} KB`);
