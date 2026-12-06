import { WeatherData } from '@/types/solar';

export interface CityPreset {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export const UZ_CITIES: CityPreset[] = [
  { id: 'tashkent', name: 'Toshkent', latitude: 41.2995, longitude: 69.2401 },
  { id: 'samarkand', name: 'Samarqand', latitude: 39.6542, longitude: 66.9597 },
  { id: 'bukhara', name: 'Buxoro', latitude: 39.7747, longitude: 64.4286 },
  { id: 'namangan', name: 'Namangan', latitude: 41.0011, longitude: 71.6683 },
  { id: 'andijan', name: 'Andijon', latitude: 40.7821, longitude: 72.3442 },
  { id: 'fergana', name: "Farg'ona", latitude: 40.3842, longitude: 71.7843 },
  { id: 'karshi', name: 'Qarshi', latitude: 38.8606, longitude: 65.7891 },
  { id: 'urgench', name: 'Urganch / Xiva', latitude: 41.55, longitude: 60.6333 },
  { id: 'nukus', name: 'Nukus', latitude: 42.4531, longitude: 59.6103 },
];

const CACHE_TTL_MS = 20 * 60 * 1000; // 20 daqiqa kesh

export function getSeasonFromDate(date: Date = new Date()): 'summer' | 'winter' | 'equinox' {
  const month = date.getMonth(); // 0 = Yanvar ... 11 = Dekabr
  if (month === 11 || month === 0 || month === 1) return 'winter';
  if (month >= 5 && month <= 7) return 'summer';
  return 'equinox';
}

export function getWeatherConditionUz(
  weatherCode: number,
  cloudCover: number
): { label: string; icon: string } {
  if (weatherCode === 0) return { label: 'Ochiq osmon', icon: '☀️' };
  if (weatherCode === 1) return { label: 'Asosan ochiq', icon: '🌤️' };
  if (weatherCode === 2) return { label: 'Qisman bulutli', icon: '⛅' };
  if (weatherCode === 3) return { label: 'Bulutli', icon: '☁️' };
  if (weatherCode === 45 || weatherCode === 48) return { label: 'Tuman', icon: '🌫️' };
  if ((weatherCode >= 51 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 82)) {
    return { label: "Yomg'irli", icon: '🌧️' };
  }
  if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) {
    return { label: 'Qorli', icon: '❄️' };
  }
  if (weatherCode >= 95) return { label: 'Momaqaldiroq', icon: '⛈️' };
  if (cloudCover >= 70) return { label: 'Bulutli', icon: '☁️' };
  if (cloudCover >= 30) return { label: 'Qisman bulutli', icon: '⛅' };
  return { label: 'Ochiq', icon: '☀️' };
}

/**
 * Silikon quyosh panelining harorat koeffitsiyenti (-0.35% / °C, STC = 25°C)
 */
export function calculateTemperatureFactor(temperatureC?: number | null): number {
  if (temperatureC === undefined || temperatureC === null || Number.isNaN(temperatureC)) {
    return 1.0;
  }
  const factor = 1 - 0.0035 * (temperatureC - 25);
  return Math.max(0.82, Math.min(1.08, Math.round(factor * 1000) / 1000));
}

/**
 * Quyosh burchagi + Open-Meteo cloud_cover va shortwave_radiation asosida real nur intensivligi (0..1)
 */
export function calculateEffectiveLightIntensity(
  sunAltitudeIntensity: number,
  weather?: WeatherData | null
): number {
  if (sunAltitudeIntensity <= 0) return 0;
  if (!weather) return sunAltitudeIntensity;

  const cloudFactor = 1 - (Math.max(0, Math.min(100, weather.cloudCover)) / 100) * 0.65;
  if (weather.isDay && weather.shortwaveRadiation > 0) {
    const radRatio = Math.min(1, weather.shortwaveRadiation / 850);
    const blended = sunAltitudeIntensity * (0.55 * cloudFactor + 0.45 * Math.max(0.25, radRatio));
    return Math.max(0.05, Math.min(1, Math.round(blended * 100) / 100));
  }

  return Math.max(0.05, Math.min(1, Math.round(sunAltitudeIntensity * cloudFactor * 100) / 100));
}

function getFallbackWeather(cityName: string, latitude: number, longitude: number): WeatherData {
  const season = getSeasonFromDate();
  const tempBySeason = season === 'winter' ? 4 : season === 'summer' ? 32 : 18;
  const radBySeason = season === 'winter' ? 280 : season === 'summer' ? 760 : 520;
  const cloudBySeason = season === 'winter' ? 35 : season === 'summer' ? 10 : 20;
  const cond = getWeatherConditionUz(cloudBySeason > 30 ? 2 : 0, cloudBySeason);

  return {
    cityName,
    latitude,
    longitude,
    temperatureC: tempBySeason,
    cloudCover: cloudBySeason,
    isDay: true,
    shortwaveRadiation: radBySeason,
    weatherCode: cloudBySeason > 30 ? 2 : 0,
    conditionLabel: cond.label,
    conditionIcon: cond.icon,
    fetchedAt: Date.now(),
    isFallback: true,
  };
}

export async function fetchOpenMeteoWeather(
  latitude: number,
  longitude: number,
  cityName: string,
  forceRefresh: boolean = false
): Promise<WeatherData> {
  const cacheKey = `solargrid_weather_${latitude.toFixed(2)}_${longitude.toFixed(2)}`;

  if (!forceRefresh && typeof window !== 'undefined') {
    try {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        const cached: WeatherData = JSON.parse(cachedRaw);
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
          return { ...cached, cityName };
        }
      }
    } catch {}
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,cloud_cover,is_day,shortwave_radiation,weather_code&timezone=auto`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const json = await res.json();
    const cur = json?.current;
    if (!cur) {
      throw new Error('Open-Meteo current payload empty');
    }

    const temperatureC = Math.round(Number(cur.temperature_2m ?? 15));
    const cloudCover = Math.max(0, Math.min(100, Math.round(Number(cur.cloud_cover ?? 0))));
    const isDay = Number(cur.is_day ?? 1) === 1;
    const shortwaveRadiation = Math.max(0, Math.round(Number(cur.shortwave_radiation ?? 0)));
    const weatherCode = Number(cur.weather_code ?? 0);
    const cond = getWeatherConditionUz(weatherCode, cloudCover);

    const data: WeatherData = {
      cityName,
      latitude,
      longitude,
      temperatureC,
      cloudCover,
      isDay,
      shortwaveRadiation,
      weatherCode,
      conditionLabel: cond.label,
      conditionIcon: cond.icon,
      fetchedAt: Date.now(),
      isFallback: false,
    };

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(data));
      } catch {}
    }

    return data;
  } catch {
    clearTimeout(timer);
    return getFallbackWeather(cityName, latitude, longitude);
  }
}
