import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { AuthGate } from './components/AuthGate.tsx';
import { blockLongPressMenus, blockPinchZoom } from './services/longPress';
import { registerServiceWorker } from './services/pwa';

registerServiceWorker();
blockLongPressMenus();
blockPinchZoom();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate />
  </StrictMode>,
);
