// 브라우저 전역 값 (config.js · supabase-js · ss-runtime.js가 채움) — 타입 검사용
interface SSConfig { supabaseUrl: string; supabaseAnonKey: string; closes: boolean; ai: boolean; allowSignup: boolean }
interface Window {
  SS_CONFIG?: SSConfig;
  SS_DEMO_PAGE?: boolean;
  supabase?: { createClient: (url: string, key: string, opts?: object) => any };
  SS_SB?: any;
  SS_ACCOUNT?: { email: string };
  SS_SUPABASE?: { url: string; anonKey: string; getAccessToken?: () => Promise<string | null | undefined> };
  SS_CLOSE_ADAPTER?: { fetchLatest: (symbols: { symbol: string; market: string }[]) => Promise<unknown> };
  claude?: { use: (name: string) => Promise<any> };
  SS_FEEDBACK?: { send: (payload: object) => Promise<{ stored: boolean; emailed: boolean }> };
}
