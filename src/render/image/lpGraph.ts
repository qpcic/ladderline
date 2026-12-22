import { absoluteLp, formatRank, TIERS } from '../../core/rank.ts';
import type { PlayerMatchRow } from '../../db/repo.ts';
import { C, createCanvas, ensureFonts, font, rounded } from './canvas.ts';

/** LP-over-games chart on tier/division bands. */

const W = 1120;
const H = 580;
const PL = 150,
  PR = 48,
  PT = 104,
  PB = 56;

export const TIER_COLOR: Record<string, string> = {
  IRON: '#7a7272',
  BRONZE: '#a8714f',
  SILVER: '#a9b4c0',
  GOLD: '#e0b552',
  PLATINUM: '#4fb6b2',
  EMERALD: '#34c27a',
  DIAMOND: '#7898ff',
  MASTER: '#c06be0',
  GRANDMASTER: '#ec5a52',
  CHALLENGER: '#f6d27a',
};
const DIVS = ['IV', 'III', 'II', 'I'];
const title = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

export function rankAt(abs: number): { tier: string; division: string; lp: number } {
  if (abs >= 2800) return { tier: 'MASTER', division: 'I', lp: abs - 2800 };
  const a = Math.max(0, abs);
  return { tier: TIERS[Math.floor(a / 400)]!, division: DIVS[Math.floor((a % 400) / 100)]!, lp: a % 100 };
}

export interface GraphPoint {
  abs: number;
  win: boolean | null;
  at: number;
  label?: string;
}

/** Turn stored games into plot points; prepends the pre-first-game LP when known. */
export function pointsFromHistory(rows: PlayerMatchRow[]): GraphPoint[] {
  const pts: GraphPoint[] = [];
  const usable = rows.filter((r) => r.tier_after && !(r.note === 'batched' && r.lp_delta === null));
  const first = usable[0];
  if (first && first.lp_delta !== null && first.note !== 'placement') {
    const after = absoluteLp({ tier: first.tier_after!, division: first.div_after ?? '', lp: first.lp_after ?? 0 });
    pts.push({ abs: after - first.lp_delta, win: null, at: first.game_end - 1 });
  }
  for (const r of usable) {
    pts.push({ abs: absoluteLp({ tier: r.tier_after!, division: r.div_after ?? '', lp: r.lp_after ?? 0 }), win: !!r.win, at: r.game_end });
  }
  return pts;
}

export interface GraphOptions {
  name: string;
  queueLabel: string;
  tz: string;
  /** all games in the window incl. ones without LP, for the W/L strip */
  results: boolean[];
}

/**
 * A gently curved path through the points: monotone cubic (Fritsch–Carlson), so the curve never
 * bulges above or below the real LP between two games.
 */
function smoothPath(
  ctx: { moveTo(x: number, y: number): void; bezierCurveTo(a: number, b: number, c: number, d: number, e: number, f: number): void },
  xs: number[],
  ys: number[],
) {
  const n = xs.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1]! - ys[i]!) / (xs[i + 1]! - xs[i]!));
  const m: number[] = [d[0]!];
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1]! * d[i]! <= 0 ? 0 : (d[i - 1]! + d[i]!) / 2);
  m.push(d[n - 2]!);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / d[i]!,
      b = m[i + 1]! / d[i]!,
      h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i]!;
      m[i + 1] = t * b * d[i]!;
    }
  }
  // SOFT < 1 pulls the handles in: mostly straight lines with gently rounded turns
  const SOFT = 0.45;
  ctx.moveTo(xs[0]!, ys[0]!);
  for (let i = 0; i < n - 1; i++) {
    const dx = ((xs[i + 1]! - xs[i]!) / 3) * SOFT;
    // handles move along the chord blended with the tangent, so straight runs stay straight
    const chord = (ys[i + 1]! - ys[i]!) / (xs[i + 1]! - xs[i]!);
    const m0 = (m[i]! + chord) / 2,
      m1 = (m[i + 1]! + chord) / 2;
    ctx.bezierCurveTo(xs[i]! + dx, ys[i]! + m0 * dx, xs[i + 1]! - dx, ys[i + 1]! - m1 * dx, xs[i + 1]!, ys[i + 1]!);
  }
}

const tierOf = (abs: number) => (abs >= 2800 ? 'MASTER' : TIERS[Math.floor(Math.max(0, abs) / 400)]!);
const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/**
 * LP over games, drawn like a stats-site rank graph: one continuous line coloured by the tier it is
 * in (the colour switches exactly at each tier line), dashed tier and division lines labelled with
 * the rank, a soft fill under the line, and no per-game dots.
 */
export function renderLpGraph(pts: GraphPoint[], o: GraphOptions): Buffer {
  ensureFonts();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  const net = pts.length >= 2 ? pts[pts.length - 1]!.abs - pts[0]!.abs : 0;
  const wins = o.results.filter(Boolean).length;
  const losses = o.results.length - wins;

  // ---- header ----
  ctx.fillStyle = C.text;
  ctx.font = font(700, 26);
  ctx.fillText(o.name, 28, 44);
  ctx.fillStyle = C.sub;
  ctx.font = font(400, 16);
  const wr = o.results.length ? Math.round((wins / o.results.length) * 100) : 0;
  ctx.fillText(`${o.queueLabel} · last ${o.results.length} game${o.results.length === 1 ? '' : 's'} · ${wins}W ${losses}L · ${wr}% WR`, 28, 70);
  ctx.textAlign = 'right';
  ctx.font = font(700, 30);
  ctx.fillStyle = net > 0 ? C.win : net < 0 ? C.loss : C.text;
  ctx.fillText(`${net > 0 ? '▲' : net < 0 ? '▼' : ''} ${Math.abs(net)} LP`, W - 28, 46);
  ctx.textAlign = 'left';

  const pw = W - PL - PR,
    ph = H - PT - PB;
  if (pts.length < 2) {
    ctx.fillStyle = C.sub;
    ctx.font = font(600, 20);
    ctx.textAlign = 'center';
    ctx.fillText('Not enough recorded games yet: play a few ranked games while tracked.', W / 2, PT + ph / 2);
    return canvas.toBuffer('image/png');
  }

  // ---- scales ----
  let lo = Math.min(...pts.map((p) => p.abs)),
    hi = Math.max(...pts.map((p) => p.abs));
  const span = Math.max(160, hi - lo);
  const padY = span * 0.14;
  lo = Math.floor((lo - padY) / 10) * 10;
  hi = Math.ceil((lo + span + 2 * padY) / 10) * 10;
  const X = (i: number) => PL + (i / (pts.length - 1)) * pw;
  const Y = (abs: number) => PT + ph - ((abs - lo) / (hi - lo)) * ph;

  // ---- guide lines: every tier edge, and every division when the range is small ----
  // division lines too, unless the graph spans so much that they would crowd it
  const showDivs = hi - lo <= 900;
  for (let b = Math.ceil(lo / 100) * 100; b <= hi; b += 100) {
    const isTier = b <= 2800 && b % 400 === 0;
    if (!isTier && (!showDivs || b > 2800)) continue;
    const y = Y(b);
    ctx.setLineDash(isTier ? [7, 7] : [3, 7]);
    ctx.strokeStyle = isTier ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PL, y);
    ctx.lineTo(PL + pw, y);
    ctx.stroke();
    ctx.setLineDash([]);
    const r = rankAt(b);
    const color = TIER_COLOR[r.tier] ?? C.sub;
    // rank text only, right-aligned against the graph: the tier name on a tier line, "Gold II" on a division line
    ctx.textAlign = 'right';
    ctx.fillStyle = isTier ? color : hexA(color, 0.75);
    ctx.font = font(isTier ? 700 : 600, isTier ? 15 : 13);
    const text = b >= 2800 ? 'Master' : isTier && !showDivs ? title(r.tier) : `${title(r.tier)} ${r.division}`;
    ctx.fillText(text, PL - 16, y + 5);
    ctx.textAlign = 'left';
  }

  // ---- area under the line, tinted by the current tier ----
  const last = pts[pts.length - 1]!;
  const nowColor = TIER_COLOR[tierOf(last.abs)] ?? '#8b97ff';
  const xs = pts.map((_, i) => X(i)),
    ys = pts.map((p) => Y(p.abs));
  const grad = ctx.createLinearGradient(0, PT, 0, PT + ph);
  grad.addColorStop(0, hexA(nowColor, 0.16));
  grad.addColorStop(1, hexA(nowColor, 0));
  ctx.beginPath();
  smoothPath(ctx, xs, ys);
  ctx.lineTo(xs[xs.length - 1]!, PT + ph);
  ctx.lineTo(xs[0]!, PT + ph);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // ---- the line: the same curve drawn once per tier, clipped to that tier's band, in its colour ----
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const bands: number[] = [];
  for (let e = Math.floor(lo / 400) * 400; e < Math.min(hi, 2800); e += 400) bands.push(e);
  if (hi > 2800) bands.push(2800);
  for (const e of bands) {
    const top = e >= 2800 ? hi + 100 : e + 400;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, Y(top) - (top >= hi ? 20 : 0), W, Y(e) - Y(top) + (e <= lo ? 20 : 0) + (top >= hi ? 20 : 0));
    ctx.clip();
    ctx.strokeStyle = TIER_COLOR[tierOf(e)] ?? '#8b97ff';
    ctx.beginPath();
    smoothPath(ctx, xs, ys);
    ctx.stroke();
    ctx.restore();
  }

  // ---- current rank at the end of the line ----
  ctx.font = font(700, 14);
  const label = formatRank(rankAt(last.abs));
  const lw = ctx.measureText(label).width + 16;
  const lx = Math.min(X(pts.length - 1) - lw / 2, PL + pw - lw);
  const ly = Math.max(PT, Y(last.abs) - 36);
  ctx.fillStyle = 'rgba(16,17,20,0.92)';
  rounded(ctx, lx, ly, lw, 24, 7);
  ctx.fill();
  ctx.strokeStyle = hexA(nowColor, 0.8);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = nowColor;
  ctx.fillText(label, lx + 8, ly + 17);

  // ---- x axis dates ----
  ctx.fillStyle = C.faint;
  ctx.font = font(400, 13);
  ctx.textAlign = 'center';
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: o.tz, day: 'numeric', month: 'short' });
  const ticks = Math.min(7, pts.length);
  let lastLabel = '';
  for (let k = 0; k < ticks; k++) {
    const i = Math.round((k / Math.max(1, ticks - 1)) * (pts.length - 1));
    const d = fmt.format(pts[i]!.at);
    if (d === lastLabel) continue;
    lastLabel = d;
    ctx.fillText(d, X(i), PT + ph + 26);
  }
  ctx.textAlign = 'left';
  return canvas.toBuffer('image/png');
}
