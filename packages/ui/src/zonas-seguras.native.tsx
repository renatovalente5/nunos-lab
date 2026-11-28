import type { ReactNode } from 'react';

/**
 * No iPhone e no Android, as zonas seguras são as do SafeAreaProvider, que vêm do sistema: nada a
 * corrigir. Na web, ver zonas-seguras.tsx (o aviso da App Store no Safari).
 */
export function ZonasSegurasDaWeb({ children }: { children: ReactNode }) {
  return children;
}
