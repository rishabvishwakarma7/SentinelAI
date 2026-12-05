import {
  Activity,
  AlertTriangle,
  Bot,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileCode2,
  FileSearch,
  FileText,
  FolderKanban,
  Globe2,
  LayoutDashboard,
  Network,
  Radio,
  ScrollText,
  Settings,
  Shield,
  Target,
  X,
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { NAV_ITEMS, type NavPageId, type NavSectionId } from '../../types/sentinel.ts';

const NAV_ICONS: Record<NavPageId, ReactNode> = {
  overview: <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'live-monitoring': <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'security-alerts': <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'incident-management': <FolderKanban className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'pcap-analyzer': <FileCode2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'threat-detection': <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'network-topology': <Network className="w-4 h-4 shrink-0" aria-hidden="true" />,
  investigations: <FileSearch className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'ai-analyst': <Bot className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'mitre-attack': <Target className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'threat-intelligence': <Globe2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'ml-models': <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'sensor-management': <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />,
  reports: <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />,
  'audit-logs': <ScrollText className="w-4 h-4 shrink-0" aria-hidden="true" />,
  settings: <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />,
};

interface SidebarProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  openAlertCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SECTIONS: NavSectionId[] = [
  'Operations',
  'Detection & Forensics',
  'Intelligence',
  'Administration',
];

export function Sidebar({
  activePage,
  onNavigate,
  openAlertCount,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (id: NavPageId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isNarrow = !isMobileDrawer && collapsed;
    return (
      <div
        className={`h-full flex flex-col soc-glass-bar border-r border-white/[0.09] shadow-[1px_0_28px_rgba(0,0,0,0.52)] transition-[width] duration-200 ${
          isNarrow ? 'w-16' : 'w-64'
        }`}
      >
        <div className="h-16 px-3.5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            title="SentinelAI Overview"
            className={`flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#BEF264] rounded-lg transition-opacity hover:opacity-95 ${
              isNarrow ? 'justify-center w-full' : ''
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#BEF264]/18 to-[#818CF8]/18 border border-[#BEF264]/35 flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(190,242,100,0.16)]">
              <Shield className="w-4 h-4 text-[#BEF264]" aria-hidden="true" />
            </div>
            {!isNarrow && (
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tracking-wider text-[#F1F5F9] whitespace-nowrap">
                  SENTINELAI
                </div>
                <div className="text-[10px] font-mono tracking-wider text-[#BEF264]/90 uppercase font-medium">
                  SOC Command
                </div>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors duration-150"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            !isNarrow && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="hidden lg:inline-flex p-1.5 text-slate-400 hover:text-[#BEF264] hover:bg-white/[0.07] rounded-lg transition-colors duration-150"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        <nav aria-label="Primary SOC navigation" className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-5">
          {SECTIONS.map((section) => {
            const items = NAV_ITEMS.filter((item) => item.section === section);
            return (
              <div key={section} className="space-y-1">
                {!isNarrow ? (
                  <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    {section}
                  </div>
                ) : (
                  <div className="mx-2 my-1 border-t border-white/[0.08]" aria-hidden="true" />
                )}
                {items.map((item) => {
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      title={isNarrow ? item.label : undefined}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center ${
                        isNarrow ? 'justify-center px-2' : 'justify-between px-2.5'
                      } py-2 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#BEF264] ${
                        isActive
                          ? 'bg-gradient-to-r from-[#BEF264]/18 via-[#34D399]/10 to-[#818CF8]/22 text-[#ECFCCB] border border-[#BEF264]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_16px_-6px_rgba(190,242,100,0.28)]'
                          : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-slate-800/45 hover:border-white/[0.08] border border-transparent'
                      }`}
                    >
                      <span className={`flex items-center ${isNarrow ? '' : 'gap-2.5 truncate'}`}>
                        <span className={`transition-colors duration-150 ${isActive ? 'text-[#BEF264]' : 'text-slate-400'}`}>
                          {NAV_ICONS[item.id]}
                        </span>
                        {!isNarrow && <span className="truncate">{item.label}</span>}
                      </span>
                      {!isNarrow && item.id === 'security-alerts' && openAlertCount > 0 && (
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[#F59E0B] shrink-0">
                          {openAlertCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {!isMobileDrawer && isNarrow && (
          <div className="p-2 border-t border-white/[0.08] flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="p-2 rounded-lg text-slate-400 hover:text-[#BEF264] hover:bg-white/[0.07] transition-colors duration-150"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <aside className="hidden lg:block shrink-0">{renderSidebarBody(false)}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderSidebarBody(true)}</div>
        </div>
      )}
    </>
  );
}
