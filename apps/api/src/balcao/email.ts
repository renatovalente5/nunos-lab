/**
 * O email com o código para entrar na for partners (28 nov 2026). Sai pelo Email Sending da Cloudflare:
 * o binding EMAIL e o remetente EMAIL_REMETENTE, que tem de ser de um domínio da conta (o nunoslab.com,
 * quando estiver na Cloudflare). Sem os dois, entrar por email fica desligado e a app não mostra o
 * botão. No «wrangler dev» fica sempre ligado, e o código vem na resposta (para a prova da API).
 */
import { MINUTOS_DO_CODIGO, SITIO_DA_APP, type Lingua } from '@nunos-lab/dominio';
import {
  ALTURA_DO_CABECALHO,
  LARGURA_DO_CABECALHO,
  VERSAO_DO_CABECALHO,
} from './imagens-do-email.ts';

/** O que daqui se usa do binding do Email Sending: o send() com o email já montado. */
type Envio = {
  send(m: {
    to: string;
    from: { email: string; name: string };
    subject: string;
    text: string;
    html: string;
  }): Promise<{ messageId: string }>;
};
type ComEmail = { EMAIL?: Envio; EMAIL_REMETENTE?: string; MODO?: string };
const comEmail = (env: object) => env as ComEmail;

/** O «wrangler dev» (MODO=desenvolvimento, que a publicação não leva). */
export const emEnsaio = (env: object): boolean => comEmail(env).MODO === 'desenvolvimento';

/** Há como mandar o código: o binding e o remetente (ou o «wrangler dev», que não manda nada a ninguém). */
export function emailLigado(env: object): boolean {
  const e = comEmail(env);
  return (!!e.EMAIL && !!e.EMAIL_REMETENTE) || emEnsaio(env);
}

export const NOME_DO_REMETENTE = "Nuno's Lab for partners";

// As frases levam espaços que não partem ( ) entre as últimas palavras e em «Nuno's Lab»: num ecrã
// estreito (320 px), «entrar» e «partners.» ficavam sozinhos na linha de baixo.
const FRASES = {
  pt: {
    assunto: (codigo: string) => `${codigo} é o teu código do Nuno's Lab`,
    previa: `Escreve-o na app Nuno's Lab for partners. Vale ${MINUTOS_DO_CODIGO} minutos.`,
    titulo: 'O teu código para entrar',
    instrucao: "Escreve-o na app Nuno's Lab for partners.",
    validade: `Vale ${MINUTOS_DO_CODIGO} minutos e só serve uma vez.`,
    ignorar: 'Se não foste tu a pedir este código, podes ignorar este email.',
    lang: 'pt-PT',
  },
  en: {
    assunto: (codigo: string) => `${codigo} is your Nuno's Lab code`,
    previa: `Enter it in the Nuno's Lab for partners app. It’s valid for ${MINUTOS_DO_CODIGO} minutes.`,
    titulo: 'Your sign-in code',
    instrucao: "Enter it in the Nuno's Lab for partners app.",
    validade: `It’s valid for ${MINUTOS_DO_CODIGO} minutes and works only once.`,
    ignorar: 'If you didn’t ask for this code, you can ignore this email.',
    lang: 'en-GB',
  },
} as const;

/** A letra do sistema (um email não carrega letras de fora): a SF no iPhone e no Mac, a Roboto no Android. */
const LETRA = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** As cores da marca. Os cinzentos sobre o creme têm 6,1:1 e 5,1:1 de contraste (medidos). */
const PRETO = '#0A0A0A';
const CREME = '#F4F1EC';
const CINZENTO = '#5E5A53';
const CINZENTO_CLARO = '#6B665D';
const LINHA = '#E4DED3';
/** A largura do email (o logótipo, mais estreito, vai ao meio). */
const LARGURA_DO_EMAIL = 464;
/** Depois da frase da pré-visualização: espaços que não se vêem, para a lista não juntar o resto do email. */
const FIM_DA_PREVIA = '&#847;&zwnj;&nbsp;'.repeat(60);

/**
 * O logótipo, no site da app: o site publica-se antes da API. Ia DENTRO do email (anexo inline, cid:), mas o
 * Email Sending da Cloudflare (em beta) mandou a parte da imagem VAZIA na produção, com o conteúdo em bytes e
 * em base64 (visto no original no Gmail, 28 nov 2026). A versão muda com a imagem: o Gmail guarda as imagens
 * pela morada.
 *
 * A imagem tem letras quase brancas num rectângulo preto puro, e mostra-se com `mix-blend-mode: difference`:
 * o preto desaparece e as letras ficam o contrário do fundo. São pretas no creme e brancas quando o Gmail
 * do iPhone escurece o email no modo escuro: aí troca as cores do email, mas não as das imagens, e um
 * logótipo preto num cartão creme ficava um cartão claro no escuro (o Renato: «o logo devia ser com as
 * letras brancas e não com esse fundo branco sujo»). Sem `mix-blend-mode` (o Outlook do Windows, o Gmail com
 * contas que não são da Google), fica o logótipo branco no cartão preto: nunca some.
 */
export const LOGOTIPO_DO_EMAIL = `${SITIO_DA_APP}/email/nunos-lab.png?v=${VERSAO_DO_CABECALHO}`;
/** O texto do logótipo quando as imagens não se mostram: cinzento, que se lê com e sem a «diferença». */
const CINZENTO_DO_ALT = '#807B73';

/**
 * O email do código (o Renato, 28 nov 2026: com o logótipo). O código vai no assunto (o iPhone e o Gmail
 * mostram-no no aviso e oferecem-se para o preencher) e grande no corpo. Sem ligações. Tem uma só imagem,
 * o logótipo, do site da app: preto no email claro, branco no escuro do Gmail, sem fundo à volta. É feito com
 * tabelas e estilos em cada elemento, como o Gmail e o Outlook pedem. Nada vindo de quem pediu entra no
 * email. O texto simples diz o mesmo que o HTML.
 */
export function emailDoCodigo(
  codigo: string,
  lingua: Lingua,
): { assunto: string; texto: string; html: string } {
  if (!/^\d{6}$/.test(codigo)) throw new Error('Um código tem 6 algarismos');
  const f = FRASES[lingua] ?? FRASES.pt;
  const texto = `${f.titulo}\n${f.instrucao}\n\n${codigo}\n\n${f.validade}\n\n${f.ignorar}\n`;
  const L = LARGURA_DO_EMAIL;
  const LL = LARGURA_DO_CABECALHO;
  const html = `<!doctype html>
<html lang="${f.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${f.assunto(codigo)}</title>
</head>
<body style="margin:0;padding:0;background-color:${CREME};-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${f.previa}${FIM_DA_PREVIA}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${CREME};">
<tr><td align="center" style="padding:24px 20px 44px;">
<!--[if mso]><table role="presentation" width="${L}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${L}px;">
<tr><td align="center" style="padding:0 0 12px;"><img src="${LOGOTIPO_DO_EMAIL}" width="${LL}" height="${ALTURA_DO_CABECALHO}" alt="Nuno's Lab" style="display:block;margin:0 auto;width:${LL}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;mix-blend-mode:difference;font-family:${LETRA};font-size:22px;font-weight:700;color:${CINZENTO_DO_ALT};"></td></tr>
<tr><td align="center" style="padding:0 8px 8px;font-family:${LETRA};font-size:26px;line-height:32px;font-weight:700;color:${PRETO};">${f.titulo}</td></tr>
<tr><td align="center" style="padding:0 8px 28px;font-family:${LETRA};font-size:16px;line-height:24px;color:${CINZENTO};">${f.instrucao}</td></tr>
<tr><td style="padding:0 0 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFFFFF;border:1px solid ${LINHA};border-radius:16px;">
<tr><td align="center" style="padding:24px 12px 24px 22px;font-family:${LETRA};font-size:40px;line-height:48px;font-weight:700;letter-spacing:10px;color:${PRETO};">${codigo}</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:0 8px 32px;font-family:${LETRA};font-size:15px;line-height:22px;color:${CINZENTO};">${f.validade}</td></tr>
<tr><td align="center" style="border-top:1px solid ${LINHA};padding:20px 8px 0;font-family:${LETRA};font-size:13px;line-height:20px;color:${CINZENTO_CLARO};">${f.ignorar}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;
  return { assunto: f.assunto(codigo), texto, html };
}

/**
 * Manda o código (depois da resposta, no waitUntil). Uma falha só fica no registo, sem o email nem o
 * código (o registo da Cloudflare guarda-se): a pessoa pede outro, e o porquê vê-se lá.
 */
export async function mandarCodigo(
  env: object,
  para: string,
  codigo: string,
  lingua: Lingua,
): Promise<void> {
  const e = comEmail(env);
  // No «wrangler dev» sem o binding: o código já veio na resposta.
  if (!e.EMAIL || !e.EMAIL_REMETENTE) return;
  const m = emailDoCodigo(codigo, lingua);
  try {
    await e.EMAIL.send({
      to: para,
      from: { email: e.EMAIL_REMETENTE, name: NOME_DO_REMETENTE },
      subject: m.assunto,
      text: m.texto,
      html: m.html,
    });
  } catch (erro) {
    const codigoDoErro = (erro as { code?: unknown }).code;
    console.error(
      'o código por email não saiu',
      typeof codigoDoErro === 'string' ? codigoDoErro : (erro as Error)?.name,
    );
  }
}
