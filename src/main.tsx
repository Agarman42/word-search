import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initPwaUpdates } from './lib/pwaUpdate';
import './index.css';
import './newPacks.css';
import './plus.css';
import './games.css';
import './crossword.css';
import './phrase.css';

initPwaUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
