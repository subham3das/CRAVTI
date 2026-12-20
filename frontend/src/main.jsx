import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initOfflineFoundation } from './offline';
import './index.css';

initOfflineFoundation();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

