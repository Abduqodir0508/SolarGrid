import { Roof, PlacedPanel, FinancialSettings, CalculationResult, WeatherData } from '@/types/solar';
import { DEFAULT_SOLAR_PANELS } from '@/constants/solarPanels';
import { calculateTemperatureFactor } from './weatherService';

/**
 * Tom qiyaligi, azimuti va kronshteyn qiyaligiga qarab quyosh samaradorlik foizini hisoblash
 * O'zbekiston kengligi (~41° N) uchun kalibrlangan fotovoltaik fizika modeli
 */
export function calculateEfficiencyScore(pitch: number, azimuth: number, tiltAngle?: number): number {
  // Agar tom mutlaqo tekis bo'lsa (0°-5°), lekin panellar kronshteynda o'rnatilgan bo'lsa:
  const effectivePitch = pitch <= 5 && tiltAngle ? tiltAngle : pitch;

  // Optimal burchak O'zbekiston uchun 32° - 35°
  const optimalPitch = 33;
  const pitchRad = (effectivePitch * Math.PI) / 180;

  // Janubdan (180°) og'ish burchagi
  const azimuthDeviation = Math.abs(azimuth - 180);
  const azimuthDevRad = (azimuthDeviation * Math.PI) / 180;

  // Burchak koeffitsiyenti
  const pitchFactor = 1 - 0.00025 * Math.pow(effectivePitch - optimalPitch, 2);

  // Azimut koeffitsiyenti (qiyalik qancha baland bo'lsa, azimut shuncha muhim)
  const pitchInfluence = Math.sin(pitchRad);
  const azimuthFactor = 1 - pitchInfluence * 0.45 * (1 - Math.cos(azimuthDevRad));

  let score = pitchFactor * azimuthFactor * 100;

  // Chegaralash: 40% dan 100% gacha
  score = Math.max(40, Math.min(100, score));
  return Math.round(score * 10) / 10;
}

/**
 * Quyoshning osmondagi pozitsiyasini hisoblash (Simulyatsiya uchun)
 * time: 6.0 dan 20.0 gacha
 * season: 'summer' | 'winter' | 'equinox'
 */
export function calculateSunPosition(
  time: number,
  season: 'summer' | 'winter' | 'equinox'
): { altitudeDeg: number; azimuthDeg: number; intensity: number } {
  const hourAngle = (time - 12) * 15;

  let maxAltitude = 72; // Yozda Toshkentda ~72°
  if (season === 'winter') {
    maxAltitude = 26;   // Qishda ~26°
  } else if (season === 'equinox') {
    maxAltitude = 49;   // Bahor/Kuz ~49°
  }

  const hourRad = (hourAngle * Math.PI) / 180;
  const altitude = Math.max(0, maxAltitude * Math.cos(hourRad * 0.95));
  const azimuth = 180 + hourAngle * 1.1;
  const intensity = Math.max(0, Math.sin((altitude * Math.PI) / 180));

  return {
    altitudeDeg: Math.round(altitude * 10) / 10,
    azimuthDeg: Math.round(azimuth * 10) / 10,
    intensity: Math.round(intensity * 100) / 100,
  };
}

/**
 * Bitta tom bo'yicha texnik va moliyaviy smeta hisoblash
 */
export function calculateProjectMetrics(
  roof: Roof,
  panels: PlacedPanel[],
  financial: FinancialSettings,
  weather?: WeatherData | null
): CalculationResult {
  const totalPanels = panels.length;

  // Jami quvvat (Vt va kVt)
  const totalWatt = panels.reduce((sum, p) => sum + (p.power || 0), 0);
  const totalCapacityKw = Math.round((totalWatt / 1000) * 100) / 100;

  // Tom maydoni (m²)
  const roofAreaSqM = Math.round(((roof.width * roof.height) / 10000) * 10) / 10;

  // Panellar maydoni (m²)
  const panelsAreaSqCm = panels.reduce((sum, p) => sum + (p.width * p.height), 0);
  const panelsAreaSqM = Math.round((panelsAreaSqCm / 10000) * 10) / 10;

  const roofCoveragePercent = roofAreaSqM > 0
    ? Math.min(100, Math.round((panelsAreaSqM / roofAreaSqM) * 100))
    : 0;

  // Unumdorlik koeffitsiyenti
  const efficiencyScore = calculateEfficiencyScore(roof.pitch, roof.azimuth, roof.tiltAngle);
  const efficiencyRatio = efficiencyScore / 100;

  // Harorat koeffitsiyenti (-0.35%/°C, 25°C ga nisbatan) va real bulutlilik ta'siri
  const tempFactor = calculateTemperatureFactor(weather?.temperatureC);
  const cloudModFactor = weather
    ? 1 - (Math.max(0, Math.min(100, weather.cloudCover)) / 100) * 0.18
    : 1.0;

  // Montaj havo oralig'i koeffitsiyenti:
  // - Standart (10 sm havo oralig'i): 1.0 (100% sovutish)
  // - Yopishtirilgan (Flush / 2 sm): 0.90 (-10% qizish sababli yo'qotish)
  const airflowFactor = roof.mountingGapMode === 'flush' ? 0.9 : 1.0;

  // Tizim samaradorligi (inverter va simlardagi yo'qotishlar ~15%)
  const systemPerformanceRatio = 0.85 * tempFactor * cloudModFactor * airflowFactor;

  // Ikkifazali (Bifacial) panellar uchun oq tom albedo bonusi (+15% qo'shimcha quvvat)
  const bifacialCount = panels.filter((p) => {
    const spec = DEFAULT_SOLAR_PANELS.find((s) => s.id === p.specId);
    return spec?.category === 'bifacial';
  }).length;
  const bifacialBonus =
    totalPanels > 0 ? 1 + (bifacialCount / totalPanels) * 0.15 : 1.0;

  // Kunlik ishlab chiqarish (kVt·soat)
  const dailyProductionKwh = Math.round(
    totalCapacityKw *
      financial.solarHoursDaily *
      efficiencyRatio *
      systemPerformanceRatio *
      bifacialBonus *
      10
  ) / 10;

  // Oylik va yillik ishlab chiqarish
  const monthlyProductionKwh = Math.round(dailyProductionKwh * 30.5 * 10) / 10;
  const annualProductionKwh = Math.round(dailyProductionKwh * 365);

  // Moliyaviy ko'rsatkichlar
  const totalEstimatedCostUzs = Math.round(totalWatt * financial.systemCostPerWatt);
  const monthlySavingsUzs = Math.round(monthlyProductionKwh * financial.electricityPricePerKwh);
  const annualSavingsUzs = Math.round(annualProductionKwh * financial.electricityPricePerKwh);

  // Qoplash muddati (ROI)
  let roiYears = 0;
  let roiMonths = 0;
  if (annualSavingsUzs > 0) {
    const rawYears = totalEstimatedCostUzs / annualSavingsUzs;
    roiYears = Math.round(rawYears * 10) / 10;
    roiMonths = Math.round(rawYears * 12);
  }

  // CO2 tejalishi (tonna/yil)
  const co2SavedAnnualTons = Math.round((annualProductionKwh * 0.00052) * 10) / 10;

  return {
    totalPanels,
    totalCapacityKw,
    roofAreaSqM,
    panelsAreaSqM,
    roofCoveragePercent,
    efficiencyScore,
    dailyProductionKwh,
    monthlyProductionKwh,
    annualProductionKwh,
    totalEstimatedCostUzs,
    monthlySavingsUzs,
    annualSavingsUzs,
    roiYears,
    roiMonths,
    co2SavedAnnualTons,
  };
}

export interface MultiRoofSummary {
  combined: CalculationResult;
  byRoof: Array<{
    roof: Roof;
    panels: PlacedPanel[];
    metrics: CalculationResult;
  }>;
}

/**
 * Ko'p tomli loyihada barcha tomlar bo'yicha jamlangan va alohida hisob-kitob (Multi-Roof Metrics)
 */
export function calculateMultiRoofMetrics(
  roofs: Roof[],
  allPanels: PlacedPanel[],
  financial: FinancialSettings,
  weather?: WeatherData | null
): MultiRoofSummary {
  if (!roofs || roofs.length === 0) {
    const emptyMetrics = calculateProjectMetrics(
      { id: 'default', name: 'Tom', width: 1200, height: 800, pitch: 30, azimuth: 180, tiltAngle: 30 },
      [],
      financial,
      weather
    );
    return { combined: emptyMetrics, byRoof: [] };
  }

  const byRoof = roofs.map((roof, idx) => {
    // Agar panelda roofId bo'lsa, shu tomga mos kelishi kerak; bo'lmasa 1-tomga biriktiriladi
    const panelsForRoof = allPanels.filter((p) => {
      if (p.roofId) return p.roofId === roof.id;
      return idx === 0;
    });

    const metrics = calculateProjectMetrics(roof, panelsForRoof, financial, weather);
    return {
      roof,
      panels: panelsForRoof,
      metrics,
    };
  });

  // Barcha tomlar bo'yicha jamlash (Aggregate)
  const totalPanels = allPanels.length;
  const totalCapacityKw = Math.round(byRoof.reduce((sum, item) => sum + item.metrics.totalCapacityKw, 0) * 100) / 100;
  const totalWatt = allPanels.reduce((sum, p) => sum + (p.power || 0), 0);
  const roofAreaSqM = Math.round(byRoof.reduce((sum, item) => sum + item.metrics.roofAreaSqM, 0) * 10) / 10;
  const panelsAreaSqM = Math.round(byRoof.reduce((sum, item) => sum + item.metrics.panelsAreaSqM, 0) * 10) / 10;
  const roofCoveragePercent = roofAreaSqM > 0 ? Math.min(100, Math.round((panelsAreaSqM / roofAreaSqM) * 100)) : 0;

  const dailyProductionKwh = Math.round(byRoof.reduce((sum, item) => sum + item.metrics.dailyProductionKwh, 0) * 10) / 10;
  const monthlyProductionKwh = Math.round(dailyProductionKwh * 30.5 * 10) / 10;
  const annualProductionKwh = Math.round(dailyProductionKwh * 365);

  const totalEstimatedCostUzs = Math.round(totalWatt * financial.systemCostPerWatt);
  const monthlySavingsUzs = Math.round(monthlyProductionKwh * financial.electricityPricePerKwh);
  const annualSavingsUzs = Math.round(annualProductionKwh * financial.electricityPricePerKwh);

  let roiYears = 0;
  let roiMonths = 0;
  if (annualSavingsUzs > 0) {
    const rawYears = totalEstimatedCostUzs / annualSavingsUzs;
    roiYears = Math.round(rawYears * 10) / 10;
    roiMonths = Math.round(rawYears * 12);
  }

  const co2SavedAnnualTons = Math.round((annualProductionKwh * 0.00052) * 10) / 10;

  // O'rtacha tortilgan unumdorlik foizi
  let weightedEffSum = 0;
  let totalPwr = 0;
  byRoof.forEach((item) => {
    const pwr = item.panels.reduce((s, p) => s + p.power, 0);
    weightedEffSum += item.metrics.efficiencyScore * pwr;
    totalPwr += pwr;
  });
  const efficiencyScore = totalPwr > 0 ? Math.round((weightedEffSum / totalPwr) * 10) / 10 : 88;

  const combined: CalculationResult = {
    totalPanels,
    totalCapacityKw,
    roofAreaSqM,
    panelsAreaSqM,
    roofCoveragePercent,
    efficiencyScore,
    dailyProductionKwh,
    monthlyProductionKwh,
    annualProductionKwh,
    totalEstimatedCostUzs,
    monthlySavingsUzs,
    annualSavingsUzs,
    roiYears,
    roiMonths,
    co2SavedAnnualTons,
  };

  return {
    combined,
    byRoof,
  };
}
