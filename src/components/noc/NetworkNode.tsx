import type { NocNode } from '../../types/noc.ts';

interface NetworkNodeLabelProps {
  node: NocNode;
  screenX: number;
  screenY: number;
  visible: boolean;
  isSelected: boolean;
  isHovered: boolean;
  onSelect: (nodeId: string) => void;
  onHover: (nodeId: string | null) => void;
}

const STATUS_DOT_COLOR: Record<NocNode['status'], string> = {
  normal: 'bg-[#65D6A0]',
  degraded: 'bg-[#F2B84B]',
  critical: 'bg-[#ED666C]',
  offline: 'bg-[#777777]',
};

export function NetworkNode({
  node,
  screenX,
  screenY,
  visible,
  isSelected,
  isHovered,
  onSelect,
  onHover,
}: NetworkNodeLabelProps) {
  if (!visible || node.kind === 'cell-tower') {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(node.id)}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      style={{
        transform: `translate3d(${Math.round(screenX)}px, ${Math.round(screenY)}px, 0) translate(-50%, 0)`,
      }}
      className={`noc-label-tag pointer-events-auto absolute top-0 left-0 z-10 flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium tracking-tight whitespace-nowrap transition-colors duration-150 ${
        isSelected
          ? 'bg-[#505050]/95 text-[#F4F4F4] border border-[#F4B65D]/70 shadow-[0_6px_18px_rgba(0,0,0,0.45)]'
          : isHovered
            ? 'bg-[#4A4A4A]/92 text-[#F4F4F4] border border-white/25 shadow-[0_6px_16px_rgba(0,0,0,0.4)]'
            : 'bg-[#353535]/88 text-[#F4F4F4]/95 border border-white/12 shadow-[0_4px_12px_rgba(0,0,0,0.35)]'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${STATUS_DOT_COLOR[node.status]}`} />
      <span>{node.shortLabel}</span>
    </button>
  );
}
