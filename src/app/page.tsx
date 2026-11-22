'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ProjectData,
  Roof,
  PlacedPanel,
  SolarPanelSpec,
  SimulationState,
  FinancialSettings,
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
  getUserProStatus,
  getUserProDetails,
  ProDetails,
  syncProjectsToCloud,
  fetchProjectsFromCloud,
  getStoredUserSession,
  saveStoredUserSession,
  clearStoredUserSession,
} from '@/lib/supabase';
import { calculateMultiRoofMetrics } from '@/utils/solarCalc';
import { sanitizeText } from '@/utils/sanitize';
import { calculateNextPanelPlacement, validatePanelPlacement } from '@/utils/geometry';
import { AlertTriangle, Plus, Layers, Sliders } from 'lucide-react';

import { Header } from '@/components/Header';
import { Canvas2D } from '@/components/Canvas2D';
import { Viewport3D } from '@/components/Viewport3D';
import { RoofConfigDrawer } from '@/components/RoofConfigDrawer';
import { PanelCatalogSheet } from '@/components/PanelCatalogSheet';
import { SmartLayoutModal } from '@/components/SmartLayoutModal';
import { EstimateModal } from '@/components/EstimateModal';
import { ProjectsManagerModal } from '@/components/ProjectsManagerModal';
import { PricingModal } from '@/components/PricingModal';
import { AuthModal } from '@/components/AuthModal';
import { ProfileSettingsModal } from '@/components/ProfileSettingsModal';

export default function SolarGridApp() {
  // 1. Supabase Auth va PRO holatlari (Sessiyani F5 / Refresh da zudlik bilan tiklash)
  const [currentUser, setCurrentUser] = useState<any>(() => getStoredUserSession());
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

  // 3. Ko'rinish va Simulyatsiya
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [simulation, setSimulation] = useState<SimulationState>({
    time: 13.0,
    season: 'summer',
  });

  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);

  // Modallar
  const [isRoofConfigOpen, setIsRoofConfigOpen] = useState<boolean>(false);
  const [isSmartLayoutOpen, setIsSmartLayoutOpen] = useState<boolean>(false);
  const [isEstimateOpen, setIsEstimateOpen] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // 4. Supabase seansini yuklash va kuzatish (Cookie & JWT session)
  useEffect(() => {
    const cachedUser = getStoredUserSession();
    if (cachedUser?.id) {
      setCurrentUser(cachedUser);
      refreshPro(cachedUser.id);
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      const user = session?.user || null;
      setCurrentUser(user);
      saveStoredUserSession(user);

      if (user) {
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
        refreshPro(user.id);
      } else {
        refreshPro();
      }
    });

    return () => subscription.unsubscribe();
  }, [refreshPro]);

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
      const adjustedPanels = prev.panels.map((p) => {
        if (p.roofId && p.roofId !== newRoof.id) return p;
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
      const otherPanels = prev.panels.filter((p) => p.roofId && p.roofId !== activeRoof.id);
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
      updateCurrentProject((prev) => ({
        ...prev,
        panels: prev.panels.filter((p) => p.roofId && p.roofId !== activeRoof.id),
      }));
      setSelectedPanelId(null);
    }
  };

  const handleApplySmartLayout = (newPanels: PlacedPanel[]) => {
    updateCurrentProject((prev) => {
      const otherPanels = prev.panels.filter((p) => p.roofId && p.roofId !== activeRoof.id);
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

  // Umumiy hisob-kitob (Barcha tomlar bo'yicha jamlangan)
  const multiRoofSummary = calculateMultiRoofMetrics(
    roofsList,
    currentProject.panels,
    currentProject.financialSettings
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

      {/* MULTI-ROOF TABS NAVIGATSIYA PANEL (Barcha tomlar va + Tom qo'shish) */}
      <div className="bg-white/95 dark:bg-navy-900/95 border-b border-cream-200 dark:border-navy-800 px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2 overflow-x-auto z-30 transition-colors">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {roofsList.map((r, idx) => {
            const isActive = r.id === activeRoof.id;
            const roofCount = currentProject.panels.filter((p) => {
              if (p.roofId) return p.roofId === r.id;
              return idx === 0;
            }).length;

            return (
              <button
                key={r.id}
                type="button"
                onClick={() => handleSelectRoof(r.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-amber-500 text-navy-950 shadow-sm ring-1 ring-amber-500'
                    : 'bg-cream-50 dark:bg-navy-800 text-navy-700 dark:text-cream-200 hover:bg-cream-100 dark:hover:bg-navy-700 border border-cream-200 dark:border-navy-700'
                }`}
              >
                <span>🏠 {r.name || `${idx + 1}-Tom`}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isActive
                      ? 'bg-navy-950/20 text-navy-950 font-black'
                      : 'bg-cream-200 dark:bg-navy-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {roofCount} ta
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleAddRoof}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700/60 flex items-center gap-1 transition-all whitespace-nowrap active:scale-95"
            title="Yangi tom yoki boshqa nishabli bino qo'shish"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Tom qo'shish</span>
          </button>
        </div>

        {/* Faol tom ko'rsatkichlari */}
        <div className="hidden lg:flex items-center gap-3 text-xs text-navy-600 dark:text-cream-300 whitespace-nowrap">
          <span>
            Faol seksiya: <strong>{(activeRoof.width / 100).toFixed(1)}×{(activeRoof.height / 100).toFixed(1)} m</strong>
          </span>
          <span className="text-gray-300 dark:text-navy-700">•</span>
          <span>
            Tom qiyaligi: <strong>{activeRoof.pitch}°</strong>
          </span>
          <span className="text-gray-300 dark:text-navy-700">•</span>
          <span className="text-amber-600 dark:text-amber-400 font-bold">
            Kronshteyn: <strong>{activeRoof.tiltAngle || 30}°</strong>
          </span>
        </div>
      </div>

      {/* 2. Asosiy Chizma / Simulyatsiya Maydoni */}
      <main className="flex-1 relative w-full h-[calc(100vh-95px)] overflow-hidden">
        {viewMode === '2d' ? (
          <Canvas2D
            roof={activeRoof}
            panels={activeRoofPanels}
            onPanelsChange={handlePanelsChange}
            selectedPanelId={selectedPanelId}
            onSelectPanel={setSelectedPanelId}
          />
        ) : (
          <Viewport3D
            roof={activeRoof}
            roofs={roofsList}
            panels={currentProject.panels}
            simulation={simulation}
            onSimulationChange={setSimulation}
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
      />

    </div>
  );
}
