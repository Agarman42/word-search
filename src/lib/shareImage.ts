import type { Cell, GameRecord } from '../types';
import { APP_NAME } from './brand';
import { formatTime } from './gameLogic';
import { isFlawlessResult } from './microcopy';
import { todayString } from './rng';
import { shareTileColor } from './shareGrid';

export interface ShareFoundPath {
  word: string;
  cells: Cell[];
  color: string;
}

export interface ShareBoardSnapshot {
  grid: string[][];
  found: ShareFoundPath[];
  categoryLabel: string;
}

export function shareMissColumn(record: Pick<GameRecord, 'wrongAttempts' | 'usedHint' | 'revealed'>): { value: string; label: string } {
  if (isFlawlessResult(record)) return { value: 'Flawless', label: 'FLAWLESS' };
  return { value: String(record.wrongAttempts), label: 'MISSES' };
}

export function foundCellKeys(found: ShareFoundPath[]): Set<string> {
  const keys = new Set<string>();
  for (const path of found) {
    for (const c of path.cells) keys.add(`${c.row},${c.col}`);
  }
  return keys;
}

export function foundWordLengths(snapshot?: ShareBoardSnapshot | null): number[] {
  return (snapshot?.found ?? []).map((path) => path.word.length || path.cells.length);
}

/** Build a spoiler-free share PNG: emoji-style result grid, no board letters. */
export async function renderShareImage(
  record: GameRecord,
  dailyNumber?: number,
  streak = 0,
  snapshot?: ShareBoardSnapshot | null,
): Promise<Blob | null> {
  try {
    const canvas = document.createElement('canvas');
    const w = 720;
    const h = 980;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const accent = cssToken('--accent', '#7c3aed');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#140f24');
    bg.addColorStop(0.55, mixHex('#140f24', accent, 0.42));
    bg.addColorStop(1, mixHex('#140f24', accent, 0.68));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = hexToRgba(accent, 0.22);
    ctx.beginPath();
    ctx.arc(w * 0.82, 70, 170, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f4f1ff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(APP_NAME, w / 2, 88);

    ctx.fillStyle = '#c4b5fd';
    ctx.font = '600 22px system-ui, sans-serif';
    const subtitle = dailyNumber
      ? `Daily #${dailyNumber}${snapshot?.categoryLabel ? ` · ${snapshot.categoryLabel}` : ''}`
      : snapshot?.categoryLabel ?? record.category;
    ctx.fillText(subtitle, w / 2, 126);

    const lengths = foundWordLengths(snapshot);
    const rows = lengths.length ? lengths : Array.from({ length: record.wordCount }, () => 4);
    const tile = 22;
    const gap = 6;
    const maxLen = Math.max(...rows, 1);
    const gridW = maxLen * tile + (maxLen - 1) * gap;
    const startX = (w - gridW) / 2;
    let y = 168;
    rows.forEach((len, i) => {
      const rowW = len * tile + (len - 1) * gap;
      const x0 = startX + (gridW - rowW) / 2;
      ctx.fillStyle = shareTileColor(i);
      for (let c = 0; c < len; c++) {
        roundRect(ctx, x0 + c * (tile + gap), y, tile, tile, 5);
        ctx.fill();
      }
      y += tile + gap;
    });

    const isPastDaily = !!record.dailyDate && record.dailyDate !== todayString();
    ctx.fillStyle = '#a78bfa';
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText(
      isPastDaily ? 'Same puzzle for everyone that day.' : 'Same puzzle for everyone today.',
      w / 2,
      Math.min(y + 28, 760),
    );

    const statsY = 800;
    const time = formatTime(record.timeMs);
    const columns: { value: string; label: string }[] = [
      { value: time, label: 'TIME' },
      shareMissColumn(record),
    ];
    if (streak > 0) columns.push({ value: String(streak), label: 'STREAK' });
    const span = w / (columns.length + 1);
    columns.forEach((column, index) => {
      const x = span * (index + 1);
      ctx.fillStyle = '#f4f1ff';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(column.value, x, statsY);
      ctx.fillStyle = '#c4b5fd';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText(column.label, x, statsY + 28);
    });

    ctx.fillStyle = '#c4b5fd';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText('WordSeek · Swipe. Find. Master.', w / 2, 948);

    return await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/png');
    });
  } catch {
    return null;
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cssToken(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^#([0-9a-f]{6})$/i.test(value) ? value : fallback;
}

function hexChannels(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function mixHex(from: string, to: string, amount: number): string {
  const a = hexChannels(from);
  const b = hexChannels(to);
  const mix = a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexChannels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
