import { motion } from 'framer-motion';
import { Eraser, Printer, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useCredits } from '../../hooks/useAppConfig';
import { coloringPage, coloringSheet, type ColoringSheet } from '../../services/activityPages';
import { creditsMissing, refreshCredits } from '../../services/appConfig';
import { downloadImage } from '../../services/download';
import { floodFill, hexToRgb, wallsFrom } from '../../services/fill';
import { printImage } from '../../services/print';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { DownloadButton } from '../ui/DownloadButton';
import { ReportButton } from '../ui/ReportButton';
import { ShareButton } from '../ui/ShareButton';
import { coloringSharePack } from '../../services/share';
import { playSound } from '../../services/sound';
import { useT } from '../../hooks/useLang';

/** 24 colors in rainbow order (light and dark shades) – 6 per row on phones, 4 per row beside the page on big screens. */
const PALETTE = [
  { hex: '#ef4444', name: 'color.red' },
  { hex: '#b91c1c', name: 'color.darkRed' },
  { hex: '#f9a8d4', name: 'color.lightPink' },
  { hex: '#ec4899', name: 'color.pink' },
  { hex: '#fdba74', name: 'color.peach' },
  { hex: '#fb923c', name: 'color.orange' },
  { hex: '#fef08a', name: 'color.lightYellow' },
  { hex: '#facc15', name: 'color.yellow' },
  { hex: '#ca8a04', name: 'color.gold' },
  { hex: '#86efac', name: 'color.lightGreen' },
  { hex: '#22c55e', name: 'color.green' },
  { hex: '#15803d', name: 'color.darkGreen' },
  { hex: '#14b8a6', name: 'color.turquoise' },
  { hex: '#38bdf8', name: 'color.skyBlue' },
  { hex: '#2563eb', name: 'color.blue' },
  { hex: '#1e3a8a', name: 'color.darkBlue' },
  { hex: '#c4b5fd', name: 'color.lightPurple' },
  { hex: '#7c3aed', name: 'color.purple' },
  { hex: '#fcd9b6', name: 'color.beige' },
  { hex: '#a16207', name: 'color.brown' },
  { hex: '#78350f', name: 'color.darkBrown' },
  { hex: '#d1d5db', name: 'color.lightGray' },
  { hex: '#6b7280', name: 'color.gray' },
  { hex: '#111827', name: 'color.black' },
] as const;
const ERASER = '#ffffff';
const MAX_UNDO = 20;

/** Tap-to-color on screen ("דלי צבע") + print / download of the empty or the colored page. */
export function ColoringBoard({ hero }: { hero: Hero }) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wallsRef = useRef<Uint8Array | null>(null);
  const cleanRef = useRef<ImageData | null>(null);
  const undoRef = useRef<ImageData[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [color, setColor] = useState<string>('#facc15'); // yellow
  const [undoCount, setUndoCount] = useState(0);
  const [splash, setSplash] = useState<{ x: number; y: number; color: string; id: number } | null>(null);

  const [sheet, setSheet] = useState<ColoringSheet | null>(null);
  const W = sheet?.width ?? 1024;
  const H = sheet?.height ?? 1024;

  useEffect(() => {
    let alive = true;
    coloringSheet(hero)
      .then((result) => alive && setSheet(result))
      .catch(() => alive && setFailed(true))
      .finally(() => void refreshCredits());
    return () => {
      alive = false;
    };
  }, [hero]);

  // Draw once the canvas has the sheet's size (set by React from `sheet`).
  useEffect(() => {
    if (!sheet) return;
    let alive = true;
    const img = new Image();
    img.onload = () => {
      const ctx = canvasRef.current?.getContext('2d', { willReadFrequently: true });
      if (!ctx || !alive) return;
      ctx.drawImage(img, 0, 0, sheet.width, sheet.height);
      const data = ctx.getImageData(0, 0, sheet.width, sheet.height);
      cleanRef.current = data;
      wallsRef.current = wallsFrom(data.data);
      undoRef.current = [];
      setUndoCount(0);
      setReady(true);
    };
    img.onerror = () => alive && setFailed(true);
    img.src = sheet.url;
    return () => {
      alive = false;
    };
  }, [sheet]);

  const ctx = () => canvasRef.current?.getContext('2d', { willReadFrequently: true }) ?? null;

  const onTap = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = ctx();
    const walls = wallsRef.current;
    const el = canvasRef.current;
    if (!c || !walls || !el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const image = c.getImageData(0, 0, W, H);
    const before = new ImageData(new Uint8ClampedArray(image.data), W, H);
    if (floodFill(image.data, walls, W, H, x, y, hexToRgb(color)) === 0) return;
    undoRef.current = [...undoRef.current.slice(-(MAX_UNDO - 1)), before];
    setUndoCount(undoRef.current.length);
    c.putImageData(image, 0, 0);
    playSound('splash');
    setSplash({ x: e.clientX - rect.left, y: e.clientY - rect.top, color, id: Date.now() });
  };

  const undo = () => {
    const last = undoRef.current.pop();
    if (last) ctx()?.putImageData(last, 0, 0);
    setUndoCount(undoRef.current.length);
  };

  const restart = () => {
    if (!cleanRef.current) return;
    const current = ctx()?.getImageData(0, 0, W, H);
    if (current) undoRef.current = [...undoRef.current.slice(-(MAX_UNDO - 1)), current];
    setUndoCount(undoRef.current.length);
    ctx()?.putImageData(cleanRef.current, 0, 0);
  };

  const colored = () => canvasRef.current?.toDataURL('image/png') ?? '';
  // The free traced page (wide sheet) was used because there were no credits for the AI version.
  const credits = useCredits();
  const simpleForLackOfCredits = Boolean(sheet && sheet.width !== 1024 && credits !== null && creditsMissing(1) > 0);

  return (
    <>
      {simpleForLackOfCredits && (
        <p role="status" className="mb-3 rounded-2xl bg-lab-yellow/30 p-3 text-center font-bold">
          {t('coloring.simpleNoCredits')}
        </p>
      )}
    <div className="flex flex-col gap-4 lg:flex-row-reverse lg:items-start">
      {/* Palette (to the side on big screens, below the picture on phones) */}
      <div className="card-comic order-last flex flex-col gap-3 p-3 lg:order-none lg:w-64">
        <p className="text-center text-lg font-black">{t('coloring.pick')}</p>
        <div className="grid grid-cols-6 gap-2 lg:grid-cols-4" role="radiogroup" aria-label={t('coloring.colors')}>
          {PALETTE.map((p) => (
            <motion.button
              key={p.hex}
              type="button"
              role="radio"
              aria-checked={color === p.hex}
              aria-label={t(p.name)}
              onClick={() => setColor(p.hex)}
              whileTap={{ scale: 0.85 }}
              animate={{ scale: color === p.hex ? 1.15 : 1 }}
              className={`aspect-square min-h-[44px] w-full rounded-full border-[3px] shadow-pop-sm ${color === p.hex ? 'border-lab-ink ring-4 ring-lab-purple/40' : 'border-lab-ink/40'}`}
              style={{ background: p.hex }}
            />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button3D variant={color === ERASER ? 'purple' : 'white'} onClick={() => setColor(ERASER)} aria-label={t('coloring.eraser')} className="px-2">
            <Eraser className="size-6" aria-hidden />
          </Button3D>
          <Button3D variant="white" onClick={undo} disabled={undoCount === 0} aria-label={t('coloring.undo')} className="px-2">
            <Undo2 className="size-6" aria-hidden />
          </Button3D>
          <Button3D variant="white" onClick={restart} disabled={!ready} aria-label={t('coloring.restart')} className="px-2">
            <RotateCcw className="size-6" aria-hidden />
          </Button3D>
        </div>
        <div className="flex flex-col gap-2 border-t-2 border-dashed border-lab-ink/20 pt-3">
          <Button3D variant="green" disabled={!ready} onClick={() => printImage(colored(), t('coloring.myDrawing', { name: hero.name }))}>
            <Printer className="size-6" aria-hidden />
            {t('coloring.printMine')}
          </Button3D>
          <Button3D variant="yellow" disabled={!ready} onClick={async () => printImage(await coloringPage(hero), t('coloring.blankTitle', { name: hero.name }))}>
            <Printer className="size-6" aria-hidden />
            {t('coloring.printBlank')}
          </Button3D>
          <DownloadButton label={t('coloring.download')} disabled={!ready} onDownload={() => downloadImage(colored(), t('coloring.myDrawing', { name: hero.name }))} />
          <ShareButton label={t('coloring.share')} getPack={() => coloringSharePack(hero)} className="w-full" />
          <ReportButton getReport={() => ({ what: 'coloring', name: hero.name, image: sheet?.url })} className="w-full" />
        </div>
      </div>

      {/* The page */}
      <div className="relative mx-auto w-full flex-1" style={{ maxWidth: `min(100%, calc((100svh - 200px) * ${(W / H).toFixed(3)}))` }}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={onTap}
          aria-label={t('coloring.boardLabel', { name: hero.name })}
          className="h-auto w-full cursor-crosshair touch-none rounded-3xl border-4 border-lab-ink bg-white shadow-soft"
        />
        {splash && (
          <motion.span
            key={splash.id}
            aria-hidden
            className="pointer-events-none absolute size-16 rounded-full"
            style={{ left: splash.x - 32, top: splash.y - 32, background: splash.color, mixBlendMode: 'multiply' }}
            initial={{ scale: 0.2, opacity: 0.7 }}
            animate={{ scale: 2.2, opacity: 0 }}
            transition={{ duration: 0.5 }}
          />
        )}
        {!ready && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-3xl bg-white/90 text-xl font-black">
            {failed ? (
              <span>{t('coloring.failed')}</span>
            ) : (
              <>
                <motion.span className="text-6xl" animate={{ rotate: [0, -15, 15, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} aria-hidden>
                  🖍️
                </motion.span>
                {t('coloring.preparing')}
              </>
            )}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
