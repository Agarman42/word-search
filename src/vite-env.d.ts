/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_PLUS_ENABLED?: string;
  readonly VITE_PLUS_API_URL?: string;
}

declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;