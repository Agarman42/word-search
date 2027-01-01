import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

interface LetterWheelProps {
  letters: readonly string[];
  path: readonly number[];
  disabled?: boolean;
  shakeKey?: number;
  onDown: (index: number) => void;
  onEnter: (index: number) => void;
  onNudge: () => void;
  onUp: () => void;
  onType: (index: number) => void;
}

function polar(index: number, count: number): { x: number; y: number } {
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
  return {
    x: 50 + 38 * Math.cos(angle),
    y: 50 + 38 * Math.sin(angle),
  };
}

export function LetterWheel({
  letters,
  path,
  disabled,
  shakeKey = 0,
  onDown,
  onEnter,
  onNudge,
  onUp,
  onType,
}: LetterWheelProps) {
  const faceRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; nudged: boolean } | null>(null);

  useEffect(() => {
    const face = faceRef.current;
    if (!face) return;
    const block = (event: TouchEvent) => event.preventDefault();
    face.addEventListener('touchmove', block, { passive: false });
    return () => face.removeEventListener('touchmove', block);
  }, []);

  useEffect(() => {
    const face = faceRef.current;
    if (!face || shakeKey === 0) return;
    face.classList.remove('is-shake');
    void face.offsetWidth;
    face.classList.add('is-shake');
  }, [shakeKey]);

  const hitIndex = (clientX: number, clientY: number): number | null => {
    const face = faceRef.current;
    if (!face) return null;
    let bestIndex: number | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    const nodes = face.querySelectorAll<HTMLElement>('[data-wheel-index]');
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const rect = node.getBoundingClientRect();
      const dist = Math.hypot(clientX - (rect.left + rect.width / 2), clientY - (rect.top + rect.height / 2));
      const index = Number(node.dataset.wheelIndex);
      if (Number.isNaN(index) || dist > rect.width / 2 || dist >= bestDist) continue;
      bestDist = dist;
      bestIndex = index;
    }
    return bestIndex;
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return;
    dragRef.current = null;
    onUp();
  };

  const points = path
    .map((index) => {
      const point = polar(index, letters.length);
      return `${point.x},${point.y}`;
    })
    .join(' ');

  return (
    <div
      ref={faceRef}
      className="wheel-face"
      role="group"
      aria-label="Letter wheel. Drag across letters or type a word."
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (disabled || event.button !== 0) return;
        const index = hitIndex(event.clientX, event.clientY);
        if (index == null) return;
        event.preventDefault();
        faceRef.current?.setPointerCapture(event.pointerId);
        dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, nudged: false };
        onDown(index);
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        if (!drag.nudged && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 12) {
          drag.nudged = true;
          onNudge();
        }
        const index = hitIndex(event.clientX, event.clientY);
        if (index == null) return;
        onEnter(index);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="wheel-ring" aria-hidden="true" />
      <svg className="wheel-svg" viewBox="0 0 100 100" aria-hidden="true">
        {path.length > 1 && (
          <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      {letters.map((letter, index) => {
        const point = polar(index, letters.length);
        const onPath = path.includes(index);
        const atEnd = path[path.length - 1] === index;
        return (
          <button
            key={letter}
            type="button"
            className={`wheel-letter${onPath ? ' is-on' : ''}${atEnd ? ' is-end' : ''}`}
            style={{ left: `${point.x}%`, top: `${point.y}%` }}
            data-wheel-letter={letter}
            data-wheel-index={index}
            aria-label={`Letter ${letter}`}
            aria-pressed={onPath}
            disabled={disabled}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.stopPropagation();
              if (!disabled) onType(index);
            }}
          >
            {letter}
          </button>
        );
      })}
    </div>
  );
}
