import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Radio } from 'lucide-react';
import type { User } from 'firebase/auth';
import { NETWORK_REGIONS, OPERATIONS_CENTERS } from '../../data/nocTopologyData.ts';
import {
  computeKpiIndicators,
  createInitialSnapshot,
  resolvePrimaryIncidentInSnapshot,
  resolveSingleAlertInSnapshot,
  stepTelemetrySnapshot,
} from '../../services/nocTelemetryService.ts';
import type {
  CameraProjectionMode,
  LayerVisibilityState,
  NocDashboardSnapshot,
  NocKpiIndicator,
  NodeHealthStatus,
} from '../../types/noc.ts';
import type { ToastMessage } from '../../types/sentinel.ts';
import { AIIncidentPopup } from './AIIncidentPopup.tsx';
import { ConnectionLegend } from './ConnectionLegend.tsx';
import { DeviceInformationPopup } from './DeviceInformationPopup.tsx';
import { NetworkAlertsPanel } from './NetworkAlertsPanel.tsx';
import { NetworkAnalyticsPanel } from './NetworkAnalyticsPanel.tsx';
import { NetworkControlToolbar } from './NetworkControlToolbar.tsx';
import { NetworkDigitalTwin, type CameraActionSignal } from './NetworkDigitalTwin.tsx';
import { NetworkIndicatorsPanel } from './NetworkIndicatorsPanel.tsx';
import { SpectrumCongestionPanel } from './SpectrumCongestionPanel.tsx';
import { TopNavigation } from './TopNavigation.tsx';

interface NocDashboardViewProps {
  orgId: string;
  actorUid: string;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenSocConsole: () => void;
  onNotify: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

export function NocDashboardView({
  orgId,
  actorUid,
  user,
  onSignIn,
  onSignOut,
  onOpenSocConsole,
  onNotify,
}: NocDashboardViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [snapshot, setSnapshot] = useState<NocDashboardSnapshot>(() =>
    createInitialSnapshot('ops-primary', 'us-east-metro')
  );
  const [sectorIndex, setSectorIndex] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [activeIndicatorId, setActiveIndicatorId] = useState<string | null>(null);
  const [projectionMode, setProjectionMode] = useState<CameraProjectionMode>('3d');
  const [layers, setLayers] = useState<LayerVisibilityState>({
    primary: true,
    backup: true,
    power: true,
    fiber: true,
    labels: true,
    pulses: true,
  });
  const [cameraSignal, setCameraSignal] = useState<CameraActionSignal | null>(null);
  const [towerAnchor, setTowerAnchor] = useState<{ x: number; y: number } | null>(null);
  const [incidentPopupVisible, setIncidentPopupVisible] = useState(true);
  const [analyticsExpanded, setAnalyticsExpanded] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Auto-refresh & real-time stream controls
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [secondsRemaining, setSecondsRemaining] = useState(30);
  const [simulationSpeed, setSimulationSpeed] = useState<'normal' | 'fast'>('normal');

  // Continuous live simulated telemetry stream
  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const intervalMs = simulationSpeed === 'fast' ? 1200 : 3200;
    const timer = window.setInterval(() => {
      setSnapshot((prev) => stepTelemetrySnapshot(prev));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoRefreshEnabled, simulationSpeed]);

  // 30-second countdown indicator
  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const timer = window.setInterval(() => {
      setSecondsRemaining((sec) => {
        if (sec <= 1) {
          setSnapshot((prev) => stepTelemetrySnapshot(prev));
          return 30;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshEnabled]);

  // Sync browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const kpiIndicators = useMemo(() => computeKpiIndicators(snapshot), [snapshot]);

  const networkHealthStatus: NodeHealthStatus = useMemo(() => {
    if (snapshot.nodes.some((n) => n.status === 'critical')) return 'degraded';
    if (snapshot.nodes.some((n) => n.status === 'degraded')) return 'degraded';
    return 'normal';
  }, [snapshot.nodes]);

  const selectedNode = useMemo(
    () => snapshot.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [snapshot.nodes, selectedNodeId]
  );

  const emitCameraSignal = useCallback(
    (type: CameraActionSignal['type'], nodeId?: string) => {
      setCameraSignal({ type, nodeId, nonce: Date.now() + Math.random() });
    },
    []
  );

  const handleSelectCenter = (centerId: string) => {
    setSnapshot((prev) => ({ ...prev, operationsCenterId: centerId }));
    const center = OPERATIONS_CENTERS.find((c) => c.id === centerId);
    if (center) {
      onNotify('info', `Switched to ${center.name}`, `${center.membersCount} active operators`);
    }
  };

  const handleSelectRegion = (regionId: string) => {
    setSnapshot((prev) => stepTelemetrySnapshot({ ...prev, regionId }));
    const reg = NETWORK_REGIONS.find((r) => r.id === regionId);
    if (reg) {
      onNotify('info', `Region switched to ${reg.name}`, `Telemetry offset synced (${reg.code})`);
    }
  };

  const handleFocusNode = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      emitCameraSignal('focus-node', nodeId);
      if (nodeId === 'sector-c1-antenna') {
        setIncidentPopupVisible(true);
      }
    },
    [emitCameraSignal]
  );

  const handleSelect3DNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    if (nodeId === 'sector-c1-antenna') {
      setIncidentPopupVisible(true);
    }
  }, []);

  const handleResolvePrimaryIncident = () => {
    setSnapshot((prev) => resolvePrimaryIncidentInSnapshot(prev));
    onNotify(
      'success',
      'Sector C1 Incident Resolved',
      'Retilt lock & backup DWDM path stabilized simulated telemetry.'
    );
  };

  const handleResolveSingleAlert = (alertId: string) => {
    setSnapshot((prev) => resolveSingleAlertInSnapshot(prev, alertId));
    onNotify('success', 'Alert Cleared', 'Node status restored in digital twin.');
  };

  const handleSelectIndicator = (indicator: NocKpiIndicator) => {
    setActiveIndicatorId((prev) => (prev === indicator.id ? null : indicator.id));
    if (indicator.filterNodeIds.length > 0) {
      handleFocusNode(indicator.filterNodeIds[0]);
    }
  };

  const handleToggleLayer = (key: keyof LayerVisibilityState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleFullscreen = () => {
    const el = rootRef.current ?? document.documentElement;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {
        onNotify('warning', 'Fullscreen unavailable', 'Browser blocked fullscreen mode inside iframe.');
      });
    } else {
      void document.exitFullscreen?.();
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative h-screen w-screen overflow-hidden bg-[#252525] text-[#F4F4F4] select-none"
    >
      {/* Central Full-Viewport 3D Digital Twin */}
      <div className="absolute inset-0 z-0">
        <NetworkDigitalTwin
          nodes={snapshot.nodes}
          connections={snapshot.connections}
          selectedNodeId={selectedNodeId}
          hoveredNodeId={hoveredNodeId}
          projectionMode={projectionMode}
          layers={layers}
          cameraSignal={cameraSignal}
          onSelectNode={handleSelect3DNode}
          onHoverNode={setHoveredNodeId}
          onTowerScreenAnchorChange={setTowerAnchor}
        />
      </div>

      {/* Top Navigation Bar */}
      <TopNavigation
        operationsCenters={OPERATIONS_CENTERS}
        selectedCenterId={snapshot.operationsCenterId}
        onSelectCenter={handleSelectCenter}
        regions={NETWORK_REGIONS}
        selectedRegionId={snapshot.regionId}
        onSelectRegion={handleSelectRegion}
        nodes={snapshot.nodes}
        alerts={snapshot.alerts}
        networkHealthStatus={networkHealthStatus}
        autoRefreshEnabled={autoRefreshEnabled}
        secondsRemaining={secondsRemaining}
        onToggleAutoRefresh={() => setAutoRefreshEnabled((v) => !v)}
        onFocusNode={handleFocusNode}
        onOpenAnalytics={() => setAnalyticsExpanded(true)}
        onOpenSocConsole={onOpenSocConsole}
        user={user}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
        simulationSpeed={simulationSpeed}
        onChangeSimulationSpeed={setSimulationSpeed}
      />

      {/* Mobile/Compact Sidebar Toggle */}
      <button
        type="button"
        onClick={() => setSidebarOpen((o) => !o)}
        title={sidebarOpen ? 'Hide Telemetry Sidebar' : 'Show Telemetry Sidebar'}
        className="pointer-events-auto fixed left-3.5 bottom-3.5 z-30 flex items-center gap-1.5 rounded-xl bg-[#2E2E2E]/92 hover:bg-[#414141] border border-white/12 px-3 py-2 text-xs font-medium text-[#F4F4F4] shadow-[0_10px_26px_rgba(0,0,0,0.45)] lg:hidden"
      >
        {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
        <span>{sidebarOpen ? 'Hide Panels' : 'Telemetry'}</span>
      </button>

      {/* Left Monitoring Sidebar: 3 Floating Panels */}
      {sidebarOpen && (
        <aside className="pointer-events-auto fixed left-3.5 top-[64px] bottom-3.5 z-20 flex w-[312px] max-w-[calc(100vw-28px)] flex-col gap-2.5 overflow-y-auto pr-1">
          <SpectrumCongestionPanel
            sectors={snapshot.sectors}
            activeIndex={sectorIndex}
            onChangeIndex={setSectorIndex}
            onRefresh={() => {
              setSnapshot((prev) => stepTelemetrySnapshot(prev));
              setSecondsRemaining(30);
            }}
            onSelectSectorNode={handleFocusNode}
          />

          <NetworkAlertsPanel
            alerts={snapshot.alerts}
            onFocusNode={handleFocusNode}
            onResolveAlert={handleResolveSingleAlert}
          />

          <NetworkIndicatorsPanel
            indicators={kpiIndicators}
            activeIndicatorId={activeIndicatorId}
            onSelectIndicator={handleSelectIndicator}
            onOpenAnalytics={() => setAnalyticsExpanded((v) => !v)}
          />
        </aside>
      )}

      {/* Floating AI Incident Detection Popup near Central Cell Tower */}
      <AIIncidentPopup
        incident={snapshot.activeIncident}
        anchor={towerAnchor}
        visible={incidentPopupVisible}
        orgId={orgId}
        actorUid={actorUid}
        onClose={() => setIncidentPopupVisible(false)}
        onResolve={handleResolvePrimaryIncident}
      />

      {/* Reopen AI Incident Chip when dismissed */}
      {!incidentPopupVisible && (
        <button
          type="button"
          onClick={() => setIncidentPopupVisible(true)}
          className="pointer-events-auto fixed left-[344px] top-[72px] z-20 hidden lg:flex items-center gap-2 rounded-lg bg-[#2E2E2E]/92 hover:bg-[#414141] border border-white/12 px-3 py-1.5 text-xs font-medium text-[#F4F4F4] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        >
          <Radio
            className={`h-3.5 w-3.5 ${
              snapshot.activeIncident.resolved ? 'text-[#65D6A0]' : 'text-[#ED666C]'
            }`}
          />
          <span>{snapshot.activeIncident.title}</span>
        </button>
      )}

      {/* Right-Side Node Inspection Drawer */}
      <DeviceInformationPopup
        node={selectedNode}
        allNodes={snapshot.nodes}
        connections={snapshot.connections}
        onClose={() => setSelectedNodeId(null)}
        onSelectNode={(id) => handleFocusNode(id)}
        onFocusCamera={(id) => emitCameraSignal('focus-node', id)}
      />

      {/* Right-Edge Floating 3D Control Toolbar */}
      <NetworkControlToolbar
        projectionMode={projectionMode}
        onChangeProjection={(mode) => {
          setProjectionMode(mode);
          onNotify('info', `Switched to ${mode.toUpperCase()} Projection`);
        }}
        layers={layers}
        onToggleLayer={handleToggleLayer}
        onResetCamera={() => emitCameraSignal('reset')}
        onZoomIn={() => emitCameraSignal('zoom-in')}
        onZoomOut={() => emitCameraSignal('zoom-out')}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
      />

      {/* Bottom Dock: Analytics Drawer & Connection/Status Legend */}
      <div className="pointer-events-none fixed bottom-3.5 left-[340px] right-3.5 z-20 flex items-end justify-between gap-3">
        <NetworkAnalyticsPanel
          series={snapshot.analyticsSeries}
          expanded={analyticsExpanded}
          onToggleExpanded={() => setAnalyticsExpanded((v) => !v)}
        />
        <ConnectionLegend />
      </div>
    </div>
  );
}
