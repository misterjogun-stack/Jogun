// 조과 인증 카드 — 잡은 고기를 이미지(1080x1350)로 만들어 공유/저장
export interface CardInfo {
  imgSrc: string; name: string; len: number; place: string; date: string; rank: 0 | 1 | 2; isNew: boolean;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => {
    if (!src) return res(null);
    const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
  });
}
function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export async function makeCatchCard(o: CardInfo): Promise<Blob | null> {
  try { await (document as any).fonts?.ready; } catch { /* 무시 */ }
  const W = 1080, H = 1350; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); if (!c) return null;
  const FONT = "'Black Han Sans','Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif";
  const accent = o.rank === 2 ? '#ffcf33' : o.rank === 1 ? '#7dd3fc' : '#c8ff3a';

  // 배경: 바다색 그라데이션 + 은은한 물결
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, o.rank === 2 ? '#4a3208' : '#17405f'); bg.addColorStop(.55, '#0d2740'); bg.addColorStop(1, '#06121f');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.globalAlpha = .08; c.strokeStyle = '#fff'; c.lineWidth = 3;
  for (let i = 0; i < 7; i++) { c.beginPath(); for (let x = 0; x <= W; x += 20) { const y = 130 + i * 140 + Math.sin(x / 90 + i) * 14; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
  c.globalAlpha = 1;

  // 상단 타이틀
  c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `46px ${FONT}`; c.fillText('바다 손맛', 64, 96);
  const badge = o.rank === 2 ? '🌟 전설' : o.rank === 1 ? '⭐ 대물' : '조과 인증';
  c.font = `800 34px ${FONT}`; const bw = c.measureText(badge).width + 56;
  c.fillStyle = accent; rrect(c, W - 64 - bw, 56, bw, 58, 29); c.fill();
  c.fillStyle = '#10202e'; c.textAlign = 'center'; c.fillText(badge, W - 64 - bw / 2, 98);

  // 고기 이미지 패널
  const px = 64, py = 150, pw = W - 128, ph = 560;
  const pg = c.createRadialGradient(W / 2, py + ph / 2, 40, W / 2, py + ph / 2, 420);
  pg.addColorStop(0, 'rgba(255,255,255,.28)'); pg.addColorStop(1, 'rgba(255,255,255,.05)');
  c.fillStyle = pg; rrect(c, px, py, pw, ph, 44); c.fill();
  c.strokeStyle = accent; c.globalAlpha = .55; c.lineWidth = 4; rrect(c, px, py, pw, ph, 44); c.stroke(); c.globalAlpha = 1;
  const im = await loadImg(o.imgSrc);
  if (im) {
    const s = Math.min((pw - 80) / im.width, (ph - 80) / im.height);
    const iw = im.width * s, ih = im.height * s;
    c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 30; c.shadowOffsetY = 14;
    c.drawImage(im, W / 2 - iw / 2, py + ph / 2 - ih / 2, iw, ih); c.restore();
  } else { c.font = `220px ${FONT}`; c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText('🐟', W / 2, py + ph / 2 + 80); }

  // 어종·길이
  c.textAlign = 'center'; c.fillStyle = '#fff';
  let fs = 128; c.font = `${fs}px ${FONT}`; while (c.measureText(o.name).width > W - 140 && fs > 60) { fs -= 6; c.font = `${fs}px ${FONT}`; }
  c.fillText(o.name, W / 2, 855);
  if (o.len) {
    c.fillStyle = accent; c.font = `150px ${FONT}`; const t = String(o.len); const tw = c.measureText(t).width;
    c.font = `64px ${FONT}`; const uw = c.measureText('cm').width;
    const x0 = W / 2 - (tw + uw + 14) / 2;
    c.textAlign = 'left'; c.font = `150px ${FONT}`; c.fillText(t, x0, 1020);
    c.font = `64px ${FONT}`; c.fillText('cm', x0 + tw + 14, 1020);
  }
  c.textAlign = 'center';
  if (o.isNew) { c.font = `800 38px ${FONT}`; c.fillStyle = '#10202e'; const nt = '📖 도감 신규'; const nw = c.measureText(nt).width + 50; c.fillStyle = '#fff'; rrect(c, W / 2 - nw / 2, 1052, nw, 62, 31); c.fill(); c.fillStyle = '#10202e'; c.fillText(nt, W / 2, 1096); }

  // 하단 정보
  c.fillStyle = 'rgba(255,255,255,.92)'; c.font = `800 44px ${FONT}`; c.fillText(`${o.place}`, W / 2, 1190);
  c.fillStyle = 'rgba(255,255,255,.6)'; c.font = `600 34px ${FONT}`; c.fillText(o.date, W / 2, 1240);
  c.fillStyle = 'rgba(255,255,255,.75)'; c.font = `800 36px ${FONT}`; c.fillText('JOGUN', W / 2, 1300);

  return new Promise(res => cv.toBlob(b => res(b), 'image/png'));
}

// 이미지 공유(되면) → 안 되면 저장 → 안 되면 null
export async function shareCatchCard(o: CardInfo, text: string): Promise<'shared' | 'saved' | 'fail'> {
  const blob = await makeCatchCard(o); if (!blob) return 'fail';
  const file = new File([blob], `sonmat_${o.name}_${o.len || 0}cm.png`, { type: 'image/png' });
  const nav: any = navigator;
  try {
    if (nav.canShare && nav.canShare({ files: [file] })) { await nav.share({ files: [file], text }); return 'shared'; }
  } catch (e: any) { if (e && e.name === 'AbortError') return 'shared'; /* 사용자가 닫음 */ }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return 'saved';
  } catch { return 'fail'; }
}
