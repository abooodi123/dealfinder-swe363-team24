import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // While developing, the React app (port 5173) sends /api requests to the Express API (port 4000),
    // so the browser sees one domain: no CORS setup needed, same as on Vercel.
    proxy: {
      "/api": { target: "http://localhost:4000", changeOrigin: false },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Keep the large libraries in their own files so the browser can cache them between deploys.
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
