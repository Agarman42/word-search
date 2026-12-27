import type { Cell, GameRecord } from '../types';
import { APP_NAME } from './brand';
import { formatTime } from './gameLogic';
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

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#140f24');
    bg.addColorStop(0.55, '#1c1433');
    bg.addColorStop(1, '#2e1064');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(139, 92, 246, 0.22)';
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

    const statsY = 820;
    const time = formatTime(record.timeMs);
    const flawless = record.wrongAttempts === 0;
    ctx.fillStyle = '#f4f1ff';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(time, w / 2, statsY);
    ctx.fillStyle = '#a78bfa';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('TIME', w / 2, statsY + 28);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px system-ui, sans-serif';
    const miss = flawless
      ? 'Flawless'
      : `${record.wrongAttempts} miss${record.wrongAttempts === 1 ? '' : 'es'}`;
    ctx.fillText(miss, w / 2, statsY + 68);
    if (streak > 0) {
      ctx.fillStyle = '#fde68a';
      ctx.fillText(`${streak}-day streak`, w / 2, statsY + 102);
    }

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
