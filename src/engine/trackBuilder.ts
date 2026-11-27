import * as THREE from 'three';
import { GraphicsPreset, TrackDefinition } from '../types/game';
import { createAbdullahBillboardTexture, createAsphaltTexture } from './webglUtils';

export interface BuiltTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  samples: THREE.Vector3[];
  tangents: THREE.Vector3[];
  rights: THREE.Vector3[];
  totalLength: number;
  roadHalfWidth: number;
  weatherPoints: THREE.Points | null;
  dispose: () => void;
}

const _up = new THREE.Vector3(0, 1, 0);

export function buildTrackEnvironment(
  track: TrackDefinition,
  preset: GraphicsPreset,
  maxAnisotropy: number
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const points = track.controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const segments = preset === 'LOW' ? 240 : preset === 'MEDIUM' ? 360 : 480;
  const samples: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const rights: THREE.Vector3[] = [];

  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, _up).normalize();
    samples.push(p);
    tangents.push(tan);
    rights.push(right);
  }

  const roadHalfWidth = track.roadWidth * 0.5;
  const shoulderHalfWidth = roadHalfWidth + 2.6;

  // Build Road Ribbon + Curbs + Guardrails as single merged BufferGeometries (3 draw calls total!)
  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const shoulderPos: number[] = [];
  const shoulderNorm: number[] = [];
  const shoulderIdx: number[] = [];

  const railPos: number[] = [];
  const railNorm: number[] = [];
  const railIdx: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const idx = i % segments;
    const p = samples[idx];
    const r = rights[idx];
    const vCoord = (i / segments) * (totalLength / 14);

    // Road left & right vertices (elevated +0.02 over terrain)
    roadPos.push(
      p.x - r.x * roadHalfWidth, p.y + 0.04, p.z - r.z * roadHalfWidth,
      p.x + r.x * roadHalfWidth, p.y + 0.04, p.z + r.z * roadHalfWidth
    );
    roadNorm.push(0, 1, 0, 0, 1, 0);
    roadUv.push(0, vCoord, 1, vCoord);

    // Shoulder / verge vertices (slightly below road so no z-fighting)
    shoulderPos.push(
      p.x - r.x * shoulderHalfWidth, p.y - 0.02, p.z - r.z * shoulderHalfWidth,
      p.x + r.x * shoulderHalfWidth, p.y - 0.02, p.z + r.z * shoulderHalfWidth
    );
    shoulderNorm.push(0, 1, 0, 0, 1, 0);

    // Guardrails on left and right edges
    const railOffset = roadHalfWidth + 1.25;
    railPos.push(
      p.x - r.x * railOffset, p.y + 0.05, p.z - r.z * railOffset,
      p.x - r.x * railOffset, p.y + 0.85, p.z - r.z * railOffset,
      p.x + r.x * railOffset, p.y + 0.05, p.z + r.z * railOffset,
      p.x + r.x * railOffset, p.y + 0.85, p.z + r.z * railOffset
    );
    railNorm.push(r.x, 0, r.z, r.x, 0, r.z, -r.x, 0, -r.z, -r.x, 0, -r.z);

    if (i < segments) {
      const a = i * 2;
      roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      shoulderIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

      const ra = i * 4;
      // Left rail
      railIdx.push(ra, ra + 1, ra + 4, ra + 1, ra + 5, ra + 4);
      // Right rail
      railIdx.push(ra + 2, ra + 6, ra + 3, ra + 3, ra + 6, ra + 7);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  const asphaltTex = createAsphaltTexture(track.roadColor, track.wetAsphalt, maxAnisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: track.wetAsphalt ? 0.24 : 0.74,
    metalness: track.wetAsphalt ? 0.22 : 0.04,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat, asphaltTex);

  const shoulderGeo = new THREE.BufferGeometry();
  shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPos, 3));
  shoulderGeo.setAttribute('normal', new THREE.Float32BufferAttribute(shoulderNorm, 3));
  shoulderGeo.setIndex(shoulderIdx);
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: track.shoulderColor,
    roughness: 0.9,
    metalness: 0.04,
  });
  const shoulderMesh = new THREE.Mesh(shoulderGeo, shoulderMat);
  shoulderMesh.receiveShadow = true;
  group.add(shoulderMesh);
  disposables.push(shoulderGeo, shoulderMat);

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNorm, 3));
  railGeo.setIndex(railIdx);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.4,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  group.add(railMesh);
  disposables.push(railGeo, railMat);

  // Ground terrain plane extending beyond horizon (no floating void!)
  const terrainGeo = new THREE.PlaneGeometry(3600, 3600);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = new THREE.MeshStandardMaterial({
    color: track.sceneryStyle === 'coastal' ? '#0e4a66' : track.terrainColor,
    roughness: track.sceneryStyle === 'coastal' ? 0.2 : 0.95,
    metalness: track.sceneryStyle === 'coastal' ? 0.35 : 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.set(190, -1.2, -30);
  terrain.receiveShadow = true;
  group.add(terrain);
  disposables.push(terrainGeo, terrainMat);

  // Start/Finish Gantry Arch
  const startPos = samples[0];
  const startTan = tangents[0];
  const startYaw = Math.atan2(-startTan.x, -startTan.z);

  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(startPos);
  gantryGroup.rotation.y = startYaw;
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 });
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.2, 0.7), trussMat);
  pillarL.position.set(-roadHalfWidth - 1.1, 3.6, 0);
  const pillarR = pillarL.clone();
  pillarR.position.x = roadHalfWidth + 1.1;
  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth + 3.2, 1.5, 0.85), trussMat);
  headerBar.position.set(0, 6.8, 0);

  // Checkered start line strip
  const startLineCanvas = document.createElement('canvas');
  startLineCanvas.width = 256;
  startLineCanvas.height = 64;
  const sCtx = startLineCanvas.getContext('2d')!;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 16; c++) {
      sCtx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#090b10';
      sCtx.fillRect(c * 16, r * 16, 16, 16);
    }
  }
  const startLineTex = new THREE.CanvasTexture(startLineCanvas);
  startLineTex.colorSpace = THREE.SRGBColorSpace;
  const startLineMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(track.roadWidth, 3.2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: startLineTex, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  startLineMesh.position.set(0, 0.08, 0);

  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 512;
  bannerCanvas.height = 96;
  const bCtx = bannerCanvas.getContext('2d')!;
  bCtx.fillStyle = '#090b10';
  bCtx.fillRect(0, 0, 512, 96);
  bCtx.fillStyle = '#f59e0b';
  bCtx.fillRect(0, 0, 512, 8);
  bCtx.fillRect(0, 88, 512, 8);
  bCtx.fillStyle = '#ffffff';
  bCtx.font = 'bold 38px "Chakra Petch", sans-serif';
  bCtx.textAlign = 'center';
  bCtx.fillText('CHEEMA APEX: STREET HEAT', 256, 62);
  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  const bannerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(track.roadWidth + 1.8, 1.3),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
  );
  bannerMesh.position.set(0, 6.8, 0.45);
  const bannerBack = bannerMesh.clone();
  bannerBack.position.z = -0.45;
  bannerBack.rotation.y = Math.PI;

  gantryGroup.add(pillarL, pillarR, headerBar, startLineMesh, bannerMesh, bannerBack);
  group.add(gantryGroup);
  disposables.push(trussMat, startLineTex, bannerTex);

  // 100-METER TRACKSIDE BILLBOARDS FOR "ABDULLAH CHEEMA"
  const billboardTex = createAbdullahBillboardTexture(maxAnisotropy);
  const boardMat = new THREE.MeshStandardMaterial({
    map: billboardTex,
    roughness: 0.35,
    metalness: 0.1,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: billboardTex,
    emissiveIntensity: track.isNight ? 0.72 : 0.22,
  });
  const boardGeo = new THREE.PlaneGeometry(11.5, 5.75);
  const frameGeo = new THREE.BoxGeometry(11.9, 6.1, 0.35);
  const postGeo = new THREE.CylinderGeometry(0.26, 0.32, 6.5, 8);

  const billboardSpacingM = 100;
  const billboardCount = Math.max(4, Math.floor(totalLength / billboardSpacingM));
  for (let b = 0; b < billboardCount; b++) {
    const dist = (b * billboardSpacingM + 55) % totalLength;
    const t = dist / totalLength;
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, _up).normalize();
    const side = b % 2 === 0 ? 1 : -1;

    const bbGroup = new THREE.Group();
    const offset = roadHalfWidth + 6.5;
    bbGroup.position.set(
      pos.x + right.x * offset * side,
      pos.y,
      pos.z + right.z * offset * side
    );
    // Angle toward approaching driver
    const faceDir = new THREE.Vector3(-tan.x, 0, -tan.z)
      .addScaledVector(right, -side * 0.45)
      .normalize();
    bbGroup.rotation.y = Math.atan2(faceDir.x, faceDir.z);

    const postL = new THREE.Mesh(postGeo, trussMat);
    postL.position.set(-3.4, 3.25, -0.2);
    const postR = new THREE.Mesh(postGeo, trussMat);
    postR.position.set(3.4, 3.25, -0.2);
    const frame = new THREE.Mesh(frameGeo, trussMat);
    frame.position.set(0, 6.4, -0.15);
    const face = new THREE.Mesh(boardGeo, boardMat);
    face.position.set(0, 6.4, 0.06);

    bbGroup.add(postL, postR, frame, face);
    group.add(bbGroup);
  }
  disposables.push(billboardTex, boardMat, boardGeo, frameGeo, postGeo);

  // Scenery InstancedMeshes (Zero GC, single draw call per prop type!)
  const sceneryMultiplier = preset === 'LOW' ? 0.5 : preset === 'MEDIUM' ? 0.78 : 1.0;
  const propCount = Math.floor(140 * sceneryMultiplier);
  const dummy = new THREE.Object3D();

  const isUrban =
    track.sceneryStyle === 'city' ||
    track.sceneryStyle === 'dubai' ||
    track.sceneryStyle === 'docks';

  if (isUrban) {
    // Architectural towers / shipping containers
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const bldgMat = new THREE.MeshStandardMaterial({
      color: track.sceneryStyle === 'docks' ? 0x334155 : 0x1e293b,
      roughness: 0.45,
      metalness: 0.65,
    });
    const instBuildings = new THREE.InstancedMesh(boxGeo, bldgMat, propCount);
    const color = new THREE.Color();
    for (let i = 0; i < propCount; i++) {
      const idx = Math.floor((i / propCount) * segments) % segments;
      const p = samples[idx];
      const r = rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const distOut = roadHalfWidth + 16 + ((i * 37) % 36);
      const h =
        track.sceneryStyle === 'docks'
          ? 6 + (i % 4) * 3.5
          : 22 + ((i * 19) % 68);
      const w = track.sceneryStyle === 'docks' ? 5.5 : 10 + (i % 7) * 2.2;
      const d = track.sceneryStyle === 'docks' ? 13 : 10 + (i % 5) * 2.5;

      dummy.position.set(p.x + r.x * distOut * side, p.y + h * 0.5 - 1, p.z + r.z * distOut * side);
      dummy.rotation.set(0, ((i * 29) % 4) * (Math.PI / 2), 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      instBuildings.setMatrixAt(i, dummy.matrix);

      if (track.sceneryStyle === 'docks') {
        const dockPalette = ['#b91c1c', '#1d4ed8', '#d97706', '#0f766e', '#334155'];
        color.set(dockPalette[i % dockPalette.length]);
      } else if (track.sceneryStyle === 'dubai') {
        color.set(i % 3 === 0 ? '#334155' : i % 3 === 1 ? '#1e293b' : '#475569');
      } else {
        color.set(i % 2 === 0 ? '#111827' : '#1e293b');
      }
      instBuildings.setColorAt(i, color);
    }
    instBuildings.instanceMatrix.needsUpdate = true;
    if (instBuildings.instanceColor) instBuildings.instanceColor.needsUpdate = true;
    instBuildings.computeBoundingSphere();
    group.add(instBuildings);
    disposables.push(boxGeo, bldgMat);
  } else {
    // Natural trees / rocks / grandstands
    const isDesert = track.sceneryStyle === 'desert';
    const crownGeo = isDesert
      ? new THREE.DodecahedronGeometry(1, 0)
      : new THREE.ConeGeometry(1, 2.8, 7);
    const crownMat = new THREE.MeshStandardMaterial({
      color: isDesert
        ? '#b45309'
        : track.sceneryStyle === 'redwood'
        ? '#c2410c'
        : track.sceneryStyle === 'alpine' || track.sceneryStyle === 'fjord'
        ? '#1e463a'
        : '#1f4d32',
      roughness: 0.88,
      metalness: 0.04,
    });
    const instNature = new THREE.InstancedMesh(crownGeo, crownMat, propCount);
    const color = new THREE.Color();
    for (let i = 0; i < propCount; i++) {
      const idx = Math.floor((i / propCount) * segments) % segments;
      const p = samples[idx];
      const r = rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const distOut = roadHalfWidth + 11 + ((i * 23) % 45);
      const scale = isDesert ? 4 + (i % 5) * 3.5 : 2.6 + (i % 4) * 1.4;
      dummy.position.set(p.x + r.x * distOut * side, p.y + scale * (isDesert ? 0.5 : 1.3) - 1, p.z + r.z * distOut * side);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(scale, scale * (isDesert ? 1.4 : 1.8), scale);
      dummy.updateMatrix();
      instNature.setMatrixAt(i, dummy.matrix);

      if (track.sceneryStyle === 'redwood') {
        color.set(i % 3 === 0 ? '#ea580c' : i % 3 === 1 ? '#b45309' : '#166534');
      } else if (isDesert) {
        color.set(i % 2 === 0 ? '#9a3412' : '#b45309');
      } else {
        const tint = 0.82 + ((i * 13) % 30) / 100;
        color.setRGB(tint * 0.16, tint * 0.42, tint * 0.24);
      }
      instNature.setColorAt(i, color);
    }
    instNature.instanceMatrix.needsUpdate = true;
    if (instNature.instanceColor) instNature.instanceColor.needsUpdate = true;
    instNature.computeBoundingSphere();
    group.add(instNature);
    disposables.push(crownGeo, crownMat);
  }

  // Roadside Streetlamps along track (every ~45m)
  const lampCount = Math.floor(totalLength / 45);
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const bulbGeo = new THREE.BoxGeometry(0.7, 0.18, 0.35);
  const bulbMat = new THREE.MeshBasicMaterial({ color: track.isNight ? track.accentColor : '#f8fafc' });
  const polesInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  const bulbsInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);

  for (let i = 0; i < lampCount; i++) {
    const t = i / lampCount;
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, _up).normalize();
    const side = i % 2 === 0 ? 1 : -1;
    const yaw = Math.atan2(-tan.x, -tan.z);

    dummy.position.set(pos.x + right.x * (roadHalfWidth + 1.8) * side, pos.y + 3.1, pos.z + right.z * (roadHalfWidth + 1.8) * side);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      pos.x + right.x * (roadHalfWidth + 0.8) * side,
      pos.y + 6.1,
      pos.z + right.z * (roadHalfWidth + 0.8) * side
    );
    dummy.updateMatrix();
    bulbsInst.setMatrixAt(i, dummy.matrix);
  }
  polesInst.instanceMatrix.needsUpdate = true;
  bulbsInst.instanceMatrix.needsUpdate = true;
  polesInst.computeBoundingSphere();
  bulbsInst.computeBoundingSphere();
  group.add(polesInst, bulbsInst);
  disposables.push(poleGeo, poleMat, bulbGeo, bulbMat);

  // Weather particle system (Rain or Snow)
  let weatherPoints: THREE.Points | null = null;
  if ((track.weather === 'rain' || track.weather === 'snow') && preset !== 'LOW') {
    const pCount = preset === 'HIGH' ? 900 : 450;
    const positions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 80;
      positions[i * 3 + 1] = Math.random() * 28;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const wMat = new THREE.PointsMaterial({
      color: track.weather === 'rain' ? '#93c5fd' : '#f8fafc',
      size: track.weather === 'rain' ? 0.24 : 0.35,
      transparent: true,
      opacity: track.weather === 'rain' ? 0.58 : 0.78,
    });
    weatherPoints = new THREE.Points(wGeo, wMat);
    group.add(weatherPoints);
    disposables.push(wGeo, wMat);
  }

  return {
    group,
    curve,
    samples,
    tangents,
    rights,
    totalLength,
    roadHalfWidth,
    weatherPoints,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
