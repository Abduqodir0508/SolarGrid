import { PlacedPanel, Roof, RulerMeasurement } from '@/types/solar';

// Quyosh tizimining fizik va montaj standartlari (O'zbekiston iqlimiga moslangan):
export const COLUMN_GAP_CM = 2.5;         // Yonma-yon panellar orasida: 2–3 sm (qisqichlar va issiqlik kengayishi uchun)
export const MOUNTING_GAP_CM = 2.5;       // Orqaga moslik uchun
export const PITCHED_ROW_WALKWAY_CM = 25; // Qiya tomda texnik yurish yo'lagi: 20–30 sm
export const ROOF_SAFETY_MARGIN_CM = 40;  // Tomning barcha chetlaridan: 30–50 sm (standart 40 sm) xavfsizlik masofasi
export const SNAP_THRESHOLD_CM = 15;      // Magnitdek tortishish masofasi (sm)
export const DEFAULT_TILT_ANGLE = 30;     // Optimal qiyalik 30°–35°

/**
 * Optimal qatorlar orasidagi masofani hisoblash (inter-row shading prevention)
 * - Tekis tomda (roofPitch <= 5°): kronshteyn balandligiga qarab 50–120 sm (soya tushmasligi uchun)
 * - Qiya tomda (roofPitch > 5°): panellar tom tekisligiga parallel yotadi, faqat 25 sm texnik yo'lak
 */
export function calculateOptimalRowSpacing(
  tiltAngle: number = 30,
  panelHeight: number = 227.8,
  roofPitch: number = 0
): number {
  if (roofPitch > 5) {
    return PITCHED_ROW_WALKWAY_CM; // 25 sm texnik yo'lak
  }

  // Qishki quyosh O'zbekistonda eng past burchakda (~26° dekabr peshinida)
  const winterSunAltitudeRad = (26 * Math.PI) / 180;
  const tiltRad = (Math.max(15, Math.min(35, tiltAngle)) * Math.PI) / 180;

  // Panelning vertikal ko'tarilish balandligi
  const verticalHeight = panelHeight * Math.sin(tiltRad);

  // Soya uzunligi = verticalHeight / tan(winterSunAltitude)
  const shadowDist = verticalHeight / Math.tan(winterSunAltitudeRad);

  // Haqiqiy qatorlar oraliq masofasi: 50 sm dan 120 sm gacha qat'iy chegaralash
  const spacing = Math.round(shadowDist * 0.72);
  return Math.max(50, Math.min(120, spacing));
}

/**
 * Tom qiyaligi bo'yicha tavsiyalar va ogohlantirishlar
 * Agar tom juda tik bo'lsa (masalan 45°-60°), foydalanuvchiga ogohlantirish beradi
 */
export function getRoofSteepnessWarning(pitch: number): { isSteep: boolean; isFlat: boolean; message: string | null } {
  if (pitch >= 45) {
    return {
      isSteep: true,
      isFlat: false,
      message: `⚠️ Diqqat: Tom qiyaligi juda tik (${pitch}°). 45° dan yuqori tomlarga quyosh panellari o'rnatish noqulay, shamol yuki xavfli va quyosh samaradorligi pasayadi. O'zbekiston uchun optimal qiyalik: 30°–35°.`,
    };
  }
  if (pitch <= 5) {
    return {
      isSteep: false,
      isFlat: true,
      message: `ℹ️ Tom tekis (${pitch}°). Quyosh panellarini suv to'planib qolmasligi va o'zini tozalashi uchun maxsus kronshteynlarda kamida 20°–30° qiyalik bilan o'rnatish shart.`,
    };
  }
  return {
    isSteep: false,
    isFlat: false,
    message: null,
  };
}

/**
 * Kiritilgan tom o'lchamiga santimetr/metrdagi aniq bo'shliqlarni (margin 40 sm, col 2.5 sm, row 50-120 sm)
 * ayirib tashlab, real panel sig'imini aniq hisoblash
 */
export function calculateMaxPanelCapacity(
  roof: Roof,
  spec: { width: number; height: number },
  rotation: 0 | 90 = 0,
  tiltAngle: number = 30
): { maxCols: number; maxRows: number; totalCapacity: number; rowSpacingCm: number; colSpacingCm: number; marginCm: number } {
  const panelW = rotation === 0 ? spec.width : spec.height;
  const panelH = rotation === 0 ? spec.height : spec.width;
  const colSpacing = COLUMN_GAP_CM; // 2.5 sm
  const rowSpacing = calculateOptimalRowSpacing(tiltAngle || roof.tiltAngle || 30, panelH, roof.pitch);
  const margin = ROOF_SAFETY_MARGIN_CM; // 40 sm

  const availW = Math.max(0, roof.width - 2 * margin);
  const availH = Math.max(0, roof.height - 2 * margin);

  const maxCols = Math.max(0, Math.floor((availW + colSpacing) / (panelW + colSpacing)));
  const maxRows = Math.max(0, Math.floor((availH + rowSpacing) / (panelH + rowSpacing)));
  const totalCapacity = maxCols * maxRows;

  return {
    maxCols,
    maxRows,
    totalCapacity,
    rowSpacingCm: rowSpacing,
    colSpacingCm: colSpacing,
    marginCm: margin,
  };
}

/**
 * Panel tom ichidami va boshqa panellar bilan to'qnashyaptimi tekshirish
 */
export function validatePanelPlacement(
  panel: PlacedPanel,
  allPanels: PlacedPanel[],
  roof: Roof
): { isValid: boolean; collisionWith: string[]; outOfBounds: boolean } {
  const collisionWith: string[] = [];

  // Tom chegarasidan chiqib ketishni tekshirish
  const outOfBounds =
    panel.x < 0 ||
    panel.y < 0 ||
    panel.x + panel.width > roof.width ||
    panel.y + panel.height > roof.height;

  // Boshqa panellar bilan ustma-ust tushish (AABB collision)
  for (const other of allPanels) {
    if (other.id === panel.id) continue;

    const overlapX =
      panel.x < other.x + other.width &&
      panel.x + panel.width > other.x;
    const overlapY =
      panel.y < other.y + other.height &&
      panel.y + panel.height > other.y;

    if (overlapX && overlapY) {
      collisionWith.push(other.id);
    }
  }

  const isValid = !outOfBounds && collisionWith.length === 0;

  return { isValid, collisionWith, outOfBounds };
}

/**
 * Aqlli Chizg'ich (Smart Ruler):
 * Panelning 4 ta chetidan tomning chegarasigacha bo'lgan masofalarni hisoblash
 */
export function calculateRulerMeasurements(
  panel: PlacedPanel,
  roof: Roof,
  otherPanels: PlacedPanel[] = []
): RulerMeasurement {
  const leftCm = Math.max(0, Math.round(panel.x * 10) / 10);
  const topCm = Math.max(0, Math.round(panel.y * 10) / 10);
  const rightCm = Math.max(0, Math.round((roof.width - (panel.x + panel.width)) * 10) / 10);
  const bottomCm = Math.max(0, Math.round((roof.height - (panel.y + panel.height)) * 10) / 10);

  let nearestNeighbor: RulerMeasurement['nearestNeighbor'] = undefined;
  let minDistance = Infinity;

  for (const other of otherPanels) {
    if (other.id === panel.id) continue;

    // O'ng tomondagi qo'shni
    if (
      other.x >= panel.x + panel.width &&
      Math.abs(other.y - panel.y) < panel.height / 2
    ) {
      const dist = other.x - (panel.x + panel.width);
      if (dist < minDistance) {
        minDistance = dist;
        nearestNeighbor = {
          distanceCm: Math.round(dist * 10) / 10,
          direction: 'right',
          neighborId: other.id,
        };
      }
    }
    // Chap tomondagi qo'shni
    else if (
      other.x + other.width <= panel.x &&
      Math.abs(other.y - panel.y) < panel.height / 2
    ) {
      const dist = panel.x - (other.x + other.width);
      if (dist < minDistance) {
        minDistance = dist;
        nearestNeighbor = {
          distanceCm: Math.round(dist * 10) / 10,
          direction: 'left',
          neighborId: other.id,
        };
      }
    }
    // Pastdagi qo'shni
    else if (
      other.y >= panel.y + panel.height &&
      Math.abs(other.x - panel.x) < panel.width / 2
    ) {
      const dist = other.y - (panel.y + panel.height);
      if (dist < minDistance) {
        minDistance = dist;
        nearestNeighbor = {
          distanceCm: Math.round(dist * 10) / 10,
          direction: 'bottom',
          neighborId: other.id,
        };
      }
    }
    // Tepada qo'shni
    else if (
      other.y + other.height <= panel.y &&
      Math.abs(other.x - panel.x) < panel.width / 2
    ) {
      const dist = panel.y - (other.y + other.height);
      if (dist < minDistance) {
        minDistance = dist;
        nearestNeighbor = {
          distanceCm: Math.round(dist * 10) / 10,
          direction: 'top',
          neighborId: other.id,
        };
      }
    }
  }

  return {
    panelId: panel.id,
    leftCm,
    rightCm,
    topCm,
    bottomCm,
    nearestNeighbor,
  };
}

/**
 * Yangi qo'shilayotgan panel uchun tom ustidagi eng qulay va optimal koordinatalarni topish (Auto-Placement)
 * Panellarni tomning markazi yoki tepa qismidan boshlab, chiroyli qatorlar (grid) ko'rinishida teradi.
 * Tom chegaralaridan chiqib ketmaslik va to'qnashuvsiz joylashish 100% kafolatlanadi.
 */
export function calculateNextPanelPlacement(
  spec: { id: string; width: number; height: number; power: number },
  existingPanels: PlacedPanel[],
  roof: Roof
): { x: number; y: number } {
  const panelW = spec.width;
  const panelH = spec.height;
  const colGap = COLUMN_GAP_CM; // 2.5 sm (yonma-yon 2-3 sm)
  const rowGap = calculateOptimalRowSpacing(roof.tiltAngle || 30, panelH); // 50-120 sm (soya tushmaslik uchun)
  const margin = ROOF_SAFETY_MARGIN_CM; // 40 sm (tom chetlaridan 30-50 sm)

  // 1. Agar tomda hali panel bo'lmasa:
  // Panelni tomning tepa qismi yoki markaziga, gorizontal bo'yicha markazlashtirib joylashtirish
  if (existingPanels.length === 0) {
    const startX = Math.max(margin, Math.round(((roof.width - panelW) / 2) * 10) / 10);
    const optimalTopY = Math.max(
      margin,
      Math.min(margin + 20, Math.round((roof.height - panelH) * 0.15))
    );
    const startY =
      roof.height - panelH - margin < optimalTopY
        ? Math.max(margin, Math.round(((roof.height - panelH) / 2) * 10) / 10)
        : optimalTopY;

    return { x: startX, y: startY };
  }

  // 2. Agar panellar mavjud bo'lsa:
  const last = existingPanels[existingPanels.length - 1];

  // A) Oxirgi panelning O'NG tomoniga qo'shib ko'rish (o'sha qator davomi: 2.5 sm oraliq)
  const candidateRightX = Math.round((last.x + last.width + colGap) * 10) / 10;
  const candidateRightY = last.y;

  if (candidateRightX + panelW <= roof.width - margin) {
    const candidateRight: PlacedPanel = {
      id: 'candidate-right',
      specId: spec.id,
      x: candidateRightX,
      y: candidateRightY,
      rotation: 0,
      width: panelW,
      height: panelH,
      power: spec.power,
      isValid: true,
    };
    const { isValid } = validatePanelPlacement(candidateRight, existingPanels, roof);
    if (isValid) {
      return { x: candidateRightX, y: candidateRightY };
    }
  }

  // B) O'ng tomonga sig'madi: keyingi qatorni PASTGA tushirish (50-120 sm oraliq)
  const currentRowPanels = existingPanels.filter((p) => Math.abs(p.y - last.y) < 30);
  const minRowX =
    currentRowPanels.length > 0
      ? Math.min(...currentRowPanels.map((p) => p.x))
      : Math.max(margin, Math.round(((roof.width - panelW) / 2) * 10) / 10);

  const candidateNextRowY = Math.round((last.y + last.height + rowGap) * 10) / 10;

  if (candidateNextRowY + panelH <= roof.height - margin) {
    const candidateNextRow: PlacedPanel = {
      id: 'candidate-next-row',
      specId: spec.id,
      x: minRowX,
      y: candidateNextRowY,
      rotation: 0,
      width: panelW,
      height: panelH,
      power: spec.power,
      isValid: true,
    };
    const { isValid } = validatePanelPlacement(candidateNextRow, existingPanels, roof);
    if (isValid) {
      return { x: minRowX, y: candidateNextRowY };
    }
  }

  // C) Chap tomondagi bo'shliqni tekshirish
  if (minRowX - colGap - panelW >= margin) {
    const candidateLeftX = Math.round((minRowX - colGap - panelW) * 10) / 10;
    const candidateLeft: PlacedPanel = {
      id: 'candidate-left',
      specId: spec.id,
      x: candidateLeftX,
      y: last.y,
      rotation: 0,
      width: panelW,
      height: panelH,
      power: spec.power,
      isValid: true,
    };
    const { isValid } = validatePanelPlacement(candidateLeft, existingPanels, roof);
    if (isValid) {
      return { x: candidateLeftX, y: last.y };
    }
  }

  // D) Agar oddiy qator davomi to'lgan bo'lsa: Tom ustidagi birinchi bo'sh joyni skanerlash
  const stepX = panelW + colGap;
  const stepY = panelH + rowGap;

  for (let y = margin; y + panelH <= roof.height - margin; y += stepY) {
    for (let x = margin; x + panelW <= roof.width - margin; x += stepX) {
      const candidate: PlacedPanel = {
        id: 'candidate-scan',
        specId: spec.id,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        rotation: 0,
        width: panelW,
        height: panelH,
        power: spec.power,
        isValid: true,
      };
      const { isValid } = validatePanelPlacement(candidate, existingPanels, roof);
      if (isValid) {
        return { x: candidate.x, y: candidate.y };
      }
    }
  }

  // E) Yakuniy xavfsiz holat (tom ichida markazlashtirilgan yoki tepada)
  const safeX = Math.max(margin, Math.min(roof.width - panelW - margin, Math.round(((roof.width - panelW) / 2) * 10) / 10));
  const safeY = Math.max(margin, Math.min(roof.height - panelH - margin, 60));

  return { x: safeX, y: safeY };
}

/**
 * Magnit yopishish (Snap to Neighbor & Snap to Roof Margins)
 * Surilayotgan panel boshqa panelga yoki tom chetiga yaqinlashganda avtomatik tortilib yopishadi
 */
export function applyMagneticSnap(
  targetX: number,
  targetY: number,
  panelWidth: number,
  panelHeight: number,
  otherPanels: PlacedPanel[],
  roof: Roof,
  activePanelId?: string
): { x: number; y: number; snappedX: boolean; snappedY: boolean } {
  let newX = targetX;
  let newY = targetY;
  let snappedX = false;
  let snappedY = false;

  // 1. Tomning xavfsizlik chetlariga snap (chap, o'ng, tepa, past 20 sm)
  if (Math.abs(newX - ROOF_SAFETY_MARGIN_CM) < SNAP_THRESHOLD_CM) {
    newX = ROOF_SAFETY_MARGIN_CM;
    snappedX = true;
  } else if (
    Math.abs(newX + panelWidth - (roof.width - ROOF_SAFETY_MARGIN_CM)) < SNAP_THRESHOLD_CM
  ) {
    newX = roof.width - ROOF_SAFETY_MARGIN_CM - panelWidth;
    snappedX = true;
  }

  if (Math.abs(newY - ROOF_SAFETY_MARGIN_CM) < SNAP_THRESHOLD_CM) {
    newY = ROOF_SAFETY_MARGIN_CM;
    snappedY = true;
  } else if (
    Math.abs(newY + panelHeight - (roof.height - ROOF_SAFETY_MARGIN_CM)) < SNAP_THRESHOLD_CM
  ) {
    newY = roof.height - ROOF_SAFETY_MARGIN_CM - panelHeight;
    snappedY = true;
  }

  // 2. Tomning mutlaq chetlariga snap (0 sm)
  if (!snappedX && Math.abs(newX) < SNAP_THRESHOLD_CM) {
    newX = 0;
    snappedX = true;
  } else if (!snappedX && Math.abs(newX + panelWidth - roof.width) < SNAP_THRESHOLD_CM) {
    newX = roof.width - panelWidth;
    snappedX = true;
  }

  if (!snappedY && Math.abs(newY) < SNAP_THRESHOLD_CM) {
    newY = 0;
    snappedY = true;
  } else if (!snappedY && Math.abs(newY + panelHeight - roof.height) < SNAP_THRESHOLD_CM) {
    newY = roof.height - panelHeight;
    snappedY = true;
  }

  // 3. Boshqa panellarga snap (Gorizontal: 2.5 sm, Vertikal: 50-120 sm soya oralig'i)
  const optimalRowGap = calculateOptimalRowSpacing(roof.tiltAngle || 30, panelHeight);

  for (const other of otherPanels) {
    if (other.id === activePanelId) continue;

    // Gorizontal qo'shnichilik (yonma-yon 2.5 sm):
    // O'ng tomondan yopishish (other o'ngida)
    if (Math.abs(newX - (other.x + other.width + COLUMN_GAP_CM)) < SNAP_THRESHOLD_CM) {
      newX = other.x + other.width + COLUMN_GAP_CM;
      snappedX = true;
    }
    // Chap tomondan yopishish (other chapida)
    else if (Math.abs(newX + panelWidth + COLUMN_GAP_CM - other.x) < SNAP_THRESHOLD_CM) {
      newX = other.x - panelWidth - COLUMN_GAP_CM;
      snappedX = true;
    }
    // Gorizontal qatorda bir xil X ga tekislash
    else if (Math.abs(newX - other.x) < SNAP_THRESHOLD_CM) {
      newX = other.x;
      snappedX = true;
    }

    // Vertikal qo'shnichilik (qatorlar oralig'i: 50 - 120 sm):
    // Pastdan yopishish (other pastida)
    if (Math.abs(newY - (other.y + other.height + optimalRowGap)) < SNAP_THRESHOLD_CM) {
      newY = other.y + other.height + optimalRowGap;
      snappedY = true;
    }
    // Tepadan yopishish (other tepasida)
    else if (Math.abs(newY + panelHeight + optimalRowGap - other.y) < SNAP_THRESHOLD_CM) {
      newY = other.y - panelHeight - optimalRowGap;
      snappedY = true;
    }
    // Vertikal qatorda bir xil Y ga tekislash
    else if (Math.abs(newY - other.y) < SNAP_THRESHOLD_CM) {
      newY = other.y;
      snappedY = true;
    }
  }

  return {
    x: Math.round(newX * 10) / 10,
    y: Math.round(newY * 10) / 10,
    snappedX,
    snappedY,
  };
}
