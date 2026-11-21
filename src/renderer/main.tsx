import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import type { OmniPulseAPI } from '../preload';

// Declare global window.api type for TypeScript
declare global {
  interface Window {
    api: OmniPulseAPI;
  }
}

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Failed to find root element in DOM');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
