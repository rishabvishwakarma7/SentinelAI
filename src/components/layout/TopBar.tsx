import type { User } from 'firebase/auth';
import {
  Bell,
  CheckCheck,
  Cpu,
  LogIn,
  LogOut,
  Menu,
  Radio,
  Search,
  Server,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  NAV_ITEMS,
  type GlobalSearchResult,
  type MlServiceHealth,
  type NavPageId,
  type NetworkFlow,
  type NetworkSensor,
  type OrganizationInfo,
  type SecurityAlert,
  type SecurityIncident,
  type SocNotification,
  type UserRole,
} from '../../types/sentinel.ts';
import type { LiveTransportMode } from '../../services/wsClient.ts';
import { searchGlobalWorkspace } from '../../utils/securityLogic.ts';
import { SeverityIndicator } from '../SeverityLabel.tsx';

interface TopBarProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId, queryHint?: string) => void;
  onOpenMobileNav: () => void;
  user: User | null;
  activeOrg: OrganizationInfo | null;
  userRole: UserRole;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
  mlHealth: MlServiceHealth | null;
  wsConnected: boolean;
  wsTransport?: LiveTransportMode;
  realSensorCount: number;
  alerts: SecurityAlert[];
  incidents: SecurityIncident[];
  sensors: NetworkSensor[];
  flows: NetworkFlow[];
  notifications: SocNotification[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
}

export function TopBar({
  activePage,
  onNavigate,
  onOpenMobileNav,
  user,
  activeOrg,
  userRole,
  onSignIn,
  onSignOut,
  authLoading,
  mlHealth,
  wsConnected,
  wsTransport = 'offline',
  realSensorCount,
  alerts,
  incidents,
  sensors,
  flows,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}: TopBarProps) {
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const searchResults = useMemo(
    () =>
      searchGlobalWorkspace({
        query: searchQuery,
        alerts,
        incidents,
        sensors,
        flows,
      }),
    [searchQuery, alerts, incidents, sensors, flows]
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelectResult = (res: GlobalSearchResult) => {
    setSearchOpen(false);
    setSearchQuery('');
    onNavigate(res.targetPage, res.queryHint);
  };

  return (
    <header className="sticky top-3 z-30 mx-4 lg:mx-6 mt-3 h-14 shrink-0 rounded-xl soc-glass-floating px-3.5 lg:px-5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors duration-150"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-[#94A3B8] hidden sm:inline whitespace-nowrap text-xs">
            {activeOrg ? activeOrg.name : 'Evaluation Workspace'}
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">/</span>
          <h1 className="font-display font-semibold text-[#F1F5F9] truncate text-sm lg:text-base">
            {currentNav?.label ?? 'Overview'}
          </h1>
        </div>
      </div>

      {/* Global Search */}
      <div ref={searchContainerRef} className="relative flex-1 max-w-md hidden md:block">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search IPs, alerts, incidents, MITRE IDs..."
            aria-label="Global SOC search"
            className="w-full h-8 pl-8 pr-7 rounded-full soc-input text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 text-[#94A3B8] hover:text-white transition-colors duration-150"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {searchOpen && searchQuery.trim().length > 0 && (
          <div
            role="listbox"
            aria-label="Search results"
            className="absolute left-0 right-0 top-10 rounded-xl soc-dropdown overflow-hidden z-50"
          >
            {searchResults.length === 0 ? (
              <div className="p-3 text-xs text-[#94A3B8]">
                No matching alerts, incidents, sensors, flows, or MITRE techniques found.
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.08]">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => handleSelectResult(res)}
                    className="w-full text-left px-3 py-2.5 hover:bg-slate-800/60 transition-colors duration-150 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F1F5F9] truncate">{res.title}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate font-mono">{res.subtitle}</div>
                    </div>
                    <span className="text-[10px] uppercase font-mono font-semibold text-[#BEF264] shrink-0">
                      {res.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Status + Notifications + User Profile */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden xl:flex items-center gap-3 text-[11px] text-slate-300 whitespace-nowrap">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-medium transition-colors duration-150 ${
              realSensorCount > 0
                ? 'border-[#34D399]/35 bg-[#34D399]/12 text-[#34D399]'
                : 'border-[#F59E0B]/35 bg-[#F59E0B]/12 text-amber-200'
            }`}
          >
            <Radio className="w-3 h-3 shrink-0" aria-hidden="true" />
            {realSensorCount > 0 ? `LIVE MODE · ${realSensorCount} Sensors` : 'DEMO MODE · 0 Sensors'}
          </span>

          <button
            type="button"
            onClick={() => onNavigate('ml-models')}
            title={
              mlHealth?.connected
                ? `Python FastAPI ML Engine connected (${mlHealth.serviceUrl})`
                : mlHealth?.error || 'External Python FastAPI ML service disconnected. Click to inspect.'
            }
            className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-white/[0.06] transition-colors"
          >
            <Cpu className="w-3.5 h-3.5 text-[#94A3B8]" aria-hidden="true" />
            <span className={mlHealth?.connected ? 'text-[#34D399] font-medium' : 'text-[#F59E0B] font-medium'}>
              {mlHealth?.connected ? 'ML Connected' : 'ML Disconnected'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('live-monitoring')}
            title={
              wsConnected
                ? wsTransport === 'sse'
                  ? 'Live telemetry broker connected via HTTPS Server-Sent Events (/api/stream)'
                  : 'Live telemetry broker connected via WebSocket (/ws)'
                : 'Live telemetry broker offline — attempting reconnection'
            }
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-white/[0.06] transition-colors"
          >
            {wsConnected ? (
              <Wifi className="w-3.5 h-3.5 text-[#BEF264]" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span className={wsConnected ? 'text-[#ECFCCB] font-medium' : 'text-[#94A3B8]'}>
              {wsConnected ? (wsTransport === 'sse' ? 'Stream Ready' : 'WS Ready') : 'WS Offline'}
            </span>
          </button>
        </div>

        {/* Notification Center */}
        <div ref={notifContainerRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative p-2 rounded-lg border border-white/12 bg-slate-800/45 text-slate-300 hover:text-[#BEF264] hover:border-[#BEF264]/45 hover:bg-slate-800/75 transition-all duration-150"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-sm bg-[#F87171] text-[#070B12] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 w-80 sm:w-96 rounded-xl soc-dropdown overflow-hidden z-50">
              <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F1F5F9]">
                  Security Notifications ({unreadCount} unread)
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors"
                  >
                    <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.08]">
                {notifications.length === 0 ? (
                  <div className="p-4 text-xs text-[#94A3B8]">No active notifications.</div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onMarkNotificationRead(n.id);
                        setNotifOpen(false);
                        onNavigate(n.targetPage);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-800/60 transition-colors duration-150 space-y-1 ${
                        n.read ? 'opacity-60' : 'bg-[#BEF264]/[0.05]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <SeverityIndicator severity={n.severity} />
                        <span className="font-mono text-[10px] text-[#94A3B8]">
                          {n.timestamp.slice(11, 19)} UTC
                        </span>
                      </div>
                      <div className="text-xs font-medium text-[#F1F5F9] truncate">{n.title}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate">{n.subtitle}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Auth / Profile */}
        {user ? (
          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
              <Server className="w-3.5 h-3.5 text-[#BEF264]" aria-hidden="true" />
              <span className="truncate max-w-[120px]">{user.displayName || user.email}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-[#BEF264] font-medium capitalize">{userRole}</span>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={authLoading}
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full soc-btn-lime whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            {authLoading ? 'Signing In...' : 'Sign In'}
          </button>
        )}
      </div>
    </header>
  );
}
