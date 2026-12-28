import React from 'react';
import ReactDOM from 'react-dom/client';
import { WelcomeScreen } from '../../src/ui/screens/WelcomeScreen';
import '../../src/assets/tailwind.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WelcomeScreen />
  </React.StrictMode>,
);
