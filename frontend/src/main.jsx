import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from "./app/App";
import ErrorBoundary from "./shared/components/ErrorBoundary";
import { AuthProvider } from "./features/auth/AuthContext";
import { CatalogProvider } from "./features/catalog/CatalogContext";
import { StoreProvider } from "./features/checkout/StoreContext";
import { InitialPreloader } from './shared/components/BrandPreloader';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CatalogProvider>
          <InitialPreloader />
          <StoreProvider>
            <ErrorBoundary><App /></ErrorBoundary>
          </StoreProvider>
        </CatalogProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
