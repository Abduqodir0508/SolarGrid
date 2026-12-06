'use client';

import React from 'react';
import { SimulationState, SolarSystemType, Roof } from '@/types/solar';
import { calculateSunPosition } from '@/utils/solarCalc';
import { calculateEffectiveLightIntensity, UZ_CITIES, fetchOpenMeteoWeather } from '@/utils/weatherService';
import { X, CloudSun, Sliders, Zap, Clock, Calendar } from 'lucide-react';

interface MobileControlsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  simulation: SimulationState;
  onSimulationChange: (sim: SimulationState) => void;
  systemType: SolarSystemType;
  onSystemTypeChange: (type: SolarSystemType) => void;
  activeRoof: Roof;
  onOpenRoofConfig: () => void;
}

export const MobileControlsDrawer: React.FC<MobileControlsDrawerProps> = ({
  isOpen,
  onClose,
  simulation,
  onSimulationChange,
  systemType,
  onSystemTypeChange,
  activeRoof,
  onOpenRoofConfig,
}) => {
  if (!isOpen) return null;

  const sunPos = calculateSunPosition(simulation.time, simulation.season);
  const effectiveIntensity = calculateEffectiveLightIntensity(sunPos.intensity, simulation.weather);

  const handleCitySelect = async (cityId: string) => {
    const city = UZ_CITIES.find((c) => c.id === cityId) || UZ_CITIES[0];
    const weather = await fetchOpenMeteoWeather(city.latitude, city.longitude, city.name, false);
    onSimulationChange({ ...simulation, weather });
  };

  return (
    <div className="md:hidden fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-end animate-in fade-in">
      <div className="bg-white dark:bg-navy-900 w-full rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto space-y-4 text-navy-900 dark:text-cream-100">
        <div className="flex items-center justify-between pb-3 border-b border-cream-200 dark:border-navy-800">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <CloudSun className="w-5 h-5 text-amber-500" />
            <span>Stansiya, Tom va Quyosh Simulyatsiyasi</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-cream-100 dark:bg-navy-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Stansiya Turi */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-navy-700 dark:text-cream-300">
            <Zap className="w-4 h-4 text-emerald-600" />
            <span>Stansiya Turi</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'on_grid', label: 'On-Grid' },
              { id: 'off_grid', label: 'Off-Grid' },
              { id: 'hybrid', label: 'Gibrid' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSystemTypeChange(st.id as SolarSystemType)}
                className={`min-h-[44px] rounded-xl text-xs font-bold border ${
                  systemType === st.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-cream-50 dark:bg-navy-800 border-cream-300 dark:border-navy-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Tom sozlamalari tugmasi */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenRoofConfig();
          }}
          className="w-full min-h-[44px] px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex items-center justify-between text-xs font-bold text-navy-950 dark:text-amber-200"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-600" />
            <span>{activeRoof.name} — O&apos;lcham va Qiyalikni Sozlash</span>
          </span>
          <span>
            {(activeRoof.width / 100).toFixed(1)}×{(activeRoof.height / 100).toFixed(1)}m
          </span>
        </button>

        {/* 3. Jonli Ob-havo (Open-Meteo) */}
        <div className="bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 rounded-2xl p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold">Jonli Ob-havo</span>
            <select
              value={
                UZ_CITIES.find((c) => c.name === simulation.weather?.cityName)?.id || 'tashkent'
              }
              onChange={(e) => handleCitySelect(e.target.value)}
              className="min-h-[36px] px-2 rounded-lg bg-white dark:bg-navy-800 border border-sky-200 text-xs font-bold"
            >
              {UZ_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {simulation.weather && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-white dark:bg-navy-800 p-2 rounded-xl">
                <span className="text-[10px] text-gray-500 block">Harorat</span>
                <strong>{simulation.weather.temperatureC}°C</strong>
              </div>
              <div className="bg-white dark:bg-navy-800 p-2 rounded-xl">
                <span className="text-[10px] text-gray-500 block">Bulut</span>
                <strong>{simulation.weather.cloudCover}%</strong>
              </div>
              <div className="bg-white dark:bg-navy-800 p-2 rounded-xl">
                <span className="text-[10px] text-gray-500 block">Nur</span>
                <strong>{Math.round(effectiveIntensity * 100)}%</strong>
              </div>
            </div>
          )}
        </div>

        {/* 4. Kun vaqti va Fasl */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1">
              <Clock className="w-4 h-4 text-amber-500" /> Kun vaqti:
            </span>
            <span className="font-mono text-amber-700">
              {Math.floor(simulation.time).toString().padStart(2, '0')}:
              {Math.round((simulation.time % 1) * 60)
                .toString()
                .padStart(2, '0')}
            </span>
          </div>
          <input
            type="range"
            min={6}
            max={20}
            step={0.25}
            value={simulation.time}
            onChange={(e) =>
              onSimulationChange({ ...simulation, time: parseFloat(e.target.value) })
            }
            className="w-full h-2 accent-amber-500"
          />

          <div className="flex items-center gap-1 font-bold pt-1">
            <Calendar className="w-4 h-4 text-amber-500" />
            <span>Quyosh balandligi (fasl):</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'summer', label: 'Yoz (72°)' },
              { id: 'equinox', label: 'Bahor/Kuz (49°)' },
              { id: 'winter', label: 'Qish (26°)' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  onSimulationChange({
                    ...simulation,
                    season: s.id as SimulationState['season'],
                  })
                }
                className={`min-h-[44px] rounded-xl text-[11px] font-bold border ${
                  simulation.season === s.id
                    ? 'bg-amber-500 text-navy-950 border-amber-500'
                    : 'bg-cream-50 dark:bg-navy-800 border-cream-300 dark:border-navy-700'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
