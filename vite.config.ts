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
        background_color: "#000000",
        theme_color: "#000000",
      },
      workbox: {
        importScripts: ["push-sw.js"], // Push notifications (public/push-sw.js).
        globIgnores: ["push-sw.js"], // Loaded by the line above, so not precached as well.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
        navigateFallback: "/index.html",
        // SWA's built-in auth + API routes must always hit the network.
        navigateFallbackDenylist: [/^\/\.auth\//, /^\/api\//],
      },
    }),
  ],
});
