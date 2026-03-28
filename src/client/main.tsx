import { createRoot } from "react-dom/client";
import { App } from "./App";
import { I18nProvider } from "./i18n";

const el = document.getElementById("root");
if (el)
  createRoot(el).render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  );
