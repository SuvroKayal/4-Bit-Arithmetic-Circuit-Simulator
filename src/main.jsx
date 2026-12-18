import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initFrontendMonitoring } from './services/monitoring';

initFrontendMonitoring();

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
