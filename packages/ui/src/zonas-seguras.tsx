import { useEffect, useState, type ReactNode } from 'react';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';

/**
 * As zonas seguras na web, lidas só do CSS (`env(safe-area-inset-*)`), por cima das do SafeAreaProvider.
 *
 * O SafeAreaProvider, na web, tira à zona de baixo a diferença entre a altura da janela
 * (`window.innerHeight`) e o fundo da app. O Safari do iPhone, ao fechar o aviso da App Store (o
 * `apple-itunes-app` do index.html), dá a página já crescida e a altura da janela ainda com o aviso: a
 * zona de baixo ganhava a altura dele (~76 px), e a barra de baixo e os fundos das páginas subiam e
 * ficavam lá (o Renato, 28 nov 2026). A app ocupa a janela inteira, por isso a zona segura é a do CSS,
 * tal e qual, sem contas com a janela.
 */
const ZERO: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Um elemento escondido com as quatro zonas no padding. A transição avisa quando o env() muda. */
function sonda(): HTMLElement {
  const el = document.createElement('div');
  const s = el.style;
  s.position = 'fixed';
  s.left = '0';
  s.top = '0';
  s.width = '0';
  s.height = '0';
  s.overflow = 'hidden';
  s.visibility = 'hidden';
  s.pointerEvents = 'none';
  s.zIndex = '-1';
  s.transition = 'padding 0.05s';
  s.paddingTop = 'env(safe-area-inset-top)';
  s.paddingRight = 'env(safe-area-inset-right)';
  s.paddingBottom = 'env(safe-area-inset-bottom)';
  s.paddingLeft = 'env(safe-area-inset-left)';
  return el;
}

function ler(el: HTMLElement): EdgeInsets {
  const s = getComputedStyle(el);
  const px = (v: string) => Math.max(0, parseFloat(v) || 0);
  return {
    top: px(s.paddingTop),
    right: px(s.paddingRight),
    bottom: px(s.paddingBottom),
    left: px(s.paddingLeft),
  };
}

const iguais = (a: EdgeInsets, b: EdgeInsets) =>
  a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;

function lerUmaVez(): EdgeInsets {
  if (typeof document === 'undefined') return ZERO;
  const el = sonda();
  document.body.appendChild(el);
  const zonas = ler(el);
  el.remove();
  return zonas;
}

/** Vai dentro do SafeAreaProvider, à volta da app: o useSafeAreaInsets() passa a dar estas. */
export function ZonasSegurasDaWeb({ children }: { children: ReactNode }) {
  const [zonas, setZonas] = useState<EdgeInsets>(lerUmaVez);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const el = sonda();
    document.body.appendChild(el);
    let vez = 0;
    const medir = () =>
      setZonas((antes) => {
        const agora = ler(el);
        return iguais(antes, agora) ? antes : agora;
      });
    // E outra vez um pouco depois: o Safari muda a janela aos poucos (a barra dele, o aviso, o teclado).
    const mudou = () => {
      medir();
      window.clearTimeout(vez);
      vez = window.setTimeout(medir, 400);
    };
    el.addEventListener('transitionend', medir);
    window.addEventListener('resize', mudou);
    window.addEventListener('orientationchange', mudou);
    window.visualViewport?.addEventListener('resize', mudou);
    medir();
    return () => {
      window.clearTimeout(vez);
      el.removeEventListener('transitionend', medir);
      window.removeEventListener('resize', mudou);
      window.removeEventListener('orientationchange', mudou);
      window.visualViewport?.removeEventListener('resize', mudou);
      el.remove();
    };
  }, []);
  return <SafeAreaInsetsContext.Provider value={zonas}>{children}</SafeAreaInsetsContext.Provider>;
}
