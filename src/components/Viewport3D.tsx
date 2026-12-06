'use client';

import React, { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Roof, PlacedPanel, SimulationState } from '@/types/solar';
import { calculateSunPosition } from '@/utils/solarCalc';
import { calculateEffectiveLightIntensity } from '@/utils/weatherService';
import { SunShadowControls } from './SunShadowControls';

interface Viewport3DProps {
  roof: Roof;
  roofs?: Roof[];
  panels: PlacedPanel[];
  simulation: SimulationState;
  onSimulationChange: (sim: SimulationState) => void;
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
  isActive: boolean
): THREE.Group {
  const roofWM = targetRoof.width / 100;
  const roofHM = targetRoof.height / 100;
  const roofThicknessM = 0.16;
  const eaveHeightM = 3.0; // Tomning eng pastki cheti yerdan 3.0 m balandlikda
  const overhangSlopeM = 0.38; // 38 sm tom karnizi (har tomonga chiqib turadi)

  const pitchDeg = Math.max(0, Math.min(60, targetRoof.pitch || 0));
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const isFlatRoof = pitchDeg <= 5;

  const roofGroup = new THREE.Group();

  // 1. UY KORPUSI VA TOM BITTA LOKAL KOORDINATA O'QIDA (+Z = Janub/Past, -Z = Shimol/Baland)
  const wallW = Math.max(1.4, roofWM - overhangSlopeM * 2);
  const wallD = Math.max(1.4, (roofHM - overhangSlopeM * 2) * Math.cos(pitchRad));
  const frontWallTopY = Math.max(
    2.2,
    eaveHeightM + overhangSlopeM * Math.sin(pitchRad) - roofThicknessM / (2 * Math.cos(pitchRad))
  );
  const plinthH = 0.36;

  // Materiallar
  const stuccoMat = new THREE.MeshStandardMaterial({
    color: isActive ? '#FAF6EE' : '#EAE4DA',
    roughness: 0.88,
    metalness: 0.02,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.85,
    metalness: 0.1,
  });
  const wallEdgeMat = new THREE.LineBasicMaterial({
    color: '#CBD5E1',
    transparent: true,
    opacity: 0.45,
  });
  const windowFrameMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.35,
    metalness: 0.75,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1E3A5F',
    roughness: 0.08,
    metalness: 0.82,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.95,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: '#273244',
    roughness: 0.5,
    metalness: 0.35,
  });

  // A) To'q kulrang poydevor (tsokol)
  const plinthGeom = new THREE.BoxGeometry(wallW + 0.12, plinthH, wallD + 0.12);
  const plinthMesh = new THREE.Mesh(plinthGeom, plinthMat);
  plinthMesh.position.set(0, plinthH / 2, 0);
  plinthMesh.receiveShadow = true;
  plinthMesh.castShadow = true;
  roofGroup.add(plinthMesh);

  // B) Asosiy suvoqli devorlar korpusi (y = plinthH dan frontWallTopY gacha)
  const mainWallH = Math.max(1.8, frontWallTopY - plinthH);
  const wallGeom = new THREE.BoxGeometry(wallW, mainWallH, wallD);
  const wallMesh = new THREE.Mesh(wallGeom, stuccoMat);
  wallMesh.position.set(0, plinthH + mainWallH / 2, 0);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  wallMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(wallGeom), wallEdgeMat));
  roofGroup.add(wallMesh);

  // C) Qiya tom ostidagi uchburchak fronton (height = wallD * tan(pitchRad))
  // +Z (old/past) = 0, -Z (orqa/baland) = riseH — tom qiyaligi bilan 100% mos!
  if (pitchDeg > 0.5) {
    const riseH = wallD * Math.tan(pitchRad);
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-wallD / 2, 0);
    gableShape.lineTo(wallD / 2, 0);
    gableShape.lineTo(-wallD / 2, riseH);
    gableShape.closePath();

    const gableGeom = new THREE.ExtrudeGeometry(gableShape, {
      depth: wallW,
      bevelEnabled: false,
    });
    gableGeom.translate(0, 0, -wallW / 2);
    const gableMesh = new THREE.Mesh(gableGeom, stuccoMat);
    gableMesh.rotation.y = -Math.PI / 2;
    gableMesh.position.set(0, frontWallTopY - 0.01, 0);
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    roofGroup.add(gableMesh);
  }

  // D) Zamonaviy Deraza va Eshik yordamchisi
  const createWindow = (w: number, h: number): THREE.Group => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), windowFrameMat);
    frame.castShadow = true;
    g.add(frame);

    const pane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, h - 0.1, 0.095), glassMat);
    g.add(pane);

    // Markaziy vertikal profil
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, h - 0.08, 0.105), windowFrameMat);
    g.add(mullion);
    return g;
  };

  // Old devor (+Z): Kirish eshigi va derazalar
  if (wallW >= 2.2 && mainWallH >= 2.0) {
    const doorW = Math.min(1.05, wallW * 0.22);
    const doorH = Math.min(2.1, mainWallH - 0.25);
    const doorGroup = new THREE.Group();
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.08, doorH + 0.04, 0.09), windowFrameMat);
    doorGroup.add(doorFrame);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.105), doorMat);
    doorGroup.add(doorPanel);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.28, doorH * 0.65, 0.115), glassMat);
    doorGlass.position.set(doorW * 0.18, 0.08, 0);
    doorGroup.add(doorGlass);

    const doorX = wallW >= 4.5 ? -wallW * 0.26 : 0;
    doorGroup.position.set(doorX, plinthH + doorH / 2, wallD / 2);
    roofGroup.add(doorGroup);

    // Old devor derazalari
    const winW = Math.min(1.5, wallW * 0.24);
    const winH = Math.min(1.25, mainWallH * 0.5);
    const winY = plinthH + mainWallH * 0.56;
    if (wallW >= 4.5) {
      const w1 = createWindow(winW, winH);
      w1.position.set(wallW * 0.06, winY, wallD / 2);
      roofGroup.add(w1);

      const w2 = createWindow(winW, winH);
      w2.position.set(wallW * 0.32, winY, wallD / 2);
      roofGroup.add(w2);
    }
  }

  // Yon devorlar (±X) va orqa devor (-Z) derazalari
  if (wallD >= 2.8 && mainWallH >= 1.8) {
    const sideWinW = Math.min(1.4, wallD * 0.28);
    const sideWinH = Math.min(1.15, mainWallH * 0.48);
    const sideWinY = plinthH + mainWallH * 0.56;

    const leftWin = createWindow(sideWinW, sideWinH);
    leftWin.rotation.y = Math.PI / 2;
    leftWin.position.set(-wallW / 2, sideWinY, 0);
    roofGroup.add(leftWin);

    const rightWin = createWindow(sideWinW, sideWinH);
    rightWin.rotation.y = Math.PI / 2;
    rightWin.position.set(wallW / 2, sideWinY, 0);
    roofGroup.add(rightWin);
  }

  if (wallW >= 3.0 && mainWallH >= 1.8) {
    const backWin = createWindow(Math.min(1.6, wallW * 0.28), Math.min(1.15, mainWallH * 0.48));
    backWin.position.set(0, plinthH + mainWallH * 0.56, -wallD / 2);
    roofGroup.add(backWin);
  }

  // 2. TOM PLITASI VA METALL-CHEREPITSA QOPLAMASI (+pitchRad: +Z past/tarnov, -Z baland/tizma)
  const roofGeom = new THREE.BoxGeometry(roofWM, roofThicknessM, roofHM);
  const roofMat = new THREE.MeshStandardMaterial({
    color: isActive ? '#263142' : '#334155',
    roughness: 0.48,
    metalness: 0.35,
  });
  const roofMesh = new THREE.Mesh(roofGeom, roofMat);
  roofMesh.receiveShadow = true;
  roofMesh.castShadow = true;

  // Tom cheti karniz qoplamasi (fascia)
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.55,
    metalness: 0.4,
  });
  const fasciaGeom = new THREE.BoxGeometry(roofWM + 0.04, roofThicknessM * 0.92, roofHM + 0.04);
  const fasciaMesh = new THREE.Mesh(fasciaGeom, fasciaMat);
  fasciaMesh.position.y = -0.01;
  roofMesh.add(fasciaMesh);

  // Profnastil / cherepitsa chiziqlari (realistik tekstura effekti)
  const ribCount = Math.max(4, Math.floor(roofWM / 0.55));
  const ribGeom = new THREE.BoxGeometry(0.03, 0.025, roofHM * 0.99);
  const ribMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.4,
    metalness: 0.5,
  });
  for (let i = 1; i < ribCount; i++) {
    const rx = -roofWM / 2 + (roofWM * i) / ribCount;
    const rib = new THREE.Mesh(ribGeom, ribMat);
    rib.position.set(rx, roofThicknessM / 2 + 0.008, 0);
    rib.receiveShadow = true;
    roofMesh.add(rib);
  }

  const tiltedGroup = new THREE.Group();
  tiltedGroup.position.y = eaveHeightM + (roofHM / 2) * Math.sin(pitchRad);
  tiltedGroup.rotation.x = pitchRad; // +pitchRad: +Z past (eave), -Z baland (ridge)
  tiltedGroup.add(roofMesh);

  // Faol tom hoshiyasi (ingichka sariq chiziq)
  if (isActive) {
    const edgeGeom = new THREE.EdgesGeometry(roofGeom);
    const edgeMat = new THREE.LineBasicMaterial({ color: '#F59E0B', linewidth: 2 });
    const edgeMesh = new THREE.LineSegments(edgeGeom, edgeMat);
    roofMesh.add(edgeMesh);
  }

  // Materiallar (Panellar)
  const panelSurfaceMat = new THREE.MeshPhysicalMaterial({
    map: texture || undefined,
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.65,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
    reflectivity: 0.88,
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

  // 3. DOUBLE-TILT FIX:
  // - Qiya tomda (pitch > 5°): panellar tomga PARALLEL (kronshteyn 0°, past profilli reyka)
  // - Tekis tomda (pitch <= 5°): uchburchak kronshteyn (15°-35°, jami <= 40°)
  const rawBracketTilt = targetRoof.tiltAngle || 30;
  const effectiveBracketTiltDeg = isFlatRoof
    ? Math.max(15, Math.min(35, Math.min(rawBracketTilt, 40 - pitchDeg)))
    : 0;
  const tiltRad = THREE.MathUtils.degToRad(effectiveBracketTiltDeg);

  panels.forEach((p) => {
    if (p.width > targetRoof.width || p.height > targetRoof.height) return;

    // Qat'iy tom chegarasi ichida ushlash
    const clampedX = Math.max(0, Math.min(p.x, targetRoof.width - p.width));
    const clampedY = Math.max(0, Math.min(p.y, targetRoof.height - p.height));

    const pWM = p.width / 100;
    const pHM = p.height / 100;
    const pThickM = 0.035;

    const posX = clampedX / 100 + pWM / 2 - roofWM / 2;
    const posZ = clampedY / 100 + pHM / 2 - roofHM / 2;
    const baseElevation = roofThicknessM / 2 + 0.02;

    const mountAssembly = new THREE.Group();
    mountAssembly.position.set(posX, baseElevation, posZ);

    const panelTiltedGroup = new THREE.Group();

    if (isFlatRoof) {
      // TEKIS TOM: Uchburchak kronshteyn tirgaklar (15°-35°, +Z tomonga qiya)
      const frontLegH = 0.06;
      const rearLegH = frontLegH + pHM * Math.sin(tiltRad);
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
      diagLeft.rotation.x = Math.PI / 2 - tiltRad;
      diagLeft.position.set(-pWM / 2 + 0.06, (frontLegH + rearLegH) / 2, 0);
      diagLeft.castShadow = true;
      mountAssembly.add(diagLeft);

      const diagRight = new THREE.Mesh(diagGeom, bracketMat);
      diagRight.rotation.x = Math.PI / 2 - tiltRad;
      diagRight.position.set(pWM / 2 - 0.06, (frontLegH + rearLegH) / 2, 0);
      diagRight.castShadow = true;
      mountAssembly.add(diagRight);

      panelTiltedGroup.position.set(0, (frontLegH + rearLegH) / 2, 0);
      panelTiltedGroup.rotation.x = tiltRad; // +tiltRad: +Z tomonga qiya
    } else {
      // QIYA TOM: Past profilli alyuminiy reyka ustida tomga PARALLEL (0° qo'shimcha qiyalik)
      const railStandH = 0.06;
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

    // Fotovoltaik shisha yuzasi
    const surfaceGeom = new THREE.PlaneGeometry(pWM * 0.965, pHM * 0.965);
    const surfaceMesh = new THREE.Mesh(surfaceGeom, panelSurfaceMat);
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
    tiltedGroup.add(mountAssembly);
  });

  roofGroup.rotation.y = THREE.MathUtils.degToRad(-targetRoof.azimuth + 180);
  roofGroup.add(tiltedGroup);

  return roofGroup;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  roof,
  roofs = [],
  panels,
  simulation,
  onSimulationChange,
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

    // Yer sathi (tabiiy yashil maysazor / hovli maydonchasi va ingichka o'lchov setkasi)
    const groundGeom = new THREE.PlaneGeometry(180, 180);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#88A677',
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
      const roof3D = buildRoofAndBrackets3D(r, roofPanels, panelTextureRef.current, isActive);
      roof3D.position.x = totalCount > 1 ? roofCenterX : 0;
      root.add(roof3D);
    });
  }, [roof, roofs, panels]);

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
      <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2 bg-white/95 dark:bg-navy-900/95 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-cream-200 dark:border-navy-700 shadow-md text-xs font-semibold text-navy-900 dark:text-cream-100 pointer-events-none">
        <span className="font-bold text-amber-600 dark:text-amber-400">🏠 3D Vizualizatsiya</span>
        <span className="text-gray-300 dark:text-navy-700">|</span>
        <span>Tom qiyaligi: {roof.pitch}°</span>
        <span className="text-gray-300 dark:text-navy-700">|</span>
        <span className="text-amber-600 dark:text-amber-400 font-bold">
          {roof.pitch > 5
            ? 'Parallel montaj (0°)'
            : `Kronshteyn qiyaligi: ${Math.max(15, Math.min(35, roof.tiltAngle || 30))}°`}
        </span>
        {roofs.length > 1 && (
          <>
            <span className="text-gray-300 dark:text-navy-700">|</span>
            <span className="text-purple-600 font-bold">{roofs.length} ta tom</span>
          </>
        )}
      </div>
    </div>
  );
};
