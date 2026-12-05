import * as THREE from 'three';
import type { ConnectionType, LayerVisibilityState, NocConnection, NocNode } from '../../../types/noc.ts';

export const CONNECTION_HEX: Record<ConnectionType, number> = {
  primary: 0xf4b65d,
  backup: 0xd6a76b,
  power: 0xe9c27a,
  fiber: 0xd6d0b8,
};

export interface BuiltConnectionVisual {
  connectionId: string;
  fromId: string;
  toId: string;
  type: ConnectionType;
  group: THREE.Group;
  curve: THREE.CurvePath<THREE.Vector3>;
  lineMaterials: THREE.MeshStandardMaterial[];
  pulseMesh: THREE.Mesh;
  pulseMat: THREE.MeshBasicMaterial;
  speed: number;
  phase: number;
}

function buildCurveFromPoints(pts: THREE.Vector3[]): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < pts.length - 1; i++) {
    path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  }
  return path;
}

export function buildNocConnections(
  connections: NocConnection[],
  nodes: NocNode[]
): { container: THREE.Group; items: BuiltConnectionVisual[] } {
  const container = new THREE.Group();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const items: BuiltConnectionVisual[] = [];

  connections.forEach((conn, idx) => {
    const fromNode = nodeMap.get(conn.fromId);
    const toNode = nodeMap.get(conn.toId);
    if (!fromNode || !toNode) return;

    const rawPts =
      conn.waypoints && conn.waypoints.length >= 2
        ? conn.waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z))
        : [
            new THREE.Vector3(fromNode.position[0], 0.14, fromNode.position[2]),
            new THREE.Vector3(toNode.position[0], 0.14, toNode.position[2]),
          ];

    const curve = buildCurveFromPoints(rawPts);
    const connGroup = new THREE.Group();
    const baseHex =
      conn.status === 'critical'
        ? 0xed666c
        : conn.status === 'degraded'
          ? 0xf4b65d
          : CONNECTION_HEX[conn.type];

    const lineMaterials: THREE.MeshStandardMaterial[] = [];

    if (conn.type === 'backup') {
      // Segmented dashed conduit along curve
      const totalLen = curve.getLength();
      const dashCount = Math.max(8, Math.floor(totalLen / 0.36));
      const dashGeo = new THREE.BoxGeometry(0.18, 0.04, 0.06);
      const dashMat = new THREE.MeshStandardMaterial({
        color: baseHex,
        emissive: baseHex,
        emissiveIntensity: 0.78,
        roughness: 0.35,
        metalness: 0.2,
        transparent: true,
        opacity: 0.9,
      });
      lineMaterials.push(dashMat);

      for (let d = 0; d < dashCount; d += 2) {
        const u = Math.min(0.98, d / dashCount);
        const pos = curve.getPointAt(u);
        const tangent = curve.getTangentAt(u);
        const dash = new THREE.Mesh(dashGeo, dashMat);
        dash.position.copy(pos);
        dash.rotation.y = Math.atan2(tangent.x, tangent.z) + Math.PI / 2;
        connGroup.add(dash);
      }
    } else {
      // Solid glowing conduit tube
      const radius = conn.type === 'primary' ? 0.036 : conn.type === 'power' ? 0.03 : 0.026;
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(16, rawPts.length * 10), radius, 6, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: baseHex,
        emissive: baseHex,
        emissiveIntensity: conn.type === 'primary' ? 0.92 : 0.72,
        roughness: 0.3,
        metalness: 0.25,
        transparent: true,
        opacity: 0.94,
      });
      lineMaterials.push(tubeMat);
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      connGroup.add(tube);
    }

    // Junction relay boxes at intermediate elbow points (matching reference diagram)
    if (rawPts.length > 2) {
      const junctionGeo = new THREE.BoxGeometry(0.24, 0.12, 0.24);
      const junctionMat = new THREE.MeshStandardMaterial({
        color: 0xd9d5ce,
        emissive: baseHex,
        emissiveIntensity: 0.25,
        roughness: 0.45,
        metalness: 0.2,
      });
      lineMaterials.push(junctionMat);
      for (let i = 1; i < rawPts.length - 1; i++) {
        if (i === 1) {
          const jBox = new THREE.Mesh(junctionGeo, junctionMat);
          jBox.position.set(rawPts[i].x, 0.16, rawPts[i].z);
          jBox.castShadow = true;
          connGroup.add(jBox);
        }
      }
    }

    // Animated light pulse traveling along the route
    const pulseColor = conn.status === 'critical' ? 0xff8a8e : 0xfff0c2;
    const pulseMat = new THREE.MeshBasicMaterial({
      color: pulseColor,
      transparent: true,
      opacity: 0.95,
    });
    const pulseMesh = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), pulseMat);
    const startPt = curve.getPointAt(0);
    pulseMesh.position.copy(startPt);
    connGroup.add(pulseMesh);

    container.add(connGroup);
    items.push({
      connectionId: conn.id,
      fromId: conn.fromId,
      toId: conn.toId,
      type: conn.type,
      group: connGroup,
      curve,
      lineMaterials,
      pulseMesh,
      pulseMat,
      speed: conn.type === 'power' ? 0.26 : conn.type === 'backup' ? 0.22 : 0.34,
      phase: (idx * 0.19) % 1,
    });
  });

  return { container, items };
}

export function syncConnectionsAppearance(
  items: BuiltConnectionVisual[],
  connections: NocConnection[],
  layers: LayerVisibilityState,
  highlightedNodeId: string | null,
  reducedMotion: boolean
): void {
  const connMap = new Map(connections.map((c) => [c.id, c]));

  for (const item of items) {
    const conn = connMap.get(item.connectionId);
    if (!conn) continue;

    item.group.visible = layers[item.type];
    item.pulseMesh.visible = layers[item.type] && layers.pulses && !reducedMotion;

    const isLinked =
      !highlightedNodeId ||
      item.fromId === highlightedNodeId ||
      item.toId === highlightedNodeId;

    const targetColor =
      conn.status === 'critical'
        ? 0xed666c
        : conn.status === 'degraded'
          ? 0xf2b84b
          : CONNECTION_HEX[item.type];

    for (const mat of item.lineMaterials) {
      if (mat.color.getHex() !== 0xd9d5ce) {
        mat.color.setHex(targetColor);
        mat.emissive.setHex(targetColor);
      }
      mat.opacity = highlightedNodeId ? (isLinked ? 1.0 : 0.2) : 0.94;
      mat.emissiveIntensity = isLinked ? (highlightedNodeId ? 1.45 : 0.88) : 0.2;
    }

    item.pulseMat.color.setHex(conn.status === 'critical' ? 0xff9aa0 : 0xfff3cc);
    item.pulseMat.opacity = isLinked ? 0.96 : 0.25;
  }
}
