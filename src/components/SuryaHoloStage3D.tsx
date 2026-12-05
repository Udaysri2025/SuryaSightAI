import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Crosshair, RotateCcw, SunMedium } from 'lucide-react';
import type { ImageMetadata, PanelRecord } from '../shared/types';

interface SuryaHoloStage3DProps {
  metadata: ImageMetadata;
  heightClass?: string;
}

const DEFECT_HEX: Record<string, number> = {
  none: 0x1e3a6e,
  dust: 0xd9b24c,
  cracked: 0x0ea5e9,
  broken: 0xf43f5e,
  discoloration: 0xf97316,
};

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildPanelTexture(isSoftwareGl: boolean, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);

  // Photovoltaic cell grid busbars
  ctx.strokeStyle = 'rgba(20, 32, 62, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 32; x < c.width; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, c.height);
    ctx.stroke();
  }
  for (let y = 32; y < c.height; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(c.width, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = isSoftwareGl ? 1 : Math.min(8, maxAniso);
  return tex;
}

export const SuryaHoloStage3D: React.FC<SuryaHoloStage3DProps> = ({ metadata, heightClass = 'h-[360px]' }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [explode, setExplode] = useState<number>(0);
  const [sunAngle, setSunAngle] = useState<number>(38);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(true);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [hoveredPanel, setHoveredPanel] = useState<PanelRecord | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const explodeTargetRef = useRef<number>(0);
  const sunAngleTargetRef = useRef<number>(38);
  const autoOrbitRef = useRef<boolean>(true);
  const resetCamTriggerRef = useRef<number>(0);

  useEffect(() => {
    explodeTargetRef.current = explode;
  }, [explode]);

  useEffect(() => {
    sunAngleTargetRef.current = sunAngle;
  }, [sunAngle]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 640;
    const height = container.clientHeight || 360;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#FFF7EE');
    scene.fog = new THREE.FogExp2('#FFF7EE', 0.024);

    // Studio Reflection Environment (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(0, 10.5, 14.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 7;
    controls.maxDistance = 26;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.target.set(0, 0.6, 0);

    // Warm Key + Cool Hemisphere Fill + Rim Backlight
    const hemi = new THREE.HemisphereLight('#FFF5E8', '#E9C4B0', 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFE4B8', 2.4);
    keyLight.position.set(8, 12, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FB7185', 0.95);
    rimLight.position.set(-9, 6, -9);
    scene.add(rimLight);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    // 1. Grounded Architectural Pedestal + Coordinate Grid
    const pedestalGeo = new THREE.CylinderGeometry(11.5, 12.1, 0.32, 64);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#F5E6D6',
      roughness: 0.78,
      metalness: 0.06,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.16;
    pedestal.receiveShadow = true;
    scene.add(pedestal);
    geometries.push(pedestalGeo);
    materials.push(pedestalMat);

    const gridHelper = new THREE.GridHelper(18, 18, '#EA580C', '#E4C9B3');
    gridHelper.position.y = 0.02;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.4;
    scene.add(gridHelper);

    // 2. Celestial Surya Chakra Halo Rings (Avengers / Surya Mandala aesthetic)
    const chakraGroup = new THREE.Group();
    chakraGroup.position.set(0, 0.14, 0);
    scene.add(chakraGroup);

    const outerGoldGeo = new THREE.TorusGeometry(9.6, 0.075, 16, 96);
    const outerGoldMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#EA580C',
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.18,
    });
    const outerGoldRing = new THREE.Mesh(outerGoldGeo, outerGoldMat);
    outerGoldRing.rotation.x = Math.PI / 2;
    chakraGroup.add(outerGoldRing);
    geometries.push(outerGoldGeo);
    materials.push(outerGoldMat);

    // 12 Surya Rays around the outer pedestal ring
    const rayGeo = new THREE.ConeGeometry(0.18, 0.72, 4);
    const rayMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#F97316',
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.22,
    });
    const rayInst = new THREE.InstancedMesh(rayGeo, rayMat, 12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      _vec3.set(Math.cos(a) * 10.2, 0.06, Math.sin(a) * 10.2);
      _euler.set(0, -a, -Math.PI / 2);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      rayInst.setMatrixAt(i, _mat4);
    }
    rayInst.instanceMatrix.needsUpdate = true;
    rayInst.computeBoundingSphere();
    chakraGroup.add(rayInst);
    geometries.push(rayGeo);
    materials.push(rayMat);

    // Elevated Orbiting Rose-Gold Tactical Gimbal Ring
    const orbitalRoseGeo = new THREE.TorusGeometry(8.5, 0.04, 12, 84);
    const orbitalRoseMat = new THREE.MeshStandardMaterial({
      color: '#FB7185',
      emissive: '#F43F5E',
      emissiveIntensity: 0.42,
      metalness: 0.88,
      roughness: 0.2,
    });
    const orbitalRoseRing = new THREE.Mesh(orbitalRoseGeo, orbitalRoseMat);
    orbitalRoseRing.rotation.x = Math.PI / 2.22;
    orbitalRoseRing.position.y = 1.6;
    scene.add(orbitalRoseRing);
    geometries.push(orbitalRoseGeo);
    materials.push(orbitalRoseMat);

    // 3. Multi-Part Solar Array: Rails Layer + Panels Layer + Holographic Defect Overlay Layer
    const maxSpanX = 11.8;
    const maxSpanZ = 8.4;
    const cols = Math.max(1, metadata.cols);
    const rows = Math.max(1, metadata.rows);
    const cellW = Math.min(1.15, (maxSpanX / cols) * 0.82);
    const cellD = Math.min(0.85, (maxSpanZ / rows) * 0.82);
    const stepX = maxSpanX / cols;
    const stepZ = maxSpanZ / rows;

    // Layer A: Galvanized Steel Mounting Rails (one per row)
    const railsGroup = new THREE.Group();
    scene.add(railsGroup);
    const railGeo = new THREE.BoxGeometry(maxSpanX + 0.4, 0.09, 0.14);
    const railMat = new THREE.MeshStandardMaterial({
      color: '#94A3B8',
      metalness: 0.86,
      roughness: 0.28,
    });
    const railInst = new THREE.InstancedMesh(railGeo, railMat, rows);
    for (let r = 0; r < rows; r++) {
      const z = (r - (rows - 1) / 2) * stepZ;
      _vec3.set(0, 0.36, z);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      railInst.setMatrixAt(r, _mat4);
    }
    railInst.instanceMatrix.needsUpdate = true;
    railInst.computeBoundingSphere();
    railsGroup.add(railInst);
    geometries.push(railGeo);
    materials.push(railMat);

    // Layer B: Photovoltaic Panels (InstancedMesh)
    const panelsGroup = new THREE.Group();
    scene.add(panelsGroup);
    const panelTex = buildPanelTexture(isSoftwareGl, renderer.capabilities.getMaxAnisotropy());
    textures.push(panelTex);

    const panelGeo = new THREE.BoxGeometry(cellW, 0.07, cellD);
    const panelMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: panelTex,
      roughness: 0.18,
      metalness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });

    const panelCount = metadata.panels.length;
    const panelInst = new THREE.InstancedMesh(panelGeo, panelMat, panelCount);
    panelInst.castShadow = !isSoftwareGl;
    panelInst.receiveShadow = true;

    const tiltRad = metadata.config.orientation === 'tilted' ? 0.34 : 0.22;
    metadata.panels.forEach((p, idx) => {
      const x = (p.col - 1 - (cols - 1) / 2) * stepX;
      const z = (p.row - 1 - (rows - 1) / 2) * stepZ;
      _vec3.set(x, 0.62, z);
      _euler.set(tiltRad, 0, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      panelInst.setMatrixAt(idx, _mat4);
      _color.setHex(DEFECT_HEX[p.defectType] || DEFECT_HEX.none);
      panelInst.setColorAt(idx, _color);
    });
    panelInst.instanceMatrix.needsUpdate = true;
    if (panelInst.instanceColor) panelInst.instanceColor.needsUpdate = true;
    panelInst.computeBoundingSphere();
    panelsGroup.add(panelInst);
    geometries.push(panelGeo);
    materials.push(panelMat);

    // Layer C: Holographic Defect Telemetry Beacons (only above defective panels)
    const holoLayerGroup = new THREE.Group();
    scene.add(holoLayerGroup);
    const defectivePanels = metadata.panels.filter((p) => p.defectType !== 'none');
    if (defectivePanels.length > 0) {
      const markerGeo = new THREE.BoxGeometry(cellW * 1.04, 0.03, cellD * 1.04);
      const markerMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      });
      const markerInst = new THREE.InstancedMesh(markerGeo, markerMat, defectivePanels.length);
      defectivePanels.forEach((p, idx) => {
        const x = (p.col - 1 - (cols - 1) / 2) * stepX;
        const z = (p.row - 1 - (rows - 1) / 2) * stepZ;
        _vec3.set(x, 0.88, z);
        _euler.set(tiltRad, 0, 0);
        _quat.setFromEuler(_euler);
        _scale.set(1, 1, 1);
        _mat4.compose(_vec3, _quat, _scale);
        markerInst.setMatrixAt(idx, _mat4);
        _color.setHex(DEFECT_HEX[p.defectType] || 0xf43f5e);
        markerInst.setColorAt(idx, _color);
      });
      markerInst.instanceMatrix.needsUpdate = true;
      if (markerInst.instanceColor) markerInst.instanceColor.needsUpdate = true;
      markerInst.computeBoundingSphere();
      holoLayerGroup.add(markerInst);
      geometries.push(markerGeo);
      materials.push(markerMat);
    }

    // Pre-warm shaders when hardware WebGL is active
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Throttled Raycasting on pointer move for live 3D panel telemetry
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastAt = 0;

    const handlePointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastAt < 45) return;
      lastRaycastAt = now;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(panelInst, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const matched = metadata.panels[hits[0].instanceId] || null;
        setHoveredPanel(matched);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredPanel(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    // Resize Observer
    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth || 640;
      const nh = container.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    // Animation loop with exponential damping + Software WebGL safe pacing
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let currentExplode = 0;
    let currentSunAngle = 38;
    let lastResetSeen = resetCamTriggerRef.current;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (resetCamTriggerRef.current !== lastResetSeen) {
        lastResetSeen = resetCamTriggerRef.current;
        camera.position.set(0, 10.5, 14.2);
        controls.target.set(0, 0.6, 0);
      }

      currentExplode = THREE.MathUtils.damp(currentExplode, explodeTargetRef.current, 7, delta);
      currentSunAngle = THREE.MathUtils.damp(currentSunAngle, sunAngleTargetRef.current, 6, delta);

      panelsGroup.position.y = currentExplode * 1.15;
      holoLayerGroup.position.y = currentExplode * 2.55;

      const rad = THREE.MathUtils.degToRad(currentSunAngle);
      keyLight.position.set(Math.cos(rad) * 12, 9 + Math.sin(rad) * 5, Math.sin(rad) * 11);

      chakraGroup.rotation.y += delta * 0.16;
      orbitalRoseRing.rotation.z -= delta * 0.24;

      controls.autoRotate = autoOrbitRef.current;
      controls.autoRotateSpeed = 0.85;
      controls.update();

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [metadata]);

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden rounded-xl border border-[#18110E]/10 bg-[#FFF7EE]`}>
      {/* Dedicated Empty WebGL Mount Node */}
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#FFF7EE] text-xs text-[#6E5C52]">
          Restoring 3D optical stage…
        </div>
      )}

      {/* Top-Left Minimal Spec / Raycast Readout (solid rgba, zero backdrop-blur) */}
      <div
        className="absolute top-3 left-3 z-10 pointer-events-none rounded-lg border border-[#18110E]/10 px-2.5 py-1.5 text-[11px] font-mono tabular-nums"
        style={{ backgroundColor: 'rgba(255, 252, 249, 0.92)' }}
      >
        {hoveredPanel ? (
          <div className="flex items-center gap-2 text-[#18110E]">
            <Crosshair className="w-3.5 h-3.5 text-[#EA580C]" />
            <span className="font-bold">{hoveredPanel.panelId}</span>
            <span>·</span>
            <span>{hoveredPanel.sectionId}</span>
            <span>·</span>
            <span className={hoveredPanel.defectType === 'none' ? 'text-[#15803D]' : 'text-[#BE123C] font-semibold'}>
              {hoveredPanel.defectType === 'none' ? 'Clean' : hoveredPanel.defectType}
            </span>
          </div>
        ) : (
          <div className="text-[#5C4D44]">
            3D Holo-Twin · {metadata.rows}×{metadata.cols} Array · Drag to Orbit
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-t-lg border border-b-0 border-[#18110E]/12 text-[10px] font-semibold text-[#5C4D44] hover:text-[#18110E]"
          style={{ backgroundColor: 'rgba(255, 252, 249, 0.94)' }}
        >
          {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          {dockOpen ? 'Hide Controls' : 'Show 3D Controls'}
        </button>

        {dockOpen && (
          <div
            className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-[#18110E]/12 px-3.5 py-2 text-[11px] shadow-md"
            style={{ backgroundColor: 'rgba(255, 252, 249, 0.95)' }}
          >
            <label className="flex items-center gap-2 text-[#3B2E26] font-medium whitespace-nowrap">
              <span>Explode Layers</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(explode * 100)}
                onChange={(e) => setExplode(Number(e.target.value) / 100)}
                className="w-20 accent-[#EA580C]"
              />
            </label>

            <label className="flex items-center gap-2 text-[#3B2E26] font-medium whitespace-nowrap">
              <SunMedium className="w-3.5 h-3.5 text-[#EAB308]" />
              <span>Sun {sunAngle}°</span>
              <input
                type="range"
                min={0}
                max={360}
                value={sunAngle}
                onChange={(e) => setSunAngle(Number(e.target.value))}
                className="w-20 accent-[#EAB308]"
              />
            </label>

            <button
              type="button"
              onClick={() => setAutoOrbit((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors whitespace-nowrap ${
                autoOrbit
                  ? 'bg-[#FFF3E6] border-[#FDBA74] text-[#C2410C]'
                  : 'bg-white border-[#18110E]/12 text-[#5C4D44]'
              }`}
            >
              Orbit: {autoOrbit ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => {
                resetCamTriggerRef.current += 1;
                setExplode(0);
              }}
              aria-label="Reset 3D camera"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#18110E]/12 bg-white hover:bg-[#FFF0F4] text-[#5C4D44] hover:text-[#BE123C] whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
