import * as THREE from 'three';
import { VehicleSpec } from '../types/game';
import { createCarbonTexture, createContactShadowTexture } from './webglUtils';

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  brakeLights: THREE.MeshStandardMaterial[];
  nitroFlames: THREE.Mesh[];
  riderGroup?: THREE.Group;
  steeringWheel?: THREE.Object3D;
  hoodAnchor: THREE.Object3D;
  cockpitAnchor: THREE.Object3D;
  paintMaterial: THREE.MeshPhysicalMaterial;
  wheelRadius: number;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedCarbonTex: THREE.CanvasTexture | null = null;

function getSharedTextures() {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonTexture();
  return { shadowTex: sharedShadowTex, carbonTex: sharedCarbonTex };
}

function createExtrudedCarShell(archetype: VehicleSpec['archetype']): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  if (archetype === 'hypercar_mid') {
    shape.moveTo(-2.24, 0.22);
    shape.lineTo(-2.14, 0.46);
    shape.lineTo(-1.18, 0.68);
    shape.lineTo(-0.44, 0.72);
    shape.lineTo(0.82, 0.74);
    shape.lineTo(1.74, 0.74);
    shape.lineTo(2.2, 0.64);
    shape.lineTo(2.22, 0.24);
    shape.closePath();
  } else if (archetype === 'supercar_wedge') {
    shape.moveTo(-2.22, 0.2);
    shape.lineTo(-2.12, 0.42);
    shape.lineTo(-1.08, 0.66);
    shape.lineTo(-0.35, 0.7);
    shape.lineTo(0.9, 0.72);
    shape.lineTo(1.86, 0.72);
    shape.lineTo(2.2, 0.56);
    shape.lineTo(2.16, 0.22);
    shape.closePath();
  } else if (archetype === 'jdm_coupe') {
    shape.moveTo(-2.18, 0.24);
    shape.lineTo(-2.14, 0.56);
    shape.lineTo(-1.05, 0.74);
    shape.lineTo(1.4, 0.78);
    shape.lineTo(2.16, 0.76);
    shape.lineTo(2.18, 0.26);
    shape.closePath();
  } else {
    // track_muscle
    shape.moveTo(-2.24, 0.24);
    shape.lineTo(-2.2, 0.64);
    shape.lineTo(-1.0, 0.8);
    shape.lineTo(1.5, 0.84);
    shape.lineTo(2.2, 0.8);
    shape.lineTo(2.22, 0.26);
    shape.closePath();
  }

  const extrude = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  extrude.translate(0, 0, -0.88);
  extrude.rotateY(-Math.PI / 2);
  extrude.computeVertexNormals();
  return extrude;
}

function createCarCanopyGeometry(archetype: VehicleSpec['archetype']): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  if (archetype === 'hypercar_mid' || archetype === 'supercar_wedge') {
    shape.moveTo(-0.98, 0.66);
    shape.lineTo(-0.34, 1.07);
    shape.lineTo(0.56, 1.05);
    shape.lineTo(1.42, 0.7);
    shape.closePath();
  } else {
    shape.moveTo(-0.92, 0.72);
    shape.lineTo(-0.42, 1.22);
    shape.lineTo(0.68, 1.2);
    shape.lineTo(1.38, 0.76);
    shape.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: 1.32,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.66);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildCarWheel(radius: number, width: number, caliperHex: string): THREE.Group {
  const wheelGroup = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15171c,
    roughness: 0.85,
    metalness: 0.06,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.35,
    metalness: 0.85,
  });

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.015, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  const spokeMat = new THREE.MeshStandardMaterial({
    color: 0x1e222b,
    roughness: 0.35,
    metalness: 0.82,
  });
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.025, radius * 1.16, 0.05),
      spokeMat
    );
    spoke.rotation.x = (i * Math.PI) / 5;
    wheelGroup.add(spoke);
  }

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width * 0.55, 14).rotateZ(Math.PI / 2),
    discMat
  );
  wheelGroup.add(disc);

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.68, radius * 0.32, radius * 0.26),
    new THREE.MeshStandardMaterial({ color: caliperHex, roughness: 0.3, metalness: 0.65 })
  );
  caliper.position.set(0, radius * 0.18, radius * 0.24);
  wheelGroup.add(caliper);

  return wheelGroup;
}

/**
 * Rounded sport-bike slick wheel with Torus tire profile, Y-spokes, and dual drilled rotors.
 * Outer radius = majorRadius + tubeRadius = bikeWheelRadius so bottom sits flush at y = 0.
 */
function buildBikeWheel(totalRadius: number, tireTubeRadius: number, caliperHex: string): THREE.Group {
  const wheelGroup = new THREE.Group();
  const majorRadius = totalRadius - tireTubeRadius;

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x14161b,
    roughness: 0.82,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.28,
    metalness: 0.85,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.9,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperHex,
    roughness: 0.28,
    metalness: 0.72,
  });

  // Rounded motorcycle tire (torus rotated into YZ plane so wheel rolls around X)
  const tireGeo = new THREE.TorusGeometry(majorRadius, tireTubeRadius, 14, 28);
  tireGeo.rotateY(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Outer forged rim barrel
  const barrelGeo = new THREE.CylinderGeometry(majorRadius - tireTubeRadius * 0.45, majorRadius - tireTubeRadius * 0.45, tireTubeRadius * 1.25, 22, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  wheelGroup.add(barrel);

  // 6 Y-spoke racing wheel ribs
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, (majorRadius - 0.04) * 1.9, 0.026),
      rimMat
    );
    spoke.rotation.x = (i * Math.PI) / 6;
    wheelGroup.add(spoke);
  }

  // Axle hub
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, tireTubeRadius * 1.9, 12).rotateZ(Math.PI / 2),
    rotorMat
  );
  wheelGroup.add(hub);

  // Dual wave brake rotors & radial caliper
  for (const side of [-1, 1]) {
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(majorRadius * 0.76, majorRadius * 0.76, 0.012, 20).rotateZ(Math.PI / 2),
      rotorMat
    );
    rotor.position.x = side * (tireTubeRadius * 0.72);
    wheelGroup.add(rotor);
  }

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(tireTubeRadius * 1.65, 0.085, 0.07), caliperMat);
  caliper.position.set(0, majorRadius * 0.42, -majorRadius * 0.42);
  wheelGroup.add(caliper);

  return wheelGroup;
}

/**
 * Heavy-duty off-road all-terrain wheel with deep sidewall & knobby shoulder lugs
 * for Jeeps/SUVs and Dala/Pickup trucks.
 */
function buildOffroadWheel(radius: number, width: number, caliperHex: string): THREE.Group {
  const wheelGroup = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181e,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.86,
  });
  const beadlockMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.9,
  });

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Chunky off-road lug ring around tire circumference
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI * 2) / 12;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.018, 0.045, 0.075), tireMat);
    lug.position.set(0, Math.cos(angle) * (radius - 0.01), Math.sin(angle) * (radius - 0.01));
    lug.rotation.x = -angle;
    wheelGroup.add(lug);
  }

  // Smaller 17" beadlock alloy rim (taller off-road tire sidewall!)
  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.016, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  const beadRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.54, 0.022, 8, 18).rotateY(Math.PI / 2),
    beadlockMat
  );
  beadRing.position.x = width * 0.51;
  const beadRingIn = beadRing.clone();
  beadRingIn.position.x = -width * 0.51;
  wheelGroup.add(beadRing, beadRingIn);

  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.024, radius * 0.95, 0.055),
      beadlockMat
    );
    spoke.rotation.x = (i * Math.PI) / 6;
    wheelGroup.add(spoke);
  }

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.65, radius * 0.25, radius * 0.22),
    new THREE.MeshStandardMaterial({ color: caliperHex, roughness: 0.35, metalness: 0.6 })
  );
  caliper.position.set(0, radius * 0.14, radius * 0.18);
  wheelGroup.add(caliper);

  return wheelGroup;
}

export function buildVehicleModel(
  spec: VehicleSpec,
  overrideColor?: string,
  options?: { isTraffic?: boolean; isSoftwareGl?: boolean }
): VehicleRig {
  const { shadowTex, carbonTex } = getSharedTextures();
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const primaryHex = overrideColor || spec.primaryColor;
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    roughness: 0.22,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.35,
  });

  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: spec.secondaryColor,
    roughness: 0.28,
    metalness: 0.65,
    clearcoat: 0.8,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e26,
    map: carbonTex,
    roughness: 0.42,
    metalness: 0.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    roughness: 0.08,
    metalness: 0.15,
    transmission: options?.isSoftwareGl ? 0 : 0.35,
    transparent: true,
    opacity: 0.82,
    clearcoat: 1.0,
    depthWrite: true,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
  });

  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const brakeLights: THREE.MeshStandardMaterial[] = [brakeMat];
  const nitroFlames: THREE.Mesh[] = [];

  // Ground contact shadow plane (never Z-fights at y = 0.025)
  const shadowW = spec.type === 'bike' ? 1.15 : spec.type === 'pickup' ? 2.7 : spec.type === 'suv' ? 2.65 : 2.6;
  const shadowL = spec.type === 'bike' ? 2.55 : spec.type === 'pickup' ? 5.5 : spec.type === 'suv' ? 4.9 : 5.05;
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, shadowL),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const hoodAnchor = new THREE.Object3D();
  const cockpitAnchor = new THREE.Object3D();

  // ===========================================================================
  // 1. 4-WHEEL WIDE-STANCE CAR BUILDER
  // ===========================================================================
  if (spec.type === 'car') {
    const wheelRadius = 0.34;
    const wheelWidth = 0.28;

    // 1. Sculpted body shell
    const shell = new THREE.Mesh(createExtrudedCarShell(spec.archetype), paintMaterial);
    shell.castShadow = true;
    shell.receiveShadow = true;
    bodyGroup.add(shell);

    // 2. Sculpted fastback glass cabin + painted roof crown
    const canopy = new THREE.Mesh(createCarCanopyGeometry(spec.archetype), glassMat);
    canopy.castShadow = true;
    bodyGroup.add(canopy);

    const roofCrown = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.05, 0.88),
      spec.archetype === 'hypercar_mid' ? carbonMat : paintMaterial
    );
    roofCrown.position.set(0, spec.archetype === 'hypercar_mid' || spec.archetype === 'supercar_wedge' ? 1.09 : 1.24, 0.14);
    bodyGroup.add(roofCrown);

    // 3. Flared wheel arch fenders over all 4 wheel wells
    const archGeo = new THREE.TorusGeometry(0.41, 0.075, 8, 16, Math.PI);
    archGeo.rotateY(Math.PI / 2);
    const archPositions: Array<[number, number, number]> = [
      [-0.95, 0.34, -1.42],
      [0.95, 0.34, -1.42],
      [-0.97, 0.34, 1.4],
      [0.97, 0.34, 1.4],
    ];
    for (const [ax, ay, az] of archPositions) {
      const arch = new THREE.Mesh(archGeo, paintMaterial);
      arch.position.set(ax, ay, az);
      bodyGroup.add(arch);
    }

    // 4. Recessed front radiator grille + carbon splitter + side skirts
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 0.1), carbonMat);
    grille.position.set(0, 0.36, -2.23);
    bodyGroup.add(grille);

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.08, 0.48), carbonMat);
    splitter.position.set(0, 0.2, -2.16);
    bodyGroup.add(splitter);

    const sideSkirtL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.72), carbonMat);
    sideSkirtL.position.set(-0.98, 0.22, 0);
    const sideSkirtR = sideSkirtL.clone();
    sideSkirtR.position.x = 0.98;
    bodyGroup.add(sideSkirtL, sideSkirtR);

    // 5. Rear diffuser + GT Wing
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.18, 0.34), carbonMat);
    diffuser.position.set(0, 0.26, 2.16);
    bodyGroup.add(diffuser);

    if (!options?.isTraffic) {
      const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.06, 0.34), carbonMat);
      wingBlade.position.set(0, spec.archetype === 'hypercar_mid' ? 1.06 : 1.18, 2.04);
      wingBlade.rotation.x = 0.1;
      const pylonL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.16), carbonMat);
      pylonL.position.set(-0.56, 0.92, 2.02);
      const pylonR = pylonL.clone();
      pylonR.position.x = 0.56;
      bodyGroup.add(wingBlade, pylonL, pylonR);
    }

    // 6. Side mirrors
    const mirrorGeo = new THREE.BoxGeometry(0.24, 0.1, 0.14);
    const mirrorL = new THREE.Mesh(mirrorGeo, paintMaterial);
    mirrorL.position.set(-1.02, 0.86, -0.55);
    const mirrorR = mirrorL.clone();
    mirrorR.position.x = 1.02;
    bodyGroup.add(mirrorL, mirrorR);

    // 7. LED Headlights & Taillights
    const hlGeo = new THREE.BoxGeometry(0.44, 0.09, 0.14);
    const hlL = new THREE.Mesh(hlGeo, headlightMat);
    hlL.position.set(-0.68, 0.52, -2.21);
    const hlR = hlL.clone();
    hlR.position.x = 0.68;
    bodyGroup.add(hlL, hlR);

    const tlGeo = new THREE.BoxGeometry(0.58, 0.09, 0.12);
    const tlL = new THREE.Mesh(tlGeo, brakeMat);
    tlL.position.set(-0.64, 0.64, 2.21);
    const tlR = tlL.clone();
    tlR.position.x = 0.64;
    bodyGroup.add(tlL, tlR);

    // 8. Twin exhaust tips + Nitro Flame cones
    const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.25 });
    for (const ex of [-0.42, 0.42]) {
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.085, 0.22, 12).rotateX(Math.PI / 2),
        exhaustMat
      );
      tip.position.set(ex, 0.3, 2.25);
      bodyGroup.add(tip);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.72, 10).rotateX(Math.PI / 2), flameMat);
      flame.position.set(ex, 0.3, 2.66);
      flame.visible = false;
      bodyGroup.add(flame);
      nitroFlames.push(flame);
    }

    // 9. Cockpit interior steering wheel & dash
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.16, 0.38), carbonMat);
    dash.position.set(0, 0.78, -0.58);
    bodyGroup.add(dash);

    const steeringWheel = new THREE.Group();
    steeringWheel.position.set(-0.34, 0.84, -0.36);
    steeringWheel.rotation.x = -0.35;
    const swRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 20), carbonMat);
    const swHub = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.04), paintMaterial);
    steeringWheel.add(swRing, swHub);
    bodyGroup.add(steeringWheel);

    // 10. Four grounded wide-stance wheels
    const wheelOffsets: Array<[number, number, number, boolean]> = [
      [-0.9, wheelRadius, -1.42, true],
      [0.9, wheelRadius, -1.42, true],
      [-0.92, wheelRadius, 1.4, false],
      [0.92, wheelRadius, 1.4, false],
    ];
    for (const [wx, wy, wz, isFront] of wheelOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wheel = buildCarWheel(wheelRadius, wheelWidth, spec.caliperColor);
      pivot.add(wheel);
      root.add(pivot);
      wheels.push(wheel);
      if (isFront) frontSteerPivots.push(pivot);
    }

    hoodAnchor.position.set(0, 0.92, -0.78);
    cockpitAnchor.position.set(-0.34, 1.04, 0.12);
    bodyGroup.add(hoodAnchor, cockpitAnchor);

    return {
      root,
      bodyGroup,
      wheels,
      frontSteerPivots,
      brakeLights,
      nitroFlames,
      steeringWheel,
      hoodAnchor,
      cockpitAnchor,
      paintMaterial,
      wheelRadius,
    };
  }

  // ===========================================================================
  // 1B. JEEP / RUGGED SUV BUILDER (High Clearance, Boxy Cabin, Spare Tire)
  // ===========================================================================
  if (spec.type === 'suv') {
    const suvWheelRadius = 0.44;
    const suvWheelWidth = 0.31;
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, metalness: 0.72, roughness: 0.45 });
    const matteTrimMat = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.85, metalness: 0.15 });

    // Lower rugged body tub (lifted high at y = 0.48..1.16)
    const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.66, 4.38), paintMaterial);
    lowerTub.position.set(0, 0.82, 0);
    lowerTub.castShadow = true;
    lowerTub.receiveShadow = true;
    bodyGroup.add(lowerTub);

    // Sculpted hood bulge & air intake
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.38), paintMaterial);
    hood.position.set(0, 1.18, -1.46);
    hood.castShadow = true;
    const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.42), matteTrimMat);
    hoodVent.position.set(0, 1.26, -1.34);
    bodyGroup.add(hood, hoodVent);

    // Tall boxy upright SUV cabin (y = 1.15..1.90)
    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.64, 2.74), glassMat);
    cabinGlass.position.set(0, 1.48, 0.66);
    bodyGroup.add(cabinGlass);

    // Roof cap & vertical structural pillars
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 2.88), matteTrimMat);
    roofCap.position.set(0, 1.84, 0.68);
    roofCap.castShadow = true;
    bodyGroup.add(roofCap);

    const pillarCoords: Array<[number, number, number]> = [
      [-0.84, 1.48, -0.66],
      [0.84, 1.48, -0.66],
      [-0.85, 1.48, 0.42],
      [0.85, 1.48, 0.42],
      [-0.85, 1.48, 1.98],
      [0.85, 1.48, 1.98],
    ];
    for (const [px, py, pz] of pillarCoords) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.12), paintMaterial);
      pillar.position.set(px, py, pz);
      bodyGroup.add(pillar);
    }

    // Expedition roof rack + auxiliary LED off-road light bar
    const rackL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.5), steelMat);
    rackL.position.set(-0.72, 1.92, 0.72);
    const rackR = rackL.clone();
    rackR.position.x = 0.72;
    const ledBarHousing = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.09, 0.14), steelMat);
    ledBarHousing.position.set(0, 1.93, -0.45);
    const ledBarGlow = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 0.06), headlightMat);
    ledBarGlow.position.set(0, 1.93, -0.51);
    bodyGroup.add(rackL, rackR, ledBarHousing, ledBarGlow);

    // Upright slatted front fascia + heavy steel bull-bar + front skid plate
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.48, 0.12), matteTrimMat);
    fascia.position.set(0, 0.92, -2.21);
    bodyGroup.add(fascia);

    for (let s = -3; s <= 3; s++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.08), steelMat);
      slot.position.set(s * 0.18, 0.92, -2.25);
      bodyGroup.add(slot);
    }

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 0.34), steelMat);
    frontBumper.position.set(0, 0.56, -2.26);
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.26, 0.1), steelMat);
    bullBar.position.set(0, 0.82, -2.38);
    const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.5), steelMat);
    skidPlate.position.set(0, 0.38, -2.14);
    skidPlate.rotation.x = 0.45;
    bodyGroup.add(frontBumper, bullBar, skidPlate);

    // Flared rugged off-road wheel arches + side rock sliders
    const suvArchGeo = new THREE.TorusGeometry(0.52, 0.09, 8, 16, Math.PI);
    suvArchGeo.rotateY(Math.PI / 2);
    for (const [ax, az] of [
      [-1.0, -1.44],
      [1.0, -1.44],
      [-1.0, 1.44],
      [1.0, 1.44],
    ]) {
      const arch = new THREE.Mesh(suvArchGeo, matteTrimMat);
      arch.position.set(ax, 0.54, az);
      bodyGroup.add(arch);
    }

    for (const side of [-1, 1]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 1.85), steelMat);
      step.position.set(side * 1.02, 0.44, 0);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.14), matteTrimMat);
      mirror.position.set(side * 1.04, 1.32, -0.58);
      bodyGroup.add(step, mirror);
    }

    // Rear heavy bumper + tailgate-mounted full-size spare tire
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 0.32), steelMat);
    rearBumper.position.set(0, 0.56, 2.24);
    bodyGroup.add(rearBumper);

    const spareTire = buildOffroadWheel(0.4, 0.26, spec.caliperColor);
    spareTire.rotation.y = Math.PI / 2;
    spareTire.position.set(0, 1.12, 2.34);
    bodyGroup.add(spareTire);

    // Round/Boxed LED headlights & rear vertical taillights
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14).rotateX(Math.PI / 2), headlightMat);
      hl.position.set(side * 0.72, 0.94, -2.23);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.12), brakeMat);
      tl.position.set(side * 0.84, 0.94, 2.2);
      bodyGroup.add(hl, tl);
    }

    // Twin exhausts + Nitro flame cones
    const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.25 });
    for (const ex of [-0.56, 0.56]) {
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 0.24, 12).rotateX(Math.PI / 2),
        exhaustMat
      );
      tip.position.set(ex, 0.42, 2.28);
      bodyGroup.add(tip);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.78, 10).rotateX(Math.PI / 2), flameMat);
      flame.position.set(ex, 0.42, 2.7);
      flame.visible = false;
      bodyGroup.add(flame);
      nitroFlames.push(flame);
    }

    // Steering wheel inside tall upright cockpit
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.2, 0.4), steelMat);
    dash.position.set(0, 1.18, -0.52);
    const steeringWheel = new THREE.Group();
    steeringWheel.position.set(-0.38, 1.28, -0.3);
    steeringWheel.rotation.x = -0.35;
    steeringWheel.add(
      new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 20), steelMat),
      new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.04), paintMaterial)
    );
    bodyGroup.add(dash, steeringWheel);

    // 4 lifted off-road wheels
    const suvWheelOffsets: Array<[number, number, number, boolean]> = [
      [-0.96, suvWheelRadius, -1.44, true],
      [0.96, suvWheelRadius, -1.44, true],
      [-0.96, suvWheelRadius, 1.44, false],
      [0.96, suvWheelRadius, 1.44, false],
    ];
    for (const [wx, wy, wz, isFront] of suvWheelOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wheel = buildOffroadWheel(suvWheelRadius, suvWheelWidth, spec.caliperColor);
      pivot.add(wheel);
      root.add(pivot);
      wheels.push(wheel);
      if (isFront) frontSteerPivots.push(pivot);
    }

    hoodAnchor.position.set(0, 1.38, -0.78);
    cockpitAnchor.position.set(-0.38, 1.56, 0.14);
    bodyGroup.add(hoodAnchor, cockpitAnchor);

    return {
      root,
      bodyGroup,
      wheels,
      frontSteerPivots,
      brakeLights,
      nitroFlames,
      steeringWheel,
      hoodAnchor,
      cockpitAnchor,
      paintMaterial,
      wheelRadius: suvWheelRadius,
    };
  }

  // ===========================================================================
  // 1C. DALA / PICKUP TRUCK BUILDER (Crew Cab + Open Cargo Bed + Roll Bar)
  // ===========================================================================
  if (spec.type === 'pickup') {
    const truckWheelRadius = 0.43;
    const truckWheelWidth = 0.31;
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, metalness: 0.74, roughness: 0.42 });
    const bedLinerMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.92, metalness: 0.08 });

    // Front chassis / engine bay & lower sill (y = 0.48..1.14)
    const frontChassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.64, 2.86), paintMaterial);
    frontChassis.position.set(0, 0.82, -1.04);
    frontChassis.castShadow = true;
    frontChassis.receiveShadow = true;
    bodyGroup.add(frontChassis);

    // Muscular pickup hood scoop
    const hoodScoop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.85), bedLinerMat);
    hoodScoop.position.set(0, 1.18, -1.62);
    bodyGroup.add(hoodScoop);

    // Crew Cab upper cabin (z = -0.92..+0.42)
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.62, 1.26), glassMat);
    cabGlass.position.set(0, 1.46, -0.25);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.1, 1.36), paintMaterial);
    cabRoof.position.set(0, 1.81, -0.24);
    cabRoof.castShadow = true;
    bodyGroup.add(cabGlass, cabRoof);

    for (const [px, pz] of [
      [-0.86, -0.82],
      [0.86, -0.82],
      [-0.86, 0.34],
      [0.86, 0.34],
    ]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.14), paintMaterial);
      p.position.set(px, 1.46, pz);
      bodyGroup.add(p);
    }

    // GENUINE OPEN CARGO BED (DALA): Bed Floor + Left Wall + Right Wall + Front Bulkhead + Tailgate
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.24, 2.02), bedLinerMat);
    bedFloor.position.set(0, 0.66, 1.42);
    bedFloor.receiveShadow = true;
    bodyGroup.add(bedFloor);

    const bedWallL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 2.04), paintMaterial);
    bedWallL.position.set(-0.9, 0.94, 1.42);
    bedWallL.castShadow = true;
    const bedWallR = bedWallL.clone();
    bedWallR.position.x = 0.9;

    const bedFrontWall = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.6, 0.12), bedLinerMat);
    bedFrontWall.position.set(0, 0.94, 0.44);

    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.62, 0.14), paintMaterial);
    tailgate.position.set(0, 0.94, 2.41);
    tailgate.castShadow = true;
    const tailgateBadge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.05), steelMat);
    tailgateBadge.position.set(0, 1.0, 2.49);
    bodyGroup.add(bedWallL, bedWallR, bedFrontWall, tailgate, tailgateBadge);

    // Tubular sports roll-bar / headache rack mounted on the Dala rails
    for (const side of [-1, 1]) {
      const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.64, 10), steelMat);
      upright.position.set(side * 0.84, 1.5, 0.56);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 10), steelMat);
      brace.position.set(side * 0.84, 1.46, 0.88);
      brace.rotation.x = 0.72;
      bodyGroup.add(upright, brace);
    }
    const crossBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 1.72, 10).rotateZ(Math.PI / 2),
      steelMat
    );
    crossBar.position.set(0, 1.8, 0.56);
    bodyGroup.add(crossBar);

    // Bold pickup front grille + steel off-road bumper + rear step bumper
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.44, 0.12), steelMat);
    grille.position.set(0, 0.9, -2.47);
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 0.08), secondaryMat);
    grilleBar.position.set(0, 0.9, -2.52);
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 0.34), steelMat);
    frontBumper.position.set(0, 0.54, -2.46);
    const bashPlate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.52), steelMat);
    bashPlate.position.set(0, 0.38, -2.32);
    bashPlate.rotation.x = 0.42;
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.22, 0.32), steelMat);
    rearBumper.position.set(0, 0.54, 2.48);
    bodyGroup.add(grille, grilleBar, frontBumper, bashPlate, rearBumper);

    // Flared pickup wheel arches + side steps + mirrors
    const truckArchGeo = new THREE.TorusGeometry(0.51, 0.09, 8, 16, Math.PI);
    truckArchGeo.rotateY(Math.PI / 2);
    for (const [ax, az] of [
      [-1.02, -1.58],
      [1.02, -1.58],
      [-1.02, 1.58],
      [1.02, 1.58],
    ]) {
      const arch = new THREE.Mesh(truckArchGeo, bedLinerMat);
      arch.position.set(ax, 0.54, az);
      bodyGroup.add(arch);
    }

    for (const side of [-1, 1]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.95), steelMat);
      step.position.set(side * 1.04, 0.44, -0.25);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.16), bedLinerMat);
      mirror.position.set(side * 1.06, 1.3, -0.78);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.12), headlightMat);
      hl.position.set(side * 0.84, 0.92, -2.46);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.12), brakeMat);
      tl.position.set(side * 0.92, 0.96, 2.44);
      bodyGroup.add(step, mirror, hl, tl);
    }

    // Twin exhausts + Nitro flame cones
    const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.25 });
    for (const ex of [-0.62, 0.62]) {
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.095, 0.24, 12).rotateX(Math.PI / 2),
        exhaustMat
      );
      tip.position.set(ex, 0.42, 2.54);
      bodyGroup.add(tip);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.8, 10).rotateX(Math.PI / 2), flameMat);
      flame.position.set(ex, 0.42, 2.94);
      flame.visible = false;
      bodyGroup.add(flame);
      nitroFlames.push(flame);
    }

    // Truck cab interior steering wheel & dash
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.2, 0.4), steelMat);
    dash.position.set(0, 1.15, -0.74);
    const steeringWheel = new THREE.Group();
    steeringWheel.position.set(-0.38, 1.25, -0.52);
    steeringWheel.rotation.x = -0.35;
    steeringWheel.add(
      new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 20), steelMat),
      new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.04), paintMaterial)
    );
    bodyGroup.add(dash, steeringWheel);

    // 4 heavy-duty off-road wheels
    const truckWheelOffsets: Array<[number, number, number, boolean]> = [
      [-0.98, truckWheelRadius, -1.58, true],
      [0.98, truckWheelRadius, -1.58, true],
      [-0.98, truckWheelRadius, 1.58, false],
      [0.98, truckWheelRadius, 1.58, false],
    ];
    for (const [wx, wy, wz, isFront] of truckWheelOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wheel = buildOffroadWheel(truckWheelRadius, truckWheelWidth, spec.caliperColor);
      pivot.add(wheel);
      root.add(pivot);
      wheels.push(wheel);
      if (isFront) frontSteerPivots.push(pivot);
    }

    hoodAnchor.position.set(0, 1.35, -1.04);
    cockpitAnchor.position.set(-0.38, 1.54, -0.14);
    bodyGroup.add(hoodAnchor, cockpitAnchor);

    return {
      root,
      bodyGroup,
      wheels,
      frontSteerPivots,
      brakeLights,
      nitroFlames,
      steeringWheel,
      hoodAnchor,
      cockpitAnchor,
      paintMaterial,
      wheelRadius: truckWheelRadius,
    };
  }

  // ===========================================================================
  // 2. TRUE NARROW 2-WHEEL SUPERBIKE / HYPERBIKE COMPOSITE MODEL
  // ===========================================================================
  const bikeWheelRadius = 0.32;
  const isNaked = spec.archetype === 'hyperbike_naked';
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.24 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, metalness: 0.78, roughness: 0.38 });
  const forkGoldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.92, roughness: 0.18 });
  const exhaustHeatMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.22 });

  // A. Exposed Aluminum Engine Crankcase + Header Pipes
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.44), darkMetalMat);
  engineBlock.position.set(0, 0.42, 0.02);
  engineBlock.castShadow = true;
  bodyGroup.add(engineBlock);

  const clutchCover = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.34, 14).rotateZ(Math.PI / 2),
    alloyMat
  );
  clutchCover.position.set(0, 0.36, 0.08);
  bodyGroup.add(clutchCover);

  // Twin-spar frame rails OR exposed trellis frame (for naked hyperbike)
  for (const side of [-1, 1]) {
    const spar = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.075, 0.76),
      isNaked ? secondaryMat : alloyMat
    );
    spar.position.set(side * 0.15, 0.68, -0.04);
    spar.rotation.x = 0.28;
    bodyGroup.add(spar);

    if (isNaked) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), secondaryMat);
      strut.position.set(side * 0.15, 0.56, -0.18);
      strut.rotation.x = -0.65;
      bodyGroup.add(strut);
    }
  }

  // B. Sculpted Tear-Drop Fuel Tank (narrow knee grip waist, broad shoulders)
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.44, 0.68);
  tankShape.quadraticCurveTo(-0.32, 0.96, -0.06, 0.98);
  tankShape.quadraticCurveTo(0.18, 0.96, 0.32, 0.74);
  tankShape.lineTo(-0.36, 0.66);
  tankShape.closePath();

  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    steps: 1,
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.055,
    bevelSegments: 3,
  });
  tankGeo.translate(0, 0, -0.14);
  tankGeo.rotateY(-Math.PI / 2);
  const fuelTank = new THREE.Mesh(tankGeo, paintMaterial);
  fuelTank.castShadow = true;
  bodyGroup.add(fuelTank);

  // C. Alcantara Rider Seat + Sharp Upswept Tail Cowl
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.07, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.9, metalness: 0.05 })
  );
  seat.position.set(0, 0.74, 0.34);
  seat.rotation.x = 0.08;
  bodyGroup.add(seat);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.26, 0.72);
  tailShape.lineTo(0.96, 0.96);
  tailShape.lineTo(0.88, 0.84);
  tailShape.lineTo(0.36, 0.64);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    steps: 1,
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  tailGeo.translate(0, 0, -0.09);
  tailGeo.rotateY(-Math.PI / 2);
  const tailCowl = new THREE.Mesh(tailGeo, paintMaterial);
  tailCowl.castShadow = true;
  bodyGroup.add(tailCowl);

  // D. Aerodynamic Front Nose Cowl, Side Fairings (for full-faired superbikes) & Double-Bubble Windscreen
  if (!isNaked) {
    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.98, 0.62);
    noseShape.lineTo(-0.78, 0.94);
    noseShape.lineTo(-0.36, 0.84);
    noseShape.lineTo(-0.34, 0.32);
    noseShape.lineTo(-0.76, 0.42);
    noseShape.closePath();
    const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
      steps: 1,
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    noseGeo.translate(0, 0, -0.14);
    noseGeo.rotateY(-Math.PI / 2);
    const noseFairing = new THREE.Mesh(noseGeo, paintMaterial);
    noseFairing.castShadow = true;
    bodyGroup.add(noseFairing);

    // Carbon lower belly pan + MotoGP downforce winglets
    const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.72), carbonMat);
    bellyPan.position.set(0, 0.24, -0.06);
    bodyGroup.add(bellyPan);

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.16), carbonMat);
    wingL.position.set(-0.26, 0.72, -0.68);
    wingL.rotation.z = -0.18;
    const wingR = wingL.clone();
    wingR.position.x = 0.26;
    wingR.rotation.z = 0.18;
    bodyGroup.add(wingL, wingR);

    // Double-bubble smoked windscreen
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.34), glassMat);
    screen.position.set(0, 1.01, -0.58);
    screen.rotation.x = -0.78;
    bodyGroup.add(screen);
  } else {
    // Naked streetfighter compact headlight mask & radiator shrouds
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.18), carbonMat);
    mask.position.set(0, 0.84, -0.74);
    mask.rotation.x = -0.25;
    const shroudL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.28), paintMaterial);
    shroudL.position.set(-0.19, 0.72, -0.34);
    const shroudR = shroudL.clone();
    shroudR.position.x = 0.19;
    bodyGroup.add(mask, shroudL, shroudR);
  }

  // Twin aggressive slanted LED headlights + slim rear LED tail bar
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.08), headlightMat);
  hlL.position.set(-0.09, 0.74, isNaked ? -0.82 : -0.96);
  hlL.rotation.z = 0.22;
  const hlR = hlL.clone();
  hlR.position.x = 0.09;
  hlR.rotation.z = -0.22;
  bodyGroup.add(hlL, hlR);

  const bikeTL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.08), brakeMat);
  bikeTL.position.set(0, 0.9, 0.92);
  bodyGroup.add(bikeTL);

  // E. Rear Aluminum Swingarm + Monoshock + Upswept Titanium Exhaust Canister
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.72), alloyMat);
    arm.position.set(side * 0.125, 0.34, 0.44);
    bodyGroup.add(arm);
  }
  const shock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: spec.caliperColor, roughness: 0.35, metalness: 0.6 })
  );
  shock.position.set(0, 0.48, 0.26);
  shock.rotation.x = -0.55;
  bodyGroup.add(shock);

  const exhaustPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.46, 10).rotateX(Math.PI / 2 + 0.35),
    exhaustHeatMat
  );
  exhaustPipe.position.set(0.16, 0.32, 0.32);
  const exhaustCan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.048, 0.42, 14).rotateX(Math.PI / 2 + 0.32),
    alloyMat
  );
  exhaustCan.position.set(0.18, 0.46, 0.64);
  const exhaustTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.062, 0.08, 14).rotateX(Math.PI / 2 + 0.32),
    carbonMat
  );
  exhaustTip.position.set(0.18, 0.53, 0.84);
  bodyGroup.add(exhaustPipe, exhaustCan, exhaustTip);

  const bikeFlame = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.62, 10).rotateX(Math.PI / 2), flameMat);
  bikeFlame.position.set(0.18, 0.62, 1.12);
  bikeFlame.visible = false;
  bodyGroup.add(bikeFlame);
  nitroFlames.push(bikeFlame);

  // F. Front Inverted Öhlins-style Forks + Clip-On Handlebars + Front Wheel (grounded at y=0)
  // Front axle is at (0, bikeWheelRadius, -0.78); steering pivot rotates around front steering head!
  const frontSteer = new THREE.Group();
  frontSteer.position.set(0, bikeWheelRadius, -0.78);

  const forkRake = -0.38; // ~22 deg rake angle
  for (const side of [-1, 1]) {
    const lowerStanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.42, 10), alloyMat);
    lowerStanchion.position.set(side * 0.105, 0.18, 0.07);
    lowerStanchion.rotation.x = forkRake;

    const upperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.44, 10), forkGoldMat);
    upperTube.position.set(side * 0.105, 0.5, 0.2);
    upperTube.rotation.x = forkRake;
    frontSteer.add(lowerStanchion, upperTube);
  }

  // Front mudguard fender hugging top of front tire
  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(bikeWheelRadius + 0.025, bikeWheelRadius + 0.025, 0.15, 14, 1, true, -0.8, 1.5),
    carbonMat
  );
  frontFender.rotation.z = Math.PI / 2;
  frontSteer.add(frontFender);

  // Triple clamp + Clip-on Handlebars + Grips + Brake/Clutch levers
  const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.09), alloyMat);
  tripleClamp.position.set(0, 0.66, 0.26);
  const handlebar = new THREE.Group();
  handlebar.position.set(0, 0.67, 0.26);
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8).rotateZ(Math.PI / 2), darkMetalMat);
    bar.position.set(side * 0.21, -0.02, 0.03);
    bar.rotation.y = side * -0.24;
    bar.rotation.z = side * -0.14;
    handlebar.add(bar);
  }

  const frontWheel = buildBikeWheel(bikeWheelRadius, 0.075, spec.caliperColor);
  frontSteer.add(tripleClamp, handlebar, frontWheel);
  bodyGroup.add(frontSteer);
  frontSteerPivots.push(frontSteer);
  wheels.push(frontWheel);

  // G. Rear Wide Slick Wheel (grounded at y = 0)
  const rearWheel = buildBikeWheel(bikeWheelRadius, 0.105, spec.caliperColor);
  rearWheel.position.set(0, bikeWheelRadius, 0.76);
  bodyGroup.add(rearWheel);
  wheels.push(rearWheel);

  // H. Articulated Crouched MotoGP Rider Silhouette (helmet, visor, aero hump, arms, tucked legs)
  const riderGroup = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.62, metalness: 0.15 });
  const accentSuitMat = new THREE.MeshStandardMaterial({ color: spec.primaryColor, roughness: 0.45, metalness: 0.35 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.92, roughness: 0.06, clearcoat: 1 });

  // Torso tucked forward over tank + rear aero speed hump
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.38, 6, 12), suitMat);
  torso.position.set(0, 1.02, 0.08);
  torso.rotation.x = 1.02;
  const aeroHump = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), accentSuitMat);
  aeroHump.position.set(0, 1.16, 0.18);
  aeroHump.rotation.x = 0.85;

  // Racing helmet + curved iridium visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 16), paintMaterial);
  helmet.scale.set(0.92, 0.96, 1.12);
  helmet.position.set(0, 1.24, -0.24);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, 14, 12, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.25, Math.PI * 0.38),
    visorMat
  );
  visor.position.set(0, 1.23, -0.26);
  visor.rotation.y = Math.PI;

  // Arms reaching forward to clip-ons + Tucked thighs/shins gripping tank & rearsets
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.34, 4, 8), suitMat);
    arm.position.set(side * 0.2, 0.98, -0.26);
    arm.rotation.set(1.22, 0, side * -0.24);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 4, 8), suitMat);
    thigh.position.set(side * 0.17, 0.7, 0.16);
    thigh.rotation.set(-1.05, side * 0.18, 0);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.28, 4, 8), suitMat);
    shin.position.set(side * 0.18, 0.48, 0.18);
    shin.rotation.set(0.45, 0, 0);

    riderGroup.add(arm, thigh, shin);
  }

  riderGroup.add(torso, aeroHump, helmet, visor);
  bodyGroup.add(riderGroup);

  hoodAnchor.position.set(0, 1.12, -0.45);
  cockpitAnchor.position.set(0, 1.26, -0.22);
  bodyGroup.add(hoodAnchor, cockpitAnchor);

  return {
    root,
    bodyGroup,
    wheels,
    frontSteerPivots,
    brakeLights,
    nitroFlames,
    riderGroup,
    steeringWheel: handlebar,
    hoodAnchor,
    cockpitAnchor,
    paintMaterial,
    wheelRadius: bikeWheelRadius,
  };
}
