import { ProjectData, Roof, PlacedPanel, FinancialSettings } from '@/types/solar';
import { sanitizeText, validateRoofDimensions, validateRoofPitch, validateAzimuth } from './sanitize';
import { DEFAULT_FINANCIAL_SETTINGS } from '@/constants/solarPanels';

const STORAGE_PROJECTS_KEY = 'solargrid_projects_workspace_v1';
const STORAGE_ACTIVE_ID_KEY = 'solargrid_active_project_id';
const LEGACY_STORAGE_KEY = 'solargrid_current_project';

/**
 * Yangi tom yaratish yordamchisi
 */
export function createDefaultRoof(
  index: number = 0,
  name?: string,
  width: number = 1200,
  height: number = 800,
  pitch: number = 32,
  azimuth: number = 180,
  tiltAngle: number = 30
): Roof {
  const id = `roof-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 5)}`;
  const dirName = azimuth === 90 ? 'Sharq' : azimuth === 270 ? "G'arb" : azimuth === 0 ? 'Shimol' : 'Janub';
  return {
    id,
    name: name || `${index + 1}-Tom (${dirName})`,
    width,
    height,
    pitch,
    azimuth,
    tiltAngle,
    material: 'metal_sheet',
  };
}

/**
 * Xom tom ma'lumotlarini standart formatga normallashtirish
 */
export function normalizeRoof(roof: any, index: number = 0): Roof {
  if (!roof) {
    return createDefaultRoof(index);
  }
  const dims = validateRoofDimensions(roof.width, roof.height);
  const pitch = validateRoofPitch(roof.pitch ?? 32);
  const azimuth = validateAzimuth(roof.azimuth ?? 180);
  const tiltAngle = Math.max(20, Math.min(35, Number(roof.tiltAngle ?? 30)));
  const dirName = azimuth === 90 ? 'Sharq' : azimuth === 270 ? "G'arb" : azimuth === 0 ? 'Shimol' : 'Janub';

  return {
    id: roof.id || `roof-${index + 1}-${Date.now()}`,
    name: roof.name || `${index + 1}-Tom (${dirName})`,
    width: dims.width,
    height: dims.height,
    pitch,
    azimuth,
    tiltAngle,
    material: roof.material || 'metal_sheet',
  };
}

/**
 * Har qanday loyihada tomlar (Multi-Roof) va ularning panellarini kafolatlash
 */
export function ensureProjectRoofs(project: any): ProjectData {
  if (!project) {
    return createDefaultProject();
  }

  let roofs: Roof[] = [];
  if (Array.isArray(project.roofs) && project.roofs.length > 0) {
    roofs = project.roofs.map((r: any, idx: number) => normalizeRoof(r, idx));
  } else if (project.roof) {
    roofs = [normalizeRoof(project.roof, 0)];
  } else {
    roofs = [createDefaultRoof(0, '1-Tom (Janub)', 1200, 800, 32, 180, 30)];
  }

  // Faol tomni aniqlash
  const activeRoofId =
    project.activeRoofId && roofs.some((r) => r.id === project.activeRoofId)
      ? project.activeRoofId
      : roofs[0].id;

  const activeRoof = roofs.find((r) => r.id === activeRoofId) || roofs[0];

  // Panellarning roofId sini to'g'rilash
  const panels: PlacedPanel[] = (project.panels || []).map((p: any) => ({
    ...p,
    roofId: p.roofId || roofs[0].id,
    isValid: p.isValid !== false,
  }));

  return {
    ...project,
    id: project.id || `proj-${Date.now()}`,
    version: '1.0',
    projectName: sanitizeText(project.projectName || 'Yangi Loyiha', 60),
    clientName: sanitizeText(project.clientName || 'Mijoz', 50),
    clientPhone: sanitizeText(project.clientPhone || '', 20),
    address: sanitizeText(project.address || '', 100),
    roof: activeRoof,
    roofs,
    activeRoofId,
    panels,
    financialSettings: project.financialSettings || { ...DEFAULT_FINANCIAL_SETTINGS },
    createdAt: project.createdAt || new Date().toISOString(),
    updatedAt: project.updatedAt || new Date().toISOString(),
  };
}

/**
 * Standart yangi loyiha shabloni (Multi-Roof bilan)
 */
export function createDefaultProject(
  name: string = 'Yangi Loyiha',
  clientName: string = 'Mijoz',
  address: string = '',
  isEmpty: boolean = true
): ProjectData {
  const id = `proj-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const defaultRoof = createDefaultRoof(0, '1-Tom (Janub)', 1200, 800, 32, 180, 30);

  return {
    id,
    version: '1.0',
    projectName: sanitizeText(name, 60),
    clientName: sanitizeText(clientName, 50),
    clientPhone: '',
    address: sanitizeText(address, 100),
    roof: defaultRoof,
    roofs: [defaultRoof],
    activeRoofId: defaultRoof.id,
    panels: isEmpty
      ? []
      : [
          {
            id: `p1-${Date.now()}`,
            roofId: defaultRoof.id,
            specId: 'longi-himo6-550',
            x: 385.6,
            y: 80,
            rotation: 0,
            width: 113.4,
            height: 227.8,
            power: 550,
            label: 'LONGi #1',
            isValid: true,
          },
          {
            id: `p2-${Date.now()}`,
            roofId: defaultRoof.id,
            specId: 'longi-himo6-550',
            x: 501.0,
            y: 80,
            rotation: 0,
            width: 113.4,
            height: 227.8,
            power: 550,
            label: 'LONGi #2',
            isValid: true,
          },
        ],
    financialSettings: { ...DEFAULT_FINANCIAL_SETTINGS },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Barcha saqlangan loyihalarni o'qish
 */
export function getAllProjects(): ProjectData[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_PROJECTS_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length > 0) {
        return list.map((item) => ensureProjectRoofs(item));
      }
    }

    // Agar eski bitta loyiha bo'lsa, uni ko'chirish
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      const migrated = ensureProjectRoofs(legacy);
      saveAllProjects([migrated]);
      setActiveProjectId(migrated.id);
      return [migrated];
    }

    // Standart loyiha yaratish
    const def = createDefaultProject('Qo\'yliq 6-massiv, 5-dom', 'Alisher aka', 'Qo\'yliq 6-massiv, 5-dom', false);
    saveAllProjects([def]);
    setActiveProjectId(def.id);
    return [def];
  } catch (err) {
    console.error('Loyihalar ro\'yxatini o\'qishda xatolik:', err);
    return [];
  }
}

/**
 * Barcha loyihalarni saqlash
 */
export function saveAllProjects(projects: ProjectData[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(projects));
    return true;
  } catch (err) {
    console.error('Loyihalarni saqlashda xatolik:', err);
    return false;
  }
}

export function getActiveProjectId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
}

export function setActiveProjectId(id: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_ACTIVE_ID_KEY, id);
}

/**
 * Bitta loyihani saqlash yoki yangilash
 */
export function saveSingleProject(project: ProjectData): boolean {
  try {
    const cleanProject = ensureProjectRoofs(project);
    const list = getAllProjects();
    const index = list.findIndex((p) => p.id === cleanProject.id);
    const updatedProject = {
      ...cleanProject,
      updatedAt: new Date().toISOString(),
    };

    let newList: ProjectData[];
    if (index >= 0) {
      newList = [...list];
      newList[index] = updatedProject;
    } else {
      newList = [updatedProject, ...list];
    }

    saveAllProjects(newList);
    setActiveProjectId(cleanProject.id);
    return true;
  } catch (err) {
    console.error('Loyiha saqlashda xatolik:', err);
    return false;
  }
}

/**
 * Loyihani o'chirish
 */
export function deleteProjectById(id: string): { remaining: ProjectData[]; nextActive: ProjectData | null } {
  const list = getAllProjects();
  const filtered = list.filter((p) => p.id !== id);

  if (filtered.length === 0) {
    const newDef = createDefaultProject('Yangi Loyiha #1');
    saveAllProjects([newDef]);
    setActiveProjectId(newDef.id);
    return { remaining: [newDef], nextActive: newDef };
  }

  saveAllProjects(filtered);
  const nextActive = filtered[0];
  setActiveProjectId(nextActive.id);
  return { remaining: filtered, nextActive };
}

/**
 * Loyihani nusxalash (Duplicate)
 */
export function duplicateProjectById(id: string): ProjectData | null {
  const list = getAllProjects();
  const target = list.find((p) => p.id === id);
  if (!target) return null;

  const clone: ProjectData = ensureProjectRoofs({
    ...target,
    id: `proj-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    projectName: `${target.projectName} (Nusxa)`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    panels: target.panels.map((p) => ({
      ...p,
      id: `p-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    })),
  });

  const updatedList = [clone, ...list];
  saveAllProjects(updatedList);
  setActiveProjectId(clone.id);
  return clone;
}

/**
 * Loyiha obyektini URL Base64 formatga o'tkazish
 */
export function encodeProjectToUrl(project: ProjectData): string {
  try {
    const compactData = {
      id: project.id,
      v: project.version,
      n: sanitizeText(project.projectName, 60),
      c: sanitizeText(project.clientName, 50),
      p: sanitizeText(project.clientPhone || '', 20),
      a: sanitizeText(project.address || '', 100),
      rfs: (project.roofs || [project.roof]).map((r) => ({
        id: r.id,
        n: r.name,
        w: r.width,
        h: r.height,
        p: r.pitch,
        a: r.azimuth,
        t: r.tiltAngle,
      })),
      actR: project.activeRoofId || project.roof?.id,
      pnl: project.panels.map((p) => ({
        id: p.id,
        rId: p.roofId,
        sId: p.specId,
        x: p.x,
        y: p.y,
        r: p.rotation,
        w: p.width,
        h: p.height,
        pw: p.power,
      })),
      f: project.financialSettings,
    };

    const jsonStr = JSON.stringify(compactData);
    const base64 = btoa(
      encodeURIComponent(jsonStr).replace(/%([0-9A-F]{2})/g, (_, p1) => {
        return String.fromCharCode(parseInt(p1, 16));
      })
    );

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.hash = `share=${base64}`;
      return url.toString();
    }
    return `#share=${base64}`;
  } catch (err) {
    console.error('URL kodlashda xatolik:', err);
    return '';
  }
}

/**
 * URL Hash fragmentidan loyihani tiklash
 */
export function decodeProjectFromUrl(): ProjectData | null {
  if (typeof window === 'undefined') return null;

  try {
    const hash = window.location.hash;
    if (!hash || !hash.includes('share=')) return null;

    const base64 = hash.split('share=')[1];
    if (!base64) return null;

    const jsonStr = decodeURIComponent(
      Array.prototype.map
        .call(atob(base64), (c: string) => {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        })
        .join('')
    );

    const raw = JSON.parse(jsonStr);

    let roofs: Roof[] = [];
    if (Array.isArray(raw.rfs) && raw.rfs.length > 0) {
      roofs = raw.rfs.map((r: any, idx: number) => {
        const dims = validateRoofDimensions(r.w, r.h);
        return {
          id: r.id || `roof-${idx + 1}`,
          name: r.n || `${idx + 1}-Tom`,
          width: dims.width,
          height: dims.height,
          pitch: validateRoofPitch(r.p),
          azimuth: validateAzimuth(r.a),
          tiltAngle: Math.max(20, Math.min(35, Number(r.t ?? 30))),
          material: 'metal_sheet',
        };
      });
    } else if (raw.r) {
      const dims = validateRoofDimensions(raw.r?.w, raw.r?.h);
      roofs = [
        {
          id: 'roof-1',
          name: '1-Tom (Janub)',
          width: dims.width,
          height: dims.height,
          pitch: validateRoofPitch(raw.r?.p),
          azimuth: validateAzimuth(raw.r?.a),
          tiltAngle: 30,
          material: 'metal_sheet',
        },
      ];
    } else {
      roofs = [createDefaultRoof(0)];
    }

    const panels: PlacedPanel[] = Array.isArray(raw.pnl)
      ? raw.pnl.map((p: any, idx: number) => ({
          id: p.id || `restored-p-${idx}`,
          roofId: p.rId || roofs[0].id,
          specId: p.sId || 'longi-himo6-550',
          x: Number(p.x) || 0,
          y: Number(p.y) || 0,
          rotation: (p.r === 90 ? 90 : 0) as 0 | 90,
          width: Number(p.w) || 113.4,
          height: Number(p.h) || 227.8,
          power: Number(p.pw) || 550,
          isValid: true,
        }))
      : [];

    return ensureProjectRoofs({
      id: raw.id || `proj-url-${Date.now()}`,
      version: '1.0',
      projectName: sanitizeText(raw.n || 'Quyosh Loyihasi', 60),
      clientName: sanitizeText(raw.c || 'Mijoz', 50),
      clientPhone: sanitizeText(raw.p || '', 20),
      address: sanitizeText(raw.a || '', 100),
      roof: roofs[0],
      roofs,
      activeRoofId: raw.actR || roofs[0].id,
      panels,
      financialSettings: {
        electricityPricePerKwh: raw.f?.electricityPricePerKwh || DEFAULT_FINANCIAL_SETTINGS.electricityPricePerKwh,
        systemCostPerWatt: raw.f?.systemCostPerWatt || DEFAULT_FINANCIAL_SETTINGS.systemCostPerWatt,
        solarHoursDaily: raw.f?.solarHoursDaily || DEFAULT_FINANCIAL_SETTINGS.solarHoursDaily,
      },
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('URL dan loyihani yuklashda xatolik:', err);
    return null;
  }
}
