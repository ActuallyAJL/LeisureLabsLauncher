import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // Generates PNG icons + apple-touch-icon from public/icon.svg and
      // injects them into the manifest and index.html (see pwa-assets.config.ts).
      pwaAssets: { config: true },
      manifest: {
        name: "Leisure Labs",
        short_name: "Leisure Labs",
        description: "Leisure Labs home screen",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        scope: "/",
        background_color: "#0b1020",
        theme_color: "#0b1020",
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
        navigateFallback: "/index.html",
        // SWA's built-in auth + API routes must always hit the network.
        navigateFallbackDenylist: [/^\/\.auth\//, /^\/api\//],
      },
    }),
  ],
});
