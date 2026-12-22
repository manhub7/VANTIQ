import React from 'react';
import { createRoot } from 'react-dom/client';

import '@atlaskit/css-reset';

/**
 * Shared React 18 mount helper for Forge Custom UI entry points.
 */
export function mount(App: React.ComponentType): void {
  const container = document.getElementById('root');
  if (!container) {
    throw new Error('Failed to mount VANTIQ UI: #root element not found.');
  }

  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
