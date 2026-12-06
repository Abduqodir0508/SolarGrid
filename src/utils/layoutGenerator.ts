import { Roof, SolarPanelSpec, PlacedPanel, AutoLayoutConfig } from '@/types/solar';
import {
  COLUMN_GAP_CM,
  ROOF_SAFETY_MARGIN_CM,
  calculateOptimalRowSpacing,
} from './geometry';

/**
 * AI Aqlli Avto-Joylashtirish (Smart Layout Generator)
 * Talab bo'yicha:
 * - Yonma-yon panellar orasida: 2–3 sm (default 2.5 sm)
 * - Qatorlar orasida (soya tushirmaslik): 50–120 sm (qiyalik burchagiga qarab)
 * - Tom chetlaridan xavfsizlik masofasi: 30–50 sm (default 40 sm)
 */
export function generateSmartLayout(
  roof: Roof,
  spec: SolarPanelSpec,
  config: AutoLayoutConfig
): PlacedPanel[] {
  const rotation = config.rotation;
  const panelW = rotation === 0 ? spec.width : spec.height;
  const panelH = rotation === 0 ? spec.height : spec.width;

  const isMaxCapacity = config.densityMode === 'max_capacity';

  // 1. Yonma-yon bo'shliq (2.5 sm)
  const colSpacing = config.colSpacingCm ?? COLUMN_GAP_CM;

  // 2. Qatorlar oralig'i:
  // - Maksimal sig'im rejimida: 2.5 sm (oldindagi bo'sh joylarni ham to'ldiradi)
  // - Standart muhandislik rejimida: tekis tomda 50-120 sm, qiya tomda 25 sm
  const isFlatRoof = (roof.pitch || 0) <= 5;
  const rowSpacing = isMaxCapacity
    ? COLUMN_GAP_CM
    : config.spacingCm && config.spacingCm >= (isFlatRoof ? 50 : 20)
      ? config.spacingCm
      : calculateOptimalRowSpacing(roof.tiltAngle || 30, panelH, roof.pitch || 0);

  // 3. Tom chetlaridan xavfsizlik chegarasi:
  // - Maksimal sig'im: 20 sm
  // - Standart muhandislik: 40 sm
  const margin = isMaxCapacity
    ? 20
    : config.marginCm && config.marginCm >= 40
      ? config.marginCm
      : ROOF_SAFETY_MARGIN_CM;

  // Foydalanish mumkin bo'lgan maksimal maydon
  const availW = Math.max(0, roof.width - 2 * margin);
  const availH = Math.max(0, roof.height - 2 * margin);

  // Maksimal sig'adigan ustunlar va qatorlar (aniq bo'shliqlarni ayirib hisoblash)
  const maxCols = Math.max(0, Math.floor((availW + colSpacing) / (panelW + colSpacing)));
  const maxRows = Math.max(0, Math.floor((availH + rowSpacing) / (panelH + rowSpacing)));

  if (maxCols === 0 || maxRows === 0) {
    return []; // Tom juda kichik
  }

  let cols = 0;
  let rows = 0;
  let targetTotal = config.targetCount;

  switch (config.mode) {
    case 'center_row': {
      rows = 1;
      cols = targetTotal ? Math.min(targetTotal, maxCols) : maxCols;
      break;
    }

    case 'center_grid': {
      if (targetTotal && targetTotal > 0) {
        let bestCols = 1;
        let bestRows = 1;
        let minDiff = Infinity;

        for (let r = 1; r <= maxRows; r++) {
          const c = Math.ceil(targetTotal / r);
          if (c <= maxCols) {
            const diff = Math.abs(c - r);
            if (diff < minDiff) {
              minDiff = diff;
              bestCols = c;
              bestRows = r;
            }
          }
        }
        cols = bestCols;
        rows = bestRows;
      } else {
        cols = Math.min(2, maxCols);
        rows = Math.min(2, maxRows);
      }
      break;
    }

    case 'top_aligned': {
      if (targetTotal && targetTotal > 0) {
        cols = Math.min(targetTotal, maxCols);
        rows = Math.ceil(targetTotal / cols);
        rows = Math.min(rows, maxRows);
      } else {
        cols = maxCols;
        rows = maxRows;
      }
      break;
    }

    case 'max_fit':
    default: {
      if (targetTotal && targetTotal > 0) {
        cols = maxCols;
        rows = Math.min(Math.ceil(targetTotal / maxCols), maxRows);
      } else {
        cols = maxCols;
        rows = maxRows;
      }
      break;
    }
  }

  if (cols === 0 || rows === 0) return [];

  // Blokning umumiy o'lchamlari
  const totalBlockW = cols * panelW + (cols - 1) * colSpacing;
  const totalBlockH = rows * panelH + (rows - 1) * rowSpacing;

  // Boshlang'ich koordinatalar
  const startX = Math.max(margin, Math.round(((roof.width - totalBlockW) / 2) * 10) / 10);
  const startY =
    config.mode === 'top_aligned'
      ? margin
      : Math.max(margin, Math.round(((roof.height - totalBlockH) / 2) * 10) / 10);

  const panels: PlacedPanel[] = [];
  let count = 0;
  const maxLimit = targetTotal && targetTotal > 0 ? targetTotal : cols * rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (count >= maxLimit) break;

      const posX = Math.round((startX + c * (panelW + colSpacing)) * 10) / 10;
      const posY = Math.round((startY + r * (panelH + rowSpacing)) * 10) / 10;

      // Qat'iy chegara nazorati: hech bir panel tom chetidan tashqariga chiqmasin
      if (
        posX < margin - 0.1 ||
        posY < margin - 0.1 ||
        posX + panelW > roof.width - margin + 0.1 ||
        posY + panelH > roof.height - margin + 0.1
      ) {
        continue;
      }

      panels.push({
        id: `panel-${Date.now()}-${r}-${c}-${Math.random().toString(36).substr(2, 4)}`,
        roofId: roof.id,
        specId: spec.id,
        x: posX,
        y: posY,
        rotation,
        width: panelW,
        height: panelH,
        power: spec.power,
        label: `${spec.model} #${count + 1}`,
        isValid: true,
      });

      count++;
    }
  }

  return panels;
}
