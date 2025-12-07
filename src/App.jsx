import { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';

// Mirror configurations
const MIRROR_CONFIGS = {
  twoMirrors: {
    name: '2 Mirrors (Front/Back)',
    type: 'custom',
    mirrors: ['front', 'back'],
  },
  fourWalls: {
    name: '4 Walls (Square)',
    type: 'polygon',
    sides: 4,
  },
  sixWalls: {
    name: '6 Walls (Hexagon)',
    type: 'polygon',
    sides: 6,
  },
  eightWalls: {
    name: '8 Walls (Octagon)',
    type: 'polygon',
    sides: 8,
  },
  fullCube: {
    name: '6 Sides (Full Cube)',
    type: 'custom',
    mirrors: ['front', 'back', 'left', 'right', 'top', 'bottom'],
  },
};

export default function InfinityMirror() {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const keysRef = useRef({ w: false, a: false, s: false, d: false, shift: false, space: false, c: false });
  const [mirrorConfig, setMirrorConfig] = useState('sixWalls');
  const [mirrorDistance, setMirrorDistance] = useState(4);
  const [showControls, setShowControls] = useState(true);
  const [reflectionDepth, setReflectionDepth] = useState(3);
  const [orbCount, setOrbCount] = useState(3);

  const initScene = useCallback(() => {
    if (!containerRef.current) return;

    if (sceneRef.current) {
      sceneRef.current.cleanup();
    }

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020202);

    // Camera
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    const playerPos = new THREE.Vector3(0, 0, 0);

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const config = MIRROR_CONFIGS[mirrorConfig];
    const halfDist = mirrorDistance / 2;

    // ============================================
    // GENERATE MIRROR DEFINITIONS
    // ============================================

    const mirrorDefs = {};
    let activeMirrors = [];

    if (config.type === 'polygon') {
      // Generate mirrors for regular polygon
      const n = config.sides;
      
      for (let i = 0; i < n; i++) {
        // Angle for this wall (offset by half a segment to align nicely)
        const angle = (2 * Math.PI * i) / n + Math.PI / n;
        
        // Position: center of wall at distance halfDist from origin
        const posX = Math.cos(angle) * halfDist;
        const posZ = Math.sin(angle) * halfDist;
        
        // Normal: pointing inward (toward center)
        const normalX = -Math.cos(angle);
        const normalZ = -Math.sin(angle);
        
        const name = `wall${i}`;
        mirrorDefs[name] = {
          pos: new THREE.Vector3(posX, 0, posZ),
          normal: new THREE.Vector3(normalX, 0, normalZ).normalize(),
          angle: angle,
          width: 2 * halfDist * Math.tan(Math.PI / n), // Side length of regular polygon
        };
        activeMirrors.push(name);
      }
    } else {
      // Custom configurations (2 mirrors, full cube)
      const customDefs = {
        front:  { pos: new THREE.Vector3(0, 0, -halfDist), normal: new THREE.Vector3(0, 0, 1) },
        back:   { pos: new THREE.Vector3(0, 0, halfDist),  normal: new THREE.Vector3(0, 0, -1) },
        left:   { pos: new THREE.Vector3(-halfDist, 0, 0), normal: new THREE.Vector3(1, 0, 0) },
        right:  { pos: new THREE.Vector3(halfDist, 0, 0),  normal: new THREE.Vector3(-1, 0, 0) },
        top:    { pos: new THREE.Vector3(0, halfDist, 0),  normal: new THREE.Vector3(0, -1, 0) },
        bottom: { pos: new THREE.Vector3(0, -halfDist, 0), normal: new THREE.Vector3(0, 1, 0) },
      };
      
      config.mirrors.forEach((name) => {
        mirrorDefs[name] = { ...customDefs[name], width: mirrorDistance };
      });
      activeMirrors = config.mirrors;
    }

    // ============================================
    // CREATE VISIBLE MIRROR SURFACES
    // ============================================

    const mirrorMaterial = new THREE.MeshBasicMaterial({
      color: 0x080808,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.3,
    });

    const wallHeight = mirrorDistance * 1.5; // Taller walls for better visual

    activeMirrors.forEach((mirrorName) => {
      const def = mirrorDefs[mirrorName];
      
      // Determine geometry size
      let geomWidth = def.width || mirrorDistance;
      let geomHeight = wallHeight;
      
      // Top/bottom are horizontal
      if (mirrorName === 'top' || mirrorName === 'bottom') {
        geomWidth = mirrorDistance;
        geomHeight = mirrorDistance;
      }
      
      const geom = new THREE.PlaneGeometry(geomWidth, geomHeight);
      const mesh = new THREE.Mesh(geom, mirrorMaterial.clone());

      def.pos.x = -def.pos.x;
      def.pos.y = -def.pos.y;
      mesh.position.copy(def.pos);
      
      // Orient the plane to face inward (along the normal)
      // PlaneGeometry faces +Z by default. After rotation by α around Y, it faces (-sin(α), 0, cos(α))
      // For wall at angle θ, inward normal is (-cos(θ), 0, -sin(θ))
      // So we need: -sin(α) = -cos(θ) and cos(α) = -sin(θ), which gives α = π/2 + θ
      if (def.angle !== undefined) {
        // Polygon walls - rotate around Y axis
        mesh.rotation.y = Math.PI / 2 + def.angle;
      } else {
        // Custom walls
        if (mirrorName === 'front') mesh.rotation.y = 0;
        else if (mirrorName === 'back') mesh.rotation.y = Math.PI;
        else if (mirrorName === 'left') mesh.rotation.y = Math.PI / 2;
        else if (mirrorName === 'right') mesh.rotation.y = -Math.PI / 2;
        else if (mirrorName === 'top') mesh.rotation.x = Math.PI / 2;
        else if (mirrorName === 'bottom') mesh.rotation.x = -Math.PI / 2;
      }
      
      scene.add(mesh);

      // Add edges for visibility
      const edgeGeom = new THREE.EdgesGeometry(geom);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x333333 });
      const edges = new THREE.LineSegments(edgeGeom, edgeMat);
      edges.position.copy(mesh.position);
      edges.rotation.copy(mesh.rotation);
      scene.add(edges);
    });

    // Add floor grid for reference (if no bottom mirror)
    if (!activeMirrors.includes('bottom')) {
      const gridHelper = new THREE.GridHelper(mirrorDistance * 2, 20, 0x222222, 0x111111);
      gridHelper.position.y = -wallHeight / 2;
      scene.add(gridHelper);
    }

    // Ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.15);
    scene.add(ambientLight);

    // ============================================
    // RAYTRACED REFLECTION SYSTEM
    // ============================================

    // Reflect a point across a plane defined by a point on the plane and its normal
    const reflectPointAcrossPlane = (point, planePoint, planeNormal) => {
      const d = point.clone().sub(planePoint).dot(planeNormal);
      return point.clone().sub(planeNormal.clone().multiplyScalar(2 * d));
    };

    // Generate all reflection paths up to a certain depth
    const generateReflectionPaths = (mirrors, maxDepth) => {
      const paths = [];
      
      const generate = (currentPath, lastMirror) => {
        if (currentPath.length >= maxDepth) return;
        
        for (const mirror of mirrors) {
          if (mirror === lastMirror) continue;
          
          const newPath = [...currentPath, mirror];
          paths.push(newPath);
          generate(newPath, mirror);
        }
      };
      
      generate([], null);
      return paths;
    };

    // Calculate virtual position after reflections
    const calculateVirtualPosition = (originalPos, path) => {
      let pos = originalPos.clone();
      
      for (const mirrorName of path) {
        const def = mirrorDefs[mirrorName];
        pos = reflectPointAcrossPlane(pos, def.pos, def.normal);
      }
      
      // Odd number of reflections = mirrored
      const isMirrored = path.length % 2 === 1;
      
      return { position: pos, isMirrored };
    };

    // Generate all reflection paths
    const reflectionPaths = generateReflectionPaths(activeMirrors, reflectionDepth);
    console.log(`Generated ${reflectionPaths.length} reflection paths for ${activeMirrors.length} mirrors`);

    // ============================================
    // CREATE ORBS
    // ============================================

    const orbColors = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0x95e1d3, 0xf38181, 0xa29bfe, 0xfd79a8];
    const orbs = [];

    for (let i = 0; i < orbCount; i++) {
      const color = orbColors[i % orbColors.length];
      
      const orbGeom = new THREE.SphereGeometry(0.1, 24, 24);
      const orbMat = new THREE.MeshBasicMaterial({ color });
      const orb = new THREE.Mesh(orbGeom, orbMat);

      // Position orbs in a nice pattern
      const angle = (i / Math.max(orbCount, 1)) * Math.PI * 2;
      const radius = orbCount === 1 ? 0.3 : 0.3 + (i % 2) * 0.8;

      orb.position.set(
      Math.cos(angle) * radius * 2,
      -0.5 + (i / orbCount) * 2,
      Math.sin(angle) * radius * 1 
      );

      scene.add(orb);

      // Glow
      const glowGeom = new THREE.SphereGeometry(0.18, 16, 16);
      const glowMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.3,
      });
      orb.add(new THREE.Mesh(glowGeom, glowMat));

      // Light
      const light = new THREE.PointLight(color, 0.5, 4);
      orb.add(light);

      orbs.push({
        mesh: orb,
        basePos: orb.position.clone(),
        color,
        phase: Math.random() * Math.PI * 2,
        speed: 0.3 + Math.random() * 0.2,
      });
    }

    // Create reflection orbs
    const createReflectionOrb = (color, opacity) => {
      const geom = new THREE.SphereGeometry(0.1, 12, 12);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
      });
      const mesh = new THREE.Mesh(geom, mat);

      const glowGeom = new THREE.SphereGeometry(0.18, 10, 10);
      const glowMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: opacity * 0.3,
      });
      mesh.add(new THREE.Mesh(glowGeom, glowMat));

      return mesh;
    };

    // Create reflections for each orb
    orbs.forEach((orbData) => {
      const reflections = [];

      reflectionPaths.forEach((path) => {
        const depth = path.length;
        const opacity = Math.pow(0.82, depth);
        
        if (opacity < 0.04) return;
        
        const mesh = createReflectionOrb(orbData.color, opacity);
        scene.add(mesh);
        
        reflections.push({ mesh, path });
      });

      orbData.reflections = reflections;
    });

    // ============================================
    // CREATE PERSON SILHOUETTE
    // ============================================

    const createPerson = (opacity = 1) => {
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0x1a1a1a,
        transparent: opacity < 1,
        opacity,
      });

      const bodyGeom = new THREE.CylinderGeometry(0.07, 0.1, 0.4, 8);
      const body = new THREE.Mesh(bodyGeom, mat);
      body.position.y = -0.35;
      group.add(body);

      const headGeom = new THREE.SphereGeometry(0.07, 12, 12);
      const head = new THREE.Mesh(headGeom, mat);
      head.position.y = -0.07;
      group.add(head);

      return group;
    };

    const mainPerson = createPerson();
    scene.add(mainPerson);

    // Person reflections
    const personReflections = [];
    reflectionPaths.forEach((path) => {
      const depth = path.length;
      const opacity = Math.pow(0.82, depth);
      
      if (opacity < 0.04) return;
      
      const mesh = createPerson(opacity);
      scene.add(mesh);
      personReflections.push({ mesh, path });
    });

    // ============================================
    // INPUT HANDLING
    // ============================================

    let rotY = 0;
    let rotX = 0;

    const onMouseMove = (event) => {
      const rect = container.getBoundingClientRect();
      const mouseX = ((event.clientX - rect.left) / width - 0.5) * 2;
      const mouseY = ((event.clientY - rect.top) / height - 0.5) * 2;
      rotY = -mouseX * Math.PI * 0.6;
      rotX = -mouseY * Math.PI * 0.4;
    };

    container.addEventListener('mousemove', onMouseMove);

    const onKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (key in keysRef.current) keysRef.current[key] = true;
      if (key === ' ') keysRef.current.space = true;
      if (e.shiftKey) keysRef.current.shift = true;
    };

    const onKeyUp = (e) => {
      const key = e.key.toLowerCase();
      if (key in keysRef.current) keysRef.current[key] = false;
      if (key === ' ') keysRef.current.space = false;
      if (!e.shiftKey) keysRef.current.shift = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // ============================================
    // ANIMATION LOOP
    // ============================================

    let animationId;
    const clock = new THREE.Clock();

    const animate = () => {
      animationId = requestAnimationFrame(animate);
      const time = clock.getElapsedTime();

      // Smooth camera rotation
      camera.rotation.order = 'YXZ';
      camera.rotation.y += (rotY - camera.rotation.y) * 0.1;
      camera.rotation.x += (rotX - camera.rotation.x) * 0.1;

      // Movement
      const speed = (keysRef.current.shift ? 2.5 : 1.2) * 0.016;

      const forward = new THREE.Vector3(0, 0, -1);
      forward.applyQuaternion(camera.quaternion);
      forward.y = 0;
      forward.normalize();

      const right = new THREE.Vector3(1, 0, 0);
      right.applyQuaternion(camera.quaternion);
      right.y = 0;
      right.normalize();

      if (keysRef.current.w) playerPos.addScaledVector(forward, speed);
      if (keysRef.current.s) playerPos.addScaledVector(forward, -speed);
      if (keysRef.current.a) playerPos.addScaledVector(right, -speed);
      if (keysRef.current.d) playerPos.addScaledVector(right, speed);
      if (keysRef.current.space) playerPos.y += speed;
      if (keysRef.current.c) playerPos.y -= speed;

      // Clamp position - use polygon apothem for polygon configs
      const maxDist = halfDist - 0.2;
      
      if (config.type === 'polygon') {
        // For polygons, clamp to inscribed circle
        const dist = Math.sqrt(playerPos.x * playerPos.x + playerPos.z * playerPos.z);
        if (dist > maxDist) {
          const scale = maxDist / dist;
          playerPos.x *= scale;
          playerPos.z *= scale;
        }
      } else {
        playerPos.x = Math.max(-maxDist, Math.min(maxDist, playerPos.x));
        playerPos.z = Math.max(-maxDist, Math.min(maxDist, playerPos.z));
      }
      
      if (activeMirrors.includes('top') || activeMirrors.includes('bottom')) {
        playerPos.y = Math.max(-maxDist, Math.min(maxDist, playerPos.y));
      } else {
        playerPos.y = Math.max(-wallHeight / 2 + 0.2, Math.min(wallHeight / 2 - 0.2, playerPos.y));
      }

      camera.position.copy(playerPos);

      // Update main person
      mainPerson.position.copy(playerPos);
      mainPerson.rotation.y = camera.rotation.y;

      // Animate orbs
      orbs.forEach((orbData) => {
        orbData.mesh.position.y = orbData.basePos.y + Math.sin(time * orbData.speed + orbData.phase) * 0.12;
        orbData.mesh.position.x = orbData.basePos.x + Math.sin(time * orbData.speed * 0.7 + orbData.phase) * 0.06;
        orbData.mesh.position.z = orbData.basePos.z + Math.cos(time * orbData.speed * 0.5 + orbData.phase) * 0.06;

        // Update reflections
        orbData.reflections.forEach((ref) => {
          const result = calculateVirtualPosition(orbData.mesh.position, ref.path);
          ref.mesh.position.copy(result.position);
        });
      });

      // Update person reflections
      personReflections.forEach((ref) => {
        const result = calculateVirtualPosition(playerPos, ref.path);
        ref.mesh.position.copy(result.position);
        
        // Mirror the rotation for odd reflections
        if (result.isMirrored) {
          ref.mesh.scale.x = -1;
          ref.mesh.rotation.y = Math.PI - camera.rotation.y;
        } else {
          ref.mesh.scale.x = 1;
          ref.mesh.rotation.y = camera.rotation.y;
        }
      });

      renderer.render(scene, camera);
    };

    animate();

    // Resize
    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', onResize);

    // Cleanup
    sceneRef.current = {
      cleanup: () => {
        cancelAnimationFrame(animationId);
        container.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', onResize);
        renderer.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      },
    };
  }, [mirrorConfig, mirrorDistance, reflectionDepth, orbCount]);

  useEffect(() => {
    initScene();
    return () => {
      if (sceneRef.current) {
        sceneRef.current.cleanup();
      }
    };
  }, [initScene]);

  // Calculate reflection count
  const getReflectionCount = () => {
    const config = MIRROR_CONFIGS[mirrorConfig];
    const mirrors = config.type === 'polygon' ? config.sides : config.mirrors.length;
    let count = 0;
    for (let d = 1; d <= reflectionDepth; d++) {
      count += mirrors * Math.pow(mirrors - 1, d - 1);
    }
    return count;
  };

  const getMirrorCount = () => {
    const config = MIRROR_CONFIGS[mirrorConfig];
    return config.type === 'polygon' ? config.sides : config.mirrors.length;
  };

  return (
    <div className="w-full h-screen bg-black relative overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      {/* Controls */}
      <div className="absolute top-4 left-4 z-10">
        <button
          onClick={() => setShowControls(!showControls)}
          className="bg-black/80 hover:bg-black text-white px-4 py-2 rounded-lg border border-white/20 transition-colors mb-2"
        >
          {showControls ? '✕ Hide' : '☰ Controls'}
        </button>

        {showControls && (
          <div className="bg-black/80 backdrop-blur-sm rounded-lg p-4 text-white w-72 border border-white/20">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <span className="text-2xl">∞</span> Infinity Mirror Room
            </h2>

            <div className="mb-4">
              <label className="block text-sm mb-2 text-gray-300">Room Shape</label>
              <select
                value={mirrorConfig}
                onChange={(e) => setMirrorConfig(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white focus:outline-none focus:border-teal-400"
              >
                {Object.entries(MIRROR_CONFIGS).map(([key, config]) => (
                  <option key={key} value={key}>{config.name}</option>
                ))}
              </select>
            </div>

            <div className="mb-4">
              <label className="block text-sm mb-2 text-gray-300">
                Room Size: {mirrorDistance.toFixed(1)}m
              </label>
              <input
                type="range"
                min="2"
                max="8"
                step="0.5"
                value={mirrorDistance}
                onChange={(e) => setMirrorDistance(parseFloat(e.target.value))}
                className="w-full accent-teal-400"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm mb-2 text-gray-300">
                Reflection Depth: {reflectionDepth}
              </label>
              <input
                type="range"
                min="2"
                max="20"
                step="1"
                value={reflectionDepth}
                onChange={(e) => setReflectionDepth(parseInt(e.target.value))}
                className="w-full accent-teal-400"
              />
              <p className="text-xs text-gray-500 mt-1">
                {getReflectionCount().toLocaleString()} paths ({getMirrorCount()} mirrors)
              </p>
            </div>

            <div className="mb-4">
              <label className="block text-sm mb-2 text-gray-300">
                Orbs: {orbCount}
              </label>
              <input
                type="range"
                min="1"
                max="7"
                step="1"
                value={orbCount}
                onChange={(e) => setOrbCount(parseInt(e.target.value))}
                className="w-full accent-teal-400"
              />
            </div>

            <div className="text-xs text-gray-400 pt-3 border-t border-gray-700 space-y-1">
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">W</kbd><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">A</kbd><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">S</kbd><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">D</kbd> Move</p>
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">Space</kbd>/<kbd className="bg-gray-800 px-1.5 py-0.5 rounded">C</kbd> Up/Down</p>
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">Shift</kbd> Run</p>
              <p>🖱️ Mouse to look</p>
            </div>

            <div className="text-xs text-yellow-400/80 pt-3 mt-3 border-t border-gray-700">
              ⚠️ More mirrors = exponentially more reflections. Reduce depth if laggy.
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/60 px-4 py-2 rounded-full text-white/60 text-sm border border-white/10">
        {MIRROR_CONFIGS[mirrorConfig].name} • {getReflectionCount().toLocaleString()} reflections
      </div>
    </div>
  );
}