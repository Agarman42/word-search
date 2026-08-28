import type { Cell, GameRecord } from '../types';
import { APP_NAME } from './brand';
import { formatTime } from './gameLogic';
import { ribbonWidthPercent } from './selectionStroke';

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

function strokeRibbon(
  ctx: CanvasRenderingContext2D,
  cells: Cell[],
  ox: number,
  oy: number,
  cell: number,
  color: string,
  width: number,
) {
  if (cells.length === 0) return;
  ctx.beginPath();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let i = 0; i < cells.length; i++) {
    const x = ox + (cells[i].col + 0.5) * cell;
    const y = oy + (cells[i].row + 0.5) * cell;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  if (cells.length === 1) {
    ctx.arc(
      ox + (cells[0].col + 0.5) * cell,
      oy + (cells[0].row + 0.5) * cell,
      width / 2,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }
  ctx.stroke();
}

/** Build a shareable PNG of this puzzle’s found paths. */
export async function renderShareImage(
  record: GameRecord,
  dailyNumber?: number,
  streak = 0,
  snapshot?: ShareBoardSnapshot | null,
): Promise<Blob | null> {
  try {
    const canvas = document.createElement('canvas');
    const w = 720;
    const h = 900;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const paper = '#fffaf3';
    const ink = '#1c1914';
    const muted = '#6b6570';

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
    ctx.fillText(APP_NAME, w / 2, 64);

    ctx.fillStyle = '#c4b5fd';
    ctx.font = '600 22px system-ui, sans-serif';
    const subtitle = dailyNumber
      ? `Daily #${dailyNumber}${snapshot?.categoryLabel ? ` · ${snapshot.categoryLabel}` : ''}`
      : snapshot?.categoryLabel ?? record.category;
    ctx.fillText(subtitle, w / 2, 98);

    const grid = snapshot?.grid;
    const n = grid?.length ?? record.gridSize ?? 10;
    const maxBoard = 500;
    const cell = Math.floor(maxBoard / n);
    const board = cell * n;
    const ox = (w - board) / 2;
    const oy = 124;

    ctx.fillStyle = paper;
    roundRect(ctx, ox - 14, oy - 14, board + 28, board + 28, 22);
    ctx.fill();

    if (grid) {
      ctx.strokeStyle = 'rgba(28, 25, 20, 0.1)';
      ctx.lineWidth = 1;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          ctx.strokeRect(ox + c * cell + 0.5, oy + r * cell + 0.5, cell - 1, cell - 1);
        }
      }
    }

    const ribbonPx = (ribbonWidthPercent(n) / 100) * board;
    if (snapshot?.found.length) {
      for (const path of snapshot.found) {
        strokeRibbon(ctx, path.cells, ox, oy, cell, path.color, ribbonPx);
      }
    }

    if (grid) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fontPx = Math.max(9, Math.floor(cell * 0.48));
      ctx.font = `700 ${fontPx}px system-ui, sans-serif`;
      const marked = foundCellKeys(snapshot?.found ?? []);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const letter = grid[r][c];
          const onPath = marked.has(`${r},${c}`);
          ctx.fillStyle = onPath ? ink : muted;
          ctx.fillText(letter, ox + (c + 0.5) * cell, oy + (r + 0.5) * cell + 0.5);
        }
      }
    }

    const statsY = oy + board + 70;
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
    ctx.fillText('WordSeek · Swipe. Find. Master.', w / 2, 868);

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
