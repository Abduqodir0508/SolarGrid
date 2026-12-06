'use client';

import React, { useState, useRef } from 'react';
import { Roof, PlacedPanel } from '@/types/solar';
import { Move, Layers, RotateCcw } from 'lucide-react';

interface MasterPlan2DProps {
  roofs: Roof[];
  activeRoofId: string;
  panels: PlacedPanel[];
  onSelectRoof: (roofId: string) => void;
  onUpdateRoofPosition: (roofId: string, posX: number, posZ: number) => void;
}

export const MasterPlan2D: React.FC<MasterPlan2DProps> = ({
  roofs,
  activeRoofId,
  panels,
  onSelectRoof,
  onUpdateRoofPosition,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragStart, setDragStart] = useState<{
    mouseX: number;
    mouseY: number;
    origX: number;
    origZ: number;
  } | null>(null);

  // 1 metr = 22 piksel masshtab
  const pxPerMeter = 22;

  const getInitialPos = (r: Roof, idx: number) => {
    if (r.positionX !== undefined || r.positionZ !== undefined) {
      return { x: r.positionX ?? 0, z: r.positionZ ?? 0 };
    }
    return { x: idx === 0 ? 0 : idx * 14, z: 0 };
  };

  const handlePointerDown = (e: React.PointerEvent, r: Roof, idx: number) => {
    e.stopPropagation();
    onSelectRoof(r.id);
    const pos = getInitialPos(r, idx);
    setDraggingId(r.id);
    setDragStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      origX: pos.x,
      origZ: pos.z,
    });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !dragStart) return;
    const dxMeters = (e.clientX - dragStart.mouseX) / pxPerMeter;
    const dzMeters = (e.clientY - dragStart.mouseY) / pxPerMeter;
    const snappedX = Math.round((dragStart.origX + dxMeters) * 2) / 2;
    const snappedZ = Math.round((dragStart.origZ + dzMeters) * 2) / 2;
    onUpdateRoofPosition(draggingId, snappedX, snappedZ);
  };

  const handlePointerUp = () => {
    setDraggingId(null);
    setDragStart(null);
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative w-full h-full bg-[#eef4ea] dark:bg-navy-950 overflow-hidden select-none flex items-center justify-center"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(100,116,139,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.14) 1px, transparent 1px)',
        backgroundSize: `${pxPerMeter}px ${pxPerMeter}px`,
        backgroundPosition: 'center center',
      }}
    >
      {/* Yuqori yo'riqnoma */}
      <div className="absolute top-3 left-3 z-20 bg-white/95 dark:bg-navy-900/95 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-cream-200 dark:border-navy-700 shadow-md text-xs flex items-center gap-2">
        <Layers className="w-4 h-4 text-purple-600" />
        <span className="font-bold text-navy-950 dark:text-white">
          Umumiy 2D Chizma (Master Plan)
        </span>
        <span className="text-gray-500 hidden sm:inline">
          — Tomlarni sichqoncha bilan sudrab joylashtiring (3D sahna bilan sinxron)
        </span>
      </div>

      {/* Markaziy koordinata o'qi */}
      <div className="relative w-0 h-0">
        {roofs.map((r, idx) => {
          const pos = getInitialPos(r, idx);
          const wPx = (r.width / 100) * pxPerMeter;
          const hPx = (r.height / 100) * pxPerMeter;
          const isActive = r.id === activeRoofId;
          const roofPanels = panels.filter((p) => (p.roofId ? p.roofId === r.id : idx === 0));

          return (
            <div
              key={r.id}
              onPointerDown={(e) => handlePointerDown(e, r, idx)}
              style={{
                width: `${wPx}px`,
                height: `${hPx}px`,
                left: `${pos.x * pxPerMeter - wPx / 2}px`,
                top: `${pos.z * pxPerMeter - hPx / 2}px`,
              }}
              className={`absolute cursor-grab active:cursor-grabbing rounded-lg transition-shadow flex flex-col justify-between p-1.5 border-2 ${
                isActive
                  ? 'bg-white/95 border-amber-500 shadow-lg ring-2 ring-amber-300/60 z-10'
                  : 'bg-slate-100/90 border-slate-400 hover:border-amber-400 shadow-md'
              }`}
            >
              {/* Tomdagi panellar mini-proyeksiyasi */}
              <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-md">
                {roofPanels.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      left: `${(p.x / r.width) * 100}%`,
                      top: `${(p.y / r.height) * 100}%`,
                      width: `${(p.width / r.width) * 100}%`,
                      height: `${(p.height / r.height) * 100}%`,
                    }}
                    className="absolute bg-slate-800/85 border border-sky-300/40 rounded-[1px]"
                  />
                ))}
              </div>

              <div className="relative z-10 flex items-center justify-between gap-1 bg-white/90 px-1.5 py-0.5 rounded text-[10px] font-bold text-navy-950 shadow-xs">
                <span className="truncate flex items-center gap-1">
                  <Move className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                  {r.name}
                </span>
                <span className="text-emerald-700 shrink-0">{roofPanels.length} ta</span>
              </div>

              <div className="relative z-10 flex items-center justify-between bg-navy-950/80 text-white px-1.5 py-0.5 rounded text-[9px] font-mono">
                <span>
                  {(r.width / 100).toFixed(1)}×{(r.height / 100).toFixed(1)}m
                </span>
                <span>
                  ({pos.x}m, {pos.z}m)
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Reset joylashuv tugmasi */}
      <button
        type="button"
        onClick={() => {
          roofs.forEach((r, idx) => {
            onUpdateRoofPosition(r.id, idx === 0 ? 0 : idx * 14, 0);
          });
        }}
        className="absolute bottom-28 sm:bottom-32 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-navy-900/95 border border-cream-300 dark:border-navy-700 shadow-md text-xs font-bold text-navy-900 dark:text-white hover:bg-cream-100"
      >
        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
        <span>Joylashuvni tiklash</span>
      </button>
    </div>
  );
};
