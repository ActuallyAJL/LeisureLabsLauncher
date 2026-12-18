import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { HOME_EVENT } from "./launch";
import "./styles.css";

if (window.parent === window) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} else {
  // An app running inside the home page linked back to it: close that app rather than showing
  // a home page within the home page. Throws (and stays blank) if another site framed us.
  window.parent.dispatchEvent(new Event(HOME_EVENT));
}
