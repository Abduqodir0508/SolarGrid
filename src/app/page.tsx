'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ProjectData,
  Roof,
  PlacedPanel,
  SolarPanelSpec,
  SimulationState,
  FinancialSettings,
  SelectedEssConfig,
  SolarSystemType,
} from '@/types/solar';
import { DEFAULT_SOLAR_PANELS, DEFAULT_FINANCIAL_SETTINGS } from '@/constants/solarPanels';
import {
  getAllProjects,
  saveSingleProject,
  deleteProjectById,
  duplicateProjectById,
  createDefaultProject,
  createDefaultRoof,
  ensureProjectRoofs,
  getActiveProjectId,
  setActiveProjectId,
  encodeProjectToUrl,
  decodeProjectFromUrl,
} from '@/utils/shareState';
import {
  supabase,
  getUserAccountId,
  getUserProStatus,
  getUserProDetails,
  ProDetails,
  syncProjectsToCloud,
  fetchProjectsFromCloud,
  getStoredUserSession,
  saveStoredUserSession,
  clearStoredUserSession,
  ensureUserProfile,
} from '@/lib/supabase';
import { calculateMultiRoofMetrics } from '@/utils/solarCalc';
import { getSeasonFromDate, UZ_CITIES, fetchOpenMeteoWeather } from '@/utils/weatherService';
import { sanitizeText } from '@/utils/sanitize';
import { calculateNextPanelPlacement, validatePanelPlacement } from '@/utils/geometry';
import { AlertTriangle, Plus, Layers, Sliders, Check, Pencil, X } from 'lucide-react';

import { Header } from '@/components/Header';
import { Canvas2D } from '@/components/Canvas2D';
import { MasterPlan2D } from '@/components/MasterPlan2D';
import { Viewport3D } from '@/components/Viewport3D';
import { RoofConfigDrawer } from '@/components/RoofConfigDrawer';
import { PanelCatalogSheet } from '@/components/PanelCatalogSheet';
import { SmartLayoutModal } from '@/components/SmartLayoutModal';
import { EstimateModal } from '@/components/EstimateModal';
import { ProjectsManagerModal } from '@/components/ProjectsManagerModal';
import { PricingModal } from '@/components/PricingModal';
import { AuthModal } from '@/components/AuthModal';
import { ProfileSettingsModal } from '@/components/ProfileSettingsModal';
import { MobileHeader } from '@/components/mobile/MobileHeader';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { MobileControlsDrawer } from '@/components/mobile/MobileControlsDrawer';

export default function SolarGridApp() {
  // 1. Supabase Auth va PRO holatlari (SSR va Client hydration mosligi uchun null dan boshlanadi)
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isPro, setIsPro] = useState<boolean>(false);
  const [proDetails, setProDetails] = useState<ProDetails | null>(null);
  const [proAlertBanner, setProAlertBanner] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState<boolean>(false);

  // PRO statusini va muddatini tekshirish
  const refreshPro = useCallback(async (uid?: string) => {
    if (!uid) {
      setIsPro(false);
      setProDetails(null);
      setProAlertBanner(null);
      return;
    }
    const details = await getUserProDetails(uid);
    setIsPro(details.isPro);
    setProDetails(details);
    if (details.isExpired) {
      setProAlertBanner("⚠️ Sizning PRO obuna muddatingiz tugadi. Standart rejimga o'tildi.");
    } else if (details.isExpiringSoon) {
      setProAlertBanner(`⚠️ Diqqat: PRO obunangiz tugashiga ${details.daysRemaining} kun qoldi!`);
    } else {
      setProAlertBanner(null);
    }
  }, []);

  // 2. Ko'p loyihali tizim holatlari
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [activeProjectIdState, setActiveProjectIdState] = useState<string>('');
  const [isProjectsModalOpen, setIsProjectsModalOpen] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(true);

  // Joriy faol loyiha
  const [currentProject, setCurrentProject] = useState<ProjectData>(() =>
    createDefaultProject('Qo\'yliq 6-massiv, 5-dom', 'Alisher aka', 'Qo\'yliq 6-massiv, 5-dom', false)
  );

  const [customPanels, setCustomPanels] = useState<SolarPanelSpec[]>([]);

  // 3. Ko'rinish va Simulyatsiya (joriy oy bo'yicha default fasl, mountda yangilanadi)
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [showMasterPlan2D, setShowMasterPlan2D] = useState<boolean>(false);
  const [simulation, setSimulation] = useState<SimulationState>({
    time: 13.0,
    season: 'winter',
  });

  useEffect(() => {
    const currentSeason = getSeasonFromDate(new Date());
    const defCity = UZ_CITIES[0];
    fetchOpenMeteoWeather(defCity.latitude, defCity.longitude, defCity.name, false).then(
      (weather) => {
        setSimulation((prev) => ({
          ...prev,
          season: currentSeason,
          weather,
        }));
      }
    );
  }, []);

  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);

  // Modallar va inline holatlar
  const [isRoofConfigOpen, setIsRoofConfigOpen] = useState<boolean>(false);
  const [isSmartLayoutOpen, setIsSmartLayoutOpen] = useState<boolean>(false);
  const [isEstimateOpen, setIsEstimateOpen] = useState<boolean>(false);
  const [isMobileControlsOpen, setIsMobileControlsOpen] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [editingRoofId, setEditingRoofId] = useState<string | null>(null);
  const [editingRoofName, setEditingRoofName] = useState<string>('');
  const [roofNotice, setRoofNotice] = useState<string | null>(null);

  // 4. Supabase seansini yuklash va kuzatish (Cookie & JWT session)
  useEffect(() => {
    const cachedUser = getStoredUserSession();
    if (cachedUser?.id) {
      setCurrentUser(cachedUser);
      refreshPro(cachedUser.id);
    }

    // Agar tasdiqlash havolasi to'g'ridan-to'g'ri "/" ga tushsa (?code=... yoki ?token_hash=...)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const code = url.searchParams.get('code');
      const tokenHash = url.searchParams.get('token_hash');
      const type = url.searchParams.get('type') as any;

      if (code) {
        supabase.auth.exchangeCodeForSession(code).finally(() => {
          url.searchParams.delete('code');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        });
      } else if (tokenHash && type) {
        supabase.auth.verifyOtp({ token_hash: tokenHash, type }).finally(() => {
          url.searchParams.delete('token_hash');
          url.searchParams.delete('type');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        });
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      const user = session?.user || null;
      setCurrentUser(user);
      saveStoredUserSession(user);

      if (user) {
        ensureUserProfile(user);
        refreshPro(user.id);
        fetchProjectsFromCloud(user.id).then((cloudProjects) => {
          if (cloudProjects && cloudProjects.length > 0) {
            setProjects(cloudProjects);
            setCurrentProject(cloudProjects[0]);
            setActiveProjectIdState(cloudProjects[0].id);
          }
        });
      } else {
        refreshPro();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user || null;
      setCurrentUser(user);
      saveStoredUserSession(user);

      if (user) {
        ensureUserProfile(user);
        refreshPro(user.id);
      } else {
        refreshPro();
      }
    });

    return () => subscription.unsubscribe();
  }, [refreshPro]);

  // 4b. Supabase Realtime: Admin Telegram botda tasdiqlashi bilan saytda darhol PRO yoqiladi
  useEffect(() => {
    if (!currentUser?.id) return;
    const accountId = getUserAccountId(currentUser);

    const channel = supabase
      .channel(`pro-status-${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'users',
          filter: `account_id=eq.${accountId}`,
        },
        () => {
          refreshPro(currentUser.id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser, refreshPro]);

  // 5. Dastlabki yuklanish (URL Hash yoki LocalStorage)
  useEffect(() => {
    const sharedProject = decodeProjectFromUrl();
    if (sharedProject && sharedProject.roof && sharedProject.panels) {
      const fullProject = ensureProjectRoofs(sharedProject);
      saveSingleProject(fullProject);
      setCurrentProject(fullProject);
      setActiveProjectIdState(fullProject.id);
      setProjects(getAllProjects());
      return;
    }

    const all = getAllProjects();
    setProjects(all);

    const savedActiveId = getActiveProjectId();
    let initialProject = all.find((p) => p.id === savedActiveId);

    if (!initialProject && all.length > 0) {
      initialProject = all[0];
    } else if (!initialProject) {
      initialProject = createDefaultProject('Yangi Obyekt', 'Mijoz', '', true);
      saveSingleProject(initialProject);
    }

    const cleanInitial = ensureProjectRoofs(initialProject);
    setCurrentProject(cleanInitial);
    setActiveProjectIdState(cleanInitial.id);
  }, []);

  // 6. Loyiha o'zgarganda avtomatik saqlash (Auto-save)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const updateCurrentProject = useCallback(
    (updater: (prev: ProjectData) => ProjectData) => {
      setCurrentProject((prev) => {
        const next = ensureProjectRoofs(updater(prev));
        setIsSaved(false);

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = setTimeout(() => {
          saveSingleProject(next);
          const all = getAllProjects();
          setProjects(all);
          setIsSaved(true);

          if (currentUser?.id) {
            syncProjectsToCloud(currentUser.id, all);
          }
        }, 300);

        return next;
      });
    },
    [currentUser?.id]
  );

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (currentProject) {
        saveSingleProject(currentProject);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentProject]);

  // 7. Loyihalar papkasi bilan ishlash
  const handleSelectProject = (id: string) => {
    saveSingleProject(currentProject);

    const all = getAllProjects();
    const target = all.find((p) => p.id === id);
    if (target) {
      const cleanTarget = ensureProjectRoofs(target);
      setCurrentProject(cleanTarget);
      setActiveProjectIdState(cleanTarget.id);
      setActiveProjectId(cleanTarget.id);
      setSelectedPanelId(null);
      setIsSaved(true);
    }
  };

  const handleCreateProject = (name: string, clientName: string, address: string) => {
    saveSingleProject(currentProject);

    const newProj = createDefaultProject(name, clientName, address, true);
    saveSingleProject(newProj);

    const updatedList = getAllProjects();
    setProjects(updatedList);
    setCurrentProject(newProj);
    setActiveProjectIdState(newProj.id);
    setActiveProjectId(newProj.id);
    setSelectedPanelId(null);
    setIsSaved(true);

    if (currentUser?.id) {
      syncProjectsToCloud(currentUser.id, updatedList);
    }
  };

  const handleDeleteProject = (id: string) => {
    const { remaining, nextActive } = deleteProjectById(id);
    setProjects(remaining);

    if (id === activeProjectIdState && nextActive) {
      const cleanNext = ensureProjectRoofs(nextActive);
      setCurrentProject(cleanNext);
      setActiveProjectIdState(cleanNext.id);
      setSelectedPanelId(null);
    }

    if (currentUser?.id) {
      syncProjectsToCloud(currentUser.id, remaining);
    }
  };

  const handleDuplicateProject = (id: string) => {
    const clone = duplicateProjectById(id);
    if (clone) {
      const list = getAllProjects();
      setProjects(list);
      setCurrentProject(clone);
      setActiveProjectIdState(clone.id);
      setSelectedPanelId(null);

      if (currentUser?.id) {
        syncProjectsToCloud(currentUser.id, list);
      }
    }
  };

  const handleProjectNameChange = (name: string) => {
    updateCurrentProject((prev) => ({
      ...prev,
      projectName: sanitizeText(name, 60),
    }));
  };

  // --- MULTI-ROOF (BIR NECHTA TOM) BOSHQARUVI ---

  // Tomlar ro'yxati va Faol tom
  const roofsList = currentProject.roofs && currentProject.roofs.length > 0 ? currentProject.roofs : [currentProject.roof];
  const activeRoofId = currentProject.activeRoofId || roofsList[0].id;
  const activeRoof = roofsList.find((r) => r.id === activeRoofId) || roofsList[0];

  // Hozirgi faol tomga tegishli panellar
  const activeRoofPanels = currentProject.panels.filter((p) => {
    if (p.roofId) return p.roofId === activeRoof.id;
    return activeRoof.id === roofsList[0].id;
  });

  // Yangi tom qo'shish (+ Tom qo'shish)
  const handleAddRoof = () => {
    const newIndex = roofsList.length;
    const defaultAzimuth = newIndex === 1 ? 90 : newIndex === 2 ? 270 : 180;
    const dirLabel = defaultAzimuth === 90 ? 'Sharq' : defaultAzimuth === 270 ? "G'arb" : 'Janub';
    const newRoof = createDefaultRoof(
      newIndex,
      `${newIndex + 1}-Tom (${dirLabel})`,
      1000,
      600,
      30,
      defaultAzimuth,
      30
    );

    updateCurrentProject((prev) => {
      const updatedRoofs = [...(prev.roofs || [prev.roof]), newRoof];
      return {
        ...prev,
        roof: newRoof,
        roofs: updatedRoofs,
        activeRoofId: newRoof.id,
      };
    });
    setSelectedPanelId(null);
    setRoofNotice(`${newRoof.name} qo'shildi va tanlandi`);
    setTimeout(() => setRoofNotice(null), 2500);
  };

  // Tom nomini inline o'zgartirish
  const handleRenameRoof = (roofId: string, newName: string) => {
    const clean = sanitizeText(newName, 40);
    if (!clean) {
      setEditingRoofId(null);
      return;
    }
    updateCurrentProject((prev) => {
      const updatedRoofs = (prev.roofs || [prev.roof]).map((r) =>
        r.id === roofId ? { ...r, name: clean } : r
      );
      const updatedActive = updatedRoofs.find((r) => r.id === (prev.activeRoofId || prev.roof.id)) || updatedRoofs[0];
      return {
        ...prev,
        roof: updatedActive,
        roofs: updatedRoofs,
      };
    });
    setEditingRoofId(null);
  };

  // Faol tomni tanlash (Tabs)
  const handleSelectRoof = (roofId: string) => {
    updateCurrentProject((prev) => {
      const list = prev.roofs || [prev.roof];
      const target = list.find((r) => r.id === roofId) || list[0];
      return {
        ...prev,
        roof: target,
        activeRoofId: target.id,
      };
    });
    setSelectedPanelId(null);
  };

  // Tomni o'chirish (agar 1 tadan ko'p bo'lsa)
  const handleDeleteRoof = (roofId: string) => {
    updateCurrentProject((prev) => {
      const list = (prev.roofs || [prev.roof]).filter((r) => r.id !== roofId);
      if (list.length === 0) return prev;
      const nextActive = list[0];
      const remainingPanels = prev.panels.filter((p) => p.roofId !== roofId);
      return {
        ...prev,
        roof: nextActive,
        roofs: list,
        activeRoofId: nextActive.id,
        panels: remainingPanels,
      };
    });
    setSelectedPanelId(null);
  };

  // Faol tom parametrlarini yangilash
  const handleRoofChange = (newRoof: Roof) => {
    updateCurrentProject((prev) => {
      const list = (prev.roofs || [prev.roof]).map((r) => (r.id === newRoof.id ? newRoof : r));

      // Shu tom panellarini chegaralarda clamp qilish
      const firstRoofId = (prev.roofs && prev.roofs[0]?.id) || prev.roof.id;
      const adjustedPanels = prev.panels.map((p) => {
        const panelRoofId = p.roofId || firstRoofId;
        if (panelRoofId !== newRoof.id) return { ...p, roofId: panelRoofId };
        const maxX = Math.max(0, newRoof.width - p.width);
        const maxY = Math.max(0, newRoof.height - p.height);
        const clampedX = Math.round(Math.min(Math.max(0, p.x), maxX) * 10) / 10;
        const clampedY = Math.round(Math.min(Math.max(0, p.y), maxY) * 10) / 10;
        const candidate = { ...p, x: clampedX, y: clampedY, roofId: newRoof.id };
        const { isValid, collisionWith } = validatePanelPlacement(candidate, prev.panels, newRoof);
        return { ...candidate, isValid, collisionWith };
      });

      return {
        ...prev,
        roof: newRoof,
        roofs: list,
        activeRoofId: newRoof.id,
        panels: adjustedPanels,
      };
    });
  };

  // Faol tom panellarini o'zgartirish (Canvas2D)
  const handlePanelsChange = (newActivePanels: PlacedPanel[]) => {
    updateCurrentProject((prev) => {
      const firstRoofId = (prev.roofs && prev.roofs[0]?.id) || prev.roof.id;
      const otherPanels = prev.panels.filter((p) => (p.roofId || firstRoofId) !== activeRoof.id);
      const taggedActivePanels = newActivePanels.map((p) => ({
        ...p,
        roofId: activeRoof.id,
      }));

      return {
        ...prev,
        panels: [...otherPanels, ...taggedActivePanels],
      };
    });
  };

  // Panel qo'shish (Faol tomga)
  const handleAddPanel = (spec: SolarPanelSpec) => {
    const { x, y } = calculateNextPanelPlacement(
      spec,
      activeRoofPanels,
      activeRoof
    );

    const newPanel: PlacedPanel = {
      id: `p-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      roofId: activeRoof.id,
      specId: spec.id,
      x,
      y,
      rotation: 0,
      width: spec.width,
      height: spec.height,
      power: spec.power,
      label: `${spec.model} #${currentProject.panels.length + 1}`,
      isValid: true,
    };

    updateCurrentProject((prev) => ({
      ...prev,
      panels: [...prev.panels, newPanel],
    }));
    setSelectedPanelId(newPanel.id);
  };

  const handleAddCustomSpec = (spec: SolarPanelSpec) => {
    setCustomPanels((prev) => [...prev, spec]);
  };

  const handleClearPanels = () => {
    if (activeRoofPanels.length === 0) return;
    if (window.confirm(`"${activeRoof.name || 'Faol tom'}"dagi barcha panellarni olib tashlashni xohlaysizmi?`)) {
      updateCurrentProject((prev) => {
        const firstRoofId = (prev.roofs && prev.roofs[0]?.id) || prev.roof.id;
        return {
          ...prev,
          panels: prev.panels.filter((p) => (p.roofId || firstRoofId) !== activeRoof.id),
        };
      });
      setSelectedPanelId(null);
    }
  };

  const handleApplySmartLayout = (newPanels: PlacedPanel[]) => {
    updateCurrentProject((prev) => {
      const firstRoofId = (prev.roofs && prev.roofs[0]?.id) || prev.roof.id;
      const otherPanels = prev.panels.filter((p) => (p.roofId || firstRoofId) !== activeRoof.id);
      const taggedPanels = newPanels.map((p) => ({ ...p, roofId: activeRoof.id }));
      return {
        ...prev,
        panels: [...otherPanels, ...taggedPanels],
      };
    });
    setSelectedPanelId(null);
  };

  const handleUpdateClientInfo = (name: string, phone: string) => {
    updateCurrentProject((prev) => ({
      ...prev,
      clientName: sanitizeText(name, 50),
      clientPhone: sanitizeText(phone, 20),
    }));
  };

  const handleShare = () => {
    saveSingleProject(currentProject);
    const shareUrl = encodeProjectToUrl(currentProject);
    if (shareUrl && navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2500);
      });
    }
  };

  // --- AUTH HIMOYASI (GUARDS) VA PROFIL BOSHQARUVI ---

  const handleOpenPricing = () => {
    if (!currentUser) {
      setAuthModalNotice('PRO tarifni faollashtirish uchun avval tizimga kiring yoki ro\'yxatdan o\'ting!');
      setIsAuthModalOpen(true);
      return;
    }
    setAuthModalNotice(null);
    refreshPro(currentUser.id);
    setIsPricingModalOpen(true);
  };

  const handleOpenProjects = () => {
    if (!currentUser) {
      setAuthModalNotice('Loyihalaringizni xavfsiz saqlash va papkalar yaratish uchun avval tizimga kiring!');
      setIsAuthModalOpen(true);
      return;
    }
    setAuthModalNotice(null);
    setIsProjectsModalOpen(true);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    clearStoredUserSession();
    setCurrentUser(null);
    refreshPro();
    setIsProfileModalOpen(false);
    setIsAuthModalOpen(false);
  };

  const handleUpdateUser = (updatedUser: any) => {
    setCurrentUser(updatedUser);
    saveStoredUserSession(updatedUser);
    if (updatedUser?.id) {
      refreshPro(updatedUser.id);
    }
  };

  // Tomlar bo'yicha yordamchi funksiya: 3D/2D Master Plan da joylashuvni yangilash
  const handleUpdateRoofPosition = (roofId: string, posX: number, posZ: number) => {
    updateCurrentProject((prev) => {
      const list = prev.roofs && prev.roofs.length > 0 ? prev.roofs : [prev.roof];
      const nextRoofs = list.map((r) =>
        r.id === roofId ? { ...r, positionX: posX, positionZ: posZ } : r
      );
      const updatedActive =
        prev.roof.id === roofId
          ? { ...prev.roof, positionX: posX, positionZ: posZ }
          : prev.roof;
      return {
        ...prev,
        roof: updatedActive,
        roofs: nextRoofs,
      };
    });
  };

  // Batareya (ESS) va Invertor konfiguratsiyasini yangilash
  const handleEssConfigChange = (config: SelectedEssConfig | null) => {
    updateCurrentProject((prev) => ({
      ...prev,
      essConfig: config,
      systemType:
        config?.batteryId && (!prev.systemType || prev.systemType === 'on_grid')
          ? 'hybrid'
          : prev.systemType || 'on_grid',
    }));
  };

  // Stansiya turini (On-Grid / Off-Grid / Gibrid) almashtirish
  const activeSystemType: SolarSystemType =
    currentProject.systemType || (currentProject.essConfig?.batteryId ? 'hybrid' : 'on_grid');

  const handleSystemTypeChange = (nextType: SolarSystemType) => {
    updateCurrentProject((prev) => {
      const curEss = prev.essConfig || {
        batteryId: null,
        inverterId: null,
        wall: 'front' as const,
        offsetRatio: -0.35,
      };
      const nextEss: SelectedEssConfig | null =
        nextType === 'on_grid'
          ? curEss.inverterId
            ? { ...curEss, batteryId: null }
            : null
          : {
              ...curEss,
              batteryId: curEss.batteryId || 'deye-ess-10',
              inverterId: curEss.inverterId || 'deye-inv-10',
            };
      return {
        ...prev,
        systemType: nextType,
        essConfig: nextEss,
      };
    });
  };

  // Umumiy hisob-kitob (Barcha tomlar bo'yicha jamlangan)
  const multiRoofSummary = calculateMultiRoofMetrics(
    roofsList,
    currentProject.panels,
    currentProject.financialSettings,
    simulation.weather
  );
  const metrics = multiRoofSummary.combined;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-cream-100 dark:bg-navy-950 text-navy-900 dark:text-cream-100 select-none transition-colors">
      
      {/* 1. Yuqori Header */}
      <Header
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        projectName={currentProject.projectName}
        onProjectNameChange={handleProjectNameChange}
        onOpenProjects={handleOpenProjects}
        onOpenPricing={handleOpenPricing}
        onOpenAuth={() => {
          setAuthModalNotice(null);
          setIsAuthModalOpen(true);
        }}
        onOpenProfileSettings={() => setIsProfileModalOpen(true)}
        onOpenSmartLayout={() => {
          if (!isPro) {
            handleOpenPricing();
          } else {
            setIsSmartLayoutOpen(true);
          }
        }}
        onOpenRoofConfig={() => setIsRoofConfigOpen(true)}
        onOpenEstimate={() => setIsEstimateOpen(true)}
        onShare={handleShare}
        onReset={handleClearPanels}
        panelsCount={currentProject.panels.length}
        totalCapacityKw={metrics.totalCapacityKw}
        roofsCount={roofsList.length}
        isCopied={isCopied}
        isSaved={isSaved}
        isPro={isPro}
        currentUser={currentUser}
      />

      {/* 1b. Mobil Header (< 768px) */}
      <MobileHeader
        projectName={currentProject.projectName}
        panelsCount={currentProject.panels.length}
        totalCapacityKw={metrics.totalCapacityKw}
        isPro={isPro}
        currentUser={currentUser}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        roofs={roofsList}
        activeRoofId={activeRoof.id}
        onSelectRoof={handleSelectRoof}
        onAddRoof={handleAddRoof}
        onOpenPricing={handleOpenPricing}
        onOpenEstimate={() => setIsEstimateOpen(true)}
        onOpenAuthOrProfile={() =>
          currentUser ? setIsProfileModalOpen(true) : setIsAuthModalOpen(true)
        }
        onOpenSmartLayout={() => {
          if (!isPro) {
            setIsPricingModalOpen(true);
          } else {
            setIsSmartLayoutOpen(true);
          }
        }}
        onOpenMobileControls={() => setIsMobileControlsOpen(true)}
        systemType={activeSystemType}
      />

      {/* PRO Muddat Tugashi Bildirishnomasi */}
      {proAlertBanner && (
        <div className="bg-amber-500/15 dark:bg-amber-950/60 border-b border-amber-300 dark:border-amber-700/60 px-4 py-2 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200 z-30">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-semibold">{proAlertBanner}</span>
          </div>
          <button
            type="button"
            onClick={handleOpenPricing}
            className="font-bold underline text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white text-xs ml-3 whitespace-nowrap"
          >
            Bot orqali yangilash →
          </button>
        </div>
      )}

      {/* YAGONA BIRLASHTIRILGAN TOMLAR PANELI (Desktop SubHeader) */}
      <div className="hidden md:flex bg-white/95 dark:bg-navy-900/95 border-b border-cream-200 dark:border-navy-800 px-3 sm:px-6 py-1.5 items-center justify-between gap-2 overflow-x-auto z-30 transition-colors">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {roofsList.map((r, idx) => {
            const isActive = r.id === activeRoof.id;
            const roofPanels = currentProject.panels.filter((p) => {
              if (p.roofId) return p.roofId === r.id;
              return idx === 0;
            });
            const roofKw = Math.round((roofPanels.reduce((s, p) => s + (p.power || 0), 0) / 1000) * 100) / 100;

            return (
              <div
                key={r.id}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold transition-all whitespace-nowrap border ${
                  isActive
                    ? 'bg-amber-500 text-navy-950 border-amber-500 shadow-sm'
                    : 'bg-cream-50 dark:bg-navy-800 text-navy-700 dark:text-cream-200 hover:bg-cream-100 dark:hover:bg-navy-700 border-cream-200 dark:border-navy-700'
                }`}
              >
                {editingRoofId === r.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editingRoofName}
                      onChange={(e) => setEditingRoofName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameRoof(r.id, editingRoofName);
                        if (e.key === 'Escape') setEditingRoofId(null);
                      }}
                      onBlur={() => handleRenameRoof(r.id, editingRoofName)}
                      autoFocus
                      maxLength={40}
                      className="px-1.5 py-0.5 text-xs bg-white text-navy-950 rounded border border-navy-400 outline-none w-28"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameRoof(r.id, editingRoofName)}
                      className="p-0.5 text-emerald-800 hover:text-emerald-950"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelectRoof(r.id)}
                    className="flex items-center gap-1.5"
                  >
                    <span>🏠 {r.name || `${idx + 1}-Tom`}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isActive
                          ? 'bg-navy-950/20 text-navy-950 font-black'
                          : 'bg-cream-200 dark:bg-navy-700 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {roofPanels.length} ta • {roofKw} kVt
                    </span>
                  </button>
                )}

                {isActive && editingRoofId !== r.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoofId(r.id);
                      setEditingRoofName(r.name || `${idx + 1}-Tom`);
                    }}
                    className="p-0.5 rounded hover:bg-navy-950/15 text-navy-900"
                    title="Tom nomini tahrirlash"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}

                {roofsList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        roofPanels.length === 0 ||
                        window.confirm(`"${r.name || 'Ushbu tomni'}" va undagi ${roofPanels.length} ta panelni o'chirishni xohlaysizmi?`)
                      ) {
                        handleDeleteRoof(r.id);
                      }
                    }}
                    className={`p-0.5 rounded transition-colors ${
                      isActive
                        ? 'hover:bg-red-600 hover:text-white text-navy-900'
                        : 'hover:bg-red-500 hover:text-white text-gray-400'
                    }`}
                    title="Tomni o'chirish"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleAddRoof}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700/60 flex items-center gap-1 transition-all whitespace-nowrap active:scale-95"
            title="Yangi tom yoki boshqa nishabli bino qo'shish"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tom qo'shish</span>
          </button>

          {roofNotice && (
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 whitespace-nowrap animate-in fade-in">
              ✓ {roofNotice}
            </span>
          )}
        </div>

        {/* Faol tom ko'rsatkichlari va tezkor sozlash */}
        <div className="hidden lg:flex items-center gap-2.5 text-xs text-navy-600 dark:text-cream-300 whitespace-nowrap">
          <span>
            O'lcham: <strong>{(activeRoof.width / 100).toFixed(1)}×{(activeRoof.height / 100).toFixed(1)} m</strong>
          </span>
          <span className="text-gray-300 dark:text-navy-700">•</span>
          <span>
            Qiyalik: <strong>{activeRoof.pitch}°</strong>
          </span>
          <span className="text-gray-300 dark:text-navy-700">•</span>
          <span className="text-amber-600 dark:text-amber-400 font-bold">
            Kronshteyn: <strong>{activeRoof.tiltAngle || 30}°</strong>
          </span>
          <button
            type="button"
            onClick={() => setIsRoofConfigOpen(true)}
            className="ml-1 px-2 py-1 rounded-lg bg-cream-100 hover:bg-cream-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-navy-800 dark:text-cream-100 font-bold flex items-center gap-1 border border-cream-300 dark:border-navy-700"
          >
            <Sliders className="w-3 h-3" />
            <span>Sozlash</span>
          </button>

          {/* Stansiya turi: On-Grid / Off-Grid / Gibrid */}
          <div className="flex items-center bg-cream-100 dark:bg-navy-800 p-0.5 rounded-lg border border-cream-300 dark:border-navy-700 ml-1">
            {[
              {
                id: 'on_grid',
                label: 'On-Grid',
                tip: 'Tarmoqqa ulangan: batareyasiz, arzon, svet o‘chsa o‘chadi, ortiqchasini sotish mumkin',
              },
              {
                id: 'off_grid',
                label: 'Off-Grid',
                tip: 'Avtonom: tarmoqqa ulanmaydi, batareya majburiy, svet o‘chsa ham ishlaydi',
              },
              {
                id: 'hybrid',
                label: 'Gibrid',
                tip: 'Universal: quyosh + tarmoq + batareya, ham zaxira ham sotuv',
              },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                title={st.tip}
                onClick={() => handleSystemTypeChange(st.id as SolarSystemType)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                  activeSystemType === st.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-navy-700 dark:text-cream-300 hover:bg-cream-200 dark:hover:bg-navy-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
          {viewMode === '2d' && roofsList.length > 1 && (
            <button
              type="button"
              onClick={() => setShowMasterPlan2D((v) => !v)}
              className={`ml-1 px-2.5 py-1 rounded-lg font-bold border transition-all ${
                showMasterPlan2D
                  ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border-purple-200'
              }`}
            >
              {showMasterPlan2D ? 'Faol tomga qaytish' : 'Barcha tomlar (Umumiy chizma)'}
            </button>
          )}
        </div>
      </div>

      {/* 2. Asosiy Chizma / Simulyatsiya Maydoni */}
      <main className="flex-1 relative w-full h-[calc(100vh-95px)] overflow-hidden">
        {viewMode === '2d' ? (
          showMasterPlan2D && roofsList.length > 1 ? (
            <MasterPlan2D
              roofs={roofsList}
              activeRoofId={activeRoof.id}
              panels={currentProject.panels}
              onSelectRoof={handleSelectRoof}
              onUpdateRoofPosition={handleUpdateRoofPosition}
            />
          ) : (
            <Canvas2D
              roof={activeRoof}
              panels={activeRoofPanels}
              onPanelsChange={handlePanelsChange}
              selectedPanelId={selectedPanelId}
              onSelectPanel={setSelectedPanelId}
            />
          )
        ) : (
          <Viewport3D
            roof={activeRoof}
            roofs={roofsList}
            panels={currentProject.panels}
            simulation={simulation}
            onSimulationChange={setSimulation}
            systemType={activeSystemType}
            essConfig={currentProject.essConfig}
            onRoofPositionChange={handleUpdateRoofPosition}
          />
        )}
      </main>

      {/* 3. Pastki Panellar Katalogi (Mobile-First Bottom Sheet) */}
      <PanelCatalogSheet
        roof={activeRoof}
        panels={activeRoofPanels}
        onAddPanel={handleAddPanel}
        onOpenSmartLayout={() => {
          if (!isPro) {
            setIsPricingModalOpen(true);
          } else {
            setIsSmartLayoutOpen(true);
          }
        }}
        onClearPanels={handleClearPanels}
        customPanels={customPanels}
        onAddCustomSpec={handleAddCustomSpec}
        essConfig={currentProject.essConfig}
        onEssConfigChange={handleEssConfigChange}
      />

      {/* 3b. Mobil Katalog Bottom Sheet & Mobil Sozlamalar Drawer (< 768px) */}
      <MobileBottomSheet
        onAddPanel={handleAddPanel}
        customPanels={customPanels}
        essConfig={currentProject.essConfig}
        onEssConfigChange={handleEssConfigChange}
      />

      <MobileControlsDrawer
        isOpen={isMobileControlsOpen}
        onClose={() => setIsMobileControlsOpen(false)}
        simulation={simulation}
        onSimulationChange={setSimulation}
        systemType={activeSystemType}
        onSystemTypeChange={handleSystemTypeChange}
        activeRoof={activeRoof}
        onOpenRoofConfig={() => setIsRoofConfigOpen(true)}
      />

      {/* 4. Loyihalar Papkasi Modali */}
      <ProjectsManagerModal
        isOpen={isProjectsModalOpen}
        onClose={() => setIsProjectsModalOpen(false)}
        projects={projects}
        activeProjectId={activeProjectIdState}
        onSelectProject={handleSelectProject}
        onCreateProject={handleCreateProject}
        onDeleteProject={handleDeleteProject}
        onDuplicateProject={handleDuplicateProject}
        isPro={isPro}
        onOpenPricing={() => setIsPricingModalOpen(true)}
      />

      {/* 5. Tariflar va PRO Sotib olish Modali */}
      <PricingModal
        isOpen={isPricingModalOpen}
        onClose={() => setIsPricingModalOpen(false)}
        isPro={isPro}
        proDetails={proDetails}
        onProActivated={() => {
          if (currentUser?.id) refreshPro(currentUser.id);
        }}
        userId={currentUser?.id}
        currentUser={currentUser}
        onOpenAuth={() => {
          setAuthModalNotice('PRO tarifni faollashtirish uchun avval tizimga kiring!');
          setIsAuthModalOpen(true);
        }}
      />

      {/* 6. Registratsiya va Login Modali (Supabase Auth) */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthModalNotice(null);
        }}
        currentUser={currentUser}
        onAuthSuccess={(user) => {
          setCurrentUser(user);
          saveStoredUserSession(user);
          if (user) {
            ensureUserProfile(user);
            refreshPro(user.id);
          } else {
            refreshPro();
          }
        }}
        onOpenPricing={handleOpenPricing}
        isPro={isPro}
        notice={authModalNotice}
      />

      {/* 7. Profil Sozlamalari Modali (Ism, Avatar, Chiqish) */}
      <ProfileSettingsModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        currentUser={currentUser}
        isPro={isPro}
        onUpdateUser={handleUpdateUser}
        onSignOut={handleSignOut}
        onOpenPricing={handleOpenPricing}
      />

      {/* 8. Tom Sozlamalari Modali (Multi-Roof va Kronshteyn burchagi) */}
      <RoofConfigDrawer
        isOpen={isRoofConfigOpen}
        onClose={() => setIsRoofConfigOpen(false)}
        roof={activeRoof}
        roofs={roofsList}
        onRoofChange={handleRoofChange}
        onAddRoof={handleAddRoof}
        onSelectRoof={handleSelectRoof}
        onDeleteRoof={handleDeleteRoof}
      />

      {/* 9. AI Optimal Joylashtirish Modali */}
      <SmartLayoutModal
        isOpen={isSmartLayoutOpen}
        onClose={() => setIsSmartLayoutOpen(false)}
        roof={activeRoof}
        customPanels={customPanels}
        onApplyLayout={handleApplySmartLayout}
      />

      {/* 10. Tayyor Smeta va Usta Montaj Chizmasi (Print / PDF) */}
      <EstimateModal
        isOpen={isEstimateOpen}
        onClose={() => setIsEstimateOpen(false)}
        project={currentProject}
        onUpdateClientInfo={handleUpdateClientInfo}
        weather={simulation.weather}
        onSystemTypeChange={handleSystemTypeChange}
      />

    </div>
  );
}
