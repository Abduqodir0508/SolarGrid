export type CompassDirection = 'S' | 'SW' | 'SE' | 'W' | 'E' | 'NW' | 'NE' | 'N';

export interface Roof {
  id: string;          // Har bir tom uchun unikal ID (Multi-roof uchun)
  name: string;        // Masalan: "1-Tom (Janub)", "Garaj tomi", "Sharqiy nishab"
  width: number;       // Santimetrlarda (masalan 1200 = 12m)
  height: number;      // Santimetrlarda (masalan 800 = 8m)
  pitch: number;       // 0° dan 60° gacha qiyalik burchagi
  azimuth: number;     // 0° - 360° (180° = Janub, 90° = Sharq, 270° = G'arb, 0° = Shimol)
  tiltAngle: number;   // Panellarning kronshteyn qiyalik burchagi (20° - 35°, O'zbekiston uchun 30° - 35°)
  material?: 'metal_sheet' | 'tile' | 'flat_concrete' | 'slate';
  mountingGapMode?: 'standard' | 'flush'; // 'standard' = 10 sm havo oralig'i (100%), 'flush' = 2 sm (-10%)
  positionX?: number;  // 3D va 2D Master Plan da X siljish (metrda)
  positionZ?: number;  // 3D va 2D Master Plan da Z siljish (metrda)
}

export interface SolarPanelSpec {
  id: string;
  brand: string;
  model: string;
  power: number;       // Watt (masalan 550W)
  width: number;       // sm (masalan 113.4)
  height: number;      // sm (masalan 227.8)
  thickness: number;   // sm (masalan 3.5)
  efficiency: number;  // Foiz (masalan 22.8%)
  priceEstimated: number; // Taxminiy narxi so'mda
  color: string;
  category?: 'monocrystalline' | 'bifacial' | 'polycrystalline' | 'solar_tile' | 'flexible';
  crystalType?: 'Monokristal' | 'Polikristal' | 'Yupqa qatlamli (CIGS)';
  mechanicalDesign?: 'An’anaviy' | 'Ikkifazali (Bifacial)' | 'Quyosh kafeli' | 'Moslashuvchan';
  cellTech?: string;
  weightKg?: number;
  recommendedFor?: string;
  isCustom?: boolean;
}

export interface EssEquipmentSpec {
  id: string;
  brand: string;
  model: string;
  type: 'battery' | 'inverter';
  capacityKwh: number; // Batareya sig'imi (kWh), invertor uchun 0
  powerKw: number;     // Quvvati (kW)
  priceUzs: number;    // Taxminiy narxi (so'm)
  description: string;
}

export interface SelectedEssConfig {
  batteryId?: string | null;
  inverterId?: string | null;
  wall: 'front' | 'back' | 'left' | 'right';
  offsetRatio: number; // -0.7 dan +0.7 gacha devor bo'ylab surish
}

export interface PlacedPanel {
  id: string;
  roofId?: string;     // Qaysi tomga tegishli ekanligi (Multi-roof)
  specId: string;
  x: number;           // Tom chap chetidan santimetrda
  y: number;           // Tom tepa chetidan santimetrda
  rotation: 0 | 90;    // 0 = Portret (tik), 90 = Peyzaj (yotgan)
  width: number;       // Amaldagi eni (rotation ga qarab)
  height: number;      // Amaldagi bo'yi (rotation ga qarab)
  power: number;
  label?: string;
  isValid?: boolean;   // Tom ichidami va to'qnashuv yo'qmi
  collisionWith?: string[];
}

export interface WeatherData {
  cityName: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  cloudCover: number;        // 0 - 100 %
  isDay: boolean;
  shortwaveRadiation: number; // W/m²
  weatherCode: number;
  conditionLabel: string;
  conditionIcon: string;
  fetchedAt: number;
  isFallback?: boolean;
}

export interface SimulationState {
  time: number;        // 6.0 dan 20.0 gacha (masalan 12.5 = 12:30)
  season: 'summer' | 'winter' | 'equinox';
  weather?: WeatherData | null;
}

export interface FinancialSettings {
  electricityPricePerKwh: number; // So'm (standart 900 so'm)
  systemCostPerWatt: number;      // Invertor, montaj va karkas bilan (standart 7,000 so'm/W)
  solarHoursDaily: number;        // O'rtacha samarali quyosh soatlari (O'zbekistonda 5.2 soat)
}

export interface CalculationResult {
  totalPanels: number;
  totalCapacityKw: number;        // Jami quvvat kVt
  roofAreaSqM: number;            // Tom maydoni m²
  panelsAreaSqM: number;          // Panellar maydoni m²
  roofCoveragePercent: number;    // Tom qoplanishi %
  efficiencyScore: number;        // Azimut va burchak bo'yicha unumdorlik (0 - 100%)
  dailyProductionKwh: number;     // Kunlik ishlab chiqarish
  monthlyProductionKwh: number;   // Oylik ishlab chiqarish
  annualProductionKwh: number;    // Yillik ishlab chiqarish
  totalEstimatedCostUzs: number;  // Jami investitsiya summasi
  monthlySavingsUzs: number;      // Oylik tejamkorlik
  annualSavingsUzs: number;       // Yillik tejamkorlik
  roiYears: number;               // Qoplash muddati (yil)
  roiMonths: number;              // Qoplash muddati (oy)
  co2SavedAnnualTons: number;     // CO2 tejalishi (tonna)
}

export interface RulerMeasurement {
  panelId: string;
  leftCm: number;
  rightCm: number;
  topCm: number;
  bottomCm: number;
  nearestNeighbor?: {
    distanceCm: number;
    direction: 'left' | 'right' | 'top' | 'bottom';
    neighborId: string;
  };
}

export interface AutoLayoutConfig {
  specId: string;
  mode: 'max_fit' | 'center_row' | 'center_grid' | 'top_aligned';
  densityMode?: 'max_capacity' | 'standard_engineering';
  targetCount?: number;
  rotation: 0 | 90;
  spacingCm: number;      // Qatorlar orasidagi masofa (shading oraliq: 50 - 120 sm)
  colSpacingCm?: number;  // Yonma-yon panellar orasidagi oraliq (2 - 3 sm, default 2.5)
  marginCm: number;       // Tom chetlaridan xavfsizlik masofasi (30 - 50 sm, default 40)
  tiltAngle?: number;     // Panellarning kronshteyn qiyalik burchagi (20° - 35°)
}

export type SolarSystemType = 'on_grid' | 'off_grid' | 'hybrid';

export interface ProjectData {
  id: string;          // Har bir loyiha uchun unikal ID
  version: string;
  projectName: string;
  clientName: string;
  clientPhone?: string;
  address?: string;    // Masalan: "Qo'yliq 6-massiv, 5-dom"
  notes?: string;
  roof: Roof;          // Hozirgi tanlangan faol tom (orqaga moslik uchun)
  roofs?: Roof[];      // Barcha tomlar ro'yxati (Multi-roof)
  activeRoofId?: string; // Faol tom ID si
  panels: PlacedPanel[];
  financialSettings: FinancialSettings;
  systemType?: SolarSystemType;
  essConfig?: SelectedEssConfig | null;
  createdAt: string;
  updatedAt: string;
}
