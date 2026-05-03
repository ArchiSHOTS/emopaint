import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AppShell } from './components/AppShell';
import { EmoWall } from './pages/EmoWall';
import { PrivacyPage } from './pages/PrivacyPage';
import { ReadmePage } from './pages/ReadmePage';
import { WhatPaintingReveals } from './pages/WhatPaintingReveals';
import { useHashRoute } from './hooks/useHashRoute';
import './App.css';

function Root() {
  const hash = useHashRoute();

  if (hash.startsWith('#/what-painting-reveals')) {
    return (
      <AppShell>
        <WhatPaintingReveals />
      </AppShell>
    );
  }
  if (hash.startsWith('#/emowall')) {
    return (
      <AppShell>
        <EmoWall />
      </AppShell>
    );
  }
  if (hash.startsWith('#/readme')) {
    return (
      <AppShell>
        <ReadmePage />
      </AppShell>
    );
  }
  if (hash.startsWith('#/privacy')) {
    return (
      <AppShell>
        <PrivacyPage />
      </AppShell>
    );
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
