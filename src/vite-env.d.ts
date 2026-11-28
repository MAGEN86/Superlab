/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AI_PROVIDER?: 'gemini' | 'openai' | 'mock' | 'proxy';
  readonly VITE_GEMINI_API_KEY?: string;
  readonly VITE_GEMINI_TEXT_MODEL?: string;
  readonly VITE_GEMINI_TEXT_FALLBACK_MODEL?: string;
  readonly VITE_GEMINI_IMAGE_MODEL?: string;
  readonly VITE_GEMINI_VIDEO_MODEL?: string;
  readonly VITE_GEMINI_TTS_MODEL?: string;
  readonly VITE_OPENAI_API_KEY?: string;
  readonly VITE_OPENAI_TEXT_MODEL?: string;
  readonly VITE_OPENAI_IMAGE_MODEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
