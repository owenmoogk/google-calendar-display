import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { BrowserRouter as Router } from 'react-router-dom';

import App from './App';
import { SessionProvider } from './global/session';
import './main.css';

// No UI library: everything is plain CSS that Safari 12 (the iOS 12 iPad)
// supports. Mantine 8 crashed there (MediaQueryList.addEventListener is
// Safari 14+) and its CSS relies on :where() (also Safari 14+).
createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Router basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <HelmetProvider>
        <SessionProvider>
          <App />
        </SessionProvider>
      </HelmetProvider>
    </Router>
  </StrictMode>
);
