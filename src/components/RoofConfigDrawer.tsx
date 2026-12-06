'use client';

import React, { useState, useEffect } from 'react';
import { Roof } from '@/types/solar';
import { COMPASS_POINTS } from '@/constants/solarPanels';
import { calculateEfficiencyScore } from '@/utils/solarCalc';
import {
  validateRoofDimensions,
  validateRoofPitch,
  validateAzimuth,
  sanitizeText,
} from '@/utils/sanitize';
import {
  calculateOptimalRowSpacing,
  getRoofSteepnessWarning,
  COLUMN_GAP_CM,
  ROOF_SAFETY_MARGIN_CM,
} from '@/utils/geometry';
import {
  X,
  Compass,
  Maximize2,
  TrendingUp,
  Check,
  AlertCircle,
  Plus,
  Trash2,
  Layers,
  Sliders,
  ShieldAlert,
  Info,
} from 'lucide-react';

interface RoofConfigDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  roof: Roof;
  roofs?: Roof[];
  onRoofChange: (roof: Roof) => void;
  onAddRoof?: () => void;
  onSelectRoof?: (roofId: string) => void;
  onDeleteRoof?: (roofId: string) => void;
}

export const RoofConfigDrawer: React.FC<RoofConfigDrawerProps> = ({
  isOpen,
  onClose,
  roof,
  roofs = [],
  onRoofChange,
  onAddRoof,
  onSelectRoof,
  onDeleteRoof,
}) => {
  const [name, setName] = useState<string>(roof.name || '1-Tom');
  const [widthM, setWidthM] = useState<string>((roof.width / 100).toString());
  const [heightM, setHeightM] = useState<string>((roof.height / 100).toString());
  const [pitch, setPitch] = useState<number>(roof.pitch);
  const [azimuth, setAzimuth] = useState<number>(roof.azimuth);
  const [tiltAngle, setTiltAngle] = useState<number>(roof.tiltAngle || 30);
  const [mountingGapMode, setMountingGapMode] = useState<'standard' | 'flush'>(
    roof.mountingGapMode || 'standard'
  );
  const [positionX, setPositionX] = useState<number>(roof.positionX || 0);
  const [positionZ, setPositionZ] = useState<number>(roof.positionZ || 0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Faol tom o'zgarganda formani yangilash
  useEffect(() => {
    setName(roof.name || '1-Tom');
    setWidthM((roof.width / 100).toString());
    setHeightM((roof.height / 100).toString());
    setPitch(roof.pitch);
    setAzimuth(roof.azimuth);
    setTiltAngle(roof.tiltAngle || 30);
    setMountingGapMode(roof.mountingGapMode || 'standard');
    setPositionX(roof.positionX || 0);
    setPositionZ(roof.positionZ || 0);
    setErrorMsg(null);
  }, [roof]);

  if (!isOpen) return null;

  // Jonli samaradorlik foizi
  const efficiency = calculateEfficiencyScore(pitch, azimuth, tiltAngle);
  // Tom tikligi bo'yicha ogohlantirish
  const steepnessWarning = getRoofSteepnessWarning(pitch);
  // Optimal qatorlar oralig'i (inter-row shading oralig'i)
  const optimalRowSpacing = calculateOptimalRowSpacing(tiltAngle, 227.8);
  // Kronshteyn balandligi ko'tarilishi (sm)
  const bracketLiftCm = Math.round(227.8 * Math.sin((tiltAngle * Math.PI) / 180));

  const handleSave = () => {
    const rawW = parseFloat(widthM) * 100;
    const rawH = parseFloat(heightM) * 100;

    if (isNaN(rawW) || rawW < 100 || rawW > 10000) {
      setErrorMsg('Tom eni 1 metrdan 100 metrgacha bo\'lishi shart');
      return;
    }
    if (isNaN(rawH) || rawH < 100 || rawH > 10000) {
      setErrorMsg('Tom bo\'yi 1 metrdan 100 metrgacha bo\'lishi shart');
      return;
    }

    const dims = validateRoofDimensions(rawW, rawH);
    const validPitch = validateRoofPitch(pitch);
    const validAzimuth = validateAzimuth(azimuth);
    const validTilt = Math.max(20, Math.min(35, tiltAngle));

    onRoofChange({
      ...roof,
      name: sanitizeText(name, 40) || roof.name || 'Tom',
      width: dims.width,
      height: dims.height,
      pitch: validPitch,
      azimuth: validAzimuth,
      tiltAngle: validTilt,
      mountingGapMode,
      positionX,
      positionZ,
    });

    setErrorMsg(null);
    onClose();
  };

  const setPresetDimensions = (w: number, h: number) => {
    setWidthM(w.toString());
    setHeightM(h.toString());
    setErrorMsg(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-navy-950/70 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-navy-900 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-cream-200 dark:border-navy-700 relative max-h-[90vh] overflow-y-auto text-navy-900 dark:text-cream-100 transition-colors">
        
        {/* Sarlavha */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-cream-200 dark:border-navy-800">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-700/60">
              <Maximize2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-navy-900 dark:text-white">
                {roof.name || 'Tom'} — Sozlamalar
              </h2>
              <p className="text-xs text-navy-600 dark:text-cream-300">
                O'lchamlar, kompas, qiyalik va panellarning tirgak burchagi
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-navy-900 dark:hover:text-white rounded-xl hover:bg-cream-100 dark:hover:bg-navy-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs rounded-xl border border-red-200 dark:border-red-800">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Tom nomi */}
        <div className="mb-4">
          <label className="text-xs font-bold text-navy-800 dark:text-cream-200 uppercase tracking-wider block mb-1">
            Tom nomi / Belgisi
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Masalan: Asosiy Tom (Janub), Garaj tomi, Sharqiy nishab"
            maxLength={40}
            className="w-full px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-cream-300 dark:border-navy-700 bg-cream-50 dark:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:text-white"
          />
        </div>

        {/* 1. Tom o'lchamlari (Eni va Bo'yi) */}
        <div className="space-y-3 mb-5">
          <label className="text-xs font-bold text-navy-800 dark:text-cream-200 uppercase tracking-wider block">
            1. Tom o'lchamlari (Metrlarda / Santimetrgacha)
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-xs font-semibold text-navy-700 dark:text-cream-300 block mb-1">
                Tom Eni (metr):
              </span>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="0.1"
                  value={widthM}
                  onChange={(e) => setWidthM(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-cream-300 dark:border-navy-700 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-cream-50 dark:bg-navy-800 dark:text-white"
                  placeholder="12.0"
                />
                <span className="absolute right-3 top-2.5 text-xs text-gray-500 font-medium">
                  {parseFloat(widthM) ? `${Math.round(parseFloat(widthM) * 100)} sm` : 'm'}
                </span>
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-navy-700 dark:text-cream-300 block mb-1">
                Tom Bo'yi / Nishab (metr):
              </span>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="0.1"
                  value={heightM}
                  onChange={(e) => setHeightM(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-cream-300 dark:border-navy-700 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-cream-50 dark:bg-navy-800 dark:text-white"
                  placeholder="8.0"
                />
                <span className="absolute right-3 top-2.5 text-xs text-gray-500 font-medium">
                  {parseFloat(heightM) ? `${Math.round(parseFloat(heightM) * 100)} sm` : 'm'}
                </span>
              </div>
            </div>
          </div>

          {/* Tezkor shablonlar */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] text-gray-500 font-medium">Tayyor o'lchamlar:</span>
            {[
              { label: '8 × 6 m', w: 8, h: 6 },
              { label: '10 × 7 m', w: 10, h: 7 },
              { label: '12 × 8 m', w: 12, h: 8 },
              { label: '15 × 10 m', w: 15, h: 10 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPresetDimensions(p.w, p.h)}
                className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-cream-100 hover:bg-cream-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-navy-800 dark:text-cream-200 border border-cream-300 dark:border-navy-600 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Tom Qiyaligi va Ogohlantirishlar */}
        <div className="space-y-2 mb-5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-navy-800 dark:text-cream-200 uppercase tracking-wider">
              2. Tomning o'z qiyaligi (0° tekis — 60° tik)
            </label>
            <span
              className={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg ${
                pitch >= 45
                  ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                  : pitch === 0
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
              }`}
            >
              {pitch}° {pitch === 0 ? '(Tekis)' : pitch >= 45 ? '⚠️ (Juda tik)' : pitch === 33 ? '★ (Ideal)' : ''}
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={60}
            step={1}
            value={pitch}
            onChange={(e) => setPitch(parseInt(e.target.value))}
            className="w-full h-2.5 bg-cream-200 dark:bg-navy-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
          />

          <div className="flex justify-between text-[10px] text-gray-500">
            <span>0° (Beton / Tekis)</span>
            <span className="text-amber-700 dark:text-amber-400 font-semibold">30° - 35° (Optimal qiyalik)</span>
            <span className="text-red-500 font-semibold">60° (Juda tik)</span>
          </div>

          {/* Tik tom yoki tekis tom ogohlantirishi */}
          {steepnessWarning.message && (
            <div
              className={`p-2.5 rounded-xl text-xs flex items-start gap-2 border mt-2 ${
                steepnessWarning.isSteep
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/50'
                  : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50'
              }`}
            >
              {steepnessWarning.isSteep ? (
                <ShieldAlert className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 shrink-0 text-blue-600 mt-0.5" />
              )}
              <span>{steepnessWarning.message}</span>
            </div>
          )}
        </div>

        {/* 3. Kronshteyn va Panellar Qiyaligi (Tilt Angle: 20° - 35°) */}
        <div className="space-y-2 mb-5 p-3.5 bg-amber-50/70 dark:bg-navy-800/90 rounded-2xl border border-amber-200 dark:border-amber-700/60">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-navy-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-amber-600" />
              <span>3. Kronshteyn qiyalik burchagi (20° – 35°)</span>
            </label>
            <span className="text-xs font-mono font-black px-2 py-0.5 bg-amber-500 text-navy-950 rounded-lg">
              {tiltAngle}° {tiltAngle >= 30 && tiltAngle <= 35 ? '★ (O\'zbekiston uchun optimal)' : ''}
            </span>
          </div>

          <p className="text-[11px] text-navy-700 dark:text-cream-300">
            Quyosh panellari tomga tekis yopishib turmasdan, alyuminiy tirgaklarda optimal qiyalik burchagida qiyshaytirib o'rnatiladi.
          </p>

          <input
            type="range"
            min={20}
            max={35}
            step={1}
            value={tiltAngle}
            onChange={(e) => setTiltAngle(parseInt(e.target.value))}
            className="w-full h-2.5 bg-cream-200 dark:bg-navy-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
          />

          <div className="flex justify-between text-[10px] text-gray-500">
            <span>20° (Minimal)</span>
            <span className="text-amber-800 dark:text-amber-400 font-bold">30° – 35° (O'zbekiston standarti)</span>
            <span>35° (Maksimal)</span>
          </div>

          {/* Aniq montaj bo'shliqlari ko'rsatkichlari */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-amber-200 dark:border-navy-700 text-[11px]">
            <div className="p-2 bg-white dark:bg-navy-900 rounded-xl border border-cream-200 dark:border-navy-700">
              <span className="text-gray-500 block">Qatorlar oralig'i:</span>
              <span className="font-bold text-navy-950 dark:text-white">{optimalRowSpacing} sm</span>
              <span className="text-[9px] text-emerald-600 block">(soya tushmaslik)</span>
            </div>
            <div className="p-2 bg-white dark:bg-navy-900 rounded-xl border border-cream-200 dark:border-navy-700">
              <span className="text-gray-500 block">Yonma-yon oraliq:</span>
              <span className="font-bold text-navy-950 dark:text-white">{COLUMN_GAP_CM} sm</span>
              <span className="text-[9px] text-gray-400 block">(qisqich / oraliq)</span>
            </div>
            <div className="p-2 bg-white dark:bg-navy-900 rounded-xl border border-cream-200 dark:border-navy-700 col-span-2 sm:col-span-1">
              <span className="text-gray-500 block">Tom chetlaridan:</span>
              <span className="font-bold text-navy-950 dark:text-white">{ROOF_SAFETY_MARGIN_CM} sm</span>
              <span className="text-[9px] text-gray-400 block">(xavfsizlik cheti)</span>
            </div>
          </div>
        </div>

        {/* 4. Kompas yo'nalishi (Azimut) */}
        <div className="space-y-2 mb-5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-navy-800 dark:text-cream-200 uppercase tracking-wider flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-amber-600" />
              <span>4. Tom qaysi tarafga qaragan? (Kompas)</span>
            </label>
            <span className="text-xs font-mono font-bold text-navy-800 dark:text-cream-200">
              {azimuth}°
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {COMPASS_POINTS.map((cp) => (
              <button
                key={cp.direction}
                type="button"
                onClick={() => setAzimuth(cp.azimuth)}
                className={`p-2 rounded-xl text-left border transition-all ${
                  azimuth === cp.azimuth
                    ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/40 ring-1 ring-amber-500'
                    : 'border-cream-300 dark:border-navy-700 hover:border-cream-400 bg-cream-50 dark:bg-navy-800'
                }`}
              >
                <div className="font-bold text-xs text-navy-900 dark:text-white flex items-center justify-between">
                  <span>{cp.direction}</span>
                  <span className="text-[10px] font-normal text-gray-500">{cp.azimuth}°</span>
                </div>
                <div className="text-[10px] text-gray-600 dark:text-cream-300 truncate mt-0.5">
                  {cp.label}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 4b. Montaj oralig'i (Havo aylanishi) va 3D Joylashuv */}
        <div className="space-y-3 mb-5">
          <label className="text-xs font-bold text-navy-800 dark:text-cream-200 uppercase tracking-wider block">
            5. Montaj oralig&apos;i (Havo aylanishi) va Joylashuv
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMountingGapMode('standard')}
              className={`p-3 rounded-xl text-left border transition-all ${
                mountingGapMode === 'standard'
                  ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 ring-1 ring-emerald-500'
                  : 'border-cream-300 dark:border-navy-700 bg-cream-50 dark:bg-navy-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-navy-900 dark:text-white">
                <span>Standart (10 sm havo oralig&apos;i)</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500 text-white font-bold">
                  100%
                </span>
              </div>
              <p className="text-[10px] text-gray-600 dark:text-cream-300 mt-1">
                Tavsiya etiladi: panellar ostida havo aylanib, qizib ketishning oldini oladi.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMountingGapMode('flush')}
              className={`p-3 rounded-xl text-left border transition-all ${
                mountingGapMode === 'flush'
                  ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/40 ring-1 ring-amber-500'
                  : 'border-cream-300 dark:border-navy-700 bg-cream-50 dark:bg-navy-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-navy-900 dark:text-white">
                <span>Yopishtirilgan (Flush / 2 sm)</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500 text-navy-950 font-bold">
                  -10%
                </span>
              </div>
              <p className="text-[10px] text-gray-600 dark:text-cream-300 mt-1">
                Tomga yaqin turadi, lekin qizish hisobiga quvvat 10% ga kamayadi.
              </p>
            </button>
          </div>

          {mountingGapMode === 'flush' && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Diqqat: Havo aylanishi cheklangani sababli ishlab chiqarish quvvati avtomatik <strong>-10%</strong> kamaytirildi.
              </span>
            </div>
          )}

          {/* 3D/2D Joylashuv (X / Z metrda) */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-cream-50 dark:bg-navy-800 border border-cream-200 dark:border-navy-700">
            <div>
              <span className="text-[11px] font-bold text-navy-800 dark:text-cream-200 block mb-1">
                Joylashuv X (Chap/O&apos;ng, m): {positionX} m
              </span>
              <input
                type="range"
                min={-30}
                max={30}
                step={0.5}
                value={positionX}
                onChange={(e) => setPositionX(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-cream-200 dark:bg-navy-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
              />
            </div>
            <div>
              <span className="text-[11px] font-bold text-navy-800 dark:text-cream-200 block mb-1">
                Joylashuv Z (Old/Orqa, m): {positionZ} m
              </span>
              <input
                type="range"
                min={-30}
                max={30}
                step={0.5}
                value={positionZ}
                onChange={(e) => setPositionZ(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-cream-200 dark:bg-navy-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
              />
            </div>
          </div>
        </div>

        {/* 5. Avtomatik hisoblangan Samaradorlik foizi */}
        <div className="bg-gradient-to-r from-cream-100 to-amber-50/70 dark:from-navy-800 dark:to-amber-950/30 p-4 rounded-2xl border border-amber-200/80 dark:border-amber-700/60 mb-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-navy-900 dark:text-white flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-amber-600" />
                Quyosh Unumdorligi:
              </span>
              <p className="text-[11px] text-gray-600 dark:text-cream-300 mt-0.5">
                {azimuth === 180 ? 'Janub' : `${azimuth}°`}, {pitch}° qiyalik va {tiltAngle}° kronshteyn bo'yicha
              </p>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {efficiency}%
              </span>
              <span className="block text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                {efficiency >= 95 ? 'Maksimal daraja' : efficiency >= 80 ? 'Yaxshi daraja' : 'O\'rtacha'}
              </span>
            </div>
          </div>

          <div className="w-full bg-cream-200 dark:bg-navy-700 h-2 rounded-full overflow-hidden mt-2">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                efficiency >= 90
                  ? 'bg-emerald-500'
                  : efficiency >= 75
                  ? 'bg-amber-500'
                  : 'bg-red-400'
              }`}
              style={{ width: `${efficiency}%` }}
            />
          </div>
        </div>

        {/* Saqlash va harakatlar */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-cream-200 dark:border-navy-800">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-navy-700 dark:text-cream-300 hover:bg-cream-100 dark:hover:bg-navy-800 transition-colors"
          >
            Bekor qilish
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-navy-950 bg-amber-500 hover:bg-amber-600 shadow-md active:scale-95 transition-all"
          >
            <Check className="w-4 h-4" />
            <span>Tomni Saqlash</span>
          </button>
        </div>

      </div>
    </div>
  );
};
