const meta = (name: string) =>
  document.querySelector<HTMLMetaElement>('meta[name="' + name + '"]')?.content;
const hosted = meta("nexus-url");
export const api = hosted ? window.location.origin : import.meta.env.VITE_API_URL;
export const url = hosted || import.meta.env.VITE_SUPABASE_URL;
export const key = hosted ? meta("nexus-key") : import.meta.env.VITE_SUPABASE_KEY;
export const configured = Boolean(api && url && key);
