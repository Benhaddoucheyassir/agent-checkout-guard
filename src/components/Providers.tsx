'use client';

import type { ReactNode } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { fintechLightTheme } from '@/themes/fintech-light';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Theme theme={fintechLightTheme} mode="light">
      {children}
    </Theme>
  );
}
