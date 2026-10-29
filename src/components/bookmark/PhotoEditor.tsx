import { JPEG_QUALITY, PHOTO_STD_PX } from "@/lib/bookmarks/photo-format";
import { useCallback, useEffect, useRef, useState } from "react";

const SIZE = PHOTO_STD_PX;

export function PhotoEditor({
  file,
  onCancel,
  onDone,
}: {
  file: File;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setLoaded(true);
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    // Pixel reali fino agli angoli: il cerchio è solo visivo (CSS rounded-full)
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, SIZE, SIZE);
    const base = SIZE / Math.min(img.width, img.height);
    const scale = base * zoom;
    const w = img.width * scale;
    const h = img.height * scale;
    // Lo spostamento è in pixel di schermo: si converte nella scala del canvas
    const k = SIZE / (canvas.clientWidth || SIZE);
    ctx.drawImage(img, (SIZE - w) / 2 + offset.x * k, (SIZE - h) / 2 + offset.y * k, w, h);
  }, [zoom, offset]);

  useEffect(() => {
    if (loaded) draw();
  }, [loaded, draw]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    setOffset({ x: d.ox + (e.clientX - d.x), y: d.oy + (e.clientY - d.y) });
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  const save = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (blob) onDone(blob);
      },
      "image/jpeg",
      JPEG_QUALITY,
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-white/70">Trascina per spostare, usa lo zoom per ritagliare.</p>
      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className="h-48 w-48 cursor-grab touch-none rounded-full border border-white/25 bg-black/40 active:cursor-grabbing"
        />
      </div>
      <label className="block text-xs text-white/70">
        Zoom
        <input
          type="range"
          min={1}
          max={4}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="panel-range mt-1"
        />
      </label>
      <div className="flex gap-2">
        <button type="button" className="panel-btn flex-1" onClick={save}>
          Usa foto
        </button>
        <button type="button" className="panel-btn-ghost flex-1" onClick={onCancel}>
          Annulla
        </button>
      </div>
    </div>
  );
}
