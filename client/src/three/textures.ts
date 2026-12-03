import * as THREE from 'three';
import type { AuctionPhase, FranchiseMeta, PlayerRecord } from '@shared/types';
import { formatCroresFull, formatLakhs } from '@shared/rules';

let cachedWoodPair: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedCarpet: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedStageDeck: THREE.CanvasTexture | null = null;
let cachedPlayerSheet: THREE.CanvasTexture | null = null;
let cachedArchBanner: THREE.CanvasTexture | null = null;
const cachedSkins = new Map<string, THREE.CanvasTexture>();
const cachedSuits = new Map<string, THREE.CanvasTexture>();
const cachedHairs = new Map<string, THREE.CanvasTexture>();
const cachedLaptops = new Map<string, THREE.CanvasTexture>();

export function getWoodTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedWoodPair) return cachedWoodPair;

  const w = 512;
  const h = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#331d11';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 400; i++) {
    const y = (i / 400) * h;
    const tone = 30 + Math.sin(i * 0.22) * 14 + (i % 7) * 2.5;
    ctx.strokeStyle = `rgba(${Math.round(tone + 34)}, ${Math.round(tone + 8)}, ${Math.round(tone - 6)}, 0.42)`;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      w * 0.33,
      y + Math.sin(i * 0.14) * 5,
      w * 0.66,
      y - Math.cos(i * 0.14) * 5,
      w,
      y
    );
    ctx.stroke();

    const gVal = Math.round(122 + Math.sin(i * 0.3) * 26);
    bctx.strokeStyle = `rgba(${gVal},${gVal},${gVal},0.48)`;
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(w, y);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1);

  cachedWoodPair = { map, bumpMap };
  return cachedWoodPair;
}

export function getCarpetTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedCarpet) return cachedCarpet;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Authentic deep IPL navy auditorium carpet with crisp subtle blue-silver weave
  ctx.fillStyle = '#09152d';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const n = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
      const shade = Math.round(14 + n * 18);
      ctx.fillStyle = `rgb(${shade}, ${shade + 13}, ${shade + 38})`;
      ctx.fillRect(x, y, 3, 3);

      const bv = Math.round(108 + n * 48);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 3, 3);
    }
  }

  // Fine geometric ballroom accent motif
  ctx.strokeStyle = 'rgba(205, 224, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 22);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(22, 22);

  cachedCarpet = { map, bumpMap };
  return cachedCarpet;
}

export function getStageMarbleTexture(): THREE.CanvasTexture {
  if (cachedStageDeck) return cachedStageDeck;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Deep IPL royal blue satin stage flooring with subtle architectural reflection streaks
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#0a1c42');
  grad.addColorStop(0.5, '#0f285c');
  grad.addColorStop(1, '#081736');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = `rgba(180, 212, 255, ${0.03 + (i % 3) * 0.015})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, (i * 512) / 16);
    ctx.lineTo(512, (i * 512) / 16);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 488, 488);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedStageDeck = tex;
  return tex;
}

export function getSkinTexture(baseHex: string): THREE.CanvasTexture {
  const existing = cachedSkins.get(baseHex);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Warm subtle dermal tone variation to avoid plastic monochrome look
  for (let i = 0; i < 160; i++) {
    const x = (i * 47) % 128;
    const y = (i * 83) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 196, 172, 0.05)' : 'rgba(120, 62, 42, 0.045)';
    ctx.beginPath();
    ctx.arc(x, y, 5 + (i % 6), 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSkins.set(baseHex, tex);
  return tex;
}

export function getSuitFabricTexture(baseHex: string): THREE.CanvasTexture {
  const existing = cachedSuits.get(baseHex);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle fine wool twill weave
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let i = -128; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < 128; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSuits.set(baseHex, tex);
  return tex;
}

export function getHairTexture(baseHex: string): THREE.CanvasTexture {
  const existing = cachedHairs.get(baseHex);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  for (let x = 0; x < 128; x += 2) {
    ctx.strokeStyle = x % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + ((x % 3) - 1) * 4, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedHairs.set(baseHex, tex);
  return tex;
}

export function getPlayerSheetTexture(): THREE.CanvasTexture {
  if (cachedPlayerSheet) return cachedPlayerSheet;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f4f6fa';
  ctx.fillRect(0, 0, 256, 320);

  // Navy official auction header bar on paper sheet
  ctx.fillStyle = '#0d265c';
  ctx.fillRect(14, 14, 228, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 12px Inter, Arial, sans-serif';
  ctx.fillText('IPL AUCTION REGISTER', 24, 33);

  // Table rows of player shortlist lines
  ctx.fillStyle = '#dbe4f5';
  ctx.fillRect(14, 52, 228, 18);
  for (let y = 80; y < 300; y += 16) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(16, y, 64, 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(90, y, 92, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(194, y, 42, 5);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(14, y + 9, 228, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPlayerSheet = tex;
  return tex;
}

export function getLaptopScreenTexture(accentHex: string): THREE.CanvasTexture {
  const existing = cachedLaptops.get(accentHex);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 200;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0a1428';
  ctx.fillRect(0, 0, 320, 200);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 320, 18);

  // Valuation spreadsheet & purse tracker mockup
  ctx.fillStyle = '#152544';
  ctx.fillRect(12, 28, 130, 158);
  ctx.fillRect(154, 28, 154, 72);
  ctx.fillRect(154, 110, 154, 76);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 10px Inter, Arial, sans-serif';
  ctx.fillText('SQUAD MATRIX', 18, 44);
  ctx.fillText('PURSE CAP', 162, 44);
  ctx.fillText('MAX BID LIMIT', 162, 126);

  ctx.fillStyle = '#38bdf8';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(20, 56 + i * 20, 72 + (i % 3) * 14, 7);
  }
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(162, 56, 118, 12);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(162, 138, 102, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedLaptops.set(accentHex, tex);
  return tex;
}

export function getOverheadArchTexture(): THREE.CanvasTexture {
  if (cachedArchBanner) return cachedArchBanner;

  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 240;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1600, 0);
  grad.addColorStop(0, '#07173a');
  grad.addColorStop(0.28, '#0d2b6b');
  grad.addColorStop(0.5, '#133a8a');
  grad.addColorStop(0.72, '#0d2b6b');
  grad.addColorStop(1, '#07173a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1600, 240);

  // Clean crisp white architectural top and bottom piping
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1600, 10);
  ctx.fillRect(0, 230, 1600, 10);

  // Center white pill plate
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(430, 38, 740, 164, 18);
  ctx.fill();

  ctx.fillStyle = '#0a2257';
  ctx.font = '900 72px Oswald, Impact, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IPL PLAYER AUCTION', 800, 108);

  ctx.fillStyle = '#1d4ed8';
  ctx.font = '700 22px Inter, Arial, sans-serif';
  ctx.fillText('OFFICIAL FRANCHISE BIDDING ARENA', 800, 166);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedArchBanner = tex;
  return tex;
}

export function drawMainLedCanvas(
  canvas: HTMLCanvasElement,
  params: {
    roomName: string;
    phase: AuctionPhase;
    player: PlayerRecord | null;
    currentBidLakhs: number;
    highestFranchise: FranchiseMeta | null;
    lotNum: number;
    totalLots: number;
    remainingSec: number;
    season?: string;
  }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  // Crisp IPL Official Royal-Blue & White Broadcast LED Canvas
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#071637');
  bg.addColorStop(0.5, '#0b2254');
  bg.addColorStop(1, '#06132f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal white graphic streaks on left
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(380, 0);
  ctx.lineTo(240, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Crisp white broadcast header bar
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, 66);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 62, w, 5);

  const seasonTitle =
    params.season === 'IPL_2025_MEGA' ? 'IPL 2025 MEGA AUCTION' : 'IPL 2026 PLAYER AUCTION';
  ctx.fillStyle = '#091d4a';
  ctx.font = '900 30px Oswald, Arial, sans-serif';
  ctx.fillText(seasonTitle, 36, 43);
  const titleWidth = ctx.measureText(seasonTitle).width;

  ctx.fillStyle = '#334155';
  ctx.font = '700 22px Inter, Arial, sans-serif';
  ctx.fillText(
    `${params.roomName.toUpperCase()}  •  LOT ${Math.max(1, params.lotNum)} OF ${Math.max(1, params.totalLots)}`,
    36 + titleWidth + 32,
    41,
    w - 300 - (36 + titleWidth + 32)
  );

  // Live phase pill on right side of header
  const phaseColor =
    params.phase === 'SOLD'
      ? '#15803d'
      : params.phase === 'GOING_TWICE' || params.phase === 'GOING_ONCE'
        ? '#b45309'
        : params.phase === 'UNSOLD'
          ? '#b91c1c'
          : '#0f2f75';
  ctx.fillStyle = phaseColor;
  ctx.beginPath();
  ctx.roundRect(w - 270, 12, 238, 42, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(params.phase.replace('_', ' '), w - 151, 41);
  ctx.textAlign = 'left';

  if (!params.player) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 60px Oswald, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FRANCHISE AUCTION IN PROGRESS', w / 2, h / 2 - 16);
    ctx.fillStyle = '#bfdbfe';
    ctx.font = '600 26px Inter, Arial, sans-serif';
    ctx.fillText('Ten IPL Franchises • Live Official Bidding Floor', w / 2, h / 2 + 40);
    ctx.textAlign = 'left';
    return;
  }

  // Player Profile Portrait Badge Card (clean initials emblem — no fabricated photos)
  const initials = params.player.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(42, 102, 194, 210, 16);
  ctx.fill();

  const emblemGrad = ctx.createLinearGradient(48, 108, 230, 306);
  emblemGrad.addColorStop(0, '#0b2459');
  emblemGrad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = emblemGrad;
  ctx.beginPath();
  ctx.roundRect(50, 110, 178, 194, 12);
  ctx.fill();

  // Rating Pill Top-Left below monogram if verified
  const ovr = params.player.rating?.overallRating;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px Oswald, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(initials, 139, ovr ? 196 : 212);
  ctx.fillStyle = ovr ? '#fde047' : '#93c5fd';
  ctx.font = ovr ? '900 22px Oswald, Arial, sans-serif' : '700 17px Inter, Arial, sans-serif';
  ctx.fillText(
    ovr ? `OVR ${ovr}/100` : params.player.isOverseas ? 'OVERSEAS' : 'INDIAN',
    139,
    276
  );
  ctx.textAlign = 'left';

  const rx = w - 414;

  // Player Name & Metadata
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 62px Oswald, Arial, sans-serif';
  ctx.fillText(params.player.fullName.toUpperCase(), 264, 162, rx - 290);

  ctx.fillStyle = '#93c5fd';
  ctx.font = '700 25px Inter, Arial, sans-serif';
  ctx.fillText(
    `${params.player.nationality.toUpperCase()}  •  ${params.player.role.replace('_', ' ')}  •  BASE ${formatLakhs(params.player.basePriceLakhs).toUpperCase()}`,
    264,
    206,
    rx - 290
  );

  // Batting & Bowling Styles
  const styleLine = [params.player.battingStyle, params.player.bowlingStyle]
    .filter((s): s is string => Boolean(s && s !== 'null'))
    .join('  •  ') || 'Cricket Specialist';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '500 20px Inter, Arial, sans-serif';
  ctx.fillText(styleLine, 264, 244, rx - 290);

  // 5 Verified Official Role-Relevant Stat Boxes (white-trimmed royal blue panels)
  const cs = params.player.careerStats;
  const isBowlerRole = params.player.role === 'BOWLER';
  const statBoxes: Array<[string, string]> = [
    ['IPL CAPS', cs.matches !== null ? String(cs.matches) : params.player.iplCaps !== null ? String(params.player.iplCaps) : 'N/A'],
    isBowlerRole
      ? ['IPL WKTS', cs.wickets !== null ? String(cs.wickets) : 'N/A']
      : ['IPL RUNS', cs.runs !== null ? String(cs.runs) : 'N/A'],
    isBowlerRole
      ? ['IPL ECON', cs.economy !== null ? String(cs.economy) : 'N/A']
      : ['STRIKE RATE', cs.strikeRate !== null ? String(cs.strikeRate) : 'N/A'],
    ['PREV TEAM', params.player.recentStats?.team ?? 'N/A'],
    ['SET / SR#', `${params.player.setCode ?? '-'} #${params.player.serialNo ?? '-'}`],
  ];

  statBoxes.forEach(([label, val], idx) => {
    const bx = 42 + idx * 168;
    const by = 344;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.roundRect(bx, by, 154, 122, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 17px Inter, Arial, sans-serif';
    ctx.fillText(label, bx + 14, by + 32);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px Oswald, Arial, sans-serif';
    ctx.fillText(val, bx + 14, by + 88);
  });

  // Right Side White Broadcast Bid Panel
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(rx, 96, 376, 370, 16);
  ctx.fill();

  ctx.fillStyle = '#091d4a';
  ctx.fillRect(rx, 96, 376, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 21px Inter, Arial, sans-serif';
  ctx.fillText(
    params.phase === 'SOLD'
      ? 'FINAL SOLD PRICE'
      : params.highestFranchise
        ? 'CURRENT HIGHEST BID'
        : 'OPENING BASE PRICE',
    rx + 24,
    129
  );

  ctx.fillStyle = params.phase === 'SOLD' ? '#15803d' : '#091d4a';
  ctx.font = '900 72px Oswald, Arial, sans-serif';
  ctx.fillText(formatCroresFull(params.currentBidLakhs), rx + 24, 232);

  if (params.highestFranchise) {
    ctx.fillStyle = params.highestFranchise.primaryColor;
    ctx.beginPath();
    ctx.roundRect(rx + 24, 266, 328, 78, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px Oswald, Arial, sans-serif';
    ctx.fillText(params.highestFranchise.name.toUpperCase(), rx + 40, 315, 296);
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(rx + 24, 266, 328, 78, 12);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.font = '700 22px Inter, Arial, sans-serif';
    ctx.fillText('AWAITING OPENING BID', rx + 44, 314);
  }

  // Countdown bar & Timer
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 22px Inter, Arial, sans-serif';
  ctx.fillText(
    params.phase === 'INTRODUCING'
      ? 'PLAYER PRESENTATION'
      : `LOT TIMER: ${params.remainingSec.toFixed(1)}s`,
    rx + 24,
    396
  );

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(rx + 24, 418, 328, 16);
  const pct = Math.min(1, Math.max(0, params.remainingSec / 12));
  ctx.fillStyle = params.remainingSec <= 3.5 ? '#dc2626' : '#1d4ed8';
  ctx.fillRect(rx + 24, 418, Math.round(328 * pct), 16);
}

export function drawTableDisplayCanvas(
  canvas: HTMLCanvasElement,
  meta: FranchiseMeta,
  purseLakhs: number,
  squadCount: number,
  maxSquad: number,
  isHighestBidder: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  // Clean crisp IPL royal navy + franchise color fascia
  ctx.fillStyle = isHighestBidder ? meta.primaryColor : '#0a1938';
  ctx.fillRect(0, 0, w, h);

  // Clean white header trim
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, 10);
  ctx.fillStyle = meta.primaryColor;
  ctx.fillRect(0, 10, w, 16);

  // Team badge rectangle
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(18, 42, 104, 76, 10);
  ctx.fill();
  ctx.fillStyle = meta.primaryColor;
  ctx.font = '900 38px Oswald, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(meta.shortName, 70, 93);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px Oswald, Arial, sans-serif';
  ctx.fillText(meta.name.toUpperCase(), 138, 76);

  ctx.fillStyle = isHighestBidder ? '#fef08a' : '#bfdbfe';
  ctx.font = '700 25px Inter, Arial, sans-serif';
  ctx.fillText(
    `PURSE ${formatLakhs(purseLakhs)}   •   SQUAD ${squadCount}/${maxSquad}`,
    138,
    114
  );
}
