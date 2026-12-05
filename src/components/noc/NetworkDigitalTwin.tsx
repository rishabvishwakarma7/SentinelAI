import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraProjectionMode,
  LayerVisibilityState,
  NocConnection,
  NocNode,
} from '../../types/noc.ts';
import { createNocMaterialLibrary } from './three/nocMaterials.ts';
import {
  buildNocNodeGroup,
  STATUS_HEX_MAP,
  type BuiltNocNode,
} from './three/nocNodeBuilder.ts';
import {
  buildNocConnections,
  syncConnectionsAppearance,
  type BuiltConnectionVisual,
} from './three/nocConnectionsBuilder.ts';
import { NetworkNode } from './NetworkNode.tsx';

export interface CameraActionSignal {
  type: 'reset' | 'zoom-in' | 'zoom-out' | 'focus-node';
  nodeId?: string;
  nonce: number;
}

interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

interface NetworkDigitalTwinProps {
  nodes: NocNode[];
  connections: NocConnection[];
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  projectionMode: CameraProjectionMode;
  layers: LayerVisibilityState;
  cameraSignal: CameraActionSignal | null;
  onSelectNode: (nodeId: string | null) => void;
  onHoverNode: (nodeId: string | null) => void;
  onTowerScreenAnchorChange?: (anchor: { x: number; y: number }) => void;
}

const DEFAULT_3D_POS = new THREE.Vector3(11.8, 13.8, 17.6);
const DEFAULT_3D_TARGET = new THREE.Vector3(-1.3, 0.2, 0.35);
const DEFAULT_2D_POS = new THREE.Vector3(-1.3, 27.5, 0.02);
const DEFAULT_2D_TARGET = new THREE.Vector3(-1.3, 0, 0.35);

// Pre-allocated math helpers outside render loop
const _projVec = new THREE.Vector3();
const _curvePt = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();

export function NetworkDigitalTwin({
  nodes,
  connections,
  selectedNodeId,
  hoveredNodeId,
  projectionMode,
  layers,
  cameraSignal,
  onSelectNode,
  onHoverNode,
  onTowerScreenAnchorChange,
}: NetworkDigitalTwinProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [projectedMap, setProjectedMap] = useState<Record<string, ProjectedPoint>>({});

  // Latest props ref so Three.js loop reads fresh state without rebuilding the scene
  const stateRef = useRef({
    nodes,
    connections,
    selectedNodeId,
    hoveredNodeId,
    projectionMode,
    layers,
    onSelectNode,
    onHoverNode,
    onTowerScreenAnchorChange,
  });
  stateRef.current = {
    nodes,
    connections,
    selectedNodeId,
    hoveredNodeId,
    projectionMode,
    layers,
    onSelectNode,
    onHoverNode,
    onTowerScreenAnchorChange,
  };

  // Camera transition targets driven by mode/reset/focus signals
  const cameraGoalRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: DEFAULT_3D_POS.clone(),
    target: DEFAULT_3D_TARGET.clone(),
  });

  const engineRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    builtNodes: BuiltNocNode[];
    builtConnections: BuiltConnectionVisual[];
    requestProjectionSync: () => void;
  } | null>(null);

  // Apply projection mode changes smoothly
  useEffect(() => {
    if (!engineRef.current) return;
    if (projectionMode === '2d') {
      cameraGoalRef.current = {
        active: true,
        position: DEFAULT_2D_POS.clone(),
        target: DEFAULT_2D_TARGET.clone(),
      };
      engineRef.current.controls.minPolarAngle = 0;
      engineRef.current.controls.maxPolarAngle = 0.08;
    } else {
      cameraGoalRef.current = {
        active: true,
        position: DEFAULT_3D_POS.clone(),
        target: DEFAULT_3D_TARGET.clone(),
      };
      engineRef.current.controls.minPolarAngle = 0.25;
      engineRef.current.controls.maxPolarAngle = Math.PI / 2.25;
    }
  }, [projectionMode]);

  // Apply camera toolbar signals (reset, zoom, focus)
  useEffect(() => {
    if (!cameraSignal || !engineRef.current) return;
    const { camera, controls } = engineRef.current;

    if (cameraSignal.type === 'reset') {
      const basePos = stateRef.current.projectionMode === '2d' ? DEFAULT_2D_POS : DEFAULT_3D_POS;
      const baseTarget = stateRef.current.projectionMode === '2d' ? DEFAULT_2D_TARGET : DEFAULT_3D_TARGET;
      cameraGoalRef.current = {
        active: true,
        position: basePos.clone(),
        target: baseTarget.clone(),
      };
    } else if (cameraSignal.type === 'zoom-in' || cameraSignal.type === 'zoom-out') {
      const dir = camera.position.clone().sub(controls.target);
      const dist = dir.length();
      const factor = cameraSignal.type === 'zoom-in' ? 0.78 : 1.25;
      const nextDist = THREE.MathUtils.clamp(dist * factor, 9, 36);
      dir.normalize().multiplyScalar(nextDist);
      cameraGoalRef.current = {
        active: true,
        position: controls.target.clone().add(dir),
        target: controls.target.clone(),
      };
    } else if (cameraSignal.type === 'focus-node' && cameraSignal.nodeId) {
      const targetNode = stateRef.current.nodes.find((n) => n.id === cameraSignal.nodeId);
      if (targetNode) {
        const focusTarget = new THREE.Vector3(targetNode.position[0] - 0.8, 0.35, targetNode.position[2]);
        const offset =
          stateRef.current.projectionMode === '2d'
            ? new THREE.Vector3(0, 21, 0.02)
            : new THREE.Vector3(8.5, 9.8, 12.2);
        cameraGoalRef.current = {
          active: true,
          position: focusTarget.clone().add(offset),
          target: focusTarget,
        };
      }
    }
  }, [cameraSignal]);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnsupported(true);
      return;
    }

    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(unmasked);
    } catch {
      isSoftwareGl = false;
    }

    if (isSoftwareGl) {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(0x252525, 1);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(300, container.clientHeight);
    renderer.setSize(width, height);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x252525);
    scene.fog = new THREE.FogExp2(0x252525, 0.017);

    // Subtle procedural studio IBL environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 160);
    camera.position.copy(DEFAULT_3D_POS);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.minDistance = 8;
    controls.maxDistance = 38;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.target.copy(DEFAULT_3D_TARGET);
    controls.update();

    // Never fight user drag/zoom
    const onControlStart = () => {
      cameraGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Three-point warm-neutral studio lighting matching reference image
    const hemiLight = new THREE.HemisphereLight(0xd9dee5, 0x3b3733, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(14, 24, 13);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 55;
    keyLight.shadow.camera.left = -15;
    keyLight.shadow.camera.right = 15;
    keyLight.shadow.camera.top = 15;
    keyLight.shadow.camera.bottom = -15;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf4b65d, 0.45);
    rimLight.position.set(-14, 9, -15);
    scene.add(rimLight);

    // Materials & Textures
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const mats = createNocMaterialLibrary(maxAnisotropy);

    // Warm architectural studio floor fading smoothly into #252525 edges
    const floorGeo = new THREE.PlaneGeometry(54, 54);
    const floorMat = new THREE.MeshStandardMaterial({
      map: mats.studioFloorTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Build all 11 3D infrastructure nodes
    const builtNodes: BuiltNocNode[] = [];
    const hitMeshes: THREE.Object3D[] = [];
    for (const node of stateRef.current.nodes) {
      const built = buildNocNodeGroup(node, mats);
      builtNodes.push(built);
      hitMeshes.push(built.hitMesh);
      scene.add(built.group);
    }

    // Build all glowing conduits & animated pulse spheres
    const { container: connContainer, items: builtConnections } = buildNocConnections(
      stateRef.current.connections,
      stateRef.current.nodes
    );
    scene.add(connContainer);

    const projectAllNodes = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;

      const nextMap: Record<string, ProjectedPoint> = {};
      for (const built of builtNodes) {
        const node = stateRef.current.nodes.find((n) => n.id === built.nodeId);
        if (!node) continue;

        const labelY = node.kind === 'cell-tower' ? 3.5 : -0.15;
        const labelZOffset = node.kind === 'cell-tower' ? 0 : 1.18;
        _projVec.set(
          built.group.position.x,
          Math.max(0.1, labelY),
          built.group.position.z + labelZOffset
        );
        _projVec.project(camera);

        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = (-(_projVec.y - 1) / 2) * h;
        const inFront = _projVec.z < 1 && sx > 40 && sx < w - 40 && sy > 52 && sy < h - 30;
        nextMap[node.id] = { x: sx, y: sy, visible: inFront };

        if (node.kind === 'cell-tower' && stateRef.current.onTowerScreenAnchorChange) {
          _projVec.set(built.group.position.x - 1.9, 3.6, built.group.position.z - 0.6);
          _projVec.project(camera);
          const ax = ((_projVec.x + 1) / 2) * w;
          const ay = (-(_projVec.y - 1) / 2) * h;
          stateRef.current.onTowerScreenAnchorChange({ x: ax, y: ay });
        }
      }
      setProjectedMap(nextMap);
    };

    engineRef.current = {
      camera,
      controls,
      builtNodes,
      builtConnections,
      requestProjectionSync: projectAllNodes,
    };

    // ResizeObserver for crisp layout sync
    const resizeObserver = new ResizeObserver(() => {
      const cw = Math.max(300, container.clientWidth);
      const ch = Math.max(300, container.clientHeight);
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
      projectAllNodes();
    });
    resizeObserver.observe(container);

    // Raycasting for hover & click
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const getHitNodeId = (clientX: number, clientY: number): string | null => {
      const rect = canvas.getBoundingClientRect();
      _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData?.nodeId;
        return typeof hitId === 'string' ? hitId : null;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Dragged camera, not a click
      const hitId = getHitNodeId(e.clientX, e.clientY);
      stateRef.current.onSelectNode(hitId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;
      const hitId = getHitNodeId(e.clientX, e.clientY);
      canvas.style.cursor = hitId ? 'pointer' : 'grab';
      if (hitId !== stateRef.current.hoveredNodeId) {
        stateRef.current.onHoverNode(hitId);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);

    // Reduced motion preference
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionQuery.matches;
    const onMotionPrefChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
    };
    reducedMotionQuery.addEventListener('change', onMotionPrefChange);

    // afterDraw GPU pacing for software WebGL stability
    const afterDraw = (callback: () => void) => {
      if (isSoftwareGl && 'fenceSync' in gl) {
        try {
          const gl2 = gl as WebGL2RenderingContext;
          const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) {
            gl2.flush();
            gl2.deleteSync(sync);
          }
        } catch {
          // Ignore sync fallback
        }
        window.setTimeout(() => requestAnimationFrame(callback), 80);
      } else {
        requestAnimationFrame(callback);
      }
    };

    let disposed = false;
    let lastTime = performance.now();
    let projFrameCounter = 0;

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const { nodes: curNodes, connections: curConns, selectedNodeId: selId, hoveredNodeId: hovId, layers: curLayers } =
        stateRef.current;

      // Smooth damped camera transition when switching 2D/3D, zooming, or resetting
      if (cameraGoalRef.current.active) {
        const goal = cameraGoalRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.position.x, 6.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.position.y, 6.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.position.z, 6.5, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, 6.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, 6.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, 6.5, dt);

        if (
          camera.position.distanceToSquared(goal.position) < 0.002 &&
          controls.target.distanceToSquared(goal.target) < 0.002
        ) {
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();

      // Sync node emissive colors & selection rings
      const activeFocusId = selId ?? hovId;
      const nodeById = new Map(curNodes.map((n) => [n.id, n]));
      for (const built of builtNodes) {
        const n = nodeById.get(built.nodeId);
        if (!n) continue;
        const hex = STATUS_HEX_MAP[n.status];
        const pulseMod =
          n.status === 'critical' && !reducedMotion
            ? 1.35 + Math.sin(now * 0.005) * 0.4
            : n.status === 'degraded'
              ? 1.15
              : 0.85;

        for (const mat of built.statusMaterials) {
          mat.color.setHex(hex);
          mat.emissive.setHex(hex);
          mat.emissiveIntensity = pulseMod;
        }
        if (built.beaconLight) {
          built.beaconLight.color.setHex(hex);
          built.beaconLight.intensity = n.status === 'critical' ? 2.4 : n.status === 'degraded' ? 1.5 : 0.8;
        }

        const isSel = selId === built.nodeId;
        const isHov = hovId === built.nodeId;
        const ringMat = built.selectionRing.material as THREE.MeshBasicMaterial;
        ringMat.opacity = isSel ? 0.92 : isHov ? 0.55 : 0;
        ringMat.color.setHex(isSel ? 0xf4b65d : hex);
      }

      // Sync connection visibility & animated data transmission pulses
      syncConnectionsAppearance(builtConnections, curConns, curLayers, activeFocusId, reducedMotion);
      if (!reducedMotion && curLayers.pulses) {
        for (const item of builtConnections) {
          if (!item.pulseMesh.visible) continue;
          item.phase = (item.phase + dt * item.speed) % 1;
          item.curve.getPointAt(item.phase, _curvePt);
          item.pulseMesh.position.copy(_curvePt);
        }
      }

      renderer.render(scene, camera);

      // Refresh projected HTML coordinates cleanly every 3 frames
      projFrameCounter += 1;
      if (projFrameCounter % 3 === 1) {
        projectAllNodes();
      }

      afterDraw(tick);
    };

    projectAllNodes();
    afterDraw(tick);

    return () => {
      disposed = true;
      engineRef.current = null;
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      reducedMotionQuery.removeEventListener('change', onMotionPrefChange);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      mats.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  if (webglUnsupported) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[#252525] text-[#F4F4F4]">
        <div className="max-w-md rounded-xl bg-[#353535] border border-white/10 p-6 text-center">
          <p className="font-display text-base font-semibold">3D Viewport Unavailable</p>
          <p className="mt-2 text-xs text-[#B9B9B9]">
            WebGL acceleration is disabled in this browser context. All telemetry panels remain active.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#252525]">
      <div ref={hostRef} className="absolute inset-0" aria-label="Interactive 3D Telecommunications Network Twin" />

      {contextLost && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#252525]/85">
          <div className="rounded-xl bg-[#414141] border border-white/15 px-5 py-3 text-xs text-[#F4F4F4]">
            Restoring 3D WebGL Digital Twin context...
          </div>
        </div>
      )}

      {/* Projected semantic equipment labels */}
      {layers.labels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {nodes.map((node) => {
            const p = projectedMap[node.id];
            if (!p) return null;
            return (
              <NetworkNode
                key={node.id}
                node={node}
                screenX={p.x}
                screenY={p.y}
                visible={p.visible}
                isSelected={selectedNodeId === node.id}
                isHovered={hoveredNodeId === node.id}
                onSelect={(id) => onSelectNode(id)}
                onHover={onHoverNode}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
