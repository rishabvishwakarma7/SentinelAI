import * as THREE from 'three';
import type { NodeHealthStatus, NocNode } from '../../../types/noc.ts';
import type { NocMaterialLibrary } from './nocMaterials.ts';

export const STATUS_HEX_MAP: Record<NodeHealthStatus, number> = {
  normal: 0x65d6a0,
  degraded: 0xf2b84b,
  critical: 0xed666c,
  offline: 0x777777,
};

export interface BuiltNocNode {
  nodeId: string;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  statusMaterials: THREE.MeshStandardMaterial[];
  beaconLight?: THREE.PointLight;
  selectionRing: THREE.Mesh;
  labelAnchorY: number;
}

function addContactShadow(
  group: THREE.Group,
  mats: NocMaterialLibrary,
  w: number,
  d: number
): void {
  const geo = new THREE.PlaneGeometry(w, d);
  const mat = new THREE.MeshBasicMaterial({
    map: mats.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);
}

function createPad(
  w: number,
  h: number,
  d: number,
  mats: NocMaterialLibrary,
  color = 0x9b958e
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({
    color,
    map: mats.concretePadTex,
    roughness: 0.78,
    metalness: 0.06,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = h / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createSelectionRing(radius: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius, radius + 0.11, 48);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf4b65d,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  return ring;
}

function createDishMesh(radius: number, metalMat: THREE.Material): THREE.Mesh {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = t * radius;
    const y = (t * t) * (radius * 0.36);
    points.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(points, 28);
  const mesh = new THREE.Mesh(geo, metalMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildNocNodeGroup(
  node: NocNode,
  mats: NocMaterialLibrary
): BuiltNocNode {
  const group = new THREE.Group();
  group.position.set(node.position[0], 0, node.position[2]);
  group.userData = { nodeId: node.id };

  const statusColor = STATUS_HEX_MAP[node.status];
  const statusMaterials: THREE.MeshStandardMaterial[] = [];

  const enclosureMat = new THREE.MeshStandardMaterial({
    color: 0xbcb6ae,
    roughness: 0.45,
    metalness: 0.25,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x3b3e44,
    roughness: 0.36,
    metalness: 0.72,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8d9299,
    roughness: 0.28,
    metalness: 0.8,
  });
  const rackFaceMat = new THREE.MeshStandardMaterial({
    map: mats.rackFrontTex,
    roughness: 0.42,
    metalness: 0.55,
  });
  const ventMat = new THREE.MeshStandardMaterial({
    map: mats.ventGrilleTex,
    roughness: 0.55,
    metalness: 0.35,
  });
  const statusEmissiveMat = new THREE.MeshStandardMaterial({
    color: statusColor,
    emissive: statusColor,
    emissiveIntensity: node.status === 'critical' ? 1.55 : node.status === 'degraded' ? 1.15 : 0.9,
    roughness: 0.25,
    metalness: 0.2,
  });
  statusMaterials.push(statusEmissiveMat);

  let hitWidth = 2.1;
  let hitHeight = 2.0;
  let hitDepth = 2.1;
  let labelAnchorY = 2.3;
  let selectionRadius = 1.35;
  let beaconLight: THREE.PointLight | undefined;

  switch (node.kind) {
    case 'cell-tower': {
      hitWidth = 6.2;
      hitHeight = 5.4;
      hitDepth = 6.2;
      labelAnchorY = 5.1;
      selectionRadius = 3.85;

      addContactShadow(group, mats, 7.6, 7.6);
      // Raised central compound pad
      const pad = createPad(6.0, 0.36, 6.0, mats, 0x87817a);
      group.add(pad);

      // Glowing amber perimeter rim around central compound
      const rimThickness = 0.075;
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xf4b65d,
        emissive: 0xf4b65d,
        emissiveIntensity: 1.25,
        roughness: 0.3,
        metalness: 0.4,
      });
      const rimN = new THREE.Mesh(new THREE.BoxGeometry(6.08, rimThickness, rimThickness), rimMat);
      rimN.position.set(0, 0.37, -3.02);
      const rimS = rimN.clone();
      rimS.position.set(0, 0.37, 3.02);
      const rimW = new THREE.Mesh(new THREE.BoxGeometry(rimThickness, rimThickness, 6.08), rimMat);
      rimW.position.set(-3.02, 0.37, 0);
      const rimE = rimW.clone();
      rimE.position.set(3.02, 0.37, 0);
      group.add(rimN, rimS, rimW, rimE);

      // Peripheral equipment shelters on the central compound
      const shelterPositions: Array<[number, number, number, number, number, number]> = [
        [-1.35, 0.36, 1.55, 1.15, 0.58, 0.85],
        [-2.05, 0.36, -1.65, 0.72, 0.46, 0.72],
        [1.85, 0.36, -1.7, 0.82, 0.74, 0.65],
        [1.95, 0.36, 1.6, 0.75, 0.52, 0.55],
        [0.95, 0.36, 2.05, 0.55, 0.44, 0.48],
      ];
      for (const [sx, sy, sz, sw, sh, sd] of shelterPositions) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), enclosureMat);
        box.position.set(sx, sy + sh / 2, sz);
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);
      }

      // Tower plinth foundation
      const towerBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 1.5), darkMetalMat);
      towerBase.position.set(0, 0.48, 0);
      towerBase.castShadow = true;
      group.add(towerBase);

      // Lattice mast (4 corner legs + horizontal rings)
      const legOffsets = [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
        [0.44, 0.44],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.8, 8), steelMat);
        leg.position.set(lx * 0.78, 1.9, lz * 0.78);
        leg.rotation.z = lx > 0 ? 0.08 : -0.08;
        leg.rotation.x = lz > 0 ? -0.08 : 0.08;
        leg.castShadow = true;
        group.add(leg);
      }
      for (let h = 1.05; h <= 2.95; h += 0.62) {
        const ringScale = 1 - (h - 0.9) * 0.14;
        const brace = new THREE.Mesh(
          new THREE.BoxGeometry(0.84 * ringScale, 0.05, 0.84 * ringScale),
          darkMetalMat
        );
        brace.position.y = h;
        group.add(brace);
      }

      // Upper antenna crown ring
      const crownRing = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.88, 0.16, 16), darkMetalMat);
      crownRing.position.y = 3.28;
      crownRing.castShadow = true;
      group.add(crownRing);

      // 6 radial 5G Massive MIMO sector panels glowing based on status
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const holder = new THREE.Group();
        holder.position.set(Math.cos(angle) * 0.82, 3.65, Math.sin(angle) * 0.82);
        holder.rotation.y = -angle + Math.PI / 2;

        const panelBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.96, 0.14), darkMetalMat);
        panelBack.castShadow = true;
        const panelFace = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.88, 0.06), statusEmissiveMat);
        panelFace.position.z = 0.06;
        holder.add(panelBack, panelFace);
        group.add(holder);
      }

      // Top spire & aviation beacon
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 1.15, 8), steelMat);
      spire.position.y = 4.25;
      group.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), statusEmissiveMat);
      beacon.position.y = 4.86;
      group.add(beacon);

      beaconLight = new THREE.PointLight(statusColor, 2.2, 7.5, 1.8);
      beaconLight.position.set(0, 3.8, 0);
      group.add(beaconLight);
      break;
    }

    case 'satellite': {
      addContactShadow(group, mats, 2.8, 2.8);
      group.add(createPad(2.1, 0.22, 2.1, mats));
      const shelter = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.62, 0.82), enclosureMat);
      shelter.position.set(0.48, 0.53, 0.42);
      shelter.castShadow = true;
      group.add(shelter);

      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.68, 12), darkMetalMat);
      ped.position.set(-0.22, 0.56, -0.1);
      ped.castShadow = true;
      group.add(ped);

      const dishPivot = new THREE.Group();
      dishPivot.position.set(-0.22, 0.96, -0.1);
      dishPivot.rotation.set(-0.58, 0.65, 0);
      const dish = createDishMesh(0.68, enclosureMat);
      dish.rotation.x = Math.PI / 2;
      dishPivot.add(dish);
      const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.55, 8), darkMetalMat);
      feed.rotation.x = Math.PI / 2;
      feed.position.z = 0.34;
      dishPivot.add(feed);
      group.add(dishPivot);

      const led = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.05), statusEmissiveMat);
      led.position.set(0.48, 0.78, 0.84);
      group.add(led);
      labelAnchorY = 2.0;
      break;
    }

    case 'microwave': {
      addContactShadow(group, mats, 2.6, 2.6);
      group.add(createPad(1.9, 0.22, 1.9, mats));
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.1, 10), steelMat);
      mast.position.set(0, 0.77, 0);
      mast.castShadow = true;
      group.add(mast);

      const drumPivot = new THREE.Group();
      drumPivot.position.set(0, 1.24, 0);
      drumPivot.rotation.y = Math.PI * 0.48;
      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 24), enclosureMat);
      shroud.rotation.x = Math.PI / 2;
      shroud.castShadow = true;
      const radome = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.06, 24), darkMetalMat);
      radome.rotation.x = Math.PI / 2;
      radome.position.z = 0.13;
      drumPivot.add(shroud, radome);
      group.add(drumPivot);

      const odu = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.35), darkMetalMat);
      odu.position.set(0.42, 0.48, 0.38);
      odu.castShadow = true;
      const statusBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.04), statusEmissiveMat);
      statusBar.position.set(0.42, 0.68, 0.56);
      group.add(odu, statusBar);
      labelAnchorY = 2.05;
      break;
    }

    case 'gps': {
      addContactShadow(group, mats, 1.9, 1.9);
      group.add(createPad(1.3, 0.2, 1.3, mats));
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.56), enclosureMat);
      box.position.set(0, 0.44, 0);
      box.castShadow = true;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 8), steelMat);
      post.position.set(0, 0.98, 0);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.28, metalness: 0.1 })
      );
      dome.position.set(0, 1.28, 0);
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.04), statusEmissiveMat);
      beacon.position.set(0, 0.62, 0.29);
      group.add(box, post, dome, beacon);
      labelAnchorY = 1.85;
      selectionRadius = 1.05;
      break;
    }

    case 'bbu': {
      hitWidth = 3.2;
      hitDepth = 2.4;
      selectionRadius = 1.95;
      addContactShadow(group, mats, 3.8, 3.0);
      group.add(createPad(3.1, 0.24, 2.2, mats));

      for (let i = 0; i < 4; i++) {
        const rack = new THREE.Mesh(
          new THREE.BoxGeometry(0.58, 1.35, 1.05),
          [enclosureMat, enclosureMat, enclosureMat, enclosureMat, rackFaceMat, ventMat]
        );
        rack.position.set(-0.99 + i * 0.66, 0.91, 0);
        rack.castShadow = true;
        rack.receiveShadow = true;
        group.add(rack);

        const capLed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.04), statusEmissiveMat);
        capLed.position.set(-0.99 + i * 0.66, 1.54, 0.54);
        group.add(capLed);
      }
      labelAnchorY = 2.1;
      break;
    }

    case 'fiber-hub': {
      hitWidth = 2.8;
      hitDepth = 2.4;
      selectionRadius = 1.75;
      addContactShadow(group, mats, 3.4, 3.0);
      group.add(createPad(2.6, 0.24, 2.1, mats));

      const mainCab = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.95, 1.15),
        [ventMat, ventMat, enclosureMat, enclosureMat, rackFaceMat, enclosureMat]
      );
      mainCab.position.set(0, 0.72, -0.15);
      mainCab.castShadow = true;
      group.add(mainCab);

      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.04), statusEmissiveMat);
      ledBar.position.set(0, 1.14, 0.44);
      group.add(ledBar);

      // 6 signature parallel fiber trunk conduits extending forward
      const fiberConduitMat = new THREE.MeshStandardMaterial({
        color: 0xd6d0b8,
        emissive: 0xd6d0b8,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.2,
      });
      for (let i = 0; i < 6; i++) {
        const offsetX = -0.5 + i * 0.2;
        const conduit = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.032, 5.4, 8),
          fiberConduitMat
        );
        conduit.rotation.x = Math.PI / 2;
        conduit.position.set(offsetX, 0.14, 3.15);
        group.add(conduit);
      }
      labelAnchorY = 1.8;
      break;
    }

    case 'rru': {
      hitWidth = 3.2;
      hitDepth = 2.0;
      selectionRadius = 1.85;
      addContactShadow(group, mats, 3.8, 2.4);
      group.add(createPad(3.1, 0.2, 1.75, mats));

      for (let i = 0; i < 3; i++) {
        const rx = -0.95 + i * 0.95;
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.45, 8), steelMat);
        stand.position.set(rx, 0.42, 0);
        const unit = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.78, 0.42),
          [ventMat, ventMat, enclosureMat, enclosureMat, enclosureMat, ventMat]
        );
        unit.position.set(rx, 0.95, 0);
        unit.castShadow = true;
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.04), statusEmissiveMat);
        led.position.set(rx, 1.26, 0.22);
        group.add(stand, unit, led);
      }
      labelAnchorY = 1.9;
      break;
    }

    case 'noc': {
      hitWidth = 3.6;
      hitDepth = 3.2;
      selectionRadius = 2.25;
      addContactShadow(group, mats, 4.2, 3.8);
      group.add(createPad(3.4, 0.24, 3.0, mats));

      // Open-roof architectural cutaway walls
      const wallHeight = 1.15;
      const wallThick = 0.14;
      const wallN = new THREE.Mesh(new THREE.BoxGeometry(3.0, wallHeight, wallThick), enclosureMat);
      wallN.position.set(0, 0.24 + wallHeight / 2, -1.25);
      const wallW = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, 2.6), enclosureMat);
      wallW.position.set(-1.43, 0.24 + wallHeight / 2, 0);
      const wallE = wallW.clone();
      wallE.position.set(1.43, 0.24 + wallHeight / 2, 0);
      const wallSL = new THREE.Mesh(new THREE.BoxGeometry(0.95, wallHeight * 0.75, wallThick), enclosureMat);
      wallSL.position.set(-0.98, 0.24 + (wallHeight * 0.75) / 2, 1.25);
      const wallSR = wallSL.clone();
      wallSR.position.set(0.98, 0.24 + (wallHeight * 0.75) / 2, 1.25);
      for (const w of [wallN, wallW, wallE, wallSL, wallSR]) {
        w.castShadow = true;
        w.receiveShadow = true;
        group.add(w);
      }

      // Interior server rack rows inside open cutaway
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const rack = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.85, 0.55),
            [darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, rackFaceMat, darkMetalMat]
          );
          rack.position.set(-0.75 + c * 0.75, 0.67, -0.58 + r * 0.92);
          rack.castShadow = true;
          group.add(rack);
        }
      }

      const roofAccent = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), statusEmissiveMat);
      roofAccent.position.set(0, 1.38, -1.25);
      group.add(roofAccent);
      labelAnchorY = 2.1;
      break;
    }

    case 'edge-router': {
      addContactShadow(group, mats, 2.5, 2.3);
      group.add(createPad(2.0, 0.22, 1.85, mats));
      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 0.84, 1.1),
        [ventMat, ventMat, enclosureMat, enclosureMat, rackFaceMat, darkMetalMat]
      );
      chassis.position.set(0, 0.64, 0);
      chassis.castShadow = true;
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.05), statusEmissiveMat);
      topTrim.position.set(0, 0.98, 0.56);
      group.add(chassis, topTrim);
      labelAnchorY = 1.65;
      break;
    }

    case 'power-system': {
      hitWidth = 2.9;
      hitDepth = 2.4;
      selectionRadius = 1.8;
      addContactShadow(group, mats, 3.5, 3.0);
      group.add(createPad(2.8, 0.24, 2.2, mats));

      const leftRectifier = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.92, 1.35),
        [ventMat, ventMat, enclosureMat, enclosureMat, rackFaceMat, ventMat]
      );
      leftRectifier.position.set(-0.56, 0.7, 0);
      leftRectifier.castShadow = true;

      const rightCooling = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 1.35), darkMetalMat);
      rightCooling.position.set(0.65, 0.58, 0);
      rightCooling.castShadow = true;

      for (let f = 0; f < 2; f++) {
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16), steelMat);
        fan.position.set(0.65, 0.95, -0.34 + f * 0.68);
        group.add(fan);
      }

      const pwrLed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.04), statusEmissiveMat);
      pwrLed.position.set(-0.56, 1.1, 0.68);
      group.add(leftRectifier, rightCooling, pwrLed);
      labelAnchorY = 1.85;
      break;
    }

    case 'battery': {
      hitWidth = 2.8;
      hitDepth = 2.2;
      selectionRadius = 1.7;
      addContactShadow(group, mats, 3.4, 2.6);
      group.add(createPad(2.7, 0.22, 1.95, mats));

      for (let i = 0; i < 4; i++) {
        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.86, 1.05), darkMetalMat);
        cell.position.set(-0.84 + i * 0.56, 0.65, 0);
        cell.castShadow = true;
        const bus = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.14), enclosureMat);
        bus.position.set(-0.84 + i * 0.56, 1.11, 0.22);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.04), statusEmissiveMat);
        led.position.set(-0.84 + i * 0.56, 0.96, 0.53);
        group.add(cell, bus, led);
      }
      labelAnchorY = 1.7;
      break;
    }
  }

  // Selection highlight ring
  const selectionRing = createSelectionRing(selectionRadius);
  group.add(selectionRing);

  // Invisible raycast collision box for crisp hover/click picking
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hitWidth, hitHeight, hitDepth),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = hitHeight / 2;
  hitMesh.userData = { nodeId: node.id };
  group.add(hitMesh);

  return {
    nodeId: node.id,
    group,
    hitMesh,
    statusMaterials,
    beaconLight,
    selectionRing,
    labelAnchorY,
  };
}
