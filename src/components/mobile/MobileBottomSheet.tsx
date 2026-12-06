'use client';

import React, { useState, useMemo } from 'react';
import { SolarPanelSpec, SelectedEssConfig, EssEquipmentSpec } from '@/types/solar';
import { DEFAULT_SOLAR_PANELS, DEFAULT_ESS_EQUIPMENT } from '@/constants/solarPanels';
import {
  ChevronUp,
  ChevronDown,
  Search,
  Plus,
  Check,
  BatteryCharging,
  Cpu,
  Award,
  Info,
} from 'lucide-react';
import { PanelGuideModal } from '../PanelGuideModal';

type MobileCat =
  | 'all'
  | 'monocrystalline'
  | 'bifacial'
  | 'polycrystalline'
  | 'solar_tile'
  | 'flexible'
  | 'inverter'
  | 'battery';

interface MobileBottomSheetProps {
  onAddPanel: (spec: SolarPanelSpec) => void;
  customPanels: SolarPanelSpec[];
  essConfig?: SelectedEssConfig | null;
  onEssConfigChange?: (config: SelectedEssConfig | null) => void;
}

export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  onAddPanel,
  customPanels,
  essConfig,
  onEssConfigChange,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<MobileCat>('all');
  const [showGuide, setShowGuide] = useState(false);

  const allSpecs = useMemo(() => [...DEFAULT_SOLAR_PANELS, ...customPanels], [customPanels]);
  const q = searchQuery.trim().toLowerCase();

  const filteredPanels = useMemo(() => {
    if (category === 'inverter' || category === 'battery') return [];
    return allSpecs.filter((s) => {
      const cat = s.category || 'monocrystalline';
      const catMatch = category === 'all' || cat === category;
      const qMatch =
        !q ||
        s.brand.toLowerCase().includes(q) ||
        s.model.toLowerCase().includes(q) ||
        String(s.power).includes(q);
      return catMatch && qMatch;
    });
  }, [allSpecs, category, q]);

  const filteredEss = useMemo(() => {
    if (
      category === 'monocrystalline' ||
      category === 'bifacial' ||
      category === 'polycrystalline' ||
      category === 'solar_tile' ||
      category === 'flexible'
    ) {
      return [];
    }
    return DEFAULT_ESS_EQUIPMENT.filter((e) => {
      const catMatch =
        category === 'all' ||
        (category === 'inverter' && e.type === 'inverter') ||
        (category === 'battery' && e.type === 'battery');
      const qMatch =
        !q ||
        e.brand.toLowerCase().includes(q) ||
        e.model.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [category, q]);

  const handleToggleEss = (item: EssEquipmentSpec) => {
    if (!onEssConfigChange) return;
    const cur: SelectedEssConfig = essConfig || {
      batteryId: null,
      inverterId: null,
      wall: 'front',
      offsetRatio: -0.35,
    };
    if (item.type === 'battery') {
      const nextB = cur.batteryId === item.id ? null : item.id;
      onEssConfigChange(nextB || cur.inverterId ? { ...cur, batteryId: nextB } : null);
    } else {
      const nextI = cur.inverterId === item.id ? null : item.id;
      onEssConfigChange(cur.batteryId || nextI ? { ...cur, inverterId: nextI } : null);
    }
  };

  return (
    <>
      <div
        className={`md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-navy-900/95 backdrop-blur-xl border-t border-cream-300 dark:border-navy-700 shadow-[0_-8px_30px_rgba(0,0,0,0.15)] transition-all duration-300 ${
          isExpanded ? 'h-[68vh]' : 'h-[76px]'
        }`}
      >
        {/* Tutqich */}
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="w-full min-h-[44px] py-2 px-4 flex flex-col items-center justify-center"
        >
          <div className="w-10 h-1 bg-gray-300 dark:bg-navy-600 rounded-full mb-1" />
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-navy-900 dark:text-white">
            <span>Quyosh Panellari &amp; ESS Katalogi</span>
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </div>
        </button>

        {isExpanded && (
          <div className="px-3 pb-6 h-[calc(100%-48px)] overflow-y-auto space-y-2.5">
            {/* Qidiruv va Qo'llanma */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Qidirish: Aiko, Longi, 620W..."
                  className="w-full min-h-[44px] pl-9 pr-3 text-sm rounded-xl border border-cream-300 dark:border-navy-700 bg-cream-50 dark:bg-navy-800 text-navy-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 flex items-center justify-center"
                aria-label="Panel qo'llanmasi"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>

            {/* Kategoriyalar */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {[
                { id: 'all', label: 'Barchasi' },
                { id: 'monocrystalline', label: 'Monokristall' },
                { id: 'bifacial', label: 'Bifacial' },
                { id: 'polycrystalline', label: 'Polikristall' },
                { id: 'solar_tile', label: 'Quyosh kafeli' },
                { id: 'flexible', label: 'Moslashuvchan' },
                { id: 'inverter', label: 'Invertor' },
                { id: 'battery', label: 'Batareya' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id as MobileCat)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                    category === c.id
                      ? 'bg-navy-900 dark:bg-amber-500 text-white dark:text-navy-950'
                      : 'bg-cream-100 dark:bg-navy-800 text-navy-700 dark:text-cream-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Kartochkalar */}
            <div className="grid grid-cols-1 gap-2.5 pb-4">
              {filteredPanels.map((spec) => (
                <div
                  key={spec.id}
                  className="bg-white dark:bg-navy-800 border border-cream-300 dark:border-navy-700 rounded-2xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                        {spec.brand}
                      </span>
                      {(spec.category === 'monocrystalline' || spec.category === 'bifacial') && (
                        <Award className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                      <span className="text-xs font-black text-navy-950 dark:text-white">
                        {spec.power}W
                      </span>
                    </div>
                    <div className="text-xs font-bold text-navy-900 dark:text-white truncate mt-0.5">
                      {spec.model}
                    </div>
                    <div className="text-[11px] text-gray-500 dark:text-cream-300">
                      {spec.efficiency}% · {spec.weightKg || 27.5} kg · {spec.width}×{spec.height} sm
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onAddPanel(spec);
                      setIsExpanded(false);
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-navy-900 dark:bg-amber-500 text-white dark:text-navy-950 font-bold text-xs flex items-center gap-1 shrink-0 active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Qo&apos;shish</span>
                  </button>
                </div>
              ))}

              {filteredEss.map((ess) => {
                const isSel = essConfig?.batteryId === ess.id || essConfig?.inverterId === ess.id;
                return (
                  <div
                    key={ess.id}
                    className={`border rounded-2xl p-3 flex items-center justify-between gap-3 ${
                      isSel
                        ? 'bg-emerald-50/40 border-emerald-500'
                        : 'bg-white dark:bg-navy-800 border-cream-300 dark:border-navy-700'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700">
                        {ess.type === 'battery' ? (
                          <BatteryCharging className="w-3.5 h-3.5" />
                        ) : (
                          <Cpu className="w-3.5 h-3.5" />
                        )}
                        <span>{ess.brand}</span>
                        <span className="text-navy-950 dark:text-white font-black">
                          {ess.type === 'battery' ? `${ess.capacityKwh} kWh` : `${ess.powerKw} kVt`}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-navy-900 dark:text-white truncate mt-0.5">
                        {ess.model}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleEss(ess)}
                      className={`min-h-[44px] px-3 rounded-xl font-bold text-xs flex items-center gap-1 shrink-0 ${
                        isSel
                          ? 'bg-emerald-600 text-white'
                          : 'bg-navy-900 text-white'
                      }`}
                    >
                      {isSel ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      <span>{isSel ? 'Tanlangan' : '3D ga'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <PanelGuideModal isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
};
