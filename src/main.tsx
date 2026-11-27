import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PaginaPruebas } from './pruebas/PaginaPruebas';
import './pruebas/pruebas.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PaginaPruebas />
  </StrictMode>,
);
