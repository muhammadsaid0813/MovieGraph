import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useMovieGraph } from '../context/MovieGraphContext';
import { translateGenre } from '../i18n/translations';
import { getGenreHex } from '../lib/genres';
import type { GraphEdge, GraphNode, MovieGraphPayload } from '../types/moviegraph';

export type UniverseFilterMode = 'all' | 'recommended' | 'similar';

interface MovieUniverse3DProps {
  graph: MovieGraphPayload;
  selectedNodeId: number | null;
  filterMode: UniverseFilterMode;
  showEdges: boolean;
  focusTrigger: number;
  resetTrigger: number;
  onSelectNode: (node: GraphNode) => void;
  onWebGLUnavailable: () => void;
}

interface TooltipState {
  x: number;
  y: number;
  node: GraphNode;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export function MovieUniverse3D({
  graph,
  selectedNodeId,
  filterMode,
  showEdges,
  focusTrigger,
  resetTrigger,
  onSelectNode,
  onWebGLUnavailable,
}: MovieUniverse3DProps) {
  const { lang, t } = useMovieGraph();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  // Mutable refs so React UI updates never tear down the WebGL canvas
  const onSelectNodeRef = useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;

  const visibleNodesRef = useRef<GraphNode[]>([]);
  const visibleEdgesRef = useRef<GraphEdge[]>([]);
  const selectedIdRef = useRef<number | null>(selectedNodeId);
  selectedIdRef.current = selectedNodeId;
  const hoveredIdRef = useRef<number | null>(null);

  const sceneSyncRef = useRef<(() => void) | null>(null);
  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  // Filter nodes & edges deterministically based on UI controls
  const filteredNodes = graph.nodes.filter((n) => {
    if (n.id === graph.centerMovieId || n.id === selectedNodeId) return true;
    if (filterMode === 'recommended') {
      return n.role === 'recommended' || n.role === 'rated';
    }
    if (filterMode === 'similar') {
      return n.role === 'similar' || n.role === 'center';
    }
    return true;
  });
  const visibleIdSet = new Set(filteredNodes.map((n) => n.id));
  const filteredEdges = showEdges
    ? graph.edges.filter((e) => visibleIdSet.has(e.source) && visibleIdSet.has(e.target))
    : [];

  visibleNodesRef.current = filteredNodes;
  visibleEdgesRef.current = filteredEdges;

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      onWebGLUnavailable();
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x07090f, 1);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onWebGLUnavailable();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090f);
    scene.fog = new THREE.FogExp2(0x07090f, 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 400);
    camera.position.set(0, 14, 38);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 6;
    controls.maxDistance = 95;
    controls.enablePan = true;
    controls.rotateSpeed = 0.75;
    controls.zoomSpeed = 0.9;

    controls.addEventListener('start', () => {
      // Cancel scripted camera fly-to if user grabs controls
      cameraGoalRef.current = null;
    });

    // 3-Point Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.45);
    keyLight.position.set(22, 32, 24);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 0.9);
    rimLight.position.set(-28, -14, -22);
    scene.add(rimLight);

    // Subtle cosmic starfield InstancedMesh (1 draw call)
    const starCount = 260;
    const starGeo = new THREE.OctahedronGeometry(0.11, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    const starField = new THREE.InstancedMesh(starGeo, starMat, starCount);
    starField.frustumCulled = false;
    let starSeed = 918273;
    const starRand = () => {
      starSeed = (starSeed * 1664525 + 1013904223) >>> 0;
      return starSeed / 4294967296;
    };
    for (let i = 0; i < starCount; i++) {
      const r = 45 + starRand() * 85;
      const theta = starRand() * Math.PI * 2;
      const phi = Math.acos(2 * starRand() - 1);
      _vec3.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
      const s = 0.5 + starRand() * 1.3;
      _scale.set(s, s, s);
      _quat.identity();
      _mat4.compose(_vec3, _quat, _scale);
      starField.setMatrixAt(i, _mat4);
      _color.setHSL(0.58 + starRand() * 0.14, 0.35, 0.4 + starRand() * 0.35);
      starField.setColorAt(i, _color);
    }
    starField.instanceMatrix.needsUpdate = true;
    if (starField.instanceColor) starField.instanceColor.needsUpdate = true;
    scene.add(starField);

    // Dynamic graph containers
    const maxNodes = 256;
    const sphereGeo = new THREE.SphereGeometry(1, 24, 24);
    const nodeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.35,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2,
    });
    const nodesMesh = new THREE.InstancedMesh(sphereGeo, nodeMat, maxNodes);
    nodesMesh.frustumCulled = false;
    nodesMesh.count = 0;
    nodesMesh.layers.enable(1);
    scene.add(nodesMesh);

    // Special role halo rings (Recommended = Amber, Rated = Violet)
    const haloGeo = new THREE.TorusGeometry(1.45, 0.075, 10, 36);
    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.8,
      emissive: 0x111827,
    });
    const halosMesh = new THREE.InstancedMesh(haloGeo, haloMat, maxNodes);
    halosMesh.frustumCulled = false;
    halosMesh.count = 0;
    scene.add(halosMesh);

    // Composite 3-part Focal Beacon Group for selected / center movie
    const focalBeaconGroup = new THREE.Group();
    const coreRingGeo = new THREE.TorusGeometry(1.75, 0.065, 12, 48);
    const coreRingMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      metalness: 0.85,
      roughness: 0.15,
    });
    const equatorialRing = new THREE.Mesh(coreRingGeo, coreRingMat);
    equatorialRing.rotation.x = Math.PI / 2.4;

    const meridianRingGeo = new THREE.TorusGeometry(2.15, 0.045, 10, 48);
    const meridianRingMat = new THREE.MeshStandardMaterial({
      color: 0xa78bfa,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.65,
      metalness: 0.85,
      roughness: 0.2,
    });
    const meridianRing = new THREE.Mesh(meridianRingGeo, meridianRingMat);
    meridianRing.rotation.y = Math.PI / 3;

    const outerPulseGeo = new THREE.TorusGeometry(2.6, 0.025, 8, 56);
    const outerPulseMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
    });
    const outerRing = new THREE.Mesh(outerPulseGeo, outerPulseMat);

    focalBeaconGroup.add(equatorialRing, meridianRing, outerRing);
    focalBeaconGroup.visible = false;
    scene.add(focalBeaconGroup);

    // Relationship edges LineSegments
    const edgesGeo = new THREE.BufferGeometry();
    const edgesMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
    });
    const edgesLines = new THREE.LineSegments(edgesGeo, edgesMat);
    edgesLines.frustumCulled = false;
    scene.add(edgesLines);

    // Sync scene geometry buffers from current graph & selection
    const syncSceneData = () => {
      const nodes = visibleNodesRef.current;
      const edges = visibleEdgesRef.current;
      const selId = selectedIdRef.current;
      const hovId = hoveredIdRef.current;
      const activeFocusId = hovId ?? selId;

      const nodePosMap = new Map<number, GraphNode>();
      const nodeCount = Math.min(nodes.length, maxNodes);
      nodesMesh.count = nodeCount;

      let haloCount = 0;
      let focusNode: GraphNode | null = null;

      for (let i = 0; i < nodeCount; i++) {
        const n = nodes[i];
        nodePosMap.set(n.id, n);

        const isSel = n.id === selId;
        const isHov = n.id === hovId;
        if (isSel) focusNode = n;

        const scaleBoost = isHov ? 1.32 : isSel ? 1.24 : 1.0;
        const r = n.nodeSize * scaleBoost;

        _vec3.set(n.x, n.y, n.z);
        _quat.identity();
        _scale.set(r, r, r);
        _mat4.compose(_vec3, _quat, _scale);
        nodesMesh.setMatrixAt(i, _mat4);

        // Node tint
        if (isSel) {
          _color.set('#22D3EE');
        } else if (isHov) {
          _color.set('#F8FAFC');
        } else {
          _color.set(getGenreHex(n.primaryGenre));
        }
        nodesMesh.setColorAt(i, _color);

        // Halo rings for recommended or rated nodes
        if (n.role === 'recommended' || n.role === 'rated') {
          _quat.setFromEuler(new THREE.Euler(Math.PI / 3, i * 0.4, 0));
          _scale.set(r, r, r);
          _mat4.compose(_vec3, _quat, _scale);
          halosMesh.setMatrixAt(haloCount, _mat4);
          _color.set(n.role === 'recommended' ? '#F59E0B' : '#8B5CF6');
          halosMesh.setColorAt(haloCount, _color);
          haloCount++;
        }
      }

      nodesMesh.instanceMatrix.needsUpdate = true;
      if (nodesMesh.instanceColor) nodesMesh.instanceColor.needsUpdate = true;
      nodesMesh.computeBoundingSphere();

      halosMesh.count = haloCount;
      halosMesh.instanceMatrix.needsUpdate = true;
      if (halosMesh.instanceColor) halosMesh.instanceColor.needsUpdate = true;
      halosMesh.computeBoundingSphere();

      if (focusNode) {
        focalBeaconGroup.visible = true;
        focalBeaconGroup.position.set(focusNode.x, focusNode.y, focusNode.z);
        const s = Math.max(0.85, focusNode.nodeSize);
        focalBeaconGroup.scale.setScalar(s);
      } else {
        focalBeaconGroup.visible = false;
      }

      // Update edges buffer
      const posArr = new Float32Array(edges.length * 6);
      const colArr = new Float32Array(edges.length * 6);
      let written = 0;

      for (const e of edges) {
        const a = nodePosMap.get(e.source);
        const b = nodePosMap.get(e.target);
        if (!a || !b) continue;

        const base = written * 6;
        posArr[base] = a.x;
        posArr[base + 1] = a.y;
        posArr[base + 2] = a.z;
        posArr[base + 3] = b.x;
        posArr[base + 4] = b.y;
        posArr[base + 5] = b.z;

        const touchesFocus =
          activeFocusId !== null &&
          (e.source === activeFocusId || e.target === activeFocusId);

        if (touchesFocus) {
          _color.set(e.isRecommendationEdge ? '#F59E0B' : '#22D3EE');
        } else if (e.isRecommendationEdge) {
          _color.set('#A855F7');
        } else {
          _color.set('#334155');
        }

        colArr[base] = _color.r;
        colArr[base + 1] = _color.g;
        colArr[base + 2] = _color.b;
        colArr[base + 3] = _color.r;
        colArr[base + 4] = _color.g;
        colArr[base + 5] = _color.b;
        written++;
      }

      edgesGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(posArr.subarray(0, written * 6), 3)
      );
      edgesGeo.setAttribute(
        'color',
        new THREE.BufferAttribute(colArr.subarray(0, written * 6), 3)
      );
      edgesGeo.computeBoundingSphere();
    };

    sceneSyncRef.current = syncSceneData;
    syncSceneData();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for hover & click
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let lastHoverCheck = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      const rect = updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(nodesMesh, false);

      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const node = visibleNodesRef.current[hits[0].instanceId];
        if (node) {
          if (hoveredIdRef.current !== node.id) {
            hoveredIdRef.current = node.id;
            syncSceneData();
          }
          canvas.style.cursor = 'pointer';
          setTooltip({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            node,
          });
          return;
        }
      }

      if (hoveredIdRef.current !== null) {
        hoveredIdRef.current = null;
        syncSceneData();
      }
      canvas.style.cursor = 'grab';
      setTooltip(null);
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Ignore orbit drags

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(nodesMesh, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const node = visibleNodesRef.current[hits[0].instanceId];
        if (node) {
          onSelectNodeRef.current(node);
        }
      }
    };

    const onPointerLeave = () => {
      if (hoveredIdRef.current !== null) {
        hoveredIdRef.current = null;
        syncSceneData();
      }
      setTooltip(null);
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop with software WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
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
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(0.1, clock.getDelta());

      // Subtle gyroscopic rotation on focal beacon & cosmic drift
      if (focalBeaconGroup.visible) {
        equatorialRing.rotation.z += delta * 0.65;
        meridianRing.rotation.x += delta * 0.42;
      }
      starField.rotation.y += delta * 0.012;

      // Smooth exponential camera fly-to when triggered
      const goal = cameraGoalRef.current;
      if (goal) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 5.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 5.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 5.5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, 6.0, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, 6.0, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, 6.0, delta);

        if (
          camera.position.distanceTo(goal.pos) < 0.08 &&
          controls.target.distanceTo(goal.target) < 0.08
        ) {
          cameraGoalRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);

      controls.dispose();
      sphereGeo.dispose();
      nodeMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      coreRingGeo.dispose();
      coreRingMat.dispose();
      meridianRingGeo.dispose();
      meridianRingMat.dispose();
      outerPulseGeo.dispose();
      outerPulseMat.dispose();
      edgesGeo.dispose();
      edgesMat.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [onWebGLUnavailable]);

  // Sync Three.js buffers whenever graph, filters, or selection change
  useEffect(() => {
    sceneSyncRef.current?.();
  }, [graph, selectedNodeId, filterMode, showEdges]);

  // Smooth camera focus when Focus Selected or Reset View is triggered
  useEffect(() => {
    if (focusTrigger === 0) return;
    const targetNode =
      graph.nodes.find((n) => n.id === selectedNodeId) ??
      graph.nodes.find((n) => n.id === graph.centerMovieId);
    if (!targetNode) return;

    const target = new THREE.Vector3(targetNode.x, targetNode.y, targetNode.z);
    const offset = new THREE.Vector3(8, 5.5, 16);
    cameraGoalRef.current = {
      target,
      pos: target.clone().add(offset),
    };
  }, [focusTrigger, selectedNodeId, graph]);

  useEffect(() => {
    if (resetTrigger === 0) return;
    cameraGoalRef.current = {
      target: new THREE.Vector3(0, 0, 0),
      pos: new THREE.Vector3(0, 14, 38),
    };
  }, [resetTrigger]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07090F]">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Lightweight DOM hover tooltip (no backdrop-filter over WebGL) */}
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 max-w-xs rounded-lg border border-white/15 bg-[#0B0E17]/95 px-3.5 py-2.5 shadow-xl"
          style={{
            left: Math.min(tooltip.x + 14, (mountRef.current?.clientWidth ?? 800) - 240),
            top: Math.max(12, tooltip.y - 16),
          }}
        >
          <div className="font-display text-xs font-semibold text-slate-50 leading-snug">
            {tooltip.node.title}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {tooltip.node.genres
              .slice(0, 3)
              .map((g) => translateGenre(g, lang))
              .join(' · ')}
          </div>
          <div className="mt-1 flex items-center gap-2 font-mono text-[11px] tabular-nums text-cyan-300">
            <span>{tooltip.node.avgRating.toFixed(2)}★</span>
            <span aria-hidden="true">·</span>
            <span>{t.common.ratingsShort(tooltip.node.ratingCount)}</span>
            {tooltip.node.similarityToCenter < 0.999 && (
              <>
                <span aria-hidden="true">·</span>
                <span>cos {tooltip.node.similarityToCenter.toFixed(2)}</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
