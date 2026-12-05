/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API. Empty = same domain as the web app (see .env.example). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
