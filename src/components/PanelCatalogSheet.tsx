'use client';

import React, { useState, useMemo } from 'react';
import { SolarPanelSpec, PlacedPanel, Roof, SelectedEssConfig, EssEquipmentSpec } from '@/types/solar';
import { DEFAULT_SOLAR_PANELS, DEFAULT_ESS_EQUIPMENT } from '@/constants/solarPanels';
import {
  Plus,
  ChevronUp,
  ChevronDown,
  Wand2,
  Check,
  Search,
  BatteryCharging,
  Cpu,
  Info,
  Award,
} from 'lucide-react';
import { PanelGuideModal } from './PanelGuideModal';

type CatalogCategory =
  | 'all'
  | 'monocrystalline'
  | 'bifacial'
  | 'polycrystalline'
  | 'solar_tile'
  | 'flexible'
  | 'inverter'
  | 'battery';

interface PanelCatalogSheetProps {
  roof: Roof;
  panels: PlacedPanel[];
  onAddPanel: (spec: SolarPanelSpec) => void;
  onOpenSmartLayout: () => void;
  onClearPanels: () => void;
  customPanels: SolarPanelSpec[];
  onAddCustomSpec: (spec: SolarPanelSpec) => void;
  essConfig?: SelectedEssConfig | null;
  onEssConfigChange?: (config: SelectedEssConfig | null) => void;
}

export const PanelCatalogSheet: React.FC<PanelCatalogSheetProps> = ({
  onAddPanel,
  onOpenSmartLayout,
  customPanels,
  onAddCustomSpec,
  essConfig,
  onEssConfigChange,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [showCustomModal, setShowCustomModal] = useState<boolean>(false);
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<CatalogCategory>('all');

  // Yangi maxsus panel kiritish holatlari
  const [customBrand, setCustomBrand] = useState('Maxsus');
  const [customModel, setCustomModel] = useState('Panel 600W');
  const [customPower, setCustomPower] = useState('600');
  const [customWidth, setCustomWidth] = useState('113.4');
  const [customHeight, setCustomHeight] = useState('230.0');

  const allSpecs = useMemo(() => [...DEFAULT_SOLAR_PANELS, ...customPanels], [customPanels]);

  const q = searchQuery.trim().toLowerCase();

  const filteredPanels = useMemo(() => {
    if (activeCategory === 'inverter' || activeCategory === 'battery') return [];
    return allSpecs.filter((s) => {
      const cat = s.category || 'monocrystalline';
      const matchesCat = activeCategory === 'all' || cat === activeCategory;
      const matchesQuery =
        !q ||
        s.brand.toLowerCase().includes(q) ||
        s.model.toLowerCase().includes(q) ||
        `${s.power}w`.includes(q) ||
        String(s.power).includes(q);
      return matchesCat && matchesQuery;
    });
  }, [allSpecs, activeCategory, q]);

  const filteredEss = useMemo(() => {
    if (
      activeCategory === 'monocrystalline' ||
      activeCategory === 'bifacial' ||
      activeCategory === 'polycrystalline' ||
      activeCategory === 'solar_tile' ||
      activeCategory === 'flexible'
    ) {
      return [];
    }
    return DEFAULT_ESS_EQUIPMENT.filter((e) => {
      const matchesCat =
        activeCategory === 'all' ||
        (activeCategory === 'inverter' && e.type === 'inverter') ||
        (activeCategory === 'battery' && e.type === 'battery');
      const matchesQuery =
        !q ||
        e.brand.toLowerCase().includes(q) ||
        e.model.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [activeCategory, q]);

  const handleToggleEss = (item: EssEquipmentSpec) => {
    if (!onEssConfigChange) return;
    const current: SelectedEssConfig = essConfig || {
      batteryId: null,
      inverterId: null,
      wall: 'front',
      offsetRatio: -0.35,
    };
    if (item.type === 'battery') {
      const nextBattery = current.batteryId === item.id ? null : item.id;
      const next = { ...current, batteryId: nextBattery };
      onEssConfigChange(next.batteryId || next.inverterId ? next : null);
    } else {
      const nextInv = current.inverterId === item.id ? null : item.id;
      const next = { ...current, inverterId: nextInv };
      onEssConfigChange(next.batteryId || next.inverterId ? next : null);
    }
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const power = parseInt(customPower) || 500;
    const width = parseFloat(customWidth) || 113.4;
    const height = parseFloat(customHeight) || 220.0;

    const newSpec: SolarPanelSpec = {
      id: `custom-${Date.now()}`,
      brand: customBrand || 'Maxsus',
      model: customModel || 'Panel',
      power,
      width,
      height,
      thickness: 3.5,
      efficiency: 22.0,
      priceEstimated: power * 2000,
      color: '#0F172A',
      isCustom: true,
    };

    onAddCustomSpec(newSpec);
    setShowCustomModal(false);
  };

  return (
    <>
      <div
        className={`hidden md:block fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-xl border-t border-cream-300 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] transition-all duration-300 ease-in-out ${
          isExpanded ? 'h-80' : 'h-24 sm:h-28'
        }`}
      >
        {/* Yuqori ochish/yopish barmoq tutqichi (Drag Pill) */}
        <div
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full py-1.5 flex flex-col items-center justify-center cursor-pointer hover:bg-cream-100/50 transition-colors"
        >
          <div className="w-12 h-1.5 bg-gray-300 rounded-full mb-0.5" />
          <div className="flex items-center gap-1 text-[11px] font-bold text-navy-700">
            <span>Quyosh Panellari Katalogi</span>
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-navy-500" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-navy-500" />
            )}
          </div>
        </div>

        {/* Ichki qism */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[calc(100%-36px)] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-cream-200">
            {/* Qidiruv va Kategoriya filtrlari */}
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[160px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setIsExpanded(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!isExpanded) setIsExpanded(true);
                  }}
                  placeholder="Qidirish: Longi, Jinko, Huawei, 580W..."
                  className="w-full pl-8 pr-2.5 py-1 text-xs rounded-xl border border-cream-300 bg-cream-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto">
                {[
                  { id: 'all', label: 'Barchasi' },
                  { id: 'monocrystalline', label: 'Monokristal' },
                  { id: 'bifacial', label: 'Ikkifazali' },
                  { id: 'polycrystalline', label: 'Polikristal' },
                  { id: 'solar_tile', label: 'Quyosh kafeli' },
                  { id: 'flexible', label: 'Moslashuvchan' },
                  { id: 'inverter', label: 'Invertorlar' },
                  { id: 'battery', label: 'Batareyalar' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat.id as CatalogCategory);
                      if (!isExpanded) setIsExpanded(true);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all ${
                      activeCategory === cat.id
                        ? 'bg-navy-900 text-white shadow-xs'
                        : 'bg-cream-100 text-navy-700 hover:bg-cream-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowGuideModal(true)}
                className="flex items-center gap-1 px-2.5 py-1 bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200 rounded-xl text-xs font-bold transition-all"
                title="Panel turlari bo'yicha qo'llanma va taqqoslash"
              >
                <Info className="w-3.5 h-3.5 text-sky-600" />
                <span className="hidden md:inline">Qo&apos;llanma</span>
              </button>

              <button
                onClick={onOpenSmartLayout}
                className="flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-xl text-xs font-bold transition-all shadow-sm"
              >
                <Wand2 className="w-3.5 h-3.5 text-purple-600" />
                <span>AI Avto-Terish</span>
              </button>

              <button
                onClick={() => setShowCustomModal(true)}
                className="flex items-center gap-1 px-2.5 py-1 bg-cream-100 text-navy-800 hover:bg-cream-200 border border-cream-300 rounded-xl text-xs font-semibold transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Maxsus panel</span>
              </button>
            </div>
          </div>

          {/* 3D Uy Devoriga Batareya/Invertor Joylashuvi (agar ESS tanlangan bo'lsa) */}
          {essConfig && (essConfig.batteryId || essConfig.inverterId) && onEssConfigChange && (
            <div className="mb-2.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                <BatteryCharging className="w-4 h-4 text-emerald-600" />
                <span>3D Uy Devoridagi ESS / Invertor Joylashuvi:</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-emerald-200">
                  {[
                    { id: 'front', label: 'Old devor' },
                    { id: 'back', label: 'Orqa devor' },
                    { id: 'left', label: 'Chap devor' },
                    { id: 'right', label: "O'ng devor" },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() =>
                        onEssConfigChange({
                          ...essConfig,
                          wall: w.id as SelectedEssConfig['wall'],
                        })
                      }
                      className={`px-2 py-0.5 rounded-md font-bold transition-all ${
                        essConfig.wall === w.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-navy-700 hover:bg-emerald-50'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 bg-white px-2 py-0.5 rounded-lg border border-emerald-200">
                  <span className="text-gray-600 font-semibold">Surish:</span>
                  <input
                    type="range"
                    min={-0.65}
                    max={0.65}
                    step={0.05}
                    value={essConfig.offsetRatio}
                    onChange={(e) =>
                      onEssConfigChange({
                        ...essConfig,
                        offsetRatio: parseFloat(e.target.value),
                      })
                    }
                    className="w-20 h-1.5 accent-emerald-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Panellar va ESS kartochkalari ro'yxati */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 pb-4">
            {filteredPanels.map((spec) => (
              <div
                key={spec.id}
                className="group relative bg-white border border-cream-300 hover:border-amber-400 rounded-2xl p-2.5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded flex items-center gap-1">
                      {spec.brand}
                      {(spec.category === 'monocrystalline' || spec.category === 'bifacial') && (
                        <Award className="w-2.5 h-2.5 text-emerald-600" />
                      )}
                    </span>
                    <span className="text-xs font-black text-navy-900">
                      {spec.power}W
                    </span>
                  </div>

                  <h3 className="text-xs font-bold text-navy-900 truncate">
                    {spec.model}
                  </h3>

                  <div className="text-[10px] text-gray-500 mt-1 flex flex-col gap-0.5">
                    <span>
                      {spec.crystalType || 'Monokristal'} · <strong>{spec.weightKg || 27.5} kg</strong>
                    </span>
                    <span>
                      O&apos;lcham: <strong>{spec.width} × {spec.height} sm</strong> · <strong>{spec.efficiency}%</strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onAddPanel(spec)}
                  className="mt-2 w-full flex items-center justify-center gap-1 py-1.5 bg-navy-900 group-hover:bg-amber-500 text-white group-hover:text-navy-950 font-bold rounded-xl text-xs shadow-sm transition-all active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tomga qo'yish</span>
                </button>
              </div>
            ))}

            {filteredEss.map((ess) => {
              const isSelected =
                essConfig?.batteryId === ess.id || essConfig?.inverterId === ess.id;
              return (
                <div
                  key={ess.id}
                  className={`relative bg-white border rounded-2xl p-2.5 shadow-sm transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-emerald-500 ring-1 ring-emerald-500 bg-emerald-50/30'
                      : 'border-cream-300 hover:border-emerald-400'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded flex items-center gap-1">
                        {ess.type === 'battery' ? (
                          <BatteryCharging className="w-3 h-3" />
                        ) : (
                          <Cpu className="w-3 h-3" />
                        )}
                        {ess.brand}
                      </span>
                      <span className="text-xs font-black text-navy-900">
                        {ess.type === 'battery' ? `${ess.capacityKwh} kWh` : `${ess.powerKw} kVt`}
                      </span>
                    </div>
                    <h3 className="text-xs font-bold text-navy-900 truncate">{ess.model}</h3>
                    <p className="text-[10px] text-gray-500 mt-1 line-clamp-2">{ess.description}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleEss(ess)}
                    className={`mt-2 w-full flex items-center justify-center gap-1 py-1.5 font-bold rounded-xl text-xs shadow-sm transition-all active:scale-95 ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-navy-900 hover:bg-emerald-600 text-white'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>3D Uyga O&apos;rnatilgan</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>3D Uyga O&apos;rnatish</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <PanelGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />

      {/* Maxsus panel qo'shish modali */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-cream-200">
            <h3 className="text-base font-bold text-navy-900 mb-3 flex items-center gap-2">
              <Plus className="w-5 h-5 text-amber-500" />
              <span>Yangi Maxsus Quyosh Paneli</span>
            </h3>

            <form onSubmit={handleCreateCustom} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Ishlab chiqaruvchi (Brend):
                </label>
                <input
                  type="text"
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-cream-300 focus:ring-2 focus:ring-amber-500 outline-none"
                  placeholder="Masalan: SunPower"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Model nomi:
                </label>
                <input
                  type="text"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-cream-300 focus:ring-2 focus:ring-amber-500 outline-none"
                  placeholder="Masalan: Maxeon 6"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Quvvat (Watt):
                  </label>
                  <input
                    type="number"
                    min="100"
                    max="1000"
                    value={customPower}
                    onChange={(e) => setCustomPower(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-cream-300 focus:ring-2 focus:ring-amber-500 outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Eni (sm):
                  </label>
                  <input
                    type="number"
                    min="50"
                    max="300"
                    step="0.1"
                    value={customWidth}
                    onChange={(e) => setCustomWidth(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-cream-300 focus:ring-2 focus:ring-amber-500 outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Bo'yi (sm):
                  </label>
                  <input
                    type="number"
                    min="50"
                    max="300"
                    step="0.1"
                    value={customHeight}
                    onChange={(e) => setCustomHeight(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-cream-300 focus:ring-2 focus:ring-amber-500 outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-cream-200">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-navy-700 hover:bg-cream-100 rounded-xl"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold bg-navy-900 text-white rounded-xl hover:bg-navy-800"
                >
                  Katalogga qo'shish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
