'use client';

import React, { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Roof, PlacedPanel, SimulationState, SelectedEssConfig, SolarSystemType } from '@/types/solar';
import { DEFAULT_SOLAR_PANELS } from '@/constants/solarPanels';
import { calculateSunPosition } from '@/utils/solarCalc';
import { calculateEffectiveLightIntensity } from '@/utils/weatherService';
import { SunShadowControls } from './SunShadowControls';

interface Viewport3DProps {
  roof: Roof;
  roofs?: Roof[];
  panels: PlacedPanel[];
  simulation: SimulationState;
  onSimulationChange: (sim: SimulationState) => void;
  systemType?: SolarSystemType;
  essConfig?: SelectedEssConfig | null;
  onRoofPositionChange?: (roofId: string, posX: number, posZ: number) => void;
}

/**
 * Haqiqiy fotovoltaik monokristall quyosh paneli yuzasi uchun yuqori aniqlikdagi tekstura
 */
function createPhotovoltaicTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  // 1. Asosiy fotovoltaik fon (chuqur to'q monokristall ko'k/antrasit)
  const bgGrad = ctx.createLinearGradient(0, 0, 1024, 2048);
  bgGrad.addColorStop(0, '#06101E');
  bgGrad.addColorStop(0.3, '#0A182C');
  bgGrad.addColorStop(0.7, '#0E223D');
  bgGrad.addColorStop(1, '#081424');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 2048);

  // 2. Monokristall katakchalar (M10/G12 half-cut: 12 qator x 6 ustun)
  const cols = 6;
  const rows = 12;
  const gap = 6;
  const cellW = (1024 - (cols + 1) * gap) / cols;
  const cellH = (2048 - (rows + 1) * gap) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = gap + c * (cellW + gap);
      const y = gap + r * (cellH + gap);

      const cellGrad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
      cellGrad.addColorStop(0, '#0C1C33');
      cellGrad.addColorStop(0.4, '#132B4F');
      cellGrad.addColorStop(0.8, '#102544');
      cellGrad.addColorStop(1, '#0B1A2F');
      ctx.fillStyle = cellGrad;

      const chamfer = 10;
      ctx.beginPath();
      ctx.moveTo(x + chamfer, y);
      ctx.lineTo(x + cellW - chamfer, y);
      ctx.lineTo(x + cellW, y + chamfer);
      ctx.lineTo(x + cellW, y + cellH - chamfer);
      ctx.lineTo(x + cellW - chamfer, y + cellH);
      ctx.lineTo(x + chamfer, y + cellH);
      ctx.lineTo(x, y + cellH - chamfer);
      ctx.lineTo(x, y + chamfer);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(215, 230, 245, 0.28)';
      ctx.lineWidth = 1.0;
      for (let fy = y + 8; fy < y + cellH - 6; fy += 12) {
        ctx.beginPath();
        ctx.moveTo(x + 4, fy);
        ctx.lineTo(x + cellW - 4, fy);
        ctx.stroke();
      }
    }
  }

  // 3. Multi-Busbar (MBB) simlari
  const busbarCount = 10;
  const busbarSpacing = 1024 / (busbarCount + 1);

  for (let b = 1; b <= busbarCount; b++) {
    const bx = b * busbarSpacing;
    ctx.strokeStyle = 'rgba(225, 235, 248, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, 2048);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, 2048);
    ctx.stroke();
  }

  // 4. Montaj hoshiyasi
  ctx.strokeStyle = 'rgba(200, 215, 235, 0.4)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(3, 3, 1018, 2042);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 16;
  return texture;
}

/**
 * Bitta tomni va undagi quyosh panellarini maxsus kronshteyn tirgaklar bilan 3D da qurish
 */
function buildRoofAndBrackets3D(
  targetRoof: Roof,
  panels: PlacedPanel[],
  texture: THREE.CanvasTexture | null,
  isActive: boolean,
  essConfig?: SelectedEssConfig | null,
  systemType: SolarSystemType = 'on_grid'
): THREE.Group {
  const W = targetRoof.width / 100;   // Tom eni (X o'qi)
  const D = targetRoof.height / 100;  // Tom uzunligi (Z o'qi)
  const roofThicknessM = 0.16;
  const wallH = 3.2;                  // Oldingi devor (tarnov) balandligi (Y o'qi)
  const overhang = 0.35;              // Tom karnizi (har tomonga 0.35m chiqib turadi)

  const pitchDeg = Math.max(0, Math.min(60, targetRoof.pitch || 0));
  const tiltRad = THREE.MathUtils.degToRad(pitchDeg);
  const isFlatRoof = pitchDeg <= 5;

  const roofGroup = new THREE.Group();

  // 1. YAGONA KOORDINATA TIZIMI (ExtrudeGeometry bilan tom osti 0 mm bo'shliqsiz yopiladi)
  const wallW = Math.max(1.4, W - overhang * 2);
  const roofSpanD = Math.max(1.4, D - overhang * 2);
  const projD = roofSpanD * Math.cos(tiltRad);
  const ridgeH = wallH + roofSpanD * Math.sin(tiltRad);
  const plinthH = 0.4;

  // Materiallar
  const stuccoMat = new THREE.MeshStandardMaterial({
    color: isActive ? '#f5f2eb' : '#e8e4dc',
    roughness: 0.85,
    metalness: 0.02,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.85,
    metalness: 0.1,
  });
  const wallEdgeMat = new THREE.LineBasicMaterial({
    color: '#cbd5e1',
    transparent: true,
    opacity: 0.45,
  });
  const windowFrameMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.35,
    metalness: 0.75,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    roughness: 0.15,
    metalness: 0.7,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.45,
    metalness: 0.35,
  });

  // A) To'q kulrang poydevor (0.4m tsokol)
  const plinthGeom = new THREE.BoxGeometry(wallW + 0.08, plinthH, projD + 0.08);
  const plinthMesh = new THREE.Mesh(plinthGeom, plinthMat);
  plinthMesh.position.set(0, plinthH / 2, 0);
  plinthMesh.receiveShadow = true;
  plinthMesh.castShadow = true;
  roofGroup.add(plinthMesh);

  // B) Uy korpusi — Y-Z tekisligida 4 nuqtali profil, X o'qi bo'ylab wallW uzunlikda ExtrudeGeometry
  // rotation.y = +Math.PI/2 da: shape.x -> -z, shuning uchun -projD/2 = old (+Z, wallH), +projD/2 = orqa (-Z, ridgeH)
  const houseShape = new THREE.Shape();
  houseShape.moveTo(-projD / 2, 0);
  houseShape.lineTo(projD / 2, 0);
  houseShape.lineTo(projD / 2, ridgeH);
  houseShape.lineTo(-projD / 2, wallH);
  houseShape.closePath();

  const houseGeom = new THREE.ExtrudeGeometry(houseShape, {
    depth: wallW,
    bevelEnabled: false,
  });
  houseGeom.translate(0, 0, -wallW / 2);

  const houseMesh = new THREE.Mesh(houseGeom, stuccoMat);
  houseMesh.rotation.y = Math.PI / 2;
  houseMesh.castShadow = true;
  houseMesh.receiveShadow = true;
  houseMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(houseGeom), wallEdgeMat));
  roofGroup.add(houseMesh);

  // C) Zamonaviy Deraza va Eshiklar
  const createWindow = (winW: number, winH: number): THREE.Group => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.06), windowFrameMat);
    frame.castShadow = true;
    g.add(frame);

    const pane = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.1, winH - 0.1, 0.08), glassMat);
    g.add(pane);

    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, winH - 0.08, 0.09), windowFrameMat);
    g.add(mullion);
    return g;
  };

  // Old devor (z = +projD/2 + 0.02): kirish eshigi va 2 ta zamonaviy deraza
  const usableFrontH = wallH - plinthH;
  if (wallW >= 2.2 && usableFrontH >= 2.0) {
    const doorW = Math.min(1.05, wallW * 0.22);
    const doorH = Math.min(2.1, usableFrontH - 0.3);
    const doorGroup = new THREE.Group();
    doorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.08, doorH + 0.04, 0.07), windowFrameMat));
    doorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.085), doorMat));
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.28, doorH * 0.65, 0.095), glassMat);
    doorGlass.position.set(doorW * 0.18, 0.08, 0);
    doorGroup.add(doorGlass);

    const doorX = wallW >= 4.5 ? -wallW * 0.26 : 0;
    doorGroup.position.set(doorX, plinthH + doorH / 2, projD / 2 + 0.02);
    roofGroup.add(doorGroup);

    if (wallW >= 4.5) {
      const winW = Math.min(1.55, wallW * 0.24);
      const winH = Math.min(1.3, usableFrontH * 0.5);
      const winY = plinthH + usableFrontH * 0.56;

      const w1 = createWindow(winW, winH);
      w1.position.set(wallW * 0.06, winY, projD / 2 + 0.02);
      roofGroup.add(w1);

      const w2 = createWindow(winW, winH);
      w2.position.set(wallW * 0.32, winY, projD / 2 + 0.02);
      roofGroup.add(w2);
    }
  }

  // Yon devorlar (x = ±wallW/2)
  if (projD >= 2.8 && usableFrontH >= 1.8) {
    const sideWinW = Math.min(1.4, projD * 0.28);
    const sideWinH = Math.min(1.2, usableFrontH * 0.48);
    const sideWinY = plinthH + usableFrontH * 0.56;

    const leftWin = createWindow(sideWinW, sideWinH);
    leftWin.rotation.y = Math.PI / 2;
    leftWin.position.set(-wallW / 2 - 0.02, sideWinY, 0);
    roofGroup.add(leftWin);

    const rightWin = createWindow(sideWinW, sideWinH);
    rightWin.rotation.y = Math.PI / 2;
    rightWin.position.set(wallW / 2 + 0.02, sideWinY, 0);
    roofGroup.add(rightWin);
  }

  // 2. TOM PLITASI VA TOZA OQ QOPLAMA (roofMesh ostki yuzasi uy devorlariga 0 mm tegib turadi)
  const roofGeom = new THREE.BoxGeometry(W, roofThicknessM, D);
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.6,
    metalness: 0.1,
  });
  const roofMesh = new THREE.Mesh(roofGeom, roofMat);
  roofMesh.receiveShadow = true;
  roofMesh.castShadow = true;

  // Yengil tom qoplama chiziqlari (oq tom ustida panellar yaqqol ajralib turishi uchun)
  const ribCount = Math.max(4, Math.floor(W / 0.55));
  const ribGeom = new THREE.BoxGeometry(0.03, 0.02, D * 0.99);
  const ribMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.55,
    metalness: 0.15,
  });
  for (let i = 1; i < ribCount; i++) {
    const rx = -W / 2 + (W * i) / ribCount;
    const rib = new THREE.Mesh(ribGeom, ribMat);
    rib.position.set(rx, roofThicknessM / 2 + 0.008, 0);
    rib.receiveShadow = true;
    roofMesh.add(rib);
  }

  // Tom markazi: y = wallH + (roofSpanD * sin(tiltRad))/2 + tom qalinligining yarmi (devorni kesmaslik uchun)
  const roofGroupTilted = new THREE.Group();
  roofGroupTilted.position.set(
    0,
    wallH + (roofSpanD * Math.sin(tiltRad)) / 2 + roofThicknessM / (2 * Math.cos(tiltRad)),
    0
  );
  roofGroupTilted.rotation.x = tiltRad; // +Z past (eave), -Z tepa (ridge)
  roofGroupTilted.add(roofMesh);

  // Tom chetidagi karniz hoshiyasi (och kulrang #cbd5e1)
  const borderEdgeGeom = new THREE.EdgesGeometry(roofGeom);
  const borderEdgeMat = new THREE.LineBasicMaterial({ color: '#cbd5e1', linewidth: 2 });
  roofMesh.add(new THREE.LineSegments(borderEdgeGeom, borderEdgeMat));

  // Materiallar (Panellar: Monokristal, Polikristal, Ikkifazali, Quyosh kafeli)
  const panelSurfaceMat = new THREE.MeshPhysicalMaterial({
    map: texture || undefined,
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.65,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
    reflectivity: 0.88,
  });

  const polySurfaceMat = new THREE.MeshPhysicalMaterial({
    map: texture || undefined,
    color: new THREE.Color('#2563eb'),
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    reflectivity: 0.82,
  });

  const bifacialSurfaceMat = new THREE.MeshPhysicalMaterial({
    map: texture || undefined,
    color: new THREE.Color('#e0f2fe'),
    roughness: 0.1,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.95,
    transparent: true,
    opacity: 0.88,
  });

  const tileSurfaceMat = new THREE.MeshPhysicalMaterial({
    map: texture || undefined,
    color: new THREE.Color('#334155'),
    roughness: 0.35,
    metalness: 0.45,
    clearcoat: 0.6,
  });

  const frameMat = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.25,
    metalness: 0.88,
  });

  const backsheetMat = new THREE.MeshStandardMaterial({
    color: '#080E1A',
    roughness: 0.9,
  });

  const bracketMat = new THREE.MeshStandardMaterial({
    color: '#64748B',
    roughness: 0.25,
    metalness: 0.92,
  });

  // 3. PANELLAR (roofMesh / roofGroupTilted ichida lokal y = roofThicknessM / 2 + 0.08 da!)
  const rawBracketTilt = targetRoof.tiltAngle || 30;
  const effectiveBracketTiltDeg = isFlatRoof
    ? Math.max(15, Math.min(35, Math.min(rawBracketTilt, 40 - pitchDeg)))
    : 0;
  const bracketTiltRad = THREE.MathUtils.degToRad(effectiveBracketTiltDeg);

  panels.forEach((p) => {
    if (p.width > targetRoof.width || p.height > targetRoof.height) return;

    const spec = DEFAULT_SOLAR_PANELS.find((s) => s.id === p.specId);
    const cat = spec?.category || 'monocrystalline';
    const isTileOrFlexible = cat === 'solar_tile' || cat === 'flexible';

    const clampedX = Math.max(0, Math.min(p.x, targetRoof.width - p.width));
    const clampedY = Math.max(0, Math.min(p.y, targetRoof.height - p.height));

    const pWM = p.width / 100;
    const pHM = p.height / 100;
    const pThickM = isTileOrFlexible ? 0.018 : 0.035;

    const posX = clampedX / 100 + pWM / 2 - W / 2;
    const posZ = clampedY / 100 + pHM / 2 - D / 2;
    const baseElevation = roofThicknessM / 2 + (isTileOrFlexible ? 0.005 : 0.02);

    const mountAssembly = new THREE.Group();
    mountAssembly.position.set(posX, baseElevation, posZ);

    const panelTiltedGroup = new THREE.Group();

    if (isTileOrFlexible) {
      // QUYOSH KAFELI / MOSLASHUVCHAN: Tom yuzasiga tekis yotqizilgan (kronshteynsiz)
      panelTiltedGroup.position.set(0, pThickM / 2 + 0.005, 0);
      panelTiltedGroup.rotation.x = 0;
    } else if (isFlatRoof) {
      // TEKIS TOM: Uchburchak kronshteyn tirgaklar (15°-35°, +Z tomonga qiya)
      const frontLegH = 0.06;
      const rearLegH = frontLegH + pHM * Math.sin(bracketTiltRad);
      const legThick = 0.03;
      const legW = 0.035;

      const rearLegGeom = new THREE.BoxGeometry(legW, rearLegH, legThick);
      const rearLeft = new THREE.Mesh(rearLegGeom, bracketMat);
      rearLeft.position.set(-pWM / 2 + 0.06, rearLegH / 2, -pHM / 2 + 0.04);
      rearLeft.castShadow = true;
      mountAssembly.add(rearLeft);

      const rearRight = new THREE.Mesh(rearLegGeom, bracketMat);
      rearRight.position.set(pWM / 2 - 0.06, rearLegH / 2, -pHM / 2 + 0.04);
      rearRight.castShadow = true;
      mountAssembly.add(rearRight);

      const frontLegGeom = new THREE.BoxGeometry(legW, frontLegH, legThick);
      const frontLeft = new THREE.Mesh(frontLegGeom, bracketMat);
      frontLeft.position.set(-pWM / 2 + 0.06, frontLegH / 2, pHM / 2 - 0.04);
      frontLeft.castShadow = true;
      mountAssembly.add(frontLeft);

      const frontRight = new THREE.Mesh(frontLegGeom, bracketMat);
      frontRight.position.set(pWM / 2 - 0.06, frontLegH / 2, pHM / 2 - 0.04);
      frontRight.castShadow = true;
      mountAssembly.add(frontRight);

      const diagLen = Math.sqrt(Math.pow(pHM, 2) + Math.pow(rearLegH - frontLegH, 2));
      const diagGeom = new THREE.BoxGeometry(0.025, diagLen, 0.025);
      const diagLeft = new THREE.Mesh(diagGeom, bracketMat);
      diagLeft.rotation.x = Math.PI / 2 - bracketTiltRad;
      diagLeft.position.set(-pWM / 2 + 0.06, (frontLegH + rearLegH) / 2, 0);
      diagLeft.castShadow = true;
      mountAssembly.add(diagLeft);

      const diagRight = new THREE.Mesh(diagGeom, bracketMat);
      diagRight.rotation.x = Math.PI / 2 - bracketTiltRad;
      diagRight.position.set(pWM / 2 - 0.06, (frontLegH + rearLegH) / 2, 0);
      diagRight.castShadow = true;
      mountAssembly.add(diagRight);

      panelTiltedGroup.position.set(0, (frontLegH + rearLegH) / 2, 0);
      panelTiltedGroup.rotation.x = bracketTiltRad;
    } else {
      // QIYA TOM: 10 sm havo oralig'i (Standart) yoki 2 sm (Yopishtirilgan / Flush)
      const railStandH = targetRoof.mountingGapMode === 'flush' ? 0.02 : 0.10;
      panelTiltedGroup.position.set(0, railStandH + pThickM / 2, 0);
      panelTiltedGroup.rotation.x = 0;

      const footGeom = new THREE.BoxGeometry(0.035, railStandH, 0.04);
      const offsets: Array<[number, number]> = [
        [-pWM / 2 + 0.08, -pHM / 4],
        [pWM / 2 - 0.08, -pHM / 4],
        [-pWM / 2 + 0.08, pHM / 4],
        [pWM / 2 - 0.08, pHM / 4],
      ];
      offsets.forEach(([ox, oz]) => {
        const foot = new THREE.Mesh(footGeom, bracketMat);
        foot.position.set(ox, railStandH / 2, oz);
        foot.castShadow = true;
        mountAssembly.add(foot);
      });
    }

    // Alyuminiy ramka
    const frameGeom = new THREE.BoxGeometry(pWM, pThickM, pHM);
    const frameMesh = new THREE.Mesh(frameGeom, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    panelTiltedGroup.add(frameMesh);

    // Qora orqa asos
    const coreGeom = new THREE.BoxGeometry(pWM * 0.97, pThickM * 0.9, pHM * 0.97);
    const coreMesh = new THREE.Mesh(coreGeom, backsheetMat);
    panelTiltedGroup.add(coreMesh);

    // Fotovoltaik shisha yuzasi (panel turiga qarab material)
    const activeSurfaceMat =
      cat === 'polycrystalline'
        ? polySurfaceMat
        : cat === 'bifacial'
          ? bifacialSurfaceMat
          : cat === 'solar_tile'
            ? tileSurfaceMat
            : panelSurfaceMat;

    const surfaceGeom = new THREE.PlaneGeometry(pWM * 0.965, pHM * 0.965);
    const surfaceMesh = new THREE.Mesh(surfaceGeom, activeSurfaceMat);
    surfaceMesh.rotation.x = -Math.PI / 2;
    surfaceMesh.position.y = pThickM / 2 + 0.002;
    surfaceMesh.castShadow = true;
    surfaceMesh.receiveShadow = true;
    panelTiltedGroup.add(surfaceMesh);

    // Montaj relslari
    const railGeom = new THREE.BoxGeometry(pWM * 1.02, 0.04, 0.04);
    const rail1 = new THREE.Mesh(railGeom, bracketMat);
    rail1.position.set(0, -pThickM / 2 - 0.02, -pHM / 4);
    rail1.castShadow = true;
    panelTiltedGroup.add(rail1);

    const rail2 = new THREE.Mesh(railGeom, bracketMat);
    rail2.position.set(0, -pThickM / 2 - 0.02, pHM / 4);
    rail2.castShadow = true;
    panelTiltedGroup.add(rail2);

    mountAssembly.add(panelTiltedGroup);
    roofGroupTilted.add(mountAssembly);
  });

  // 4. 3D UY DEVORIGA INVERTOR VA BATAREYA (ESS) O'RNATISH (On-Grid / Off-Grid / Gibrid ga qarab)
  const hasBatteryIn3D =
    systemType === 'off_grid' || systemType === 'hybrid' || !!essConfig?.batteryId;
  const showEquipment3D = isActive && (hasBatteryIn3D || systemType === 'on_grid' || !!essConfig?.inverterId);

  if (showEquipment3D) {
    const essGroup = new THREE.Group();
    const bodyWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.35,
      metalness: 0.25,
    });
    const trimDarkMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.45,
      metalness: 0.6,
    });
    const ledGreenMat = new THREE.MeshBasicMaterial({ color: '#10b981' });

    // Invertor bloki (har doim On-Grid, Off-Grid va Gibrid da ko'rinadi)
    const invBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.22), bodyWhiteMat);
    invBox.position.set(0, 1.82, 0);
    invBox.castShadow = true;
    essGroup.add(invBox);

    const invTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.24), trimDarkMat);
    invTop.position.set(0, 2.13, 0);
    essGroup.add(invTop);

    const invLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.02), ledGreenMat);
    invLed.position.set(0, 1.92, 0.115);
    essGroup.add(invLed);

    // Batareya (ESS) bloki — faqat Off-Grid yoki Gibrid (yoki katalogdan batareya tanlanganda)
    if (hasBatteryIn3D) {
      const batBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.85, 0.24), bodyWhiteMat);
      batBox.position.set(0, 0.92, 0);
      batBox.castShadow = true;
      essGroup.add(batBox);

      const batBase = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.26), trimDarkMat);
      batBase.position.set(0, 0.45, 0);
      essGroup.add(batBase);

      const batLed = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.02), ledGreenMat);
      batLed.position.set(0, 1.15, 0.125);
      essGroup.add(batLed);

      // Invertor va Batareya orasidagi kabellar
      const cableGeom = new THREE.CylinderGeometry(0.018, 0.018, 0.26, 8);
      const cable1 = new THREE.Mesh(cableGeom, trimDarkMat);
      cable1.position.set(-0.1, 1.42, 0);
      essGroup.add(cable1);
      const cable2 = new THREE.Mesh(cableGeom, trimDarkMat);
      cable2.position.set(0.1, 1.42, 0);
      essGroup.add(cable2);
    }

    const offsetRatio = Math.max(-0.65, Math.min(0.65, essConfig?.offsetRatio ?? -0.35));
    const wall = essConfig?.wall || 'front';
    if (wall === 'front') {
      essGroup.position.set(offsetRatio * (wallW / 2 - 0.55), 0, projD / 2 + 0.14);
      essGroup.rotation.y = 0;
    } else if (wall === 'back') {
      essGroup.position.set(offsetRatio * (wallW / 2 - 0.55), 0, -projD / 2 - 0.14);
      essGroup.rotation.y = Math.PI;
    } else if (wall === 'left') {
      essGroup.position.set(-wallW / 2 - 0.14, 0, offsetRatio * (projD / 2 - 0.55));
      essGroup.rotation.y = -Math.PI / 2;
    } else {
      essGroup.position.set(wallW / 2 + 0.14, 0, offsetRatio * (projD / 2 - 0.55));
      essGroup.rotation.y = Math.PI / 2;
    }

    roofGroup.add(essGroup);
  }

  roofGroup.rotation.y = THREE.MathUtils.degToRad(-targetRoof.azimuth + 180);
  roofGroup.add(roofGroupTilted);

  return roofGroup;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  roof,
  roofs = [],
  panels,
  simulation,
  onSimulationChange,
  systemType = 'on_grid',
  essConfig,
  onRoofPositionChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const sunMeshRef = useRef<THREE.Mesh | null>(null);
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const panelTextureRef = useRef<THREE.CanvasTexture | null>(null);

  // 1. Sahna va WebGL initsializatsiyasi
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#DCE8F2');
    scene.fog = new THREE.FogExp2('#DCE8F2', 0.008);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 16, 24);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    rendererRef.current = renderer;

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 2;
    controls.maxDistance = 85;
    controls.target.set(0, 2, 0);
    controlsRef.current = controls;

    // Yorug'lik
    const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#CBD5E1', 0.65);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const sunLight = new THREE.DirectionalLight('#FFF9EB', 2.2);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 120;
    const d = 35;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    // Quyosh shari
    const sunGeom = new THREE.SphereGeometry(1.2, 32, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: '#F59E0B' });
    const sunMesh = new THREE.Mesh(sunGeom, sunMat);
    scene.add(sunMesh);
    sunMeshRef.current = sunMesh;

    // Yer sathi (yumshoq yashil maysazor #dce8d5 va yengil o'lchov chiziqlari)
    const groundGeom = new THREE.PlaneGeometry(180, 180);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#dce8d5',
      roughness: 0.94,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeom, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const gridHelper = new THREE.GridHelper(100, 100, '#64748B', '#94A3B8');
    gridHelper.position.y = 0.015;
    if (Array.isArray(gridHelper.material)) {
      gridHelper.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.18;
      });
    } else {
      gridHelper.material.transparent = true;
      gridHelper.material.opacity = 0.18;
    }
    scene.add(gridHelper);

    // Asosiy tomlar guruhi
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);
    rootGroupRef.current = rootGroup;

    panelTextureRef.current = createPhotovoltaicTexture();

    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
      if (panelTextureRef.current) {
        panelTextureRef.current.dispose();
      }
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2. Quyosh pozitsiyasini va ob-havo yorug'ligini yangilash
  useEffect(() => {
    if (!sunLightRef.current || !sunMeshRef.current) return;

    const sun = calculateSunPosition(simulation.time, simulation.season);
    const effectiveIntensity = calculateEffectiveLightIntensity(sun.intensity, simulation.weather);
    const cloudCover = simulation.weather?.cloudCover ?? 0;
    const sunDistance = 42;

    const altitudeRad = THREE.MathUtils.degToRad(sun.altitudeDeg);
    const azimuthRad = THREE.MathUtils.degToRad(sun.azimuthDeg);

    const y = Math.sin(altitudeRad) * sunDistance;
    const horizontalDist = Math.cos(altitudeRad) * sunDistance;
    const x = Math.sin(azimuthRad) * horizontalDist;
    const z = Math.cos(azimuthRad) * horizontalDist;

    sunLightRef.current.position.set(x, y, z);
    // Bulutli havoda quyosh nuri va soyalar yumshaydi
    sunLightRef.current.intensity = sun.altitudeDeg > 0 ? 2.2 * effectiveIntensity : 0.05;

    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = sun.altitudeDeg > 0 ? 0.65 + (cloudCover / 100) * 0.35 : 0.25;
    }

    sunMeshRef.current.position.set(x, y, z);
    sunMeshRef.current.visible = sun.altitudeDeg > 0;
    if (sunMeshRef.current.material instanceof THREE.MeshBasicMaterial) {
      sunMeshRef.current.material.opacity = Math.max(0.25, 1 - (cloudCover / 100) * 0.65);
      sunMeshRef.current.material.transparent = true;
    }
  }, [simulation.time, simulation.season, simulation.weather]);

  // 3. Tomlar va Panellarni 3D da qayta qurish (Multi-Roof va Kronshteyn tirgaklar)
  useEffect(() => {
    if (!rootGroupRef.current) return;
    const root = rootGroupRef.current;

    while (root.children.length > 0) {
      const obj = root.children[0];
      root.remove(obj);
    }

    const allRoofs = roofs.length > 0 ? roofs : [roof];
    const totalCount = allRoofs.length;

    // Tomlarni bir-biriga xalaqit bermasdan yonma-yon joylashtirish
    let currentX = 0;
    const spacingBetweenRoofs = 3.5; // 3.5 metr masofa

    // Markazlashtirish hisobi
    const totalSpan = allRoofs.reduce((sum, r) => sum + r.width / 100, 0) + (totalCount - 1) * spacingBetweenRoofs;
    let startX = -totalSpan / 2;

    allRoofs.forEach((r, idx) => {
      const rWM = r.width / 100;
      const roofCenterX = startX + rWM / 2;
      startX += rWM + spacingBetweenRoofs;

      // Shu tomga tegishli panellar
      const roofPanels = panels.filter((p) => {
        if (p.roofId) return p.roofId === r.id;
        return idx === 0;
      });

      const isActive = r.id === roof.id;
      const roof3D = buildRoofAndBrackets3D(
        r,
        roofPanels,
        panelTextureRef.current,
        isActive,
        essConfig,
        systemType
      );
      const hasCustomPos = r.positionX !== undefined || r.positionZ !== undefined;
      roof3D.position.x = hasCustomPos ? (r.positionX ?? 0) : totalCount > 1 ? roofCenterX : 0;
      roof3D.position.z = r.positionZ ?? 0;
      root.add(roof3D);
    });
  }, [roof, roofs, panels, essConfig, systemType]);

  return (
    <div className="relative w-full h-full bg-cream-100 overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Quyosh va Mavsumiy simulyatsiya boshqaruvi */}
      <SunShadowControls
        simulation={simulation}
        onSimulationChange={onSimulationChange}
        roofPitch={roof.pitch}
      />

      {/* 3D Ma'lumot va Kronshteyn nishoni */}
      <div className="absolute top-4 left-4 z-20 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 bg-white/95 dark:bg-navy-900/95 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-cream-200 dark:border-navy-700 shadow-md text-xs font-semibold text-navy-900 dark:text-cream-100 pointer-events-none">
          <span className="font-bold text-amber-600 dark:text-amber-400">🏠 3D Vizualizatsiya</span>
          <span className="text-gray-300 dark:text-navy-700">|</span>
          <span>Tom qiyaligi: {roof.pitch}°</span>
          <span className="text-gray-300 dark:text-navy-700">|</span>
          <span className="text-amber-600 dark:text-amber-400 font-bold">
            {roof.pitch > 5
              ? `Parallel (${roof.mountingGapMode === 'flush' ? '2 sm' : '10 sm havo'})`
              : `Kronshteyn: ${Math.max(15, Math.min(35, roof.tiltAngle || 30))}°`}
          </span>
          {roofs.length > 1 && (
            <>
              <span className="text-gray-300 dark:text-navy-700">|</span>
              <span className="text-purple-600 font-bold">{roofs.length} ta tom</span>
            </>
          )}
          <span className="text-gray-300 dark:text-navy-700">|</span>
          <span className="text-emerald-700 dark:text-emerald-400 font-bold">
            {systemType === 'off_grid'
              ? 'Off-Grid'
              : systemType === 'hybrid'
                ? 'Gibrid'
                : 'On-Grid'}
          </span>
        </div>

        {/* 2+ tom bo'lganda faol tomni 3D sahnada surish (X / Z) */}
        {roofs.length > 1 && onRoofPositionChange && (
          <div className="flex items-center gap-1.5 bg-white/95 dark:bg-navy-900/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-cream-200 dark:border-navy-700 shadow-md text-[11px] font-semibold text-navy-900 dark:text-cream-100 w-fit">
            <span className="text-purple-700 dark:text-purple-300 font-bold truncate max-w-[90px]">
              {roof.name}:
            </span>
            <button
              type="button"
              onClick={() => onRoofPositionChange(roof.id, (roof.positionX || 0) - 1, roof.positionZ || 0)}
              className="px-1.5 py-0.5 bg-cream-100 dark:bg-navy-800 hover:bg-amber-100 rounded border border-cream-300 dark:border-navy-600"
              title="Chapga 1m surish"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => onRoofPositionChange(roof.id, (roof.positionX || 0) + 1, roof.positionZ || 0)}
              className="px-1.5 py-0.5 bg-cream-100 dark:bg-navy-800 hover:bg-amber-100 rounded border border-cream-300 dark:border-navy-600"
              title="O'ngga 1m surish"
            >
              →
            </button>
            <button
              type="button"
              onClick={() => onRoofPositionChange(roof.id, roof.positionX || 0, (roof.positionZ || 0) - 1)}
              className="px-1.5 py-0.5 bg-cream-100 dark:bg-navy-800 hover:bg-amber-100 rounded border border-cream-300 dark:border-navy-600"
              title="Orqaga 1m surish"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => onRoofPositionChange(roof.id, roof.positionX || 0, (roof.positionZ || 0) + 1)}
              className="px-1.5 py-0.5 bg-cream-100 dark:bg-navy-800 hover:bg-amber-100 rounded border border-cream-300 dark:border-navy-600"
              title="Oldinga 1m surish"
            >
              ↓
            </button>
            <span className="font-mono text-[10px] text-gray-500 ml-1">
              ({roof.positionX || 0}m, {roof.positionZ || 0}m)
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
