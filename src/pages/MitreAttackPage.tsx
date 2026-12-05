import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Search } from 'lucide-react';
import type { MlServiceHealth, SecurityAlert } from '../types/sentinel.ts';
import { MITRE_TECHNIQUES } from '../utils/securityLogic.ts';

interface MitreAttackPageProps {
  alerts: SecurityAlert[];
  realSensorCount: number;
  mlHealth?: MlServiceHealth | null;
  onViewMatchingAlerts?: (techniqueId: string) => void;
}

export function MitreAttackPage({
  alerts,
  realSensorCount,
  mlHealth,
  onViewMatchingAlerts,
}: MitreAttackPageProps) {
  const [selectedTactic, setSelectedTactic] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const tactics = ['ALL', ...Array.from(new Set(MITRE_TECHNIQUES.map((t) => t.tactic)))];

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const visibleTechniques = MITRE_TECHNIQUES.filter((t) => {
    if (selectedTactic !== 'ALL' && t.tactic !== selectedTactic) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.techniqueId.toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.detectionGuidance.toLowerCase().includes(q) ||
      t.categories.some((c) => c.toLowerCase().includes(q)) ||
      t.subTechniques.some((st) => st.id.toLowerCase().includes(q) || st.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="soc-panel-violet rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F1F5F9]">
              MITRE ATT&amp;CK Intelligence Matrix
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Enterprise ATT&amp;CK tactics, expandable sub-techniques, and detection coverage mapping.{' '}
              {realSensorCount === 0 ? '(Counts reflect DEMO DATA alerts)' : ''}
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search MITRE techniques"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter technique ID, sub-technique..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tactics.map((tactic) => (
            <button
              key={tactic}
              type="button"
              onClick={() => setSelectedTactic(tactic)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                selectedTactic === tactic
                  ? 'soc-btn-lime font-semibold'
                  : 'bg-slate-800/45 border border-white/12 text-slate-300 hover:bg-slate-800/75 hover:text-white'
              }`}
            >
              {tactic}
            </button>
          ))}
        </div>
      </div>

      {visibleTechniques.length === 0 ? (
        <div className="soc-panel rounded-xl p-10 text-center text-xs text-slate-400">
          No MITRE ATT&amp;CK techniques match your search filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleTechniques.map((tech) => {
            const matchingAlerts = alerts.filter(
              (a) =>
                a.mitreTechniqueId === tech.techniqueId ||
                tech.categories.includes(a.category)
            );
            const isExpanded = Boolean(expandedIds[tech.techniqueId]);
            const isRuleCovered = tech.categories.some((c) => c !== 'Anomaly' && c !== 'Botnet');
            const coverageLabel = mlHealth?.connected
              ? 'Full ML + Rule Coverage'
              : isRuleCovered
                ? 'Covered by Rule Baseline (ML Offline)'
                : 'ML Engine Required for Full Coverage';

            return (
              <article
                key={tech.techniqueId}
                className="soc-panel soc-card-interactive rounded-xl p-5 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono font-semibold text-[#818CF8]">
                        {tech.techniqueId} · {tech.tactic}
                      </div>
                      <h3 className="font-display text-sm font-semibold text-[#F1F5F9] mt-0.5">
                        {tech.name}
                      </h3>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {matchingAlerts.length} matched alert(s)
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{tech.description}</p>

                  <div className="flex items-center justify-between text-[11px] border-y border-white/[0.08] py-2">
                    <span className="text-[#94A3B8]">Detection Coverage</span>
                    <span className={mlHealth?.connected ? 'text-[#34D399] font-semibold' : 'text-[#F59E0B] font-semibold'}>
                      {coverageLabel}
                    </span>
                  </div>

                  <div className="text-xs text-slate-300 soc-subpanel rounded-lg p-3 space-y-1.5">
                    <div className="font-medium text-slate-100">Detection Guidance</div>
                    <p>{tech.detectionGuidance}</p>
                    <div className="pt-1 text-[11px] text-slate-400">
                      Mapped ML Classes: {tech.categories.join(' · ')}
                    </div>
                  </div>

                  {/* Expandable Sub-techniques */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleExpand(tech.techniqueId)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {tech.subTechniques.length} Sub-technique{tech.subTechniques.length === 1 ? '' : 's'}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 space-y-2 soc-subpanel rounded-lg p-3">
                        {tech.subTechniques.map((st) => (
                          <div key={st.id} className="text-xs space-y-0.5">
                            <div className="font-mono text-indigo-300 font-semibold">
                              {st.id} · {st.name}
                            </div>
                            <p className="text-slate-400">{st.description}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {onViewMatchingAlerts && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={matchingAlerts.length === 0}
                      onClick={() => onViewMatchingAlerts(tech.techniqueId)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D9F99D] hover:text-[#ECFCCB] disabled:opacity-40 whitespace-nowrap"
                    >
                      View Matching Alerts
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
