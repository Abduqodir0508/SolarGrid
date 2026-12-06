'use client';

import React, { useEffect, useState, useRef } from 'react';
import { SimulationState, WeatherData } from '@/types/solar';
import { calculateSunPosition } from '@/utils/solarCalc';
import {
  UZ_CITIES,
  fetchOpenMeteoWeather,
  calculateEffectiveLightIntensity,
  calculateTemperatureFactor,
} from '@/utils/weatherService';
import { Sun, Calendar, Clock, Cloud, MapPin, RefreshCw, Thermometer } from 'lucide-react';

interface SunShadowControlsProps {
  simulation: SimulationState;
  onSimulationChange: (sim: SimulationState) => void;
  roofPitch: number;
}

export const SunShadowControls: React.FC<SunShadowControlsProps> = ({
  simulation,
  onSimulationChange,
}) => {
  const [selectedCityId, setSelectedCityId] = useState<string>('tashkent');
  const [loadingWeather, setLoadingWeather] = useState<boolean>(false);
  const simRef = useRef(simulation);
  simRef.current = simulation;

  const loadCityWeather = async (lat: number, lon: number, cityName: string, force = false) => {
    setLoadingWeather(true);
    const weather = await fetchOpenMeteoWeather(lat, lon, cityName, force);
    setLoadingWeather(false);
    onSimulationChange({
      ...simRef.current,
      weather,
    });
  };

  // Dastlabki yuklanishda Toshkent ob-havosini olish (20 daqiqa kesh bilan)
  useEffect(() => {
    if (!simRef.current.weather) {
      const def = UZ_CITIES[0];
      loadCityWeather(def.latitude, def.longitude, def.name, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCityChange = (cityId: string) => {
    setSelectedCityId(cityId);
    const city = UZ_CITIES.find((c) => c.id === cityId) || UZ_CITIES[0];
    loadCityWeather(city.latitude, city.longitude, city.name, false);
  };

  const handleGeolocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setLoadingWeather(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedCityId('gps');
        loadCityWeather(pos.coords.latitude, pos.coords.longitude, 'Mening joylashuvim', true);
      },
      () => {
        setLoadingWeather(false);
      },
      { timeout: 6000 }
    );
  };

  const handleRefresh = () => {
    if (simulation.weather) {
      loadCityWeather(
        simulation.weather.latitude,
        simulation.weather.longitude,
        simulation.weather.cityName,
        true
      );
    } else {
      const def = UZ_CITIES[0];
      loadCityWeather(def.latitude, def.longitude, def.name, true);
    }
  };

  const sunPos = calculateSunPosition(simulation.time, simulation.season);
  const weather: WeatherData | null | undefined = simulation.weather;
  const effectiveIntensity = calculateEffectiveLightIntensity(sunPos.intensity, weather);
  const tempFactor = calculateTemperatureFactor(weather?.temperatureC);
  const tempDeltaPct = Math.round((tempFactor - 1) * 1000) / 10;

  const formatTime = (t: number) => {
    const hours = Math.floor(t);
    const minutes = Math.round((t - hours) * 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  };

  const isOptimalHour = simulation.time >= 12.0 && simulation.time <= 13.5;

  return (
    <div className="hidden md:block absolute top-4 right-4 z-20 w-80 bg-white/95 backdrop-blur-md p-3.5 rounded-2xl shadow-xl border border-cream-300 text-xs text-navy-900 transition-all">
      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-cream-200">
        <div className="flex items-center gap-1.5 font-bold text-navy-900">
          <Sun className="w-4 h-4 text-amber-500 animate-spin-slow" />
          <span>Quyosh va Soya Simulyatsiyasi</span>
        </div>
        {isOptimalHour && (
          <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full border border-amber-300">
            Zenit
          </span>
        )}
      </div>

      {/* 0. JONLI OB-HAVO (OPEN-METEO) */}
      <div className="mb-3 bg-gradient-to-br from-sky-50 to-amber-50/60 border border-sky-200 rounded-xl p-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 font-bold text-navy-900 text-[11px] truncate">
            <Cloud className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>Jonli Ob-havo</span>
            {weather?.isFallback && (
              <span className="text-[9px] text-gray-500 font-normal">(Offline)</span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <select
              value={selectedCityId}
              onChange={(e) => handleCityChange(e.target.value)}
              className="bg-white border border-sky-200 rounded-lg px-1.5 py-0.5 text-[10px] font-bold text-navy-900 focus:outline-none"
            >
              {UZ_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {selectedCityId === 'gps' && <option value="gps">GPS Joylashuv</option>}
            </select>
            <button
              type="button"
              onClick={handleGeolocation}
              title="GPS orqali joylashuvni aniqlash"
              className="p-1 bg-white border border-sky-200 rounded-lg text-sky-700 hover:bg-sky-100"
            >
              <MapPin className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              title="Ob-havoni yangilash"
              className="p-1 bg-white border border-sky-200 rounded-lg text-navy-700 hover:bg-sky-100"
            >
              <RefreshCw className={`w-3 h-3 ${loadingWeather ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {weather ? (
          <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px]">
            <div className="bg-white/90 rounded-lg px-2 py-1 border border-sky-100">
              <span className="text-gray-500 block">Harorat:</span>
              <strong className="text-navy-950 font-mono text-[11px]">
                {weather.temperatureC > 0 ? `+${weather.temperatureC}°C` : `${weather.temperatureC}°C`}
              </strong>
            </div>
            <div className="bg-white/90 rounded-lg px-2 py-1 border border-sky-100">
              <span className="text-gray-500 block">Bulutlilik:</span>
              <strong className="text-sky-800 font-mono text-[11px]">{weather.cloudCover}%</strong>
            </div>
            <div className="bg-white/90 rounded-lg px-2 py-1 border border-sky-100">
              <span className="text-gray-500 block">Holat:</span>
              <strong className="text-navy-900 truncate block text-[10px]">
                {weather.conditionIcon} {weather.conditionLabel}
              </strong>
            </div>
          </div>
        ) : (
          <p className="text-[10px] text-gray-500">Ob-havo yuklanmoqda...</p>
        )}

        {weather && (
          <div className="flex items-center justify-between text-[10px] text-navy-700 pt-0.5">
            <span className="flex items-center gap-1">
              <Thermometer className="w-3 h-3 text-amber-600" />
              Panel harorat effekti:
            </span>
            <strong
              className={`font-mono ${
                tempDeltaPct >= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {tempDeltaPct >= 0 ? `+${tempDeltaPct}%` : `${tempDeltaPct}%`} · {weather.shortwaveRadiation} W/m²
            </strong>
          </div>
        )}
      </div>

      {/* 1. Vaqt slayderi (06:00 - 20:00) */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1 font-semibold">
          <span className="flex items-center gap-1 text-navy-700">
            <Clock className="w-3.5 h-3.5 text-navy-600" />
            Kun vaqti:
          </span>
          <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded font-mono font-bold text-xs">
            {formatTime(simulation.time)}
          </span>
        </div>
        <input
          type="range"
          min={6.0}
          max={20.0}
          step={0.25}
          value={simulation.time}
          onChange={(e) =>
            onSimulationChange({
              ...simulation,
              time: parseFloat(e.target.value),
            })
          }
          className="w-full h-2 bg-cream-200 rounded-lg appearance-none cursor-pointer accent-amber-500"
        />
        <div className="flex justify-between text-[10px] text-gray-600 mt-1">
          <span>06:00 (Tong)</span>
          <span className="font-bold text-amber-800">13:00 (Peshin)</span>
          <span>20:00 (Shom)</span>
        </div>
      </div>

      {/* 2. Quyosh balandligi (fasl bo'yicha) */}
      <div className="mb-3">
        <div className="flex items-center gap-1 font-semibold text-navy-700 mb-1.5">
          <Calendar className="w-3.5 h-3.5 text-navy-600" />
          <span>Quyosh balandligi (fasl bo&apos;yicha):</span>
        </div>
        <div className="grid grid-cols-3 gap-1 bg-cream-200/80 p-1 rounded-xl">
          <button
            onClick={() => onSimulationChange({ ...simulation, season: 'summer' })}
            className={`py-1 rounded-lg text-center font-bold text-[10px] transition-all ${
              simulation.season === 'summer'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-navy-700 hover:text-navy-950'
            }`}
          >
            Yoz (72°)
          </button>
          <button
            onClick={() => onSimulationChange({ ...simulation, season: 'equinox' })}
            className={`py-1 rounded-lg text-center font-bold text-[10px] transition-all ${
              simulation.season === 'equinox'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-navy-700 hover:text-navy-950'
            }`}
          >
            Bahor/Kuz (49°)
          </button>
          <button
            onClick={() => onSimulationChange({ ...simulation, season: 'winter' })}
            className={`py-1 rounded-lg text-center font-bold text-[10px] transition-all ${
              simulation.season === 'winter'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-navy-700 hover:text-navy-950'
            }`}
          >
            Qish (26°)
          </button>
        </div>
      </div>

      {/* 3. Jonli hisoblangan quyosh ko'rsatkichlari */}
      <div className="bg-cream-100 rounded-xl p-2 border border-cream-200 grid grid-cols-2 gap-2 text-[11px]">
        <div>
          <span className="text-navy-600 block">Quyosh balandligi:</span>
          <strong className="text-navy-900 font-mono text-xs">
            {sunPos.altitudeDeg > 0 ? `${sunPos.altitudeDeg}°` : 'Ufq ostida'}
          </strong>
        </div>
        <div>
          <span className="text-navy-600 block">Nur intensivligi:</span>
          <strong className="text-amber-700 font-mono text-xs">
            {Math.round(effectiveIntensity * 100)}%
          </strong>
        </div>
      </div>
    </div>
  );
};
