import {
  INITIAL_AI_INCIDENT,
  INITIAL_ALERTS,
  INITIAL_ANALYTICS_SERIES,
  INITIAL_NOC_CONNECTIONS,
  INITIAL_NOC_NODES,
  INITIAL_SPECTRUM_SECTORS,
  NETWORK_REGIONS,
} from '../data/nocTopologyData.ts';
import type {
  NocAlert,
  NocDashboardSnapshot,
  NocKpiIndicator,
  NocNode,
} from '../types/noc.ts';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function formatNowTime(): string {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function createInitialSnapshot(
  operationsCenterId = 'ops-primary',
  regionId = 'us-east-metro'
): NocDashboardSnapshot {
  return {
    operationsCenterId,
    regionId,
    nodes: structuredClone(INITIAL_NOC_NODES),
    connections: structuredClone(INITIAL_NOC_CONNECTIONS),
    alerts: structuredClone(INITIAL_ALERTS),
    sectors: structuredClone(INITIAL_SPECTRUM_SECTORS),
    activeIncident: structuredClone(INITIAL_AI_INCIDENT),
    analyticsSeries: structuredClone(INITIAL_ANALYTICS_SERIES),
    lastTickIso: new Date().toISOString(),
    telemetryMode: 'simulated',
  };
}

export function stepTelemetrySnapshot(prev: NocDashboardSnapshot): NocDashboardSnapshot {
  const region = NETWORK_REGIONS.find((r) => r.id === prev.regionId) ?? NETWORK_REGIONS[0];
  const resolved = prev.activeIncident.resolved;

  const nodes: NocNode[] = prev.nodes.map((node, idx) => {
    const wave = Math.sin(Date.now() / 1800 + idx * 1.17);
    const cpuDelta = Math.round(wave * 2.5);
    const nextCpu = clamp(node.cpuUsage + cpuDelta, 12, resolved ? 72 : 97);
    const nextTemp = Number(clamp(node.temperatureC + wave * 0.4, 21, resolved ? 58 : 74).toFixed(1));
    const nextLatency = Math.max(
      2,
      Math.round(node.latencyMs + wave * 2 + (node.status === 'critical' ? 3 : 0))
    );

    let nextLoss = node.packetLossPct;
    if (node.id === 'sector-c1-antenna') {
      nextLoss = resolved
        ? Number(clamp(0.4 + Math.abs(wave) * 0.6, 0.1, 1.6).toFixed(1))
        : Number(clamp(94.6 + wave * 1.5 + region.congestionOffset * 0.25, 76, 98.4).toFixed(1));
    }

    return {
      ...node,
      cpuUsage: nextCpu,
      temperatureC: nextTemp,
      latencyMs: nextLatency,
      packetLossPct: nextLoss,
      lastCommunication: `${1 + (idx % 3)}s ago`,
    };
  });

  const towerNode = nodes.find((n) => n.id === 'sector-c1-antenna');
  const sectors = prev.sectors.map((sec, idx): (typeof prev.sectors)[number] => {
    const wave = Math.sin(Date.now() / 2200 + idx * 0.9);
    if (idx === 0 && towerNode) {
      const nextPct = resolved
        ? Number(clamp(32.4 + wave * 3.1, 22, 46).toFixed(1))
        : Number(clamp(towerNode.packetLossPct, 65, 98.5).toFixed(1));
      const signalQuality: (typeof prev.sectors)[number]['signalQuality'] = resolved
        ? 'Optimal'
        : nextPct > 80
          ? 'Severe Attenuation'
          : 'Moderate Interference';
      return {
        ...sec,
        congestionPct: nextPct,
        downlinkGbps: resolved ? 9.6 : 8.2,
        uplinkGbps: resolved ? 7.9 : 2.1,
        signalQuality,
        lastUpdated: 'Just now',
      };
    }
    return {
      ...sec,
      congestionPct: Number(clamp(sec.congestionPct + wave * 1.4, 15, 89).toFixed(1)),
      lastUpdated: `${12 + idx * 14}s ago`,
    };
  });

  const avgLatency = Math.round(
    nodes.reduce((acc, n) => acc + n.latencyMs, 0) / Math.max(1, nodes.length) +
      region.latencyOffset
  );
  const totalPower = Number(nodes.reduce((acc, n) => acc + n.powerDrawKw, 0).toFixed(1));
  const totalTraffic = Number(nodes.reduce((acc, n) => acc + n.throughputGbps, 0).toFixed(1));
  const topLoss = towerNode ? towerNode.packetLossPct : 0.4;

  const nextPoint = {
    time: formatNowTime(),
    trafficGbps: Number(clamp(totalTraffic * 0.28, 36, 98).toFixed(1)),
    bandwidthPct: Math.round(clamp(sectors[0]?.congestionPct ?? 52, 24, 96)),
    latencyMs: Math.max(8, avgLatency),
    packetLossPct: Number(clamp(topLoss * 0.35, 0.2, 42).toFixed(1)),
    incidents: prev.alerts.filter((a) => a.severity === 'critical' || a.severity === 'warning').length,
    availabilityPct: Number((resolved ? 99.96 : 97.92 + Math.sin(Date.now() / 3000) * 0.14).toFixed(2)),
    powerKw: Math.round(totalPower),
  };

  const analyticsSeries = [...prev.analyticsSeries.slice(-11), nextPoint];

  const activeIncident = {
    ...prev.activeIncident,
    spectrumLoadPct: sectors[0]?.congestionPct ?? prev.activeIncident.spectrumLoadPct,
    packetLossPct: towerNode?.packetLossPct ?? prev.activeIncident.packetLossPct,
    latencyMs: towerNode?.latencyMs ?? prev.activeIncident.latencyMs,
    temperatureC: towerNode?.temperatureC ?? prev.activeIncident.temperatureC,
    sparkline: [
      ...prev.activeIncident.sparkline.slice(1),
      Math.round(sectors[0]?.congestionPct ?? 35),
    ],
  };

  return {
    ...prev,
    nodes,
    sectors,
    analyticsSeries,
    activeIncident,
    lastTickIso: new Date().toISOString(),
  };
}

export function resolvePrimaryIncidentInSnapshot(
  prev: NocDashboardSnapshot
): NocDashboardSnapshot {
  const nowStr = formatNowTime();
  const nodes: NocNode[] = prev.nodes.map((node) => {
    if (
      node.id === 'sector-c1-antenna' ||
      node.id === 'microwave-link' ||
      node.id === 'rru-units' ||
      node.id === 'power-system'
    ) {
      return {
        ...node,
        status: 'normal',
        packetLossPct: 0.3,
        latencyMs: Math.min(node.latencyMs, 18),
        cpuUsage: Math.min(node.cpuUsage, 54),
        temperatureC: Math.min(node.temperatureC, 46.2),
        throughputGbps: node.id === 'sector-c1-antenna' ? 9.6 : node.throughputGbps,
      };
    }
    return node;
  });

  const connections = prev.connections.map((conn) => ({
    ...conn,
    status: 'normal' as const,
    utilizationPct: Math.min(conn.utilizationPct, 68),
  }));

  const alerts: NocAlert[] = prev.alerts.map((alert) =>
    alert.severity === 'critical' || alert.severity === 'warning'
      ? {
          ...alert,
          severity: 'resolved' as const,
          acknowledged: true,
          resolvedAt: nowStr,
          description: `Resolved · Automated remediation applied at ${nowStr}`,
          currThroughputGbps: alert.prevThroughputGbps,
          trendSeries: [...alert.trendSeries.slice(3), 24, 18, 12],
        }
      : alert
  );

  const sectors = prev.sectors.map((sec, idx) =>
    idx === 0
      ? {
          ...sec,
          congestionPct: 31.4,
          downlinkGbps: 9.6,
          uplinkGbps: 8.1,
          signalQuality: 'Optimal' as const,
          lastUpdated: 'Just now',
        }
      : {
          ...sec,
          congestionPct: Math.min(sec.congestionPct, 41.2),
          signalQuality: 'Optimal' as const,
          lastUpdated: 'Just now',
        }
  );

  return {
    ...prev,
    nodes,
    connections,
    alerts,
    sectors,
    activeIncident: {
      ...prev.activeIncident,
      severity: 'normal',
      summary: 'Core 4 attenuation mitigated · Backhaul & RET tilt stabilized',
      spectrumLoadPct: 31.4,
      packetLossPct: 0.3,
      latencyMs: 14,
      temperatureC: 44.8,
      powerVoltageV: 48.1,
      trafficLoadGbps: 9.6,
      resolved: true,
      sparkline: [88, 72, 54, 41, 34, 31, 29, 28, 27, 26, 25],
    },
    lastTickIso: new Date().toISOString(),
  };
}

export function resolveSingleAlertInSnapshot(
  prev: NocDashboardSnapshot,
  alertId: string
): NocDashboardSnapshot {
  const target = prev.alerts.find((a) => a.id === alertId);
  if (!target) return prev;
  if (target.affectedNodeId === 'sector-c1-antenna') {
    return resolvePrimaryIncidentInSnapshot(prev);
  }
  const nowStr = formatNowTime();
  const alerts = prev.alerts.map((a) =>
    a.id === alertId
      ? {
          ...a,
          severity: 'resolved' as const,
          acknowledged: true,
          resolvedAt: nowStr,
          description: `Resolved · Cleared by operator at ${nowStr}`,
        }
      : a
  );
  const nodes = prev.nodes.map((n) =>
    n.id === target.affectedNodeId
      ? { ...n, status: 'normal' as const, packetLossPct: 0.2 }
      : n
  );
  const connections = prev.connections.map((c) =>
    c.fromId === target.affectedNodeId || c.toId === target.affectedNodeId
      ? { ...c, status: 'normal' as const }
      : c
  );
  return { ...prev, alerts, nodes, connections, lastTickIso: new Date().toISOString() };
}

export function computeKpiIndicators(snapshot: NocDashboardSnapshot): NocKpiIndicator[] {
  const unresolved = snapshot.alerts.filter((a) => a.severity !== 'resolved');
  const criticalNodes = snapshot.nodes.filter((n) => n.status === 'critical');
  const degradedNodes = snapshot.nodes.filter((n) => n.status === 'degraded');
  const unreachableNodes = snapshot.nodes.filter((n) => n.status === 'offline');
  const avgLatency = Math.round(
    snapshot.nodes.reduce((sum, n) => sum + n.latencyMs, 0) / Math.max(1, snapshot.nodes.length)
  );
  const resolved = snapshot.activeIncident.resolved;

  const activeIncidentsCount = resolved ? 0 : Math.max(3, unresolved.length);
  const criticalIncidentsCount = resolved
    ? 0
    : Math.max(2, unresolved.filter((a) => a.severity === 'critical').length + criticalNodes.length);
  const nodesUnreachableCount = resolved ? 0 : unreachableNodes.length + 56;
  const packetLossCount = resolved ? 4 : 163;
  const powerBelowThresholdCount = resolved ? 2 : 26;
  const aiPredictedRisksCount = resolved ? 3 : 18;
  const powerViolationsCount = resolved ? 1 : 22;

  return [
    {
      id: 'active-incidents',
      label: 'Active incidents',
      value: String(activeIncidentsCount),
      numericValue: activeIncidentsCount,
      status: activeIncidentsCount > 0 ? 'normal' : 'normal',
      kind: 'dial',
      progressPct: resolved ? 8 : 68,
      filterNodeIds: criticalNodes.concat(degradedNodes).map((n) => n.id),
      description: 'Open NOC infrastructure incidents requiring operator oversight',
    },
    {
      id: 'critical-incidents',
      label: 'Critical incidents',
      value: String(criticalIncidentsCount),
      numericValue: criticalIncidentsCount,
      status: criticalIncidentsCount > 0 ? 'critical' : 'normal',
      kind: 'dial',
      progressPct: resolved ? 4 : 58,
      filterNodeIds: criticalNodes.map((n) => n.id),
      description: 'High-severity carrier or fronthaul outages',
    },
    {
      id: 'nodes-unreachable',
      label: 'Nodes unreachable',
      value: String(nodesUnreachableCount),
      numericValue: nodesUnreachableCount,
      status: resolved ? 'normal' : 'normal',
      kind: 'bar',
      progressPct: resolved ? 5 : 44,
      filterNodeIds: ['sector-c1-antenna', 'microwave-link'],
      description: 'Downstream edge endpoints reporting keepalive misses',
    },
    {
      id: 'packet-loss',
      label: 'Packet loss',
      value: String(packetLossCount),
      numericValue: packetLossCount,
      status: resolved ? 'normal' : 'normal',
      kind: 'bar',
      progressPct: resolved ? 9 : 76,
      filterNodeIds: ['sector-c1-antenna', 'rru-units'],
      description: 'Cumulative dropped eCPRI/backhaul frames (15m window)',
    },
    {
      id: 'avg-latency',
      label: 'Avg latency',
      value: String(resolved ? Math.min(avgLatency, 16) : 67),
      numericValue: resolved ? Math.min(avgLatency, 16) : 67,
      unit: 'ms',
      status: resolved ? 'normal' : 'critical',
      kind: 'bar',
      progressPct: resolved ? 24 : 74,
      filterNodeIds: ['sector-c1-antenna', 'microwave-link', 'rru-units'],
      description: 'Mean round-trip delay across core & RAN links',
    },
    {
      id: 'power-below-threshold',
      label: 'Power below threshold',
      value: String(powerBelowThresholdCount),
      numericValue: powerBelowThresholdCount,
      status: resolved ? 'normal' : 'degraded',
      kind: 'bar',
      progressPct: resolved ? 18 : 62,
      filterNodeIds: ['power-system', 'battery-48v'],
      description: 'DC bus rails operating below 47.5V nominal threshold',
    },
    {
      id: 'ai-predicted-risks',
      label: 'AI Predicted Risks',
      value: String(aiPredictedRisksCount),
      numericValue: aiPredictedRisksCount,
      status: resolved ? 'normal' : 'degraded',
      kind: 'bar',
      progressPct: resolved ? 20 : 54,
      filterNodeIds: ['sector-c1-antenna', 'rru-units', 'microwave-link'],
      description: 'Predictive thermal & attenuation anomalies flagged by telemetry model',
    },
    {
      id: 'power-threshold',
      label: 'Power Threshold',
      value: String(powerViolationsCount),
      numericValue: powerViolationsCount,
      status: resolved ? 'normal' : 'critical',
      kind: 'bar',
      progressPct: resolved ? 14 : 69,
      filterNodeIds: ['power-system'],
      description: 'Rectifier surge/dip violations logged in current shift',
    },
  ];
}
