import { useEffect, useMemo, useState } from 'react';
import { Download, ScrollText, Search } from 'lucide-react';
import { PaginationControls } from '../components/PaginationControls.tsx';
import type { AuditLogEntry, ToastMessage } from '../types/sentinel.ts';
import { escapeCsvCell, paginateItems } from '../utils/securityLogic.ts';

interface AuditLogsPageProps {
  orgId: string;
  auditLogs: AuditLogEntry[];
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

const PAGE_SIZE = 12;

export function AuditLogsPage({ orgId, auditLogs, onNotify }: AuditLogsPageProps) {
  const [search, setSearch] = useState('');
  const [resourceFilter, setResourceFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const resourceTypes = useMemo(
    () => ['ALL', ...Array.from(new Set(auditLogs.map((l) => l.resourceType)))],
    [auditLogs]
  );

  useEffect(() => {
    setPage(1);
  }, [search, resourceFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (resourceFilter !== 'ALL' && log.resourceType !== resourceFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.resourceType.toLowerCase().includes(q) ||
        log.resourceId.toLowerCase().includes(q) ||
        log.actorUid.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, resourceFilter]);

  const paged = paginateItems(filtered, page, PAGE_SIZE);

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'Action', 'Resource Type', 'Resource ID', 'Actor UID', 'Details'];
    const rows = filtered.map((l) =>
      [l.createdAt, l.action, l.resourceType, l.resourceId, l.actorUid, l.details]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinelai-audit-logs-${orgId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'Audit log CSV exported', `${filtered.length} record(s)`);
  };

  return (
    <div className="space-y-6">
      <section className="soc-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-[#D9F99D]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Organization Security Audit Logs
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Append-only compliance ledger recording alert triage, incident changes, PCAP uploads, ML checks, and AI analyst invocations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search audit log records"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search action, actor, details..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
              />
            </div>

            <select
              aria-label="Filter by resource type"
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
            >
              {resourceTypes.map((rt) => (
                <option key={rt} value={rt}>
                  {rt === 'ALL' ? 'All Resources' : rt}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg soc-btn-lime disabled:opacity-40 whitespace-nowrap transition-all"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        {paged.items.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#94A3B8] rounded-lg soc-subpanel">
            {auditLogs.length === 0
              ? 'No audit events have been logged for this organization yet. Actions like acknowledging alerts or uploading PCAP files appear here automatically.'
              : 'No audit entries match your current filter criteria.'}
          </div>
        ) : (
          <div className="soc-table-shell overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                  <th className="py-2.5 px-3.5">Timestamp (UTC)</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Resource</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07] text-xs font-mono tabular-nums">
                {paged.items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                    <td className="py-2.5 px-3.5 text-[#94A3B8] whitespace-nowrap">
                      {log.createdAt.replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="py-2.5 px-3 text-[#BEF264] font-medium whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                      {log.resourceType}:{log.resourceId}
                    </td>
                    <td className="py-2.5 px-3 text-[#94A3B8] truncate max-w-[140px]">
                      {log.actorUid}
                    </td>
                    <td className="py-2.5 px-3.5 font-sans text-slate-200">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls
          currentPage={paged.currentPage}
          totalPages={paged.totalPages}
          totalItems={paged.totalItems}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="audit entries"
        />
      </section>
    </div>
  );
}
