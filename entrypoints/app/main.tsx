import React from 'react';
import ReactDOM from 'react-dom/client';
import { Shell } from '../../src/ui/Shell';
import '../../src/assets/tailwind.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Shell />
  </React.StrictMode>,
);
