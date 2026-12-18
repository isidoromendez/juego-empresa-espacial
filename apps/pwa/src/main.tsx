import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/jetbrains-mono/400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { marcar } from './arranque.js';
import { RedDeSeguridad } from './RedDeSeguridad.js';
import './estilos.css';
import { aplicarTema, leerTema } from './temas.js';

const raiz = document.getElementById('root');
if (!raiz) throw new Error('Falta el elemento #root');

// Recuerda el tema de este dispositivo (index.html ya lo puso antes del primer dibujo; acá se tiñe la barra del navegador).
aplicarTema(leerTema(localStorage), document.documentElement, document.querySelector('meta[name="theme-color"]'));

marcar('app-iniciada');

createRoot(raiz).render(
  <StrictMode>
    <RedDeSeguridad>
      <App />
    </RedDeSeguridad>
  </StrictMode>,
);
