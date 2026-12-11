// 홈 화면 설치(PWA) — 서비스 워커 등록 · 설치 안내
let deferred: any = null;
export function initPWA() {
  window.addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { deferred = null; });
  try {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !/claudeusercontent|claude\.ai/.test(location.host))
      navigator.serviceWorker.register('./sw.js').catch(() => { });
  } catch { }
}
export function isInstalled(): boolean {
  try { return matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true; } catch { return false; }
}
export function platform(): 'ios' | 'android' | 'other' {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'other';
}
export function canPrompt() { return !!deferred; }
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null;
  return r?.outcome === 'accepted';
}
