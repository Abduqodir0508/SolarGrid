'use client';

import React from 'react';
import { Roof, SolarSystemType } from '@/types/solar';
import { decodeHtmlEntities } from '@/utils/sanitize';
import {
  Sun,
  Crown,
  FileText,
  User,
  Plus,
  Layers,
  Box,
  Wand2,
  CloudSun,
  Sliders,
} from 'lucide-react';

interface MobileHeaderProps {
  projectName: string;
  panelsCount: number;
  totalCapacityKw: number;
  isPro: boolean;
  currentUser: any;
  viewMode: '2d' | '3d';
  onViewModeChange: (mode: '2d' | '3d') => void;
  roofs: Roof[];
  activeRoofId: string;
  onSelectRoof: (roofId: string) => void;
  onAddRoof: () => void;
  onOpenPricing: () => void;
  onOpenEstimate: () => void;
  onOpenAuthOrProfile: () => void;
  onOpenSmartLayout: () => void;
  onOpenMobileControls: () => void;
  systemType: SolarSystemType;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  projectName,
  panelsCount,
  totalCapacityKw,
  isPro,
  currentUser,
  viewMode,
  onViewModeChange,
  roofs,
  activeRoofId,
  onSelectRoof,
  onAddRoof,
  onOpenPricing,
  onOpenEstimate,
  onOpenAuthOrProfile,
  onOpenSmartLayout,
  onOpenMobileControls,
  systemType,
}) => {
  const cleanName = decodeHtmlEntities(projectName);

  return (
    <header className="md:hidden bg-white/95 dark:bg-navy-950/95 backdrop-blur-md border-b border-cream-200 dark:border-navy-800 sticky top-0 z-40 px-2.5 pt-2 pb-1.5 space-y-1.5 shadow-sm overflow-x-hidden">
      {/* 1-qator: Logo + PRO, Loyiha nomi, Smeta va Profil */}
      <div className="flex items-center justify-between gap-2 min-h-[44px]">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-400 text-white flex items-center justify-center shadow-sm shrink-0">
            <Sun className="w-5 h-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm text-navy-950 dark:text-white tracking-tight">
                SolarGrid
              </span>
              <button
                type="button"
                onClick={onOpenPricing}
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase border shrink-0 ${
                  isPro
                    ? 'bg-amber-400 text-navy-950 border-amber-500'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}
              >
                <Crown className="w-2.5 h-2.5" />
                <span>{isPro ? 'PRO' : 'PRO'}</span>
              </button>
            </div>
            <div className="text-[11px] text-navy-700 dark:text-cream-300 truncate">
              {cleanName} · <strong className="text-amber-700 dark:text-amber-400">{panelsCount} ta ({totalCapacityKw} kVt)</strong>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenEstimate}
            className="min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-navy-950 font-extrabold text-xs flex items-center gap-1 shadow-sm active:scale-95"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Smeta</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuthOrProfile}
            className="min-h-[44px] min-w-[44px] px-2 rounded-xl border border-cream-300 dark:border-navy-700 bg-cream-100 dark:bg-navy-800 text-navy-900 dark:text-white flex items-center justify-center active:scale-95"
            aria-label="Profil"
          >
            {currentUser ? (
              <span className="w-6 h-6 rounded-lg bg-amber-500 text-navy-950 font-black text-xs flex items-center justify-center">
                {(currentUser.user_metadata?.full_name || currentUser.email || 'U')
                  .slice(0, 1)
                  .toUpperCase()}
              </span>
            ) : (
              <User className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* 2-qator: Gorizontal skroll qilinadigan tomlar paneli */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {roofs.map((r, idx) => {
          const isActive = r.id === activeRoofId;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRoof(r.id)}
              className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-all ${
                isActive
                  ? 'bg-amber-500 text-navy-950 border-amber-500 shadow-xs'
                  : 'bg-cream-50 dark:bg-navy-800 text-navy-700 dark:text-cream-200 border-cream-200 dark:border-navy-700'
              }`}
            >
              {decodeHtmlEntities(r.name || `${idx + 1}-Tom`)}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onAddRoof}
          className="min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-dashed border-emerald-400 flex items-center gap-1 active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tom qo&apos;shish</span>
        </button>
      </div>

      {/* 3-qator: Segment Control (2D | 3D | AI Terish | Quyosh/Sozlash) */}
      <div className="grid grid-cols-4 gap-1 bg-cream-100 dark:bg-navy-900 p-1 rounded-xl border border-cream-200 dark:border-navy-700">
        <button
          type="button"
          onClick={() => onViewModeChange('2d')}
          className={`min-h-[40px] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
            viewMode === '2d'
              ? 'bg-white dark:bg-navy-800 text-navy-950 dark:text-white shadow-xs'
              : 'text-navy-700 dark:text-cream-300'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>2D</span>
        </button>

        <button
          type="button"
          onClick={() => onViewModeChange('3d')}
          className={`min-h-[40px] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
            viewMode === '3d'
              ? 'bg-navy-900 dark:bg-amber-500 text-white dark:text-navy-950 shadow-xs'
              : 'text-navy-700 dark:text-cream-300'
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span>3D</span>
        </button>

        <button
          type="button"
          onClick={onOpenSmartLayout}
          className="min-h-[40px] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 text-purple-800 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>AI Terish</span>
        </button>

        <button
          type="button"
          onClick={onOpenMobileControls}
          className="min-h-[40px] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40"
        >
          {viewMode === '3d' ? <CloudSun className="w-3.5 h-3.5" /> : <Sliders className="w-3.5 h-3.5" />}
          <span>{systemType === 'off_grid' ? 'Off-Grid' : systemType === 'hybrid' ? 'Gibrid' : 'Sozlash'}</span>
        </button>
      </div>
    </header>
  );
};
