import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CONTINUO, cor, LARGURA_MAXIMA, MARGEM, raio } from './tema';
import { Icone } from './icone';
import { T } from './texto';
import { useTextosDaUi } from './textos';

/** Na web não há módulo nativo de animações: aí o Animated corre em JavaScript. */
const NATIVO = Platform.OS !== 'web';
/** A curva das folhas do iOS: arranca depressa e assenta devagar. */
const CURVA = Easing.bezier(0.32, 0.72, 0, 1);
const MS_A_ABRIR = 450;
const MS_A_FECHAR = 300;
/** Uma pergunta só ouve toques passado isto: tem de ser mais do que a folha leva a subir. */
const MS_SEM_OUVIR = 600;

/**
 * Para o que PERGUNTA antes de um acto com custo (apagar a conta, anular um carimbo): diz se já
 * ouve toques.
 *
 * A folha sobe do fundo, e o botão que confirma pára por baixo do dedo que a abriu: dois toques
 * seguidos em «Apagar a conta» apagavam-na sem ninguém ler a pergunta (30 dez 2026). Dá-se à
 * `Folha` em `ouve`, para o fechar e o véu, e confere-se nos botões que respondem. Serve também aos
 * botões que a página acabou de pôr onde se tocou (no balcão, o «Carimbar na mesma» e os da ficha
 * aberta com um toque): com um número, recomeça a contar de cada vez que ele muda. À vista nada muda,
 * e o Escape e o «voltar» do Android fecham sempre.
 */
export function useOuveToques(aberta: boolean | number): () => boolean {
  // Fechada não ouve nada: a folha desce com os botões do último desenho, que ainda a dão por aberta.
  const abriuEm = useRef(Infinity);
  useLayoutEffect(() => {
    abriuEm.current = aberta ? performance.now() : Infinity;
  }, [aberta]);
  return () => performance.now() - abriuEm.current >= MS_SEM_OUVIR;
}

/**
 * Uma folha que sobe de baixo, como no iOS: um título (e, se houver, uma linha por baixo dele),
 * o fechar, e o que lá vai dentro.
 *
 * A sombra acende-se no sítio enquanto a folha sobe, as duas no mesmo passo, e apagam-se
 * juntas ao fechar. (Com o «slide» do próprio Modal, a sombra subia agarrada à folha, como
 * um rectângulo escuro a varrer o ecrã.) Ao fechar, a folha fica montada até descer, com o
 * último título e conteúdo que teve aberta: quem a usa pode limpar os dados logo ao fechar.
 */
export function Folha({
  aberta,
  fechar,
  titulo,
  subtitulo,
  ouve,
  tapaAoFechar = !!ouve,
  children,
}: {
  aberta: boolean;
  fechar: () => void;
  titulo: string;
  subtitulo?: string;
  /** Só na que pergunta: enquanto der `false`, o fechar e o véu não respondem (`useOuveToques`). */
  ouve?: () => boolean;
  /**
   * Fechada, fica à frente da página mais um instante, já sem se ver, para o segundo toque num botão
   * dela não carregar no que está por trás. A que pergunta fá-lo sempre.
   */
  tapaAoFechar?: boolean;
  children: ReactNode;
}) {
  const t = useTextosDaUi();
  const margens = useSafeAreaInsets();
  // A folha cobre a janela toda: por baixo conta só a margem da janela. A do ecrã que a abre, num
  // separador do iPhone, inclui a barra de separadores, e sobrava uma faixa vazia de ~50 pt (7 nov).
  const fundo = initialWindowMetrics?.insets.bottom ?? margens.bottom;
  const { height: alturaDoEcra } = useWindowDimensions();
  // 0: em baixo e sem sombra; 1: aberta e com a sombra toda.
  const [progresso] = useState(() => new Animated.Value(0));
  // A altura da folha, medida quando aparece: sobe daí. Antes de a medir, fica fora do ecrã.
  const [altura, setAltura] = useState(0);
  const [antes, setAntes] = useState(aberta);
  const [aFechar, setAFechar] = useState(false);
  const [ultima, setUltima] = useState({ titulo, subtitulo, children });
  if (aberta !== antes) {
    setAntes(aberta);
    setAFechar(!aberta);
  }
  if (
    aberta &&
    (ultima.titulo !== titulo || ultima.subtitulo !== subtitulo || ultima.children !== children)
  ) {
    setUltima({ titulo, subtitulo, children });
  }
  const mostrada = aberta ? { titulo, subtitulo, children } : ultima;
  const fecharAoToque = () => {
    if (!ouve || ouve()) fechar();
  };

  useEffect(() => {
    if (aberta) {
      if (!altura) return;
      const subir = Animated.timing(progresso, {
        toValue: 1,
        duration: MS_A_ABRIR,
        easing: CURVA,
        useNativeDriver: NATIVO,
      });
      subir.start();
      return () => subir.stop();
    }
    if (!aFechar) return;
    Keyboard.dismiss();
    const descida = Animated.timing(progresso, {
      toValue: 0,
      duration: MS_A_FECHAR,
      easing: CURVA,
      useNativeDriver: NATIVO,
    });
    // A que tapa só sai da página passados os mesmos 600 ms: o segundo toque num «Cancelar»
    // carregava no que estava por trás (no balcão, dava um carimbo; 31 dez 2026).
    const descer = tapaAoFechar
      ? Animated.sequence([descida, Animated.delay(MS_SEM_OUVIR - MS_A_FECHAR)])
      : descida;
    descer.start(({ finished }) => {
      if (finished) setAFechar(false);
    });
    return () => descer.stop();
  }, [aberta, aFechar, altura, progresso, tapaAoFechar]);

  const deslocamento = useMemo(
    () =>
      progresso.interpolate({
        inputRange: [0, 1],
        outputRange: [altura || alturaDoEcra, 0],
      }),
    [progresso, altura, alturaDoEcra],
  );

  return (
    <Modal visible={aberta || aFechar} transparent animationType="none" onRequestClose={fechar}>
      {/* Com o teclado aberto (o campo do código), a folha sobe com ele. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'flex-end',
            alignItems: 'center',
            // A descer já não responde: um segundo toque não faz nada de novo.
            pointerEvents: aberta ? 'auto' : 'none',
          }}
        >
          {/* O fundo escuro fecha ao toque. É irmão da folha, não pai: no iPhone um ScrollView
              não rola enquanto um antepassado for o «responder» de JavaScript, e um Pressable à
              volta do conteúdo travava as rodas do aniversário. */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(0,0,0,0.6)', opacity: progresso },
            ]}
          >
            <Pressable
              onPress={fecharAoToque}
              aria-label={t.fechar}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <Animated.View
            role="dialog"
            aria-modal
            aria-label={mostrada.titulo}
            onLayout={(e) => setAltura(Math.ceil(e.nativeEvent.layout.height))}
            style={{
              width: '100%',
              maxWidth: LARGURA_MAXIMA,
              backgroundColor: cor.superficie,
              borderTopLeftRadius: raio.cartao,
              borderTopRightRadius: raio.cartao,
              paddingBottom: fundo + 16,
              ...CONTINUO,
              transform: [{ translateY: deslocamento }],
            }}
          >
            <View
              style={{
                alignSelf: 'center',
                width: 36,
                height: 5,
                borderRadius: 3,
                backgroundColor: cor.linha,
                marginTop: 8,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
                paddingHorizontal: MARGEM,
                paddingTop: 14,
                paddingBottom: 8,
              }}
            >
              {/* O título ao meio da altura do fechar (40): a linha dele tem 28. */}
              <View style={{ flex: 1, paddingTop: 6 }}>
                <T v="seccao">{mostrada.titulo}</T>
                {!!mostrada.subtitulo && (
                  <T v="legenda" style={{ color: cor.texto2, marginTop: 3 }}>
                    {mostrada.subtitulo}
                  </T>
                )}
              </View>
              <Pressable
                onPress={fecharAoToque}
                role="button"
                aria-label={t.fechar}
                style={({ pressed }) => ({
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: pressed ? cor.linha : cor.superficieAlta,
                  alignItems: 'center',
                  justifyContent: 'center',
                })}
              >
                <Icone nome="fechar" tamanho={18} espessura={2.2} />
              </Pressable>
            </View>
            {mostrada.children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * O cartão das linhas de uma folha, como o da escolha do mapa: destaca-se da folha, que é da cor
 * dos outros cartões. Leva o papel de quem o usa (`radiogroup` nas escolhas).
 */
export function CartaoDaFolha({
  children,
  role,
  'aria-label': rotulo,
}: {
  children: ReactNode;
  role?: 'radiogroup' | 'list';
  'aria-label'?: string;
}) {
  return (
    <View
      role={role}
      aria-label={rotulo}
      style={{
        marginHorizontal: MARGEM,
        marginTop: 10,
        backgroundColor: cor.superficieAlta,
        borderRadius: raio.grupo,
        overflow: 'hidden',
        ...CONTINUO,
      }}
    >
      {children}
    </View>
  );
}

/** Uma opção da folha (num cartão): o nome e, se for a escolhida, o certo. */
export function OpcaoDaFolha({
  nome,
  escolhida,
  onPress,
  separador = false,
}: {
  nome: string;
  escolhida: boolean;
  onPress: () => void;
  separador?: boolean;
}) {
  return (
    <View>
      {separador && <View style={{ height: 1, backgroundColor: cor.linha, marginLeft: 16 }} />}
      <Pressable
        onPress={onPress}
        role="radio"
        aria-checked={escolhida}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 56,
          paddingHorizontal: 16,
          backgroundColor: pressed ? cor.linha : 'transparent',
        })}
      >
        <T
          v="forte"
          style={{ flex: 1, fontFamily: escolhida ? 'Manrope_800ExtraBold' : undefined }}
        >
          {nome}
        </T>
        {escolhida && <Icone nome="certo" tamanho={22} espessura={2.4} />}
      </Pressable>
    </View>
  );
}
