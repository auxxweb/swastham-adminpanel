import "@fontsource-variable/manrope";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { ConfirmProvider } from "./components/ui.jsx";
import { AuthProvider } from "./lib/auth.jsx";
import { registerPwa } from "./lib/pwa.js";
import { SchemaProvider } from "./lib/schemas.jsx";
import { ToastProvider } from "./lib/toast.jsx";
import "./styles.css";

registerPwa();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ToastProvider>
      <AuthProvider>
        <SchemaProvider>
          <ConfirmProvider>
            <App />
          </ConfirmProvider>
        </SchemaProvider>
      </AuthProvider>
    </ToastProvider>
  </StrictMode>
);
