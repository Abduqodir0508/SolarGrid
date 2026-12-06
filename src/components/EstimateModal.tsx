'use client';

import React, { useEffect, useState, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { ProjectData, WeatherData, SolarSystemType } from '@/types/solar';
import { calculateMultiRoofMetrics } from '@/utils/solarCalc';
import { DEFAULT_ESS_EQUIPMENT, DEFAULT_SOLAR_PANELS } from '@/constants/solarPanels';
import {
  Printer,
  X,
  FileText,
  Sun,
  ShieldCheck,
  TrendingUp,
  Ruler,
  Layers,
  Sliders,
  Package,
  Wrench,
  CheckCircle2,
  Coins,
} from 'lucide-react';

interface EstimateModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectData;
  onUpdateClientInfo: (name: string, phone: string) => void;
  weather?: WeatherData | null;
  onSystemTypeChange?: (type: SolarSystemType) => void;
}

function formatUzs(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${absStr} so'm`;
}

function selectInverterKw(totalKw: number): number {
  if (totalKw <= 0) return 0;
  const standardRatings = [3, 5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150];
  const match = standardRatings.find((r) => r >= totalKw * 0.92);
  return match || Math.ceil(totalKw / 10) * 10;
}

export const EstimateModal: React.FC<EstimateModalProps> = ({
  isOpen,
  onClose,
  project,
  weather,
  onSystemTypeChange,
}) => {
  const [electricityPrice, setElectricityPrice] = useState<number>(
    project.financialSettings?.electricityPricePerKwh || 900
  );
  const [systemCostPerKw, setSystemCostPerKw] = useState<number>(
    (project.financialSettings?.systemCostPerWatt || 7200) * 1000
  );
  const [selfConsumptionPct, setSelfConsumptionPct] = useState<number>(40);
  const [systemType, setSystemType] = useState<SolarSystemType>(
    project.systemType || (project.essConfig?.batteryId ? 'hybrid' : 'on_grid')
  );

  useEffect(() => {
    if (project.systemType) {
      setSystemType(project.systemType);
    }
  }, [project.id, project.systemType]);

  const selectedBattery = useMemo(() => {
    if (systemType === 'on_grid') return null;
    return (
      DEFAULT_ESS_EQUIPMENT.find((e) => e.id === project.essConfig?.batteryId) ||
      DEFAULT_ESS_EQUIPMENT.find((e) => e.type === 'battery') ||
      null
    );
  }, [project.essConfig?.batteryId, systemType]);

  const selectedInverter = useMemo(
    () => DEFAULT_ESS_EQUIPMENT.find((e) => e.id === project.essConfig?.inverterId) || null,
    [project.essConfig?.inverterId]
  );

  const handleSelectSystemType = (nextType: SolarSystemType) => {
    setSystemType(nextType);
    if (onSystemTypeChange) onSystemTypeChange(nextType);
  };

  // Loyiha o'zgarganda boshlang'ich tariflarni sinxronlash
  useEffect(() => {
    setElectricityPrice(project.financialSettings?.electricityPricePerKwh || 900);
    setSystemCostPerKw((project.financialSettings?.systemCostPerWatt || 7200) * 1000);
  }, [
    project.id,
    project.financialSettings?.electricityPricePerKwh,
    project.financialSettings?.systemCostPerWatt,
  ]);

  // Confetti animatsiyasi ochilganda
  useEffect(() => {
    if (isOpen && project.panels.length > 0) {
      try {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#F59E0B', '#10B981', '#1E293B'],
        });
      } catch (e) {}
    }
  }, [isOpen, project.panels.length]);

  const roofsList = project.roofs && project.roofs.length > 0 ? project.roofs : [project.roof];

  const effectiveFinancial = useMemo(
    () => ({
      ...project.financialSettings,
      electricityPricePerKwh: Math.max(100, electricityPrice || 900),
      systemCostPerWatt: Math.max(500, (systemCostPerKw || 7200000) / 1000),
    }),
    [project.financialSettings, electricityPrice, systemCostPerKw]
  );

  const multiSummary = useMemo(
    () => calculateMultiRoofMetrics(roofsList, project.panels, effectiveFinancial, weather),
    [roofsList, project.panels, effectiveFinancial, weather]
  );
  const metrics = multiSummary.combined;

  // Tomga tushadigan umumiy yuklama (og'irlik) hisob-kitobi
  const roofLoadInfo = useMemo(() => {
    const panelsWeightKg = project.panels.reduce((sum, p) => {
      const spec = DEFAULT_SOLAR_PANELS.find((s) => s.id === p.specId);
      return sum + (spec?.weightKg ?? 27.5);
    }, 0);
    const mountingWeightKg = project.panels.reduce((sum, p) => {
      const spec = DEFAULT_SOLAR_PANELS.find((s) => s.id === p.specId);
      const isTileOrFlex = spec?.category === 'solar_tile' || spec?.category === 'flexible';
      return sum + (isTileOrFlex ? 0.5 : 2.5);
    }, 0);
    const totalLoadKg = Math.round((panelsWeightKg + mountingWeightKg) * 10) / 10;
    const kgPerSqM =
      metrics.roofAreaSqM > 0 ? Math.round((totalLoadKg / metrics.roofAreaSqM) * 10) / 10 : 0;

    return {
      panelsWeightKg: Math.round(panelsWeightKg * 10) / 10,
      mountingWeightKg: Math.round(mountingWeightKg * 10) / 10,
      totalLoadKg,
      kgPerSqM,
    };
  }, [project.panels, metrics.roofAreaSqM]);

  // BOM (Materiallar va Xarajatlar Smetasi) hisob-kitobi
  const bomData = useMemo(() => {
    const totalPanels = metrics.totalPanels;
    const totalKw = metrics.totalCapacityKw;
    const capex = metrics.totalEstimatedCostUzs;

    if (totalPanels === 0 || capex === 0) {
      return {
        avgPanelWatt: 550,
        inverterKw: 0,
        railMeters: 0,
        cableMeters: 0,
        items: [] as Array<{
          name: string;
          spec: string;
          qty: string;
          unitPrice: number;
          totalPrice: number;
        }>,
        capex: 0,
      };
    }

    const totalWatt = project.panels.reduce((s, p) => s + (p.power || 550), 0);
    const avgPanelWatt = Math.round(totalWatt / totalPanels);
    const inverterKw = selectInverterKw(totalKw);
    const railMeters = Math.round(totalPanels * 2.4);
    const cableMeters = Math.max(20, Math.round(totalPanels * 3.5));

    // Proporsional xarajatlar taqsimoti (jami = capex)
    const unitPanelPrice = Math.round((capex * 0.44) / totalPanels / 10000) * 10000;
    const panelsTotal = unitPanelPrice * totalPanels;
    const inverterTotal = Math.round((capex * 0.21) / 10000) * 10000;
    const mountingTotal = Math.round((capex * 0.13) / 10000) * 10000;
    const electricalTotal = Math.round((capex * 0.10) / 10000) * 10000;
    const installationTotal = Math.max(
      0,
      capex - (panelsTotal + inverterTotal + mountingTotal + electricalTotal)
    );

    const items = [
      {
        name: `Quyosh panellari (${avgPanelWatt}W Monocrystalline Tier-1)`,
        spec: 'Yuqori samaradorlikdagi Half-Cell N-type / PERC modul',
        qty: `${totalPanels} ta`,
        unitPrice: unitPanelPrice,
        totalPrice: panelsTotal,
      },
      {
        name: selectedInverter
          ? `${selectedInverter.brand} ${selectedInverter.model}`
          : systemType === 'off_grid'
            ? `Off-Grid Avtonom Invertor (${inverterKw} kVt)`
            : systemType === 'hybrid'
              ? `Gibrid Invertor (${inverterKw} kVt)`
              : `On-Grid Tarmoq Invertori (${inverterKw} kVt)`,
        spec: selectedInverter
          ? selectedInverter.description
          : systemType === 'on_grid'
            ? 'Tarmoqqa ulangan MPPT invertor (batareyasiz)'
            : '3-fazali MPPT nazoratchi, batareya va Wi-Fi monitoring bilan',
        qty: '1 dona',
        unitPrice: selectedInverter ? selectedInverter.priceUzs : inverterTotal,
        totalPrice: selectedInverter ? selectedInverter.priceUzs : inverterTotal,
      },
      {
        name: 'Alyuminiy kronshteyn va profillar komplekti',
        spec: "Anodlangan reyka, o'rta va chekka qisqichlar, zanglamas boltlar",
        qty: `${railMeters} m (${totalPanels} komp.)`,
        unitPrice: Math.round(mountingTotal / totalPanels),
        totalPrice: mountingTotal,
      },
      {
        name: 'DC/AC quyosh kabellari, himoya qutisi va zazemleniye',
        spec: `4mm²/6mm² kabel (~${cableMeters} m), MC4, DC/AC SPD, avtomatlar, yerga ulash`,
        qty: '1 komplekt',
        unitPrice: electricalTotal,
        totalPrice: electricalTotal,
      },
      {
        name: "Montaj, o'rnatish va ishga tushirish xizmati",
        spec: 'Karkas yig‘ish, elektr ulash, tizimni sinovdan o‘tkazish',
        qty: `${totalKw} kVt tizim`,
        unitPrice: totalKw > 0 ? Math.round(installationTotal / totalKw) : installationTotal,
        totalPrice: installationTotal,
      },
    ];

    if (selectedBattery) {
      items.push({
        name: `${selectedBattery.brand} ${selectedBattery.model}`,
        spec: selectedBattery.description,
        qty: '1 dona',
        unitPrice: selectedBattery.priceUzs,
        totalPrice: selectedBattery.priceUzs,
      });
    }

    const totalCapexWithEss = items.reduce((s, it) => s + it.totalPrice, 0);

    return {
      avgPanelWatt,
      inverterKw,
      railMeters,
      cableMeters,
      items,
      capex: totalCapexWithEss,
    };
  }, [
    metrics.totalPanels,
    metrics.totalCapacityKw,
    metrics.totalEstimatedCostUzs,
    project.panels,
    selectedBattery,
    selectedInverter,
    systemType,
  ]);

  // ROI, Payback va 25 yillik Sof Foyda (0.5%/yil degradatsiya bilan) + Tizim turi bo'yicha daromad
  const financialForecast = useMemo(() => {
    const capex = bomData.capex || metrics.totalEstimatedCostUzs;
    const isOffGrid = systemType === 'off_grid';
    const selfRatio = isOffGrid ? 1 : Math.max(0, Math.min(100, selfConsumptionPct)) / 100;
    const exportRatio = 1 - selfRatio;

    const monthlySelfKwh = metrics.monthlyProductionKwh * selfRatio;
    const monthlyExportKwh = metrics.monthlyProductionKwh * exportRatio;
    const monthlySelfSavingsUzs = Math.round(
      monthlySelfKwh * effectiveFinancial.electricityPricePerKwh
    );
    // Off-Grid tarmoqqa ulanmaydi -> sotuv 0 so'm; On-Grid va Gibrid -> 1 000 so'm/kVt·s
    const monthlyExportIncomeUzs = isOffGrid ? 0 : Math.round(monthlyExportKwh * 1000);
    const totalMonthlyBenefitUzs = monthlySelfSavingsUzs + monthlyExportIncomeUzs;
    const annualSavings = totalMonthlyBenefitUzs * 12;

    const totalMonths =
      totalMonthlyBenefitUzs > 0 ? Math.round(capex / totalMonthlyBenefitUzs) : 0;
    const paybackYears = Math.floor(totalMonths / 12);
    const paybackRemMonths = totalMonths % 12;

    const calcCumulativeRevenue = (years: number): number => {
      let sum = 0;
      for (let y = 1; y <= years; y++) {
        // Har yili 0.5% panel degradatsiyasi
        sum += annualSavings * Math.pow(0.995, y - 1);
      }
      return Math.round(sum);
    };

    const rev5 = calcCumulativeRevenue(5);
    const rev10 = calcCumulativeRevenue(10);
    const rev25 = calcCumulativeRevenue(25);

    const milestones = [1, 3, 5, 10, 25].map((yr) => {
      const cumRev = calcCumulativeRevenue(yr);
      const netProfit = cumRev - capex;
      const recoveryPct = capex > 0 ? Math.min(100, Math.round((cumRev / capex) * 100)) : 0;
      return {
        year: yr,
        cumRev,
        netProfit,
        recoveryPct,
        isPaidBack: cumRev >= capex && capex > 0,
      };
    });

    // "Quyoshli xonadon" 1000 so'm/kVt·s benchmark
    const quyoshliXonadonAnnual = Math.round(metrics.annualProductionKwh * 1000);

    return {
      paybackYears,
      paybackRemMonths,
      totalMonths,
      monthlySelfSavingsUzs,
      monthlyExportIncomeUzs,
      totalMonthlyBenefitUzs,
      netProfit5: rev5 - capex,
      netProfit10: rev10 - capex,
      netProfit25: rev25 - capex,
      milestones,
      quyoshliXonadonAnnual,
    };
  }, [
    bomData.capex,
    metrics.totalEstimatedCostUzs,
    metrics.monthlyProductionKwh,
    metrics.annualProductionKwh,
    effectiveFinancial.electricityPricePerKwh,
    selfConsumptionPct,
    systemType,
  ]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  // Usta uchun montaj qatorlarini guruhlash
  const rowsMap = new Map<number, typeof project.panels>();
  const sortedPanels = [...project.panels].sort((a, b) => a.y - b.y || a.x - b.x);

  sortedPanels.forEach((p) => {
    let foundRowKey: number | null = null;
    for (const key of Array.from(rowsMap.keys())) {
      if (Math.abs(key - p.y) < 25) {
        foundRowKey = key;
        break;
      }
    }
    if (foundRowKey !== null) {
      rowsMap.get(foundRowKey)!.push(p);
    } else {
      rowsMap.set(p.y, [p]);
    }
  });

  const rowsList = Array.from(rowsMap.entries()).map(([rowY, rowPanels], idx) => {
    const leftMargin = Math.min(...rowPanels.map((p) => p.x));
    const rightMargin = Math.min(
      ...rowPanels.map((p) => project.roof.width - (p.x + p.width))
    );
    const topMargin = rowY;
    const count = rowPanels.length;
    const totalPower = rowPanels.reduce((sum, p) => sum + p.power, 0);

    return {
      rowNumber: idx + 1,
      topMarginCm: Math.round(topMargin * 10) / 10,
      leftMarginCm: Math.round(leftMargin * 10) / 10,
      rightMarginCm: Math.round(rightMargin * 10) / 10,
      count,
      totalPowerKw: Math.round((totalPower / 1000) * 100) / 100,
    };
  });

  const todayStr = new Date().toLocaleDateString('uz-UZ');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-navy-950/70 backdrop-blur-sm overflow-y-auto animate-in fade-in">
      <div className="bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl border border-cream-200 relative my-auto max-h-[95vh] overflow-y-auto print:max-h-none print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none print:overflow-visible">
        
        {/* Yuqori boshqaruv paneli (Chop etilganda yashirin) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-cream-200 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-navy-900">
                Loyiha Smetasi va Montaj Sxemasi (Multi-Roof)
              </h2>
              <p className="text-xs text-navy-600">
                Chop etish (Print / PDF) uchun tayyorlangan rasmiy muhandislik va moliyaviy hujjat
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white hover:bg-navy-800 rounded-xl text-xs font-bold shadow-md transition-all active:scale-95"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Chop etish (PDF)</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-navy-900 rounded-xl hover:bg-cream-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* TARIF, STANSIYA TURI VA NARXLARNI SOZLASH PANELI (Print paytida yashirin) */}
        <div className="mb-6 bg-amber-50/70 border border-amber-200 rounded-2xl p-4 print:hidden space-y-3">
          {/* Stansiya turini 1 klik bilan almashtirish */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-200/80">
            <span className="text-xs font-bold text-navy-950">
              ⚡ Stansiya turi (Taqqoslash):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'on_grid', label: 'On-Grid (Tarmoqqa)' },
                { id: 'off_grid', label: 'Off-Grid (Avtonom)' },
                { id: 'hybrid', label: 'Gibrid (Universal)' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectSystemType(st.id as SolarSystemType)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                    systemType === st.id
                      ? 'bg-navy-900 text-white border-navy-900 shadow-xs'
                      : 'bg-white text-navy-700 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <Coins className="w-4 h-4 text-amber-600" />
              <span>Tarif va narxlarni sozlash (Smeta va ROI real vaqtda yangilanadi)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setElectricityPrice(900)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  electricityPrice === 900
                    ? 'bg-navy-900 text-white border-navy-900'
                    : 'bg-white text-navy-700 border-amber-200 hover:bg-amber-100'
                }`}
              >
                Aholi (900 so&apos;m)
              </button>
              <button
                type="button"
                onClick={() => setElectricityPrice(1000)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  electricityPrice === 1000
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-navy-700 border-amber-200 hover:bg-amber-100'
                }`}
              >
                Quyoshli xonadon (1 000 so&apos;m)
              </button>
              <button
                type="button"
                onClick={() => setElectricityPrice(1500)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  electricityPrice === 1500
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-navy-700 border-amber-200 hover:bg-amber-100'
                }`}
              >
                Tijorat (1 500 so&apos;m)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-navy-800 mb-1">
                Elektr energiya tarifi (so&apos;m / kVt·s)
              </label>
              <input
                type="number"
                min={100}
                step={50}
                value={electricityPrice}
                onChange={(e) => setElectricityPrice(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-bold text-navy-950 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-navy-800 mb-1">
                1 kVt tizim narxi — kalit topshirish (so&apos;m / kVt)
              </label>
              <input
                type="number"
                min={1000000}
                step={100000}
                value={systemCostPerKw}
                onChange={(e) => setSystemCostPerKw(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-bold text-navy-950 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-navy-800 mb-1">
                Uyning o&apos;z iste&apos;moli: {selfConsumptionPct}% (Sotuv: {100 - selfConsumptionPct}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={selfConsumptionPct}
                onChange={(e) => setSelfConsumptionPct(Number(e.target.value))}
                className="w-full h-2 mt-2 bg-amber-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {/* PRINT HUJJAT BOSHI */}
        <div className="space-y-6 text-navy-900">
          
          {/* Hujjat shapkasi */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-navy-900 break-inside-avoid">
            <div>
              <div className="flex items-center gap-2">
                <Sun className="w-6 h-6 text-amber-500" />
                <span className="text-2xl font-black text-navy-950 tracking-tight">
                  SolarGrid
                </span>
                <span className="text-[10px] bg-navy-900 text-white font-bold px-2 py-0.5 rounded">
                  MUHANDISLIK SMETASI
                </span>
              </div>
              <p className="text-xs text-navy-600 mt-1">
                Quyosh fotoelektr tizimlari konstruksiyasi, BOM smetasi va moliyaviy tahlil
              </p>
            </div>

            <div className="text-right text-xs">
              <p className="font-bold text-navy-900">Hujjat sanasi: {todayStr}</p>
              <p className="text-gray-500 font-mono">Loyiha ID: {project.id.slice(0, 14)}</p>
              <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                Tarif: {formatUzs(effectiveFinancial.electricityPricePerKwh)}/kVt·s
              </p>
            </div>
          </div>

          {/* Obyekt va Mijoz ma'lumotlari */}
          <div className="bg-cream-50 p-4 rounded-2xl border border-cream-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs break-inside-avoid">
            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Obyekt / Loyiha:</span>
              <strong className="text-sm font-black text-navy-950 block">{project.projectName}</strong>
              <span className="text-navy-700 block mt-0.5">Manzil: {project.address || "Ko'rsatilmagan"}</span>
              <span className="text-navy-700 block mt-0.5 font-semibold text-amber-800">
                Tomlar soni: {roofsList.length} ta seksiya · Jami: {metrics.totalPanels} ta panel ({metrics.totalCapacityKw} kVt)
              </span>
            </div>

            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Buyurtmachi (Mijoz):</span>
              <strong className="text-sm font-black text-navy-950 block">{project.clientName}</strong>
              <span className="text-navy-700 block mt-0.5">Telefon: {project.clientPhone || "Kiritilmagan"}</span>
            </div>
          </div>

          {/* 1. KO'P TOMLAR BO'YICHA TAFSILOTLAR (MULTI-ROOF JADVALI) */}
          {roofsList.length > 0 && (
            <div className="space-y-2 break-inside-avoid">
              <div className="flex items-center gap-2 text-navy-900">
                <Layers className="w-5 h-5 text-amber-600" />
                <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                  1. Tomlar va seksiyalar bo&apos;yicha hisob-kitob ({roofsList.length} ta tom)
                </h3>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-cream-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-cream-100 text-navy-800 uppercase font-bold text-[10px] tracking-wider border-b border-cream-200">
                    <tr>
                      <th className="px-3 py-2.5">Tom / Seksiya</th>
                      <th className="px-3 py-2.5">O&apos;lchamlari</th>
                      <th className="px-3 py-2.5">Qiyalik &amp; Azimut</th>
                      <th className="px-3 py-2.5">Kronshteyn</th>
                      <th className="px-3 py-2.5">Panellar</th>
                      <th className="px-3 py-2.5">Quvvat</th>
                      <th className="px-3 py-2.5">Oylik ishlab chiqarish</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200 bg-white">
                    {multiSummary.byRoof.map((item, idx) => (
                      <tr key={item.roof.id || idx} className="hover:bg-cream-50 font-medium">
                        <td className="px-3 py-2 font-bold text-navy-950">{item.roof.name || `${idx + 1}-Tom`}</td>
                        <td className="px-3 py-2 font-mono">
                          {(item.roof.width / 100).toFixed(1)} × {(item.roof.height / 100).toFixed(1)} m
                        </td>
                        <td className="px-3 py-2">
                          {item.roof.pitch}° / {item.roof.azimuth === 180 ? 'Janub' : `${item.roof.azimuth}°`}
                        </td>
                        <td className="px-3 py-2 font-bold text-amber-700">
                          📐 {item.roof.tiltAngle || 30}°
                        </td>
                        <td className="px-3 py-2 font-bold text-navy-900">{item.panels.length} ta</td>
                        <td className="px-3 py-2 font-bold text-emerald-700">{item.metrics.totalCapacityKw} kVt</td>
                        <td className="px-3 py-2 text-navy-800">{item.metrics.monthlyProductionKwh} kVt·s</td>
                      </tr>
                    ))}
                    <tr className="bg-cream-100 font-extrabold text-navy-950">
                      <td colSpan={4} className="px-3 py-2 uppercase">JAMI BARCHA TOMLAR BO&apos;YICHA:</td>
                      <td className="px-3 py-2 text-amber-700">{metrics.totalPanels} ta</td>
                      <td className="px-3 py-2 text-emerald-700">{metrics.totalCapacityKw} kVt</td>
                      <td className="px-3 py-2">{metrics.monthlyProductionKwh} kVt·s</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Tomga tushadigan umumiy yuklama (Og'irlik) */}
              {metrics.totalPanels > 0 && (
                <div className="bg-cream-50 border border-cream-200 rounded-xl px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="text-navy-800 font-semibold">
                    ⚖️ <strong>Tomga tushadigan umumiy yuklama:</strong>{' '}
                    {metrics.totalPanels} ta panel ({roofLoadInfo.panelsWeightKg} kg) + kronshteyn ({roofLoadInfo.mountingWeightKg} kg)
                  </span>
                  <strong className="font-mono text-navy-950">
                    {roofLoadInfo.totalLoadKg} kg ({roofLoadInfo.kgPerSqM} kg/m²)
                  </strong>
                </div>
              )}
            </div>
          )}

          {/* MONTAJ VA BO'SHLIQ STANDARTLARI */}
          <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 space-y-2 text-xs break-inside-avoid">
            <div className="flex items-center gap-2 text-amber-900 font-bold">
              <Sliders className="w-4 h-4 text-amber-600" />
              <span>O&apos;zbekiston montaj va soya tushmaslik standartlari:</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-navy-900">
              <div className="bg-white p-2 rounded-xl border border-amber-100">
                <span className="text-gray-500 block">Kronshteyn qiyaligi:</span>
                <strong className="text-navy-950">30° – 35° (Optimal)</strong>
              </div>
              <div className="bg-white p-2 rounded-xl border border-amber-100">
                <span className="text-gray-500 block">Qatorlar oralig&apos;i:</span>
                <strong className="text-emerald-700">50–120 sm (soya tushmaslik)</strong>
              </div>
              <div className="bg-white p-2 rounded-xl border border-amber-100">
                <span className="text-gray-500 block">Yonma-yon oraliq:</span>
                <strong className="text-navy-950">2.5 sm (qisqichlar)</strong>
              </div>
              <div className="bg-white p-2 rounded-xl border border-amber-100">
                <span className="text-gray-500 block">Tom chetidan:</span>
                <strong className="text-navy-950">40 sm (xavfsizlik)</strong>
              </div>
            </div>
          </div>

          {/* 2. USTA UCHUN MONTAJ QATORLARI JADVALI */}
          <div className="space-y-2 break-inside-avoid">
            <div className="flex items-center gap-2 text-navy-900">
              <Ruler className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                2. Usta uchun montaj o&apos;lchamlari va oraliqlar
              </h3>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-cream-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-100 text-navy-800 uppercase font-bold text-[10px] tracking-wider border-b border-cream-200">
                  <tr>
                    <th className="px-3 py-2.5">Qator raqami</th>
                    <th className="px-3 py-2.5">Panellar soni</th>
                    <th className="px-3 py-2.5">Tom tepasidan (sm)</th>
                    <th className="px-3 py-2.5">Chap chetidan (sm)</th>
                    <th className="px-3 py-2.5">O&apos;ng chetidan (sm)</th>
                    <th className="px-3 py-2.5">Qator quvvati</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200 bg-white">
                  {rowsList.map((row) => (
                    <tr key={row.rowNumber} className="hover:bg-cream-50 font-medium">
                      <td className="px-3 py-2 font-bold text-navy-950">Qator #{row.rowNumber}</td>
                      <td className="px-3 py-2 font-bold text-amber-700">{row.count} ta panel</td>
                      <td className="px-3 py-2 font-mono font-bold text-navy-900">{row.topMarginCm} sm</td>
                      <td className="px-3 py-2 font-mono font-bold text-navy-900">{row.leftMarginCm} sm</td>
                      <td className="px-3 py-2 font-mono font-bold text-navy-900">{row.rightMarginCm} sm</td>
                      <td className="px-3 py-2 font-semibold text-emerald-700">{row.totalPowerKw} kVt</td>
                    </tr>
                  ))}
                  {rowsList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-gray-500">
                        Hozircha tomda panellar joylashtirilmagan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. BATAFSIL MATERIALLAR VA XARAJATLAR SMETASI (BOM) */}
          <div className="space-y-2 pt-2 break-inside-avoid">
            <div className="flex items-center gap-2 text-navy-900">
              <Package className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                3. Batafsil materiallar va xarajatlar smetasi (BOM)
              </h3>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-cream-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-100 text-navy-800 uppercase font-bold text-[10px] tracking-wider border-b border-cream-200">
                  <tr>
                    <th className="px-3 py-2.5 w-8">#</th>
                    <th className="px-3 py-2.5">Jihoz / Xizmat nomi</th>
                    <th className="px-3 py-2.5">Miqdori</th>
                    <th className="px-3 py-2.5 text-right">Birlik narxi</th>
                    <th className="px-3 py-2.5 text-right">Jami summa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200 bg-white">
                  {bomData.items.map((item, idx) => (
                    <tr key={idx} className="hover:bg-cream-50">
                      <td className="px-3 py-2.5 font-bold text-gray-500">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-navy-950 block">{item.name}</span>
                        <span className="text-[10px] text-gray-500">{item.spec}</span>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-navy-800 whitespace-nowrap">
                        {item.qty}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-gray-700 whitespace-nowrap">
                        {formatUzs(item.unitPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-navy-950 whitespace-nowrap">
                        {formatUzs(item.totalPrice)}
                      </td>
                    </tr>
                  ))}
                  {bomData.items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-gray-500">
                        BOM smetasi hisoblanishi uchun tomlarga panellar qo&apos;shing.
                      </td>
                    </tr>
                  )}
                  <tr className="bg-navy-950 text-white font-extrabold">
                    <td colSpan={4} className="px-3 py-3 uppercase tracking-wide text-xs">
                      JAMI LOYIHA XARAJATI (CAPEX):
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm sm:text-base text-amber-400 whitespace-nowrap">
                      {formatUzs(bomData.capex)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. MOLIYAVIY TAHLIL, O'ZINI QOPLASH (ROI) VA SOF FOYDA */}
          <div className="space-y-3 pt-2 break-inside-avoid">
            <div className="flex items-center gap-2 text-navy-900">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                4. Moliyaviy tahlil, o&apos;zini qoplash (ROI) va sof foyda
              </h3>
            </div>

            {/* Asosiy ko'rsatkich kartochkalari (Tejamkorlik va Pul ishlash alohida) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-cream-100/80 p-3 rounded-2xl border border-cream-200">
                <span className="text-[10px] font-bold text-navy-700 uppercase block">
                  Jami Quvvat &amp; Generatsiya:
                </span>
                <span className="text-xl font-black text-navy-950">
                  {metrics.totalCapacityKw} <span className="text-xs font-semibold">kVt</span>
                </span>
                <span className="text-[10px] text-amber-700 font-bold block mt-0.5">
                  {metrics.monthlyProductionKwh} kVt·s/oy ({metrics.totalPanels} ta)
                </span>
              </div>

              <div className="bg-cream-100/80 p-3 rounded-2xl border border-cream-200">
                <span className="text-[10px] font-bold text-navy-700 uppercase block">
                  Oylik Elektr Tejamkorligi ({selfConsumptionPct}%):
                </span>
                <span className="text-base sm:text-lg font-black text-navy-950 block mt-0.5">
                  {formatUzs(financialForecast.monthlySelfSavingsUzs)}
                </span>
                <span className="text-[10px] text-gray-600 block mt-0.5">
                  O&apos;z ehtiyoji uchun tejalgan ({effectiveFinancial.electricityPricePerKwh} so&apos;m)
                </span>
              </div>

              <div className="bg-emerald-50 p-3 rounded-2xl border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">
                  Tarmoqqa Sotish / Pul Ishlash ({systemType === 'off_grid' ? '0%' : `${100 - selfConsumptionPct}%`}):
                </span>
                <span className="text-base sm:text-lg font-black text-emerald-700 block mt-0.5">
                  {systemType === 'off_grid'
                    ? "0 so'm"
                    : `+${formatUzs(financialForecast.monthlyExportIncomeUzs)}`}
                  <span className="text-[10px] font-semibold"> /oy</span>
                </span>
                <span className="text-[10px] text-emerald-700 block mt-0.5">
                  {systemType === 'off_grid'
                    ? 'Tarmoqqa ulanmagan (Avtonom)'
                    : '“Quyoshli xonadon” (1 000 so‘m/kVt·s)'}
                </span>
              </div>

              <div className="bg-cream-100/80 p-3 rounded-2xl border border-cream-200">
                <span className="text-[10px] font-bold text-navy-700 uppercase block">
                  Xarajatni Qoplash (ROI):
                </span>
                <span className="text-base sm:text-lg font-black text-purple-700 block mt-0.5">
                  {financialForecast.totalMonths > 0
                    ? `${financialForecast.paybackYears} yil ${financialForecast.paybackRemMonths} oy`
                    : '—'}
                </span>
                <span className="text-[10px] text-purple-600 font-bold block mt-0.5">
                  {financialForecast.totalMonths > 0
                    ? `(jami ${financialForecast.totalMonths} oyda 0 ga chiqadi)`
                    : "Panellar qo'shilmagan"}
                </span>
              </div>
            </div>

            {/* Svet o'chganda avtonom ishlash va Batareya (ESS) zaxirasi */}
            {systemType === 'on_grid' ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-amber-950 font-semibold">
                  ⚡ <strong>Svet o&apos;chganda avtonom ishlash:</strong> Yo&apos;q (On-Grid tizim xavfsizlik sababli tarmoqqa bog&apos;liq)
                </span>
                <span className="text-[11px] font-bold text-amber-800">Batareya xarajati: 0 so&apos;m</span>
              </div>
            ) : selectedBattery ? (
              <div className="bg-sky-50 border border-sky-200 rounded-2xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-sky-950 block">
                    🔋 Svet o&apos;chganda zaxira ({selectedBattery.brand} {selectedBattery.model}):
                  </strong>
                  <span className="text-[11px] text-sky-800">
                    Sig&apos;imi: <strong>{selectedBattery.capacityKwh} kWh</strong> · Chiroq o&apos;chganda uyni{' '}
                    <strong>
                      ~{Math.max(2, Math.round(selectedBattery.capacityKwh / 1.5))}–
                      {Math.max(3, Math.round(selectedBattery.capacityKwh / 1.1))} soat
                    </strong>{' '}
                    avtonom ta&apos;minlaydi
                  </span>
                </div>
                <strong className="font-mono text-sky-900 text-sm">
                  {formatUzs(selectedBattery.priceUzs)}
                </strong>
              </div>
            ) : null}

            {/* "Quyoshli xonadon" benchmark eslatmasi */}
            {effectiveFinancial.electricityPricePerKwh !== 1000 && metrics.annualProductionKwh > 0 && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2 text-[11px] text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  ☀️ <strong>&ldquo;Quyoshli xonadon&rdquo; dasturi</strong> bo&apos;yicha davlatga sotish tarifi (1 000 so&apos;m/kVt·s):
                </span>
                <strong className="font-mono text-emerald-800">
                  Yillik {formatUzs(financialForecast.quyoshliXonadonAnnual)}
                </strong>
              </div>
            )}

            {/* 5, 10, 25 yillik Sof Foyda kartochkalari */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white p-3.5 rounded-2xl border border-cream-300">
                <span className="text-[10px] font-bold text-gray-500 uppercase block">
                  5 yillik sof foyda (CAPEX dan tashqari)
                </span>
                <span
                  className={`text-base sm:text-lg font-black font-mono mt-1 block ${
                    financialForecast.netProfit5 >= 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {formatUzs(financialForecast.netProfit5)}
                </span>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-cream-300">
                <span className="text-[10px] font-bold text-gray-500 uppercase block">
                  10 yillik sof foyda (CAPEX dan tashqari)
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-emerald-700 mt-1 block">
                  {formatUzs(financialForecast.netProfit10)}
                </span>
              </div>

              <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-300">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">
                  25 yillik sof foyda (0.5%/yil degradatsiya)
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-emerald-800 mt-1 block">
                  {formatUzs(financialForecast.netProfit25)}
                </span>
              </div>
            </div>

            {/* Yillar kesimidagi Qoplash va Sof Foyda jadvali */}
            <div className="overflow-x-auto rounded-2xl border border-cream-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-100 text-navy-800 uppercase font-bold text-[10px] tracking-wider border-b border-cream-200">
                  <tr>
                    <th className="px-3 py-2">Davr</th>
                    <th className="px-3 py-2">Jami daromad / tejamkorlik</th>
                    <th className="px-3 py-2 w-44">Qoplash jarayoni</th>
                    <th className="px-3 py-2 text-right">Sof Foyda (Net Profit)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200 bg-white">
                  {financialForecast.milestones.map((m) => (
                    <tr key={m.year} className="hover:bg-cream-50">
                      <td className="px-3 py-2 font-bold text-navy-950">{m.year}-yil</td>
                      <td className="px-3 py-2 font-mono text-navy-800">{formatUzs(m.cumRev)}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-cream-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                m.isPaidBack ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${m.recoveryPct}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-bold font-mono w-10 text-right">
                            {m.recoveryPct}%
                          </span>
                        </div>
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono font-bold ${
                          m.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {formatUzs(m.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Ekologik ko'rsatkich */}
            <div className="flex items-center justify-between text-xs bg-cream-50 px-4 py-2.5 rounded-xl border border-cream-200">
              <span className="text-navy-700 font-medium">
                Yillik ekologik tejamkorlik (CO₂ chiqindilarining kamayishi):
              </span>
              <strong className="text-emerald-700 font-mono">
                {metrics.co2SavedAnnualTons} tonna/yil
              </strong>
            </div>
          </div>

          {/* 5. MUHANDISLIK, KAFOLAT VA TEXNIK XIZMAT MA'LUMOTLARI */}
          <div className="space-y-3 pt-2 break-inside-avoid">
            <div className="flex items-center gap-2 text-navy-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                5. Kafolat shartlari va texnik xizmat ko&apos;rsatish
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-cream-50 p-3.5 rounded-2xl border border-cream-200">
                <div className="flex items-center gap-1.5 font-bold text-navy-950 mb-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Quyosh panellari</span>
                </div>
                <p className="text-emerald-700 font-extrabold text-sm">25 yil rasmiy kafolat</p>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  Chiziqli quvvat samaradorligi (25-yilda kamida 84–87% quvvat)
                </p>
              </div>

              <div className="bg-cream-50 p-3.5 rounded-2xl border border-cream-200">
                <div className="flex items-center gap-1.5 font-bold text-navy-950 mb-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Invertor qurilmasi</span>
                </div>
                <p className="text-emerald-700 font-extrabold text-sm">5 – 10 yil zavod kafolati</p>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  Kuchlanishdan himoya va rasmiy servis markazi kafolati
                </p>
              </div>

              <div className="bg-cream-50 p-3.5 rounded-2xl border border-cream-200">
                <div className="flex items-center gap-1.5 font-bold text-navy-950 mb-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Montaj va karkas ishlari</span>
                </div>
                <p className="text-emerald-700 font-extrabold text-sm">3 – 10 yil montaj kafolati</p>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  Shamol yuklamasi, tom germetikligi va elektr ulanishlari
                </p>
              </div>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 text-xs text-navy-800 flex items-start gap-2.5">
              <Wrench className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-navy-950 block">Texnik xizmat ko&apos;rsatish eslatmasi:</strong>
                <span>
                  Maksimal generatsiyani saqlab qolish uchun yiliga kamida <strong>2 marta</strong> (bahor va kuz mavsumida) panellar yuzasini chang va qor/loydan yumshoq suv bilan tozalash hamda DC/AC kontaktlar va himoya avtomatlarini ko&apos;rikdan o&apos;tkazish tavsiya etiladi.
                </span>
              </div>
            </div>
          </div>

          {/* Muhr va Imzo joyi */}
          <div className="pt-6 border-t-2 border-cream-300 grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs text-navy-800 break-inside-avoid">
            <div className="space-y-3">
              <p className="font-bold text-navy-950 uppercase text-[11px]">
                O&apos;rnatuvchi mutaxassis (Usta / Kompaniya):
              </p>
              <div className="flex items-end gap-4 pt-4">
                <div className="flex-1 border-b border-gray-400 pb-1 text-[11px] text-gray-500">
                  F.I.Sh. / Imzo
                </div>
                <div className="w-16 h-16 rounded-full border-2 border-dashed border-gray-400 flex items-center justify-center text-[10px] font-bold text-gray-400 shrink-0">
                  M.O&apos;.
                </div>
              </div>
              <p className="text-[11px] text-gray-500">Sana: {todayStr}</p>
            </div>

            <div className="space-y-3 sm:text-right">
              <p className="font-bold text-navy-950 uppercase text-[11px]">
                Buyurtmachi (Mijoz tasdig&apos;i):
              </p>
              <div className="pt-8">
                <div className="border-b border-gray-400 pb-1 w-full sm:w-56 sm:ml-auto text-[11px] text-gray-500">
                  {project.clientName || 'F.I.Sh.'} / Imzo
                </div>
              </div>
              <p className="text-[11px] text-gray-500">Sana: {todayStr}</p>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
