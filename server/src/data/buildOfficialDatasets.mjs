import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const TOP_TEAMS = ['CSK', 'DC', 'GT', 'KKR', 'LSG'];
const BOTTOM_TEAMS = ['MI', 'PBKS', 'RR', 'RCB', 'SRH'];

// Known roles for 2026/2025 retained players where retention PDF only lists Name & Deduction
// (Used when player doesn't also appear in 2025/2026 auction pool PDFs; falls back cleanly to ALL_ROUNDER/BATTER/BOWLER if unknown)
const KNOWN_RETAINED_ROLES = {
  'ms dhoni': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'ruturaj gaikwad': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'sanju samson': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'shivam dube': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'LHB' },
  'ravindra jadeja': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'matheesha pathirana': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'noor ahmad': { role: 'BOWLER', bowl: 'SPIN', batHand: 'RHB' },
  'syed khaleel ahmed': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'khaleel ahmed': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'anshul kamboj': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'dewald brevis': { role: 'BATTER', bowl: 'SPIN', batHand: 'RHB' },
  'urvil patel': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'ayush mhatre': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'nathan ellis': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'jamie overton': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'shreyas gopal': { role: 'BOWLER', bowl: 'SPIN', batHand: 'RHB' },
  'mukesh choudhary': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'gurjapneet singh': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'ramakrishna ghosh': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'axar patel': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'kl rahul': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'kuldeep yadav': { role: 'BOWLER', bowl: 'SPIN', batHand: 'LHB' },
  'mitchell starc': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'tristan stubbs': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'abhishek porel': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'LHB' },
  't natarajan': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  't. natarajan': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'mukesh kumar': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'nitish rana': { role: 'BATTER', bowl: 'SPIN', batHand: 'LHB' },
  'ashutosh sharma': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'karun nair': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'sameer rizvi': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'dushmantha chameera': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'vipraj nigam': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'RHB' },
  'shubman gill': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'rashid khan': { role: 'BOWLER', bowl: 'SPIN', batHand: 'RHB' },
  'jos buttler': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'sai sudharsan': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'mohammad siraj': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'mohammed siraj': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'kagiso rabada': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'prasidh krishna': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'washington sundar': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'rahul tewatia': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'shahrukh khan': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'RHB' },
  'glenn phillips': { role: 'BATTER', bowl: 'SPIN', batHand: 'RHB' },
  'ishant sharma': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'r sai kishore': { role: 'BOWLER', bowl: 'SPIN', batHand: 'LHB' },
  'r. sai kishore': { role: 'BOWLER', bowl: 'SPIN', batHand: 'LHB' },
  'sunil narine': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'varun chakaravarthy': { role: 'BOWLER', bowl: 'SPIN', batHand: 'RHB' },
  'rinku singh': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'harshit rana': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'ramandeep singh': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'angkrish raghuvanshi': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'ajinkya rahane': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'rovman powell': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'vaibhav arora': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'umran malik': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'rishabh pant': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'LHB' },
  'nicholas pooran': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'LHB' },
  'aiden markram': { role: 'BATTER', bowl: 'SPIN', batHand: 'RHB' },
  'mitchell marsh': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'avesh khan': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'mayank yadav': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'md shami': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'mohammed shami': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'mohsin khan': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'ayush badoni': { role: 'BATTER', bowl: 'SPIN', batHand: 'RHB' },
  'abdul samad': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'shahbaz ahmed': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'jasprit bumrah': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'suryakumar yadav': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'hardik pandya': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'rohit sharma': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'tilak verma': { role: 'BATTER', bowl: 'SPIN', batHand: 'LHB' },
  'trent boult': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'deepak chahar': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'will jacks': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'RHB' },
  'ryan rickelton': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'LHB' },
  'mitchell santner': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'naman dhir': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'RHB' },
  'shardul thakur': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'sherfane rutherford': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'shreyas iyer': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'arshdeep singh': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'yuzvendra chahal': { role: 'BOWLER', bowl: 'SPIN', batHand: 'RHB' },
  'marcus stoinis': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'marco jansen': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'nehal wadhera': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'prabhsimran singh': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'shashank singh': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'priyansh arya': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'lockie ferguson': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'yashaswi jaiswal': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'yashasvi jaiswal': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'riyan parag': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'RHB' },
  'dhruv jurel': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'jofra archer': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'shimron hetmyer': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'sam curran': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'LHB' },
  'sandeep sharma': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'vaibhav suryavanshi': { role: 'BATTER', bowl: 'NONE', batHand: 'LHB' },
  'virat kohli': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'rajat patidar': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'phil salt': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'jitesh sharma': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'josh hazlewood': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'bhuvneshwar kumar': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'krunal pandya': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'tim david': { role: 'BATTER', bowl: 'NONE', batHand: 'RHB' },
  'romario shepherd': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'suyash sharma': { role: 'BOWLER', bowl: 'SPIN', batHand: 'RHB' },
  'yash dayal': { role: 'BOWLER', bowl: 'PACE', batHand: 'LHB' },
  'pat cummins': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'abhishek sharma': { role: 'ALL_ROUNDER', bowl: 'SPIN', batHand: 'LHB' },
  'travis head': { role: 'BATTER', bowl: 'SPIN', batHand: 'LHB' },
  'heinrich klaasen': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'RHB' },
  'ishan kishan': { role: 'WICKETKEEPER', bowl: 'NONE', batHand: 'LHB' },
  'nitish kumar reddy': { role: 'ALL_ROUNDER', bowl: 'PACE', batHand: 'RHB' },
  'harshal patel': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
  'jaydev unadkat': { role: 'BOWLER', bowl: 'PACE', batHand: 'RHB' },
};

// Verified IPL career statistics from our earlier verified records (null for unverified fields)
const VERIFIED_CAREER_STATS = {
  'kl rahul': { matches: 159, runs: 5815, battingAvg: 46.15, strikeRate: 139.15 },
  'jos buttler': { matches: 138, runs: 4647, battingAvg: 39.72, strikeRate: 149.7 },
  'shreyas iyer': { matches: 147, runs: 4229, battingAvg: 35.84, strikeRate: 136.73 },
  'rishabh pant': { matches: 139, runs: 3865, battingAvg: 33.61, strikeRate: 146.8 },
  'david miller': { matches: 152, runs: 3288, battingAvg: 35.74, strikeRate: 139.5 },
  'venkatesh iyer': { matches: 69, runs: 1677, battingAvg: 31.64, strikeRate: 142.0 },
  'liam livingstone': { matches: 51, runs: 1066, battingAvg: 25.38, strikeRate: 155.17 },
  'bhuvneshwar kumar': { matches: 206, wickets: 226, economy: 7.71 },
  'yuzvendra chahal': { matches: 188, wickets: 233, economy: 8.05 },
  'mohammed shami': { matches: 132, wickets: 145, economy: 8.67 },
  'md shami': { matches: 132, wickets: 145, economy: 8.67 },
  'kagiso rabada': { matches: 101, wickets: 148, economy: 8.8 },
  'trent boult': { matches: 125, wickets: 145, economy: 8.49 },
  'arshdeep singh': { matches: 96, wickets: 111, economy: 9.19 },
  'mohammed siraj': { matches: 125, wickets: 128, economy: 8.78 },
  'mohammad siraj': { matches: 125, wickets: 128, economy: 8.78 },
  'mitchell starc': { matches: 58, wickets: 76, economy: 8.79 },
};

const NAME_ALIASES = {
  'syed khaleel ahmed': 'khaleel ahmed',
  'md shami': 'mohammed shami',
  'mohammad siraj': 'mohammed siraj',
  'ravichandaran ashwin': 'ravichandran ashwin',
  'vyshak vijaykumar': 'vijaykumar vyshak',
  'chetan sarkariya': 'chetan sakariya',
  'yashaswi jaiswal': 'yashasvi jaiswal',
  'tilak verma': 'tilak varma',
  'digvesh rathi': 'digvesh singh rathi',
  'auqib dar': 'auqib nabi dar',
  'auqib nabi': 'auqib nabi dar',
  'rasikh dar': 'rasikh salam dar',
  'rasikh salam': 'rasikh salam dar',
  'quinton de kock': 'quinton de kock',
  'lhuan-dre pretorious': 'lhuan-dre pretorius',
  'lungisani ngidi': 'lungi ngidi',
};

function normalizeName(raw) {
  const cleaned = raw
    .replace(/^\*\s*/, '')
    .replace(/\s*\(T\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return NAME_ALIASES[cleaned] || cleaned;
}

function slugifyName(name) {
  return normalizeName(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function mapRole(rawRole) {
  const r = (rawRole || '').toUpperCase();
  if (r.includes('WICKET')) return 'WICKETKEEPER';
  if (r.includes('ALL')) return 'ALL_ROUNDER';
  if (r.includes('BOWL')) return 'BOWLER';
  return 'BATTER';
}

function mapBowlingGroup(bowlStyle) {
  if (!bowlStyle) return 'NONE';
  const b = bowlStyle.toUpperCase();
  if (b.includes('SPIN') || b.includes('ORTHODOX') || b.includes('CHINAMAN') || b.includes('WRIST') || b.includes('GOOGLY')) {
    return 'SPIN';
  }
  if (b.includes('FAST') || b.includes('MEDIUM')) return 'PACE';
  return 'NONE';
}

function mapSetCategory(setCode, isCapped) {
  if (!isCapped || (setCode && setCode.startsWith('U'))) return 'UNCAPPED';
  if (!setCode) return 'BATTERS';
  if (setCode.startsWith('M')) return 'MARQUEE';
  if (setCode.startsWith('BA')) return 'BATTERS';
  if (setCode.startsWith('WK')) return 'WICKETKEEPERS';
  if (setCode.startsWith('AL')) return 'ALL_ROUNDERS';
  if (setCode.startsWith('FA')) return 'FAST_BOWLERS';
  if (setCode.startsWith('SP')) return 'SPIN_BOWLERS';
  return 'BATTERS';
}

function extractNextSoldPlayers(nextTxtPath) {
  const txt = fs.readFileSync(nextTxtPath, 'utf8');
  const idx = txt.indexOf('"soldPlayers":[');
  if (idx === -1) return { soldPlayers: [], teams: [] };

  const parseArrayAt = (key) => {
    const kIdx = txt.indexOf(`"${key}":[`);
    if (kIdx === -1) return [];
    const start = txt.indexOf('[', kIdx);
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < txt.length; i++) {
      const ch = txt[i];
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) return JSON.parse(txt.slice(start, i + 1));
      }
    }
    return [];
  };

  return {
    soldPlayers: parseArrayAt('soldPlayers'),
    teams: parseArrayAt('teams'),
  };
}

async function getPdfLines(filePath) {
  const bytes = new Uint8Array(fs.readFileSync(filePath));
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const lines = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const byY = new Map();
    for (const item of content.items) {
      if (!item.str || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] / 2) * 2;
      if (!byY.has(y)) byY.set(y, []);
      byY.get(y).push({ x: item.transform[4], str: item.str.trim() });
    }
    const sortedYs = [...byY.keys()].sort((a, b) => b - a);
    for (const y of sortedYs) {
      lines.push({ page: p, y, cells: byY.get(y).sort((a, b) => a.x - b.x) });
    }
  }
  return lines;
}

async function parseAuctionPool2026() {
  const lines = await getPdfLines('tmp_data/pdf2026.pdf');
  const rows = [];
  for (const l of lines) {
    const first = l.cells[0];
    if (!first || first.x > 70 || !/^\d+$/.test(first.str)) continue;
    const rec = {
      srNo: Number(first.str),
      setNo: 0,
      setCode: '',
      firstName: '',
      surname: '',
      country: '',
      stateAssoc: null,
      dob: null,
      age: null,
      roleRaw: '',
      batHand: null,
      bowlStyle: null,
      testCaps: null,
      odiCaps: null,
      t20Caps: null,
      iplCaps: null,
      prevTeam: null,
      prevMatches: null,
      cappedStatus: 'Uncapped',
      basePriceLakhs: 30,
    };
    for (const c of l.cells.slice(1)) {
      const x = c.x;
      const s = c.str;
      if (x >= 72 && x < 95) rec.setNo = Number(s);
      else if (x >= 95 && x < 128) rec.setCode = s;
      else if (x >= 128 && x < 180) rec.firstName = (rec.firstName ? rec.firstName + ' ' : '') + s;
      else if (x >= 180 && x < 232) rec.surname = (rec.surname ? rec.surname + ' ' : '') + s;
      else if (x >= 232 && x < 280) rec.country = (rec.country ? rec.country + ' ' : '') + s;
      else if (x >= 280 && x < 312) rec.stateAssoc = s;
      else if (x >= 312 && x < 350) rec.dob = s;
      else if (x >= 350 && x < 368) rec.age = Number(s);
      else if (x >= 368 && x < 418) rec.roleRaw = s;
      else if (x >= 418 && x < 438) rec.batHand = s;
      else if (x >= 438 && x < 522) rec.bowlStyle = s === '-' ? null : s;
      else if (x >= 522 && x < 550) rec.testCaps = Number(s);
      else if (x >= 550 && x < 577) rec.odiCaps = Number(s);
      else if (x >= 577 && x < 601) rec.t20Caps = Number(s);
      else if (x >= 601 && x < 620) rec.iplCaps = Number(s);
      else if (x >= 620 && x < 642) rec.prevTeam = s;
      else if (x >= 642 && x < 660) rec.prevMatches = Number(s);
      else if (x >= 660 && x < 692) rec.cappedStatus = s;
      else if (x >= 692 && x < 716) rec.basePriceLakhs = Number(s);
    }
    rows.push(rec);
  }
  return rows;
}

async function parseAuctionPool2025() {
  const lines = await getPdfLines('tmp_data/list2025.pdf');
  const rows = [];
  for (const l of lines) {
    const first = l.cells[0];
    if (!first || first.x > 70 || !/^\d+$/.test(first.str)) continue;
    const rec = {
      srNo: Number(first.str),
      setNo: 0,
      setCode: '',
      firstName: '',
      surname: '',
      country: '',
      stateAssoc: null,
      dob: null,
      age: null,
      roleRaw: '',
      batHand: null,
      bowlStyle: null,
      testCaps: null,
      odiCaps: null,
      t20Caps: null,
      iplCaps: null,
      prevTeams: [],
      prevTeam2024: null,
      prevMatches2024: null,
      cappedStatus: 'Uncapped',
      basePriceLakhs: 30,
      rtmTeam: null,
    };
    for (const c of l.cells.slice(1)) {
      const x = c.x;
      const s = c.str;
      if (x >= 72 && x < 95) rec.setNo = Number(s);
      else if (x >= 95 && x < 128) rec.setCode = s;
      else if (x >= 128 && x < 180) rec.firstName = (rec.firstName ? rec.firstName + ' ' : '') + s;
      else if (x >= 180 && x < 224) rec.surname = (rec.surname ? rec.surname + ' ' : '') + s;
      else if (x >= 224 && x < 260) rec.country = (rec.country ? rec.country + ' ' : '') + s;
      else if (x >= 260 && x < 285) rec.stateAssoc = s;
      else if (x >= 285 && x < 325) rec.dob = s;
      else if (x >= 325 && x < 345) rec.age = Number(s);
      else if (x >= 345 && x < 388) rec.roleRaw = s;
      else if (x >= 388 && x < 408) rec.batHand = s;
      else if (x >= 408 && x < 470) rec.bowlStyle = s === '-' ? null : s;
      else if (x >= 470 && x < 498) rec.testCaps = Number(s);
      else if (x >= 498 && x < 530) rec.odiCaps = Number(s);
      else if (x >= 530 && x < 562) rec.t20Caps = Number(s);
      else if (x >= 562 && x < 590) rec.iplCaps = Number(s);
      else if (x >= 590 && x < 658) rec.prevTeams = s.split(',').map((t) => t.trim()).filter(Boolean);
      else if (x >= 658 && x < 680) rec.prevTeam2024 = s;
      else if (x >= 680 && x < 698) rec.prevMatches2024 = Number(s);
      else if (x >= 698 && x < 728) rec.cappedStatus = s;
      else if (x >= 728 && x < 755) rec.basePriceLakhs = Number(s);
      else if (x >= 755) rec.rtmTeam = s;
    }
    rows.push(rec);
  }
  return rows;
}

/**
 * Parses 2x5 grid PDFs (retained2026.pdf, released2026.pdf, ret2025.pdf) by raw PDF items.
 */
async function parseGridPdf(filePath, opts) {
  const bytes = new Uint8Array(fs.readFileSync(filePath));
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const page = await pdf.getPage(1);
  const content = await page.getTextContent();

  const items = content.items
    .filter((it) => it.str && it.str.trim())
    .map((it) => ({
      x: it.transform[4],
      y: it.transform[5],
      str: it.str.trim(),
    }));

  const parseHalf = (halfItems, teamIds) => {
    // Column boundaries defined by each team's Player/Deduction block
    const colBounds = opts.colBounds;
    const teamResults = {};
    for (let c = 0; c < 5; c++) {
      const teamId = teamIds[c];
      const [minX, maxX, numStartX] = colBounds[c];
      const colItems = halfItems.filter((it) => it.x >= minX && it.x < maxX);

      // Summary rows
      const summaryLabels = ['No of Players', 'No of Overseas Players', 'No of Uncapped Players', 'Total money spent', 'Total Retention Deduction', 'Salary cap available'];
      const summary = {};
      let playerMinY = Infinity;
      let playerMaxY = -Infinity;

      // Find header Y ("Player") and summary start Y ("No of Players")
      const headerItem = colItems.find((it) => it.str === 'Player');
      const noPlayersItem = colItems.find((it) => it.str === 'No of Players');
      const headerY = headerItem ? headerItem.y : 9999;
      const summaryY = noPlayersItem ? noPlayersItem.y : -9999;

      for (const lbl of summaryLabels) {
        const lblItem = colItems.find((it) => it.str === lbl);
        if (lblItem) {
          const valItem = colItems.find(
            (it) => it.x >= numStartX && Math.abs(it.y - lblItem.y) <= 4 && /^\d+$/.test(it.str)
          );
          if (valItem) summary[lbl] = Number(valItem.str);
        }
      }

      // Player rows are strictly between summaryY and headerY
      const bodyItems = colItems.filter(
        (it) =>
          it.y < headerY - 3 &&
          it.y > summaryY + 3 &&
          it.str !== 'Player' &&
          it.str !== 'Deduction' &&
          !it.str.includes('* = Overseas')
      );

      // Separate name/star items vs deduction numbers
      const nameItems = bodyItems
        .filter((it) => it.x < numStartX && it.str !== '*')
        .sort((a, b) => b.y - a.y);
      const starItems = bodyItems.filter((it) => it.x < numStartX && it.str === '*');
      const numItems = bodyItems.filter((it) => it.x >= numStartX && /^\d+$/.test(it.str));

      const players = nameItems.map((ni) => {
        const raw = ni.str;
        const hasInlineStar = raw.startsWith('*');
        const hasNearbyStar = starItems.some((st) => Math.abs(st.y - ni.y) <= 4.5);
        const isOverseas = hasInlineStar || hasNearbyStar;
        const isTraded = /\(T\)\s*$/i.test(raw);
        const cleanName = raw.replace(/^\*\s*/, '').replace(/\s*\(T\)\s*$/i, '').trim();

        // Nearest unused deduction number within +-5pt Y
        let bestNum = null;
        let bestDist = Infinity;
        for (const nu of numItems) {
          if (nu._used) continue;
          const dist = Math.abs(nu.y - ni.y);
          if (dist < bestDist && dist <= 6) {
            bestDist = dist;
            bestNum = nu;
          }
        }
        if (bestNum) bestNum._used = true;

        return {
          name: cleanName,
          isOverseas,
          isTraded,
          deductionLakhs: bestNum ? Number(bestNum.str) : 0,
        };
      });

      teamResults[teamId] = { players, summary };
    }
    return teamResults;
  };

  const topItems = items.filter((it) => it.y > opts.splitY);
  const bottomItems = items.filter((it) => it.y <= opts.splitY);
  return {
    ...parseHalf(topItems, TOP_TEAMS),
    ...parseHalf(bottomItems, BOTTOM_TEAMS),
  };
}

// Execute full extraction & strict cross-validation
const pool2026Raw = await parseAuctionPool2026();
const pool2025Raw = await parseAuctionPool2025();

const retained2026 = await parseGridPdf('tmp_data/retained2026.pdf', {
  splitY: 525,
  colBounds: [
    [50, 154, 126],
    [154, 249, 224],
    [249, 346, 320],
    [346, 442, 416],
    [442, 560, 510],
  ],
});

const released2026 = await parseGridPdf('tmp_data/released2026.pdf', {
  splitY: 275,
  colBounds: [
    [45, 195, 155],
    [195, 342, 302],
    [342, 488, 448],
    [488, 634, 592],
    [634, 790, 738],
  ],
});

const retained2025 = await parseGridPdf('tmp_data/ret2025.pdf', {
  splitY: 315,
  colBounds: [
    [50, 200, 158],
    [200, 348, 304],
    [348, 495, 454],
    [495, 642, 600],
    [642, 790, 746],
  ],
});

// Strict Assertions against PDF summary rows!
let totalRet26 = 0, totalOv26 = 0, totalPurse26 = 0;
console.log('=== VALIDATING 2026 RETAINED SQUADS ===');
for (const [tid, data] of Object.entries(retained2026)) {
  const expPlayers = data.summary['No of Players'];
  const expOv = data.summary['No of Overseas Players'];
  const expSpent = data.summary['Total money spent'];
  const expAvail = data.summary['Salary cap available'];
  const gotOv = data.players.filter((p) => p.isOverseas).length;
  const gotSpent = data.players.reduce((s, p) => s + p.deductionLakhs, 0);
  console.log(
    `  ${tid}: players=${data.players.length}/${expPlayers}, overseas=${gotOv}/${expOv}, spent=${gotSpent}/${expSpent}, rem=${expAvail}`
  );
  if (data.players.length !== expPlayers) throw new Error(`2026 ${tid} player count mismatch!`);
  if (gotOv !== expOv) throw new Error(`2026 ${tid} overseas mismatch!`);
  totalRet26 += data.players.length;
  totalOv26 += gotOv;
  totalPurse26 += expAvail;
}
console.log(`2026 Retained Total: ${totalRet26} (expected 173), Overseas: ${totalOv26} (expected 49), Remaining Purse: ${totalPurse26}L (expected 23755L)`);

let totalRet25 = 0, totalOv25 = 0;
console.log('\n=== VALIDATING 2025 RETAINED SQUADS ===');
for (const [tid, data] of Object.entries(retained2025)) {
  const expPlayers = data.summary['No of Players'];
  const expOv = data.summary['No of Overseas Players'];
  const expAvail = data.summary['Salary cap available'];
  const gotOv = data.players.filter((p) => p.isOverseas).length;
  console.log(
    `  ${tid}: players=${data.players.length}/${expPlayers}, overseas=${gotOv}/${expOv}, rem=${expAvail}`
  );
  if (data.players.length !== expPlayers) throw new Error(`2025 ${tid} player count mismatch!`);
  if (gotOv !== expOv) throw new Error(`2025 ${tid} overseas mismatch!`);
  totalRet25 += data.players.length;
  totalOv25 += gotOv;
}
console.log(`2025 Retained Total: ${totalRet25} (expected 46), Overseas: ${totalOv25}`);

const { soldPlayers: sold2026, teams: teams2026 } = extractNextSoldPlayers('tmp_data/sold2026_next.txt');
const { soldPlayers: sold2025, teams: teams2025 } = extractNextSoldPlayers('tmp_data/sold2025_next.txt');

console.log('\nSold 2026:', sold2026.length, 'Sold 2025:', sold2025.length);

// Build lookup of known roles from 2025 + 2026 pools
const roleLookup = new Map();
for (const p of [...pool2025Raw, ...pool2026Raw]) {
  const key = normalizeName(`${p.firstName} ${p.surname}`);
  if (!roleLookup.has(key)) {
    roleLookup.set(key, {
      role: mapRole(p.roleRaw),
      bowl: mapBowlingGroup(p.bowlStyle),
      batHand: p.batHand,
      bowlStyle: p.bowlStyle,
      dob: p.dob,
      stateAssoc: p.stateAssoc,
      country: p.country,
      testCaps: p.testCaps,
      odiCaps: p.odiCaps,
      t20Caps: p.t20Caps,
      iplCaps: p.iplCaps,
    });
  }
}

function enrichIdentity(rawName, isOverseasHint) {
  const norm = normalizeName(rawName);
  const fromPool = roleLookup.get(norm);
  const fromKnown = KNOWN_RETAINED_ROLES[norm];
  const parts = rawName.trim().split(/\s+/);
  const firstName = parts[0] || rawName;
  const surname = parts.slice(1).join(' ') || '';

  return {
    slug: slugifyName(rawName),
    fullName: rawName.trim(),
    firstName,
    surname,
    nationality: fromPool?.country ?? (isOverseasHint ? 'Overseas' : 'India'),
    isOverseas: isOverseasHint,
    role: fromPool?.role ?? fromKnown?.role ?? 'ALL_ROUNDER',
    bowlingGroup: fromPool?.bowl ?? fromKnown?.bowl ?? 'NONE',
    batHand: fromPool?.batHand ?? fromKnown?.batHand ?? null,
    bowlStyle: fromPool?.bowlStyle ?? null,
    dob: fromPool?.dob ?? null,
    stateAssoc: fromPool?.stateAssoc ?? null,
    testCaps: fromPool?.testCaps ?? null,
    odiCaps: fromPool?.odiCaps ?? null,
    t20Caps: fromPool?.t20Caps ?? null,
    iplCaps: fromPool?.iplCaps ?? null,
    careerStats: VERIFIED_CAREER_STATS[norm] ?? null,
  };
}

function computeHeuristicValueLakhs(basePriceLakhs, isCapped, iplCaps, setNo, soldOutcomeLakhs) {
  // Game-generated valuation estimate based purely on verified auction metadata (never overrides stats)
  let val = basePriceLakhs;
  if (setNo <= 2) val = Math.max(val, basePriceLakhs * 3.5);
  else if (isCapped) val = Math.max(val, basePriceLakhs * 2.0);
  else val = Math.max(val, basePriceLakhs * 1.5);
  if (iplCaps && iplCaps >= 50) val = Math.round(val * 1.35);
  if (soldOutcomeLakhs) {
    val = Math.round((val * 0.4 + soldOutcomeLakhs * 0.6) / 5) * 5;
  }
  return Math.max(basePriceLakhs, Math.min(2500, Math.round(val / 5) * 5));
}

function buildSeasonExport(seasonId, poolRaw, retainedGrid, releasedGrid, soldArr, teamsSummary) {
  const soldByNorm = new Map();
  for (const s of soldArr) {
    soldByNorm.set(normalizeName(s.displayName), s);
  }

  const usedSlugs = new Set();
  const pool = poolRaw.map((p) => {
    const fullName = `${p.firstName} ${p.surname}`.replace(/\s+/g, ' ').trim();
    const norm = normalizeName(fullName);
    const isOverseas = p.country !== 'India';
    const isCapped = p.cappedStatus === 'Capped';
    const role = mapRole(p.roleRaw);
    const bowlingGroup = mapBowlingGroup(p.bowlStyle);
    const soldMatch = soldByNorm.get(norm);
    const soldLakhs = soldMatch ? Math.round(soldMatch.winningBid * 100) : null;

    let slug = slugifyName(fullName);
    if (usedSlugs.has(slug)) {
      const disambig = p.stateAssoc ? p.stateAssoc.toLowerCase().replace(/[^a-z0-9]/g, '') : `sr${p.srNo}`;
      slug = `${slug}-${disambig}`;
      if (usedSlugs.has(slug)) slug = `${slug}-${p.srNo}`;
    }
    usedSlugs.add(slug);

    return {
      slug,
      fullName,
      displayName: fullName,
      firstName: p.firstName,
      surname: p.surname,
      dateOfBirth: p.dob,
      nationality: p.country,
      stateAssociation: p.stateAssoc,
      isOverseas,
      isCapped,
      ageAtAuction: p.age,
      role,
      bowlingGroup,
      battingHand: p.batHand,
      bowlingStyle: p.bowlStyle,
      testCaps: p.testCaps,
      odiCaps: p.odiCaps,
      t20iCaps: p.t20Caps,
      iplCaps: p.iplCaps,
      serialNo: p.srNo,
      setNo: p.setNo,
      setCode: p.setCode,
      setCategory: mapSetCategory(p.setCode, isCapped),
      basePriceLakhs: p.basePriceLakhs,
      previousTeam: p.prevTeam ?? p.prevTeam2024 ?? null,
      previousSeasonMatches: p.prevMatches ?? p.prevMatches2024 ?? null,
      previousTeams: p.prevTeams ?? (p.prevTeam ? [p.prevTeam] : []),
      rtmEligibleTeam: p.rtmTeam ?? null,
      careerStats: VERIFIED_CAREER_STATS[norm] ?? null,
      estimatedValueLakhs: computeHeuristicValueLakhs(
        p.basePriceLakhs,
        isCapped,
        p.iplCaps,
        p.setNo,
        soldLakhs
      ),
      historicalOutcome: soldMatch
        ? {
            outcome: 'SOLD',
            winningFranchiseId: soldMatch.soldTeam.shortName,
            soldPriceLakhs: soldLakhs,
            rtmUsed: Boolean(soldMatch.rtmUsed),
            lotNo: soldMatch.lotNo ?? p.srNo,
          }
        : {
            outcome: 'UNSOLD',
            winningFranchiseId: null,
            soldPriceLakhs: null,
            rtmUsed: false,
            lotNo: p.srNo,
          },
    };
  });

  const retentions = [];
  const franchiseSummaries = {};
  for (const [fid, data] of Object.entries(retainedGrid)) {
    franchiseSummaries[fid] = {
      retainedCount: data.summary['No of Players'],
      overseasCount: data.summary['No of Overseas Players'],
      totalSpentLakhs: data.summary['Total money spent'],
      totalDeductionLakhs: data.summary['Total Retention Deduction'] ?? data.summary['Total money spent'],
      remainingPurseLakhs: data.summary['Salary cap available'],
    };
    for (const rp of data.players) {
      const id = enrichIdentity(rp.name, rp.isOverseas);
      retentions.push({
        franchiseId: fid,
        ...id,
        retentionStatus: rp.isTraded ? 'TRADED_IN' : 'RETAINED',
        acquisitionMethod: rp.isTraded ? 'TRADE' : 'RETENTION',
        contractValueLakhs: rp.deductionLakhs,
        tradeNotes: rp.isTraded ? `Official pre-auction trade into ${fid}` : null,
      });
    }
  }

  const released = [];
  if (releasedGrid) {
    for (const [fid, data] of Object.entries(releasedGrid)) {
      for (const rp of data.players) {
        const id = enrichIdentity(rp.name, rp.isOverseas);
        released.push({
          fromFranchiseId: fid,
          ...id,
          deductionLakhs: rp.deductionLakhs,
        });
      }
    }
  }

  return {
    seasonId,
    generatedAt: new Date().toISOString(),
    pool,
    retentions,
    released,
    franchiseSummaries,
    officialPostAuctionTeams: teamsSummary,
  };
}

fs.mkdirSync('src/data/official', { recursive: true });
const out2026 = buildSeasonExport('IPL_2026_MINI', pool2026Raw, retained2026, released2026, sold2026, teams2026);
const out2025 = buildSeasonExport('IPL_2025_MEGA', pool2025Raw, retained2025, null, sold2025, teams2025);

fs.writeFileSync('src/data/official/ipl_2026.json', JSON.stringify(out2026, null, 2));
fs.writeFileSync('src/data/official/ipl_2025.json', JSON.stringify(out2025, null, 2));

console.log('\nWrote src/data/official/ipl_2026.json:', {
  pool: out2026.pool.length,
  retentions: out2026.retentions.length,
  released: out2026.released.length,
  sold: out2026.pool.filter((p) => p.historicalOutcome.outcome === 'SOLD').length,
});
console.log('Wrote src/data/official/ipl_2025.json:', {
  pool: out2025.pool.length,
  retentions: out2025.retentions.length,
  sold: out2025.pool.filter((p) => p.historicalOutcome.outcome === 'SOLD').length,
});
