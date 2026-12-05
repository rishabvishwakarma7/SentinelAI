import { useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  ChevronDown,
  Globe,
  HelpCircle,
  LayoutGrid,
  LogIn,
  LogOut,
  Search,
  Settings,
  ShieldAlert,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  NetworkRegionOption,
  NocAlert,
  NocNode,
  NodeHealthStatus,
  OperationsCenterOption,
} from '../../types/noc.ts';
import { NetworkHealthIndicator } from './NetworkHealthIndicator.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface TopNavigationProps {
  operationsCenters: OperationsCenterOption[];
  selectedCenterId: string;
  onSelectCenter: (id: string) => void;
  regions: NetworkRegionOption[];
  selectedRegionId: string;
  onSelectRegion: (id: string) => void;
  nodes: NocNode[];
  alerts: NocAlert[];
  networkHealthStatus: NodeHealthStatus;
  autoRefreshEnabled: boolean;
  secondsRemaining: number;
  onToggleAutoRefresh: () => void;
  onFocusNode: (nodeId: string) => void;
  onOpenAnalytics: () => void;
  onOpenSocConsole: () => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  simulationSpeed: 'normal' | 'fast';
  onChangeSimulationSpeed: (speed: 'normal' | 'fast') => void;
}

export function TopNavigation({
  operationsCenters,
  selectedCenterId,
  onSelectCenter,
  regions,
  selectedRegionId,
  onSelectRegion,
  nodes,
  alerts,
  networkHealthStatus,
  autoRefreshEnabled,
  secondsRemaining,
  onToggleAutoRefresh,
  onFocusNode,
  onOpenAnalytics,
  onOpenSocConsole,
  user,
  onSignIn,
  onSignOut,
  simulationSpeed,
  onChangeSimulationSpeed,
}: TopNavigationProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [openMenu, setOpenMenu] = useState<
    null | 'launcher' | 'center' | 'region' | 'notifications' | 'settings' | 'help' | 'profile'
  >(null);

  const activeCenter =
    operationsCenters.find((c) => c.id === selectedCenterId) ?? operationsCenters[0];
  const activeRegion = regions.find((r) => r.id === selectedRegionId) ?? regions[0];

  const unresolvedAlerts = useMemo(
    () => alerts.filter((a) => a.severity !== 'resolved'),
    [alerts]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const nodeHits = nodes
      .filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          n.ipAddress.toLowerCase().includes(q) ||
          n.sectorId.toLowerCase().includes(q) ||
          n.typeLabel.toLowerCase().includes(q)
      )
      .slice(0, 5)
      .map((n) => ({
        id: n.id,
        title: n.name,
        subtitle: `${n.ipAddress} · ${n.sectorId} · ${n.status.toUpperCase()}`,
        nodeId: n.id,
      }));
    const alertHits = alerts
      .filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.affectedNodeName.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: `${a.affectedNodeName} · ${a.timestamp}`,
        nodeId: a.affectedNodeId,
      }));
    return [...nodeHits, ...alertHits];
  }, [searchQuery, nodes, alerts]);

  const toggleMenu = (
    menu: 'launcher' | 'center' | 'region' | 'notifications' | 'settings' | 'help' | 'profile'
  ) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  return (
    <header className="pointer-events-auto relative z-30 flex items-center justify-between gap-2.5 px-3.5 py-2.5 bg-[#2B2B2B]/90 border-b border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
      {/* Left: App launcher, Brand, Center & Region Selectors */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('launcher')}
            title="Switch between 3D NOC Twin and SentinelAI SOC Forensics"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3A3A3A] hover:bg-[#4A4A4A] border border-white/10 text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors shrink-0"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          {openMenu === 'launcher' && (
            <div className="absolute left-0 top-10 z-50 w-64 rounded-xl bg-[#353535] border border-white/12 p-2 shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#858585]">
                SentinelAI Workspaces
              </p>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="mt-1 flex w-full items-center justify-between rounded-lg bg-[#4A4A4A] px-2.5 py-2 text-left text-xs text-[#F4F4F4]"
              >
                <span className="flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 text-[#F4B65D]" />
                  <span>3D NOC Digital Twin</span>
                </span>
                <span className="text-[10px] text-[#65D6A0]">Active</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenSocConsole();
                }}
                className="mt-1 flex w-full items-center justify-between rounded-lg hover:bg-[#454545] px-2.5 py-2 text-left text-xs text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#6FB9E8]" />
                  <span>SOC Forensics & PCAP Lab</span>
                </span>
                <span className="text-[10px] text-[#858585]">Open</span>
              </button>
            </div>
          )}
        </div>

        {/* Brand mark */}
        <div className="flex items-center gap-2 pr-1 whitespace-nowrap shrink-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#ED666C] via-[#F4B65D] to-[#65D6A0] p-[2px]">
            <div className="flex h-full w-full items-center justify-center rounded-full bg-[#252525]">
              <span className="h-2 w-2 rounded-full bg-[#F4B65D]" />
            </div>
          </div>
          <div className="flex flex-col">
            <span className="font-display text-sm font-semibold tracking-tight text-[#F4F4F4] leading-none">
              SentinelAI
            </span>
            <span className="text-[10px] text-[#858585] leading-tight">
              NOC Twin · Simulated Telemetry
            </span>
          </div>
        </div>

        {/* Operations Center Selector */}
        <div className="relative hidden md:block">
          <button
            type="button"
            onClick={() => toggleMenu('center')}
            className="flex items-center gap-2 rounded-lg bg-[#353535] hover:bg-[#454545] border border-white/10 px-2.5 py-1.5 text-xs text-[#F4F4F4] transition-colors whitespace-nowrap shrink-0"
          >
            <span className="font-medium">{activeCenter.name}</span>
            <span className="rounded bg-[#252525] px-1.5 py-0.5 text-[10px] text-[#B9B9B9] tabular-nums">
              {activeCenter.membersCount} operators
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[#858585]" />
          </button>
          {openMenu === 'center' && (
            <div className="absolute left-0 top-10 z-50 w-64 rounded-xl bg-[#353535] border border-white/12 p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
              {operationsCenters.map((center) => (
                <button
                  key={center.id}
                  type="button"
                  onClick={() => {
                    onSelectCenter(center.id);
                    setOpenMenu(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    center.id === selectedCenterId
                      ? 'bg-[#505050] text-[#F4F4F4]'
                      : 'text-[#B9B9B9] hover:bg-[#414141] hover:text-[#F4F4F4]'
                  }`}
                >
                  <div>
                    <div className="font-medium">{center.name}</div>
                    <div className="text-[10px] text-[#858585]">Shift lead: {center.shiftLead}</div>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-[#F4B65D]">
                    {center.membersCount}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Network Region Selector */}
        <div className="relative hidden lg:block">
          <button
            type="button"
            onClick={() => toggleMenu('region')}
            className="flex items-center gap-1.5 rounded-lg bg-[#353535] hover:bg-[#454545] border border-white/10 px-2.5 py-1.5 text-xs text-[#F4F4F4] transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="h-3.5 w-3.5 text-[#F4B65D]" />
            <span>{activeRegion.code}</span>
            <span className="text-[#858585]">· {activeRegion.name}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#858585]" />
          </button>
          {openMenu === 'region' && (
            <div className="absolute left-0 top-10 z-50 w-56 rounded-xl bg-[#353535] border border-white/12 p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
              {regions.map((region) => (
                <button
                  key={region.id}
                  type="button"
                  onClick={() => {
                    onSelectRegion(region.id);
                    setOpenMenu(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    region.id === selectedRegionId
                      ? 'bg-[#505050] text-[#F4F4F4]'
                      : 'text-[#B9B9B9] hover:bg-[#414141] hover:text-[#F4F4F4]'
                  }`}
                >
                  <span>{region.name}</span>
                  <span className="font-mono text-[10px] text-[#F4B65D]">{region.code}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center: Global Search */}
      <div className="relative flex-1 max-w-xs min-w-[140px]">
        <div className="flex items-center gap-2 rounded-lg bg-[#353535] border border-white/10 px-2.5 py-1.5 focus-within:border-[#F4B65D]/60">
          <Search className="h-3.5 w-3.5 text-[#858585] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
            placeholder="Search nodes, IPs, alerts..."
            className="w-full bg-transparent text-xs text-[#F4F4F4] placeholder-[#858585] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[#858585] hover:text-[#F4F4F4]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {searchFocused && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-10 z-50 rounded-xl bg-[#353535] border border-white/12 p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
            {searchResults.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#858585]">No matching infrastructure nodes.</p>
            ) : (
              searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={() => {
                    onFocusNode(item.nodeId);
                    setSearchQuery('');
                  }}
                  className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-[#454545] transition-colors"
                >
                  <span className="text-xs font-medium text-[#F4F4F4]">{item.title}</span>
                  <span className="text-[10px] text-[#B9B9B9] font-mono">{item.subtitle}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Right: Operational Badges + Utility Icons + Profile */}
      <div className="flex items-center gap-2 shrink-0">
        <NetworkHealthIndicator
          status={networkHealthStatus}
          priorityLevel={networkHealthStatus === 'normal' ? 'LEVEL 3/LOW' : 'LEVEL 1/MEDIUM'}
          autoRefreshEnabled={autoRefreshEnabled}
          secondsRemaining={secondsRemaining}
          onToggleAutoRefresh={onToggleAutoRefresh}
        />

        {/* Help */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('help')}
            title="3D NOC Navigation Guide"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#353535] hover:bg-[#454545] border border-white/10 text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          {openMenu === 'help' && (
            <div className="absolute right-0 top-10 z-50 w-72 rounded-xl bg-[#353535] border border-white/12 p-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)] text-xs text-[#B9B9B9]">
              <div className="flex items-center justify-between text-[#F4F4F4] font-semibold">
                <span>NOC Digital-Twin Controls</span>
                <button type="button" onClick={() => setOpenMenu(null)}>
                  <X className="h-3.5 w-3.5 text-[#858585]" />
                </button>
              </div>
              <ul className="mt-2 space-y-1.5 text-[11px]">
                <li>• Drag canvas to orbit; right-drag to pan; scroll to zoom.</li>
                <li>• Click any 3D unit or label to inspect live telemetry & linked paths.</li>
                <li>• Use the right rail to toggle 2D/3D, layers, reset view, or fullscreen.</li>
                <li>• Telemetry values shown here are simulated for interactive NOC rehearsal.</li>
              </ul>
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('notifications')}
            title="Active NOC Alerts"
            className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-[#353535] hover:bg-[#454545] border border-white/10 text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unresolvedAlerts.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ED666C] px-1 text-[9px] font-bold text-white tabular-nums">
                {unresolvedAlerts.length}
              </span>
            )}
          </button>
          {openMenu === 'notifications' && (
            <div className="absolute right-0 top-10 z-50 w-80 rounded-xl bg-[#353535] border border-white/12 p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
              <div className="flex items-center justify-between px-1 pb-2 border-b border-white/10">
                <span className="text-xs font-semibold text-[#F4F4F4]">
                  Active Notifications ({unresolvedAlerts.length})
                </span>
                <button type="button" onClick={() => setOpenMenu(null)}>
                  <X className="h-3.5 w-3.5 text-[#858585]" />
                </button>
              </div>
              <div className="mt-2 max-h-60 space-y-1.5 overflow-y-auto">
                {unresolvedAlerts.length === 0 ? (
                  <p className="py-3 text-center text-xs text-[#858585]">All infrastructure alerts cleared.</p>
                ) : (
                  unresolvedAlerts.map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => {
                        onFocusNode(al.affectedNodeId);
                        setOpenMenu(null);
                      }}
                      className="flex w-full flex-col gap-1 rounded-lg bg-[#2B2B2B]/80 hover:bg-[#454545] p-2 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#F4F4F4] line-clamp-1">
                          {al.title}
                        </span>
                        <StatusBadge status={al.severity} compact />
                      </div>
                      <span className="text-[10px] text-[#B9B9B9]">
                        {al.affectedNodeName} · {al.timestamp}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Settings */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('settings')}
            title="NOC Telemetry Settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#353535] hover:bg-[#454545] border border-white/10 text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
          >
            <Settings className="h-4 w-4" />
          </button>
          {openMenu === 'settings' && (
            <div className="absolute right-0 top-10 z-50 w-64 rounded-xl bg-[#353535] border border-white/12 p-3 shadow-[0_18px_40px_rgba(0,0,0,0.65)] text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <span className="font-semibold text-[#F4F4F4]">NOC Console Settings</span>
                <button type="button" onClick={() => setOpenMenu(null)}>
                  <X className="h-3.5 w-3.5 text-[#858585]" />
                </button>
              </div>
              <div className="mt-2.5 space-y-2.5">
                <div>
                  <span className="text-[11px] text-[#B9B9B9]">Telemetry Stream Cadence</span>
                  <div className="mt-1 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeSimulationSpeed('normal')}
                      className={`rounded-md py-1 text-[11px] font-medium border ${
                        simulationSpeed === 'normal'
                          ? 'bg-[#505050] border-[#F4B65D]/60 text-[#F4F4F4]'
                          : 'bg-[#2B2B2B] border-white/10 text-[#858585]'
                      }`}
                    >
                      Standard (3s)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeSimulationSpeed('fast')}
                      className={`rounded-md py-1 text-[11px] font-medium border ${
                        simulationSpeed === 'fast'
                          ? 'bg-[#505050] border-[#F4B65D]/60 text-[#F4F4F4]'
                          : 'bg-[#2B2B2B] border-white/10 text-[#858585]'
                      }`}
                    >
                      High-Rate (1s)
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenAnalytics();
                  }}
                  className="w-full rounded-lg bg-[#414141] hover:bg-[#505050] border border-white/10 py-1.5 text-center text-[11px] font-medium text-[#F4F4F4] transition-colors"
                >
                  Open Network Analytics Drawer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenSocConsole();
                  }}
                  className="w-full rounded-lg bg-[#2B2B2B] hover:bg-[#414141] border border-white/10 py-1.5 text-center text-[11px] font-medium text-[#F4B65D] transition-colors"
                >
                  Switch to SentinelAI SOC Forensics
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Profile */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('profile')}
            className="flex items-center gap-1.5 rounded-full bg-[#353535] hover:bg-[#454545] border border-white/15 p-0.5 pr-2 transition-colors shrink-0"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? 'Operator'}
                className="h-7 w-7 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#505050] text-[#F4F4F4]">
                <UserIcon className="h-3.5 w-3.5" />
              </div>
            )}
            <span className="hidden sm:inline text-[11px] font-medium text-[#F4F4F4] whitespace-nowrap">
              {user?.displayName?.split(' ')[0] ?? 'Operator'}
            </span>
          </button>

          {openMenu === 'profile' && (
            <div className="absolute right-0 top-10 z-50 w-56 rounded-xl bg-[#353535] border border-white/12 p-3 shadow-[0_18px_40px_rgba(0,0,0,0.65)] text-xs">
              <div className="border-b border-white/10 pb-2">
                <p className="font-semibold text-[#F4F4F4] truncate">
                  {user?.displayName ?? 'NOC Shift Operator'}
                </p>
                <p className="text-[10px] text-[#858585] truncate">
                  {user?.email ?? `${activeCenter.name} · Lead ${activeCenter.shiftLead}`}
                </p>
              </div>
              <div className="mt-2">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[#ED666C] hover:bg-white/5"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onSignIn();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[#65D6A0] hover:bg-white/5"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Sign in with Google</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
