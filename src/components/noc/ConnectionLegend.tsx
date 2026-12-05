export function ConnectionLegend() {
  return (
    <div className="pointer-events-auto hidden md:flex items-start gap-6 rounded-xl bg-[#2B2B2B]/85 border border-white/10 px-4 py-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.4)]">
      <div>
        <div className="text-[10px] font-semibold text-[#B9B9B9] mb-1.5">Connection Type</div>
        <ul className="space-y-1 text-[10px] text-[#F4F4F4] tracking-wide uppercase">
          <li className="flex items-center gap-2">
            <span className="h-[2px] w-4 bg-[#F4B65D]" />
            <span>Primary Connection</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="w-4 border-b-2 border-dashed border-[#D6A76B]" />
            <span>Backup Connection</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-[2px] w-4 bg-[#E9C27A]" />
            <span>Power Connection</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-[2px] w-4 bg-[#D6D0B8]" />
            <span>Fiber Connection</span>
          </li>
        </ul>
      </div>

      <div className="border-l border-white/10 pl-5">
        <div className="text-[10px] font-semibold text-[#B9B9B9] mb-1.5">Status Legend</div>
        <ul className="space-y-1 text-[10px] text-[#F4F4F4] tracking-wide uppercase">
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#65D6A0]" />
            <span>Normal</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#F2B84B]" />
            <span>Degraded</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#ED666C]" />
            <span>Critical</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#777777]" />
            <span>Offline</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
