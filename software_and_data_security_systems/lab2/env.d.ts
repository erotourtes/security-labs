/// <reference types="vite/client" />

interface ImportMetaEnv {
  PORT: string;
  TELEGRAM_API_TOKEN: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
