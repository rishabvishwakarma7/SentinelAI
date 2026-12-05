import { Cpu, Crosshair, HardDrive, Network, Radio, Thermometer, X, Zap } from 'lucide-react';
import type { NocConnection, NocNode } from '../../types/noc.ts';
import { NetworkConnection } from './NetworkConnection.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface DeviceInformationPopupProps {
  node: NocNode | null;
  allNodes: NocNode[];
  connections: NocConnection[];
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onFocusCamera: (nodeId: string) => void;
}

export function DeviceInformationPopup({
  node,
  allNodes,
  connections,
  onClose,
  onSelectNode,
  onFocusCamera,
}: DeviceInformationPopupProps) {
  if (!node) return null;

  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const incidentConnections = connections.filter(
    (c) => c.fromId === node.id || c.toId === node.id
  );

  return (
    <aside className="pointer-events-auto fixed right-16 top-[68px] z-30 w-[332px] max-h-[calc(100vh-140px)] overflow-y-auto rounded-xl bg-[#2E2E2E]/95 border border-white/14 p-4 shadow-[0_22px_52px_rgba(0,0,0,0.62)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <StatusBadge status={node.status} />
            <span className="rounded bg-[#3D3D3D] px-1.5 py-0.5 text-[10px] text-[#B9B9B9]">
              Simulated Telemetry
            </span>
          </div>
          <h3 className="mt-1.5 font-display text-base font-semibold text-[#F4F4F4]">
            {node.name}
          </h3>
          <p className="text-[11px] text-[#B9B9B9]">{node.typeLabel}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close device information"
          className="rounded-lg p-1 text-[#858585] hover:bg-white/5 hover:text-[#F4F4F4] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Identity Metadata */}
      <div className="mt-3 rounded-lg bg-[#252525]/90 border border-white/8 p-2.5 text-[11px] space-y-1">
        <div className="flex justify-between">
          <span className="text-[#858585]">IP Address</span>
          <span className="font-mono text-[#F4F4F4] tabular-nums">{node.ipAddress}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#858585]">Sector / Rack ID</span>
          <span className="font-mono text-[#F4B65D] tabular-nums">{node.sectorId}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#858585]">Hardware</span>
          <span className="text-[#F4F4F4] truncate max-w-[180px]">{node.vendorModel}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#858585]">Last Telemetry</span>
          <span className="font-mono text-[#65D6A0] tabular-nums">{node.lastCommunication}</span>
        </div>
      </div>

      {/* Telemetry Metrics Grid */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-[#383838] border border-white/8 p-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[#B9B9B9]">
            <Cpu className="h-3 w-3 text-[#F4B65D]" />
            <span>CPU Utilization</span>
          </div>
          <div className="mt-1 font-display text-base font-semibold text-[#F4F4F4] tabular-nums">
            {node.cpuUsage}%
          </div>
        </div>

        <div className="rounded-lg bg-[#383838] border border-white/8 p-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[#B9B9B9]">
            <HardDrive className="h-3 w-3 text-[#6FB9E8]" />
            <span>Memory Usage</span>
          </div>
          <div className="mt-1 font-display text-base font-semibold text-[#F4F4F4] tabular-nums">
            {node.memoryUsage}%
          </div>
        </div>

        <div className="rounded-lg bg-[#383838] border border-white/8 p-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[#B9B9B9]">
            <Thermometer className="h-3 w-3 text-[#ED666C]" />
            <span>Chassis Temp</span>
          </div>
          <div className="mt-1 font-display text-base font-semibold text-[#F4F4F4] tabular-nums">
            {node.temperatureC.toFixed(1)} °C
          </div>
        </div>

        <div className="rounded-lg bg-[#383838] border border-white/8 p-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[#B9B9B9]">
            <Radio className="h-3 w-3 text-[#65D6A0]" />
            <span>Signal Strength</span>
          </div>
          <div className="mt-1 font-display text-base font-semibold text-[#F4F4F4] tabular-nums">
            {node.signalStrengthDbm} dBm
          </div>
        </div>
      </div>

      {/* Power & Latency Strip */}
      <div className="mt-2 flex items-center justify-between rounded-lg bg-[#383838] border border-white/8 px-3 py-2 text-[11px] font-mono tabular-nums">
        <span className="flex items-center gap-1 text-[#E9C27A]">
          <Zap className="h-3.5 w-3.5" />
          {node.powerDrawKw} kW
        </span>
        <span className="text-[#B9B9B9]">Latency {node.latencyMs} ms</span>
        <span className={node.packetLossPct > 5 ? 'text-[#ED666C]' : 'text-[#65D6A0]'}>
          Loss {node.packetLossPct}%
        </span>
      </div>

      {/* Connected Components */}
      <div className="mt-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#B9B9B9]">
          <span className="flex items-center gap-1.5">
            <Network className="h-3.5 w-3.5 text-[#F4B65D]" />
            Connected Components ({node.connectedNodeIds.length})
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {node.connectedNodeIds.map((peerId) => {
            const peer = nodeMap.get(peerId);
            if (!peer) return null;
            return (
              <button
                key={peerId}
                type="button"
                onClick={() => onSelectNode(peerId)}
                className="rounded-md bg-[#3D3D3D] hover:bg-[#505050] border border-white/10 px-2 py-1 text-[10px] font-medium text-[#F4F4F4] transition-colors"
              >
                {peer.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Links */}
      {incidentConnections.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <div className="text-[11px] font-medium text-[#B9B9B9]">
            Active Transmission Paths ({incidentConnections.length})
          </div>
          {incidentConnections.slice(0, 4).map((conn) => (
            <NetworkConnection
              key={conn.id}
              connection={conn}
              onSelectNode={(id) => onSelectNode(id === node.id ? conn.toId : id)}
            />
          ))}
        </div>
      )}

      {/* Focus Camera Action */}
      <button
        type="button"
        onClick={() => onFocusCamera(node.id)}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#F4B65D]/18 hover:bg-[#F4B65D]/28 border border-[#F4B65D]/45 py-2 text-xs font-medium text-[#F4B65D] transition-colors"
      >
        <Crosshair className="h-3.5 w-3.5" />
        <span>Center Camera on Unit</span>
      </button>
    </aside>
  );
}
