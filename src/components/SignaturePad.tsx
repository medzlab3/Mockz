import React, { useEffect, useRef, useState } from 'react';

interface SignaturePadProps {
  value?: string | null;
  onChange: (dataUrl: string | null) => void;
  label?: string;
  height?: number;
}

/** Zone de signature manuscrite (tactile ou souris) exportée en PNG. */
export const SignaturePad: React.FC<SignaturePadProps> = ({
  value,
  onChange,
  label = 'Signature manuscrite',
  height = 110
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(Boolean(value));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111111';
    if (value) {
      const img = new Image();
      img.onload = () => {
        try {
          ctx.drawImage(img, 0, 0, rect.width, rect.height);
        } catch {
          /* ignore */
        }
      };
      img.src = value;
    }
  }, [value, height]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    lastRef.current = pos(e);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    const last = lastRef.current;
    const p = pos(e);
    if (!ctx || !last) return;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastRef.current = p;
  };

  const end = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setHasInk(true);
    try {
      onChange(canvas.toDataURL('image/png'));
    } catch {
      onChange(null);
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
    onChange(null);
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-dark-300">{label}</span>
        <button
          type="button"
          onClick={clear}
          disabled={!hasInk && !value}
          className="h-7 rounded-lg border border-dark-700 px-2 text-[10px] font-semibold text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300 disabled:opacity-35"
        >
          Effacer
        </button>
      </div>
      <canvas
        ref={canvasRef}
        aria-label={label}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
        onPointerCancel={end}
        style={{ height, width: '100%', touchAction: 'none' }}
        className="mt-1 block cursor-crosshair rounded-xl border border-dark-700/70 bg-white"
      />
    </div>
  );
};

export default SignaturePad;
