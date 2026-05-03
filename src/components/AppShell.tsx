import type { ReactNode } from 'react';
import { AppFooter } from './AppFooter';
import { AppHeader } from './AppHeader';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-frame">
      <AppHeader />
      <main className="app-frame-main">{children}</main>
      <AppFooter />
    </div>
  );
}
