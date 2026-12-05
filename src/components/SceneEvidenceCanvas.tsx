import React, { useRef, useState } from 'react';
import { Crosshair, MoveHorizontal, RotateCcw, ScanLine, ZoomIn, ZoomOut } from 'lucide-react';
import type { ImageMetadata, PanelRecord, VisualTask } from '../shared/types';

interface SceneEvidenceCanvasProps {
  imageBase64: string;
  metadata: ImageMetadata;
  evidenceCoords?: VisualTask['evidenceCoords'];
  showGrid?: boolean;
  showDefects?: boolean;
  showEvidence?: boolean;
  initialSplitLens?: boolean;
  compactControls?: boolean;
  className?: string;
}

const DEFECT_COLORS: Record<string, string> = {
  dust: '#eab308',
  cracked: '#0284c7',
  broken: '#e11d48',
  discoloration: '#ea580c',
};

export const SceneEvidenceCanvas: React.FC<SceneEvidenceCanvasProps> = ({
  imageBase64,
  metadata,
  evidenceCoords = [],
  showGrid: initialGrid = false,
  showDefects: initialDefects = false,
  showEvidence: initialEvidence = true,
  initialSplitLens = false,
  compactControls = false,
  className = '',
}) => {
  const [showGrid, setShowGrid] = useState(initialGrid);
  const [showDefects, setShowDefects] = useState(initialDefects);
  const [showEvidence, setShowEvidence] = useState(initialEvidence);
  const [splitLens, setSplitLens] = useState(initialSplitLens);
  const [splitPct, setSplitPct] = useState(52);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredPanel, setHoveredPanel] = useState<PanelRecord | null>(null);
  const [lockedPanelId, setLockedPanelId] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const draggingSplitRef = useRef(false);
  const panningRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const activePanel =
    hoveredPanel || (lockedPanelId ? metadata.panels.find((p) => p.panelId === lockedPanelId) || null : null);

  const updateSplitFromClientX = (clientX: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(8, Math.min(92, pct)));
  };

  const handlePointerDownViewport = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom > 1 && !draggingSplitRef.current) {
      panningRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
    }
  };

  const handlePointerMoveViewport = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSplitRef.current) {
      updateSplitFromClientX(e.clientX);
      return;
    }
    if (panningRef.current.active && zoom > 1) {
      const dx = e.clientX - panningRef.current.startX;
      const dy = e.clientY - panningRef.current.startY;
      setPan({ x: panningRef.current.origX + dx, y: panningRef.current.origY + dy });
    }
  };

  const handlePointerUpViewport = () => {
    draggingSplitRef.current = false;
    panningRef.current.active = false;
  };

  const adjustZoom = (next: number) => {
    const clamped = Math.max(1, Math.min(3, Number(next.toFixed(2))));
    setZoom(clamped);
    if (clamped === 1) setPan({ x: 0, y: 0 });
  };

  const clipId = `xray-clip-${metadata.imageId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const clipX = (splitPct / 100) * metadata.width;

  return (
    <div className={`flex flex-col gap-2.5 ${className}`}>
      {/* Optical Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !splitLens;
              setSplitLens(next);
              if (next) {
                setShowGrid(true);
                setShowDefects(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all whitespace-nowrap shrink-0 ${
              splitLens
                ? 'bg-[#EA580C] border-[#EA580C] text-white shadow-xs'
                : 'bg-white border-[#18110E]/12 text-[#4A3A30] hover:border-[#EA580C]/40 hover:text-[#18110E]'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            X-Ray Split Lens
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 ${
              showGrid
                ? 'bg-[#FFF3E6] border-[#FDBA74] text-[#9A3412]'
                : 'bg-white border-[#18110E]/12 text-[#5C4D44] hover:text-[#18110E]'
            }`}
          >
            Grid
          </button>

          <button
            type="button"
            onClick={() => setShowDefects((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 ${
              showDefects
                ? 'bg-[#FEF9C3] border-[#FACC15] text-[#422006]'
                : 'bg-white border-[#18110E]/12 text-[#5C4D44] hover:text-[#18110E]'
            }`}
          >
            Defects
          </button>

          {evidenceCoords.length > 0 && (
            <button
              type="button"
              onClick={() => setShowEvidence((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 ${
                showEvidence
                  ? 'bg-[#FFE4E8] border-[#FB7185] text-[#9F1239]'
                  : 'bg-white border-[#18110E]/12 text-[#5C4D44] hover:text-[#18110E]'
              }`}
            >
              Evidence ({evidenceCoords.length})
            </button>
          )}
        </div>

        {!compactControls && (
          <div className="flex items-center gap-1 rounded-lg border border-[#18110E]/10 bg-white p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => adjustZoom(zoom - 0.5)}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="p-1 rounded-md text-[#5C4D44] hover:text-[#18110E] hover:bg-[#FFF4E8] disabled:opacity-35"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] font-semibold text-[#18110E] tabular-nums">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => adjustZoom(zoom + 0.5)}
              disabled={zoom >= 3}
              aria-label="Zoom in"
              className="p-1 rounded-md text-[#5C4D44] hover:text-[#18110E] hover:bg-[#FFF4E8] disabled:opacity-35"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {(zoom > 1 || lockedPanelId) && (
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                  setLockedPanelId(null);
                }}
                aria-label="Reset view"
                className="p-1 rounded-md text-[#8A776B] hover:text-[#EA580C]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Interactive Optical Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDownViewport}
        onPointerMove={handlePointerMoveViewport}
        onPointerUp={handlePointerUpViewport}
        onPointerLeave={handlePointerUpViewport}
        className={`relative w-full overflow-hidden rounded-xl border border-[#18110E]/10 bg-[#F3E8DC] select-none ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: panningRef.current.active ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="relative w-full"
        >
          <img
            src={imageBase64}
            alt={`Synthetic ${metadata.family} scene seed ${metadata.seed}`}
            referrerPolicy="no-referrer"
            draggable={false}
            className="block w-full h-auto select-none"
          />

          <svg
            viewBox={`0 0 ${metadata.width} ${metadata.height}`}
            className="absolute inset-0 w-full h-full pointer-events-auto"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={splitLens ? clipX : 0} y={0} width={metadata.width} height={metadata.height} />
              </clipPath>
            </defs>

            {/* Ground-Truth Telemetry Layer (clipped by X-Ray split curtain when enabled) */}
            <g clipPath={splitLens ? `url(#${clipId})` : undefined}>
              {splitLens && (
                <rect
                  x={clipX}
                  y={0}
                  width={metadata.width - clipX}
                  height={metadata.height}
                  fill="rgba(24, 17, 14, 0.16)"
                  pointerEvents="none"
                />
              )}

              {metadata.panels.map((p) => {
                const isDefective = p.defectType !== 'none';
                const effectiveGrid = showGrid || splitLens;
                const effectiveDefects = showDefects || splitLens;
                const strokeColor =
                  effectiveDefects && isDefective
                    ? DEFECT_COLORS[p.defectType] || '#e11d48'
                    : effectiveGrid
                    ? 'rgba(255, 138, 61, 0.55)'
                    : 'transparent';

                return (
                  <g key={`overlay_${p.panelId}`} pointerEvents="none">
                    <rect
                      x={p.x}
                      y={p.y}
                      width={p.width}
                      height={p.height}
                      fill={
                        effectiveDefects && isDefective
                          ? 'rgba(255, 255, 255, 0.08)'
                          : p.shadedRatio > 0.25 && splitLens
                          ? 'rgba(24, 17, 14, 0.22)'
                          : 'transparent'
                      }
                      stroke={strokeColor}
                      strokeWidth={effectiveDefects && isDefective ? 2.6 : 0.9}
                    />
                    {effectiveGrid && metadata.cols <= 12 && (
                      <text
                        x={p.x + p.width / 2}
                        y={p.y + p.height / 2}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="rgba(255, 250, 244, 0.95)"
                        fontSize={Math.max(8, Math.min(11, p.width * 0.16))}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {p.panelId}
                      </text>
                    )}
                  </g>
                );
              })}

              {showEvidence &&
                evidenceCoords.map((ev, idx) => (
                  <g key={`${ev.label}_${idx}`} pointerEvents="none">
                    <rect
                      x={ev.x - 3}
                      y={ev.y - 3}
                      width={ev.width + 6}
                      height={ev.height + 6}
                      rx={3}
                      fill="rgba(244, 63, 94, 0.18)"
                      stroke="#FB7185"
                      strokeWidth={2.8}
                      strokeDasharray={ev.panelId ? undefined : '6 3'}
                    />
                  </g>
                ))}
            </g>

            {/* Always-interactive Panel Hit Targets + Hover/Lock Crosshair */}
            {metadata.panels.map((p) => {
              const isHovered = hoveredPanel?.panelId === p.panelId;
              const isLocked = lockedPanelId === p.panelId;
              return (
                <rect
                  key={`hit_${p.panelId}`}
                  x={p.x}
                  y={p.y}
                  width={p.width}
                  height={p.height}
                  fill={
                    isLocked
                      ? 'rgba(234, 88, 12, 0.28)'
                      : isHovered
                      ? 'rgba(250, 204, 21, 0.22)'
                      : 'transparent'
                  }
                  stroke={isLocked ? '#EA580C' : isHovered ? '#FACC15' : 'transparent'}
                  strokeWidth={isLocked ? 3 : 2}
                  onMouseEnter={() => setHoveredPanel(p)}
                  onMouseLeave={() => setHoveredPanel(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setLockedPanelId((prev) => (prev === p.panelId ? null : p.panelId));
                  }}
                  className="cursor-crosshair"
                />
              );
            })}
          </svg>
        </div>

        {/* Draggable X-Ray Split Curtain Handle */}
        {splitLens && (
          <>
            <div
              style={{ left: `${splitPct}%` }}
              className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_10px_rgba(234,88,12,0.85)] pointer-events-none z-10"
            />
            <button
              type="button"
              aria-label="Drag X-Ray split curtain"
              onPointerDown={(e) => {
                e.stopPropagation();
                draggingSplitRef.current = true;
                (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (draggingSplitRef.current) {
                  updateSplitFromClientX(e.clientX);
                }
              }}
              onPointerUp={() => {
                draggingSplitRef.current = false;
              }}
              style={{ left: `${splitPct}%` }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-[#EA580C] hover:bg-[#D9480F] text-white border-2 border-white shadow-lg flex items-center justify-center cursor-ew-resize transition-transform active:scale-95"
            >
              <MoveHorizontal className="w-4 h-4" />
            </button>

            <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#18110E]/75 text-white text-[10px] font-mono pointer-events-none">
              AI Optical Input
            </div>
            <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#EA580C]/90 text-white text-[10px] font-mono pointer-events-none">
              Ground Truth Telemetry
            </div>
          </>
        )}
      </div>

      {/* Live Panel Telemetry Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#18110E]/8 bg-[#FFFAF5] px-3 py-2 text-[11px] font-mono tabular-nums">
        {activePanel ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[#18110E]">
              <Crosshair className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
              <span className="font-bold">{activePanel.panelId}</span>
              <span className="text-[#9A8577]">·</span>
              <span>{activePanel.sectionId}</span>
              <span className="text-[#9A8577]">·</span>
              <span
                className={
                  activePanel.defectType === 'none' ? 'text-[#15803D]' : 'text-[#BE123C] font-semibold'
                }
              >
                {activePanel.defectType === 'none'
                  ? 'Clean'
                  : `${activePanel.defectType} (${activePanel.defectSeverity})`}
              </span>
              <span className="text-[#9A8577]">·</span>
              <span>Shade {Math.round(activePanel.shadedRatio * 100)}%</span>
              <span className="text-[#9A8577]">·</span>
              <span>Occlusion {Math.round(activePanel.occlusionRatio * 100)}%</span>
            </div>
            {lockedPanelId && (
              <button
                type="button"
                onClick={() => setLockedPanelId(null)}
                className="text-[#EA580C] hover:underline font-sans font-semibold"
              >
                Unlock {lockedPanelId}
              </button>
            )}
          </>
        ) : (
          <div className="text-[#7D6A5E]">
            Hover or click any panel to inspect coordinates ·{' '}
            {splitLens ? 'Drag the orange handle to compare optical vs. ground truth' : 'Enable X-Ray Split Lens to compare telemetry'}
          </div>
        )}
      </div>
    </div>
  );
};
