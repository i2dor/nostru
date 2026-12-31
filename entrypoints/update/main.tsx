import React from 'react';
import ReactDOM from 'react-dom/client';
import { UpdateScreen } from '../../src/ui/update/UpdateScreen';
import '../../src/assets/tailwind.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <UpdateScreen />
  </React.StrictMode>,
);
