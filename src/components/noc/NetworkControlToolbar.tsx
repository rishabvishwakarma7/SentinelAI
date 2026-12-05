import { useState } from 'react';
import { Layers, Maximize2, Minimize2, Minus, Plus, RotateCcw } from 'lucide-react';
import type { CameraProjectionMode, LayerVisibilityState } from '../../types/noc.ts';

interface NetworkControlToolbarProps {
  projectionMode: CameraProjectionMode;
  onChangeProjection: (mode: CameraProjectionMode) => void;
  layers: LayerVisibilityState;
  onToggleLayer: (key: keyof LayerVisibilityState) => void;
  onResetCamera: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

const LAYER_LABELS: Array<{ key: keyof LayerVisibilityState; label: string; color: string }> = [
  { key: 'primary', label: 'Primary Links', color: '#F4B65D' },
  { key: 'backup', label: 'Backup Links', color: '#D6A76B' },
  { key: 'power', label: 'Power Feeders', color: '#E9C27A' },
  { key: 'fiber', label: 'Fiber Conduits', color: '#D6D0B8' },
  { key: 'pulses', label: 'Packet Pulses', color: '#FFF0C2' },
  { key: 'labels', label: 'Node Labels', color: '#F4F4F4' },
];

export function NetworkControlToolbar({
  projectionMode,
  onChangeProjection,
  layers,
  onToggleLayer,
  onResetCamera,
  onZoomIn,
  onZoomOut,
  isFullscreen,
  onToggleFullscreen,
}: NetworkControlToolbarProps) {
  const [layersOpen, setLayersOpen] = useState(false);

  return (
    <div className="pointer-events-auto fixed right-3.5 top-20 z-20 flex flex-col items-end gap-2">
      {/* 2D / 3D Switcher Pill */}
      <div className="flex flex-col overflow-hidden rounded-xl bg-[#2E2E2E]/92 border border-white/12 p-1 shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={() => onChangeProjection('2d')}
          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
            projectionMode === '2d'
              ? 'bg-[#F4F4F4] text-[#252525]'
              : 'text-[#B9B9B9] hover:text-[#F4F4F4]'
          }`}
        >
          2D
        </button>
        <button
          type="button"
          onClick={() => onChangeProjection('3d')}
          className={`mt-0.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
            projectionMode === '3d'
              ? 'bg-[#F4F4F4] text-[#252525]'
              : 'text-[#B9B9B9] hover:text-[#F4F4F4]'
          }`}
        >
          3D
        </button>
      </div>

      {/* Tools Stack */}
      <div className="relative flex flex-col overflow-hidden rounded-xl bg-[#2E2E2E]/92 border border-white/12 p-1 shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={() => setLayersOpen((o) => !o)}
          title="Toggle Infrastructure Layers"
          className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
            layersOpen ? 'bg-[#505050] text-[#F4B65D]' : 'text-[#B9B9B9] hover:bg-[#414141] hover:text-[#F4F4F4]'
          }`}
        >
          <Layers className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          title="Reset Camera View"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#B9B9B9] hover:bg-[#414141] hover:text-[#F4F4F4] transition-colors"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#B9B9B9] hover:bg-[#414141] hover:text-[#F4F4F4] transition-colors"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>

        <div className="my-1 h-px w-full bg-white/10" />

        <button
          type="button"
          onClick={onZoomOut}
          title="Zoom Out"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#B9B9B9] hover:bg-[#414141] hover:text-[#F4F4F4] transition-colors"
        >
          <Minus className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onZoomIn}
          title="Zoom In"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#B9B9B9] hover:bg-[#414141] hover:text-[#F4F4F4] transition-colors"
        >
          <Plus className="h-4 w-4" />
        </button>

        {/* Layer Visibility Popover */}
        {layersOpen && (
          <div className="absolute right-12 top-0 z-40 w-48 rounded-xl bg-[#353535] border border-white/14 p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
            <div className="pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#858585]">
              Visibility Layers
            </div>
            <div className="space-y-1">
              {LAYER_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-xs text-[#F4F4F4] hover:bg-[#454545]"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[11px]">{item.label}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={layers[item.key]}
                    onChange={() => onToggleLayer(item.key)}
                    className="h-3.5 w-3.5 accent-[#F4B65D]"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
