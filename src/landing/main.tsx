import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LandingApp } from './LandingApp';
import { initPwaUpdates } from '../lib/pwaUpdate';
import '../index.css';
import '../plus.css';
import './landing.css';

initPwaUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LandingApp />
  </StrictMode>,
);
