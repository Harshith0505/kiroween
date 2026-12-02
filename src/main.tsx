import { createRoot } from 'react-dom/client';
// Self-hosted pixel display font (OFL), bundled by Vite under 'self'. Headings and game labels only.
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { browserStore } from './storage';

// Validate saved data before React renders. load() never throws: invalid parts are dropped, the raw payload is backed up.
const store = browserStore();
store.load();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary store={store}>
    <App store={store} />
  </ErrorBoundary>,
);
