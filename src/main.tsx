import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { AuthGate } from './components/AuthGate.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { LangCurtain } from './components/ui/LangCurtain.tsx';
import { installErrorReporting } from './services/telemetry';
import { blockLongPressMenus, blockPinchZoom } from './services/longPress';
import { registerServiceWorker } from './services/pwa';
import { initLang } from './i18n';
import { captureSource } from './services/source';
import { watchScreenRepaint } from './services/repaint';
import { inPlayApp } from './services/billing';

initLang();
captureSource();
installErrorReporting();
registerServiceWorker();
blockLongPressMenus();
blockPinchZoom();
watchScreenRepaint(inPlayApp()); // the Play app: redraw the whole screen so a system window's ghost never stays

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthGate />
      <LangCurtain />
    </ErrorBoundary>
  </StrictMode>,
);
