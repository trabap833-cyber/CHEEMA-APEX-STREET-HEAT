import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { GraphicsPreset, VehicleSpec } from '../types/game';
import { buildVehicleModel, VehicleRig } from '../engine/vehicleBuilder';
import { afterDraw, isSoftwareWebGL } from '../engine/webglUtils';

interface GarageViewportProps {
  vehicle: VehicleSpec;
  paintColor: string;
  preset: GraphicsPreset;
}

export const GarageViewport: React.FC<GarageViewportProps> = ({
  vehicle,
  paintColor,
  preset,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<VehicleRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const softGlRef = useRef<boolean>(false);

  // Initialize showroom WebGL scene once (never tore down on preset changes!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softGl = isSoftwareWebGL();
    softGlRef.current = softGl;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !softGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setSize(width, height);
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090b10');
    scene.fog = new THREE.FogExp2('#090b10', 0.028);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 100);
    camera.position.set(4.7, 1.85, 5.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.4;
    controls.maxDistance = 8.6;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = 0.24;
    controls.target.set(0, 0.55, 0);
    controls.autoRotate = !softGl;
    controls.autoRotateSpeed = 0.9;

    // 3-Point Studio Lighting + Overhead Softbox
    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.68);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.9);
    keyLight.position.set(6, 9, 6);
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-6, 4, -6);
    scene.add(rimLight);

    if (!softGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 4.5, 7, 2.4);
      softbox.position.set(0, 4.6, 0);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    // Polished concrete showroom floor + turntable plinth
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(32, 48).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x0e1218,
        roughness: 0.36,
        metalness: 0.45,
      })
    );
    floor.position.y = -0.06;
    floor.receiveShadow = true;
    scene.add(floor);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.3, 0.08, 48),
      new THREE.MeshStandardMaterial({
        color: 0x161b24,
        roughness: 0.25,
        metalness: 0.65,
      })
    );
    plinth.position.y = -0.04;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const ringGlow = new THREE.Mesh(
      new THREE.RingGeometry(3.22, 3.3, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ringGlow.position.y = 0.005;
    scene.add(ringGlow);

    let disposed = false;
    let rafId = 0;
    const timerIds: number[] = [];

    const handleResize = () => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const animate = () => {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
      if (softGl) {
        afterDraw(renderer, animate, (id) => timerIds.push(id));
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      timerIds.forEach((id) => clearTimeout(id));
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      keyLightRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Dynamically update DPR & shadows when GraphicsPreset changes without losing the 3D vehicle
  useEffect(() => {
    const renderer = rendererRef.current;
    const keyLight = keyLightRef.current;
    if (!renderer || !keyLight) return;

    const rawDpr = window.devicePixelRatio || 1;
    const dpr = softGlRef.current
      ? 1
      : preset === 'LOW'
      ? Math.min(rawDpr, 1)
      : preset === 'MEDIUM'
      ? Math.min(rawDpr, 1.5)
      : Math.min(rawDpr, 2);

    renderer.setPixelRatio(dpr);
    const shadowsOn = !softGlRef.current && preset !== 'LOW';
    renderer.shadowMap.enabled = shadowsOn;
    keyLight.castShadow = shadowsOn;
  }, [preset]);

  // Swap 3D vehicle mesh cleanly whenever selected vehicle or paint color changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
        }
      });
      rigRef.current = null;
    }
    const rig = buildVehicleModel(vehicle, paintColor, {
      isSoftwareGl: softGlRef.current,
    });
    rig.root.position.set(0, 0, 0);
    if (vehicle.type === 'bike') {
      // Subtle parked steer angle on turntable to showcase front forks & brake rotors
      rig.frontSteerPivots.forEach((p) => {
        p.rotation.y = 0.14;
      });
      rig.root.scale.setScalar(1.22);
    } else if (vehicle.type === 'suv' || vehicle.type === 'pickup') {
      rig.frontSteerPivots.forEach((p) => {
        p.rotation.y = 0.14;
      });
      rig.root.scale.setScalar(vehicle.type === 'pickup' ? 0.92 : 0.96);
    }
    scene.add(rig.root);
    rigRef.current = rig;
  }, [vehicle, paintColor]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full cursor-grab active:cursor-grabbing"
      aria-label={`3D Showroom Preview of ${vehicle.brand} ${vehicle.name}`}
    />
  );
};
