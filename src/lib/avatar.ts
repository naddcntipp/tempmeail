const TONES = ["bg-sky-500", "bg-teal-500", "bg-emerald-500", "bg-cyan-600", "bg-blue-500", "bg-amber-500"];
export const toneOf = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
export const initialOf = (m: { fromName?: string | null; from: string }) => (m.fromName || m.from || "?").trim().charAt(0).toUpperCase();
