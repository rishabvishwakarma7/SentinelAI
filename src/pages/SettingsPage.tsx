import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Building2, Lock, Plus, Search, ShieldCheck } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { PaginationControls } from '../components/PaginationControls.tsx';
import type {
  AuditLogEntry,
  OrganizationInfo,
  OrganizationMember,
  ToastMessage,
  UserRole,
} from '../types/sentinel.ts';
import { paginateItems } from '../utils/securityLogic.ts';

interface SettingsPageProps {
  user: User | null;
  activeOrg: OrganizationInfo | null;
  organizations: OrganizationInfo[];
  members: OrganizationMember[];
  userRole: UserRole;
  auditLogs: AuditLogEntry[];
  onCreateOrganization: (orgId: string, name: string) => Promise<void>;
  onSwitchOrganization: (org: OrganizationInfo) => void;
  onUpdateMemberRole: (userId: string, role: UserRole) => Promise<void>;
  onSeedDemoToWorkspace: () => Promise<void>;
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

const AUDIT_PAGE_SIZE = 8;

export function SettingsPage({
  user,
  activeOrg,
  organizations,
  members,
  userRole,
  auditLogs,
  onCreateOrganization,
  onSwitchOrganization,
  onUpdateMemberRole,
  onSeedDemoToWorkspace,
  onNotify,
}: SettingsPageProps) {
  const [newOrgName, setNewOrgName] = useState('');
  const [creating, setCreating] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmSeedOpen, setConfirmSeedOpen] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  useEffect(() => {
    setAuditPage(1);
  }, [auditSearch]);

  const filteredLogs = auditLogs.filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.resourceType.toLowerCase().includes(q) ||
      log.resourceId.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q) ||
      log.actorUid.toLowerCase().includes(q)
    );
  });
  const pagedLogs = paginateItems(filteredLogs, auditPage, AUDIT_PAGE_SIZE);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || newOrgName.trim().length < 2) return;
    setCreating(true);
    try {
      const slug = `org-${newOrgName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 28)}-${Date.now().toString(36).slice(-4)}`;
      await onCreateOrganization(slug, newOrgName.trim());
      onNotify?.('success', 'Organization created', `Switched to "${newOrgName.trim()}"`);
      setNewOrgName('');
    } catch (err) {
      onNotify?.('error', 'Failed to create organization', err instanceof Error ? err.message : undefined);
    } finally {
      setCreating(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedDemoToWorkspace();
      onNotify?.('success', 'Demo evaluation records seeded', 'Labeled DEMO alerts and incidents written to Firestore.');
    } catch (err) {
      onNotify?.('error', 'Demo seeding failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
      setConfirmSeedOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Organization Isolation & RBAC */}
        <section className="xl:col-span-6 soc-panel rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#D9F99D] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Organization Isolation &amp; Access Control
            </h2>
          </div>

          {!user ? (
            <div className="soc-subpanel rounded-lg p-4 text-xs text-slate-300 leading-relaxed">
              Sign in with Google from the top bar to provision your isolated Firestore organization
              tenant, persist alerts and incidents, and inspect role-based access controls.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="soc-subpanel rounded-lg p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Active Organization</span>
                  <span className="font-medium text-slate-100">{activeOrg?.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Tenant ID</span>
                  <span className="font-mono text-[#D9F99D] font-medium">{activeOrg?.orgId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Your Role</span>
                  <span className="capitalize text-emerald-300 font-medium">{userRole}</span>
                </div>
              </div>

              {organizations.length > 1 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-300">Switch Organization</div>
                  <div className="flex flex-wrap gap-2">
                    {organizations.map((org) => (
                      <button
                        key={org.orgId}
                        type="button"
                        onClick={() => {
                          onSwitchOrganization(org);
                          onNotify?.('info', 'Switched workspace', org.name);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          org.orgId === activeOrg?.orgId
                            ? 'bg-[#BEF264]/15 border-[#BEF264]/45 text-[#D9F99D]'
                            : 'bg-white/[0.04] border-white/12 text-slate-300 hover:bg-white/[0.09] hover:text-white'
                        }`}
                      >
                        {org.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateOrg} className="flex gap-2">
                <label htmlFor="new-org-name" className="sr-only">
                  New organization name
                </label>
                <input
                  id="new-org-name"
                  type="text"
                  minLength={2}
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="Create new isolated organization..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg soc-input"
                />
                <button
                  type="submit"
                  disabled={creating || newOrgName.trim().length < 2}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg soc-btn-lime disabled:opacity-40 whitespace-nowrap transition-all"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Create Org
                </button>
              </form>

              <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-3">
                <div className="text-xs text-slate-400">
                  Copy evaluation DEMO alerts & incidents into Firestore for persistent triage testing.
                </div>
                <button
                  type="button"
                  disabled={seeding || userRole === 'viewer'}
                  onClick={() => setConfirmSeedOpen(true)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
                >
                  {seeding ? 'Seeding...' : 'Seed Demo Records'}
                </button>
              </div>
            </div>
          )}

          {members.length > 0 && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2">
              <div className="text-xs font-semibold text-slate-100">Workspace Members</div>
              <div className="divide-y divide-white/[0.07]">
                {members.map((m) => (
                  <div key={m.userId} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <div className="text-slate-100 font-medium">{m.displayName}</div>
                      <div className="text-[11px] font-mono text-slate-400">{m.userId}</div>
                    </div>
                    <select
                      aria-label={`Role for ${m.displayName}`}
                      disabled={userRole !== 'admin' || m.userId === m.orgOwnerUid}
                      value={m.role}
                      onChange={(e) => void onUpdateMemberRole(m.userId, e.target.value as UserRole)}
                      className="px-2 py-1 text-xs rounded-lg soc-input disabled:opacity-50"
                    >
                      <option value="admin">admin</option>
                      <option value="analyst">analyst</option>
                      <option value="viewer">viewer</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Security Architecture Controls */}
        <section className="xl:col-span-6 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Platform Security Posture
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="soc-subpanel rounded-lg p-3.5 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-medium text-slate-100">Server-Side Secrets Isolation</div>
                <p className="text-slate-400 mt-0.5 leading-relaxed">
                  Gemini and external ML service endpoints are invoked exclusively on the Node.js
                  backend. API secrets are managed via environment configuration and never exposed to browsers.
                </p>
              </div>
            </div>

            <div className="soc-subpanel rounded-lg p-3.5 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-medium text-slate-100">Passive Observation Guarantee</div>
                <p className="text-slate-400 mt-0.5 leading-relaxed">
                  SentinelAI never executes automatic firewall or traffic blocking actions. All
                  containment recommendations require explicit human SOC operator approval.
                </p>
              </div>
            </div>

            <div className="soc-subpanel rounded-lg p-3.5 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-medium text-slate-100">Rate Limiting &amp; File Validation</div>
                <p className="text-slate-400 mt-0.5 leading-relaxed">
                  REST endpoints enforce sliding-window rate limits, PCAP magic-byte verification,
                  50 MB upload ceilings, and sanitized filenames.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Immutable Audit Log Viewer */}
      <section className="soc-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">Organization Audit Log</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Append-only log of triaged alerts, PCAP uploads, AI queries, and workspace updates.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search audit logs"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter action, resource, or actor..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
            />
          </div>
        </div>

        {pagedLogs.items.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#94A3B8]">
            {auditLogs.length === 0
              ? 'No audit events recorded for this organization yet.'
              : 'No audit log entries match your search filter.'}
          </div>
        ) : (
          <div className="soc-table-shell overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                  <th className="py-2.5 px-3.5">Timestamp</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Resource</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07] text-xs font-mono tabular-nums">
                {pagedLogs.items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                    <td className="py-2.5 px-3.5 text-[#94A3B8] whitespace-nowrap">
                      {log.createdAt.replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="py-2.5 px-3 text-[#BEF264] font-medium whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                      {log.resourceType}:{log.resourceId}
                    </td>
                    <td className="py-2.5 px-3 text-[#94A3B8] truncate max-w-[120px]">{log.actorUid}</td>
                    <td className="py-2.5 px-3.5 font-sans text-slate-200">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls
          currentPage={pagedLogs.currentPage}
          totalPages={pagedLogs.totalPages}
          totalItems={pagedLogs.totalItems}
          pageSize={AUDIT_PAGE_SIZE}
          onPageChange={setAuditPage}
          itemLabel="audit entries"
        />
      </section>

      <ConfirmDialog
        open={confirmSeedOpen}
        title="Seed Demo Records into Firestore"
        description="This writes labeled DEMO alerts and incidents into your active organization workspace for persistent triage evaluation. Real sensor telemetry will not be overwritten."
        confirmLabel="Seed Demo Records"
        tone="default"
        busy={seeding}
        onCancel={() => setConfirmSeedOpen(false)}
        onConfirm={() => void handleSeed()}
      />
    </div>
  );
}
