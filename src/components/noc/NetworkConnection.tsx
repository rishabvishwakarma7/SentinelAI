import type { ConnectionType, NocConnection } from '../../types/noc.ts';

interface NetworkConnectionBadgeProps {
  connection: NocConnection;
  onSelectNode?: (nodeId: string) => void;
}

const CONNECTION_COLORS: Record<ConnectionType, string> = {
  primary: '#F4B65D',
  backup: '#D6A76B',
  power: '#E9C27A',
  fiber: '#D6D0B8',
};

export function NetworkConnection({ connection, onSelectNode }: NetworkConnectionBadgeProps) {
  const color = CONNECTION_COLORS[connection.type];
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-[#353535]/90 border border-white/10 px-3 py-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="h-0.5 w-5 shrink-0 rounded-full"
          style={{
            backgroundColor: color,
            borderBottom: connection.type === 'backup' ? `2px dashed ${color}` : undefined,
          }}
        />
        <div className="min-w-0">
          <div className="text-[#F4F4F4] font-medium truncate">{connection.label}</div>
          <div className="text-[11px] text-[#B9B9B9] font-mono tabular-nums">
            {connection.bandwidthGbps} Gbps · {connection.utilizationPct}% load · {connection.latencyMs} ms
          </div>
        </div>
      </div>
      {onSelectNode && (
        <button
          type="button"
          onClick={() => onSelectNode(connection.fromId)}
          className="shrink-0 rounded px-2 py-0.5 text-[11px] font-medium text-[#F4B65D] hover:bg-white/5 border border-[#F4B65D]/30 transition-colors"
        >
          Inspect
        </button>
      )}
    </div>
  );
}
