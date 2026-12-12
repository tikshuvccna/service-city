/** Tiny DOM helpers and the per-frame hook list. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
export function overlay(): HTMLElement { return document.getElementById('overlay')!; }
export function esc(s: string) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!)); }
/** Wrap Latin/number runs so they render LTR inside Hebrew text. */
export function bidi(s: string) { return s.replace(/([A-Za-z0-9][A-Za-z0-9 .:\/\-_#()@,+=*'"]*[A-Za-z0-9)#*'"]|[A-Za-z0-9])/g, '<bdi dir="ltr">$1</bdi>'); }

type FrameFn = (dt: number) => void;
const hooks = new Set<FrameFn>();
export function onFrame(fn: FrameFn): () => void { hooks.add(fn); return () => hooks.delete(fn); }
export function runHooks(dt: number) { for (const f of [...hooks]) f(dt); }
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
