import { useEffect, useState } from 'react';
import { Search, Send, Shield } from 'lucide-react';
import { PaginationControls } from '../components/PaginationControls.tsx';
import { SeverityIndicator } from '../components/SeverityLabel.tsx';
import {
  ATTACK_CATEGORIES,
  type AttackCategory,
  type FlowDetectResponse,
  type MlServiceHealth,
  type NetworkFlow,
  type ToastMessage,
} from '../types/sentinel.ts';
import { detectSingleFlow } from '../services/apiClient.ts';
import { formatBytes } from '../utils/pcapValidator.ts';
import {
  deriveFlowSeverity,
  filterFlows,
  paginateItems,
  sortFlows,
  type FlowSortField,
  type SortDirection,
} from '../utils/securityLogic.ts';

interface ThreatDetectionPageProps {
  orgId: string;
  flows: NetworkFlow[];
  mlHealth: MlServiceHealth | null;
  realSensorCount: number;
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

const PAGE_SIZE = 7;

export function ThreatDetectionPage({
  orgId,
  flows,
  mlHealth,
  realSensorCount,
  onNotify,
}: ThreatDetectionPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<AttackCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [protocolFilter, setProtocolFilter] = useState('ALL');
  const [sortField, setSortField] = useState<FlowSortField>('timestamp');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  const [srcIp, setSrcIp] = useState('198.51.100.44');
  const [dstIp, setDstIp] = useState('10.20.4.15');
  const [dstPort, setDstPort] = useState(443);
  const [protocol, setProtocol] = useState('TCP');
  const [packetCount, setPacketCount] = useState(512);
  const [detectResult, setDetectResult] = useState<FlowDetectResponse | null>(null);
  const [detectLoading, setDetectLoading] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, search, protocolFilter, sortField, sortDir]);

  const filtered = filterFlows(flows, {
    search,
    category: selectedCategory,
    protocol: protocolFilter,
  });
  const sorted = sortFlows(filtered, sortField, sortDir);
  const paged = paginateItems(sorted, page, PAGE_SIZE);

  const handleTestFlowDetection = async (e: React.FormEvent) => {
    e.preventDefault();
    setDetectLoading(true);
    try {
      const res = await detectSingleFlow({
        orgId,
        sourceIp: srcIp.trim(),
        sourcePort: 51400,
        destinationIp: dstIp.trim(),
        destinationPort: Number(dstPort),
        protocol,
        bytesSent: packetCount * 64,
        bytesReceived: 1280,
        packetCount: Number(packetCount),
        durationMs: 350,
      });
      setDetectResult(res);
      if (res.connected) {
        onNotify?.(
          'success',
          'Flow classification complete',
          `Predicted ${res.classification ?? 'result'} via FastAPI ML`
        );
      } else {
        onNotify?.(
          'warning',
          'Detection Engine Disconnected',
          res.error ?? 'Start the external FastAPI ML engine to classify flows.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flow inference request failed';
      setDetectResult({
        connected: false,
        mlServiceStatus: 'disconnected',
        error: msg,
      });
      onNotify?.('error', 'Flow inference failed', msg);
    } finally {
      setDetectLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Filter Strip */}
      <section className="soc-panel rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Supported Detection Taxonomy (8 Classes)
          </h2>
          <span className="text-xs text-slate-400">
            {realSensorCount === 0 ? 'Showing DEMO DATA Flows' : 'Live Classified Flows'}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              selectedCategory === 'ALL'
                ? 'bg-[#BEF264]/20 text-[#ECFCCB] border border-[#BEF264]/45'
                : 'bg-white/[0.05] text-slate-300 border border-white/12 hover:bg-white/[0.1] hover:text-white'
            }`}
          >
            All Categories ({flows.length})
          </button>
          {ATTACK_CATEGORIES.map((cat) => {
            const count = flows.filter((f) => f.classification === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-[#BEF264]/20 text-[#ECFCCB] border border-[#BEF264]/45'
                    : 'bg-white/[0.05] text-slate-300 border border-white/12 hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Flow Table */}
        <section className="xl:col-span-8 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">Classified Network Flows</h3>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {sorted.length} matching flow(s)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Search flows"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="IP, port, sensor..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
                />
              </div>

              <select
                aria-label="Filter flows by protocol"
                value={protocolFilter}
                onChange={(e) => setProtocolFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
              >
                <option value="ALL">All Protocols</option>
                <option value="TCP">TCP</option>
                <option value="UDP">UDP</option>
                <option value="HTTP">HTTP</option>
                <option value="TLS">TLS</option>
                <option value="ICMP">ICMP</option>
              </select>

              <select
                aria-label="Sort flows"
                value={`${sortField}:${sortDir}`}
                onChange={(e) => {
                  const [f, d] = e.target.value.split(':') as [FlowSortField, SortDirection];
                  setSortField(f);
                  setSortDir(d);
                }}
                className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
              >
                <option value="timestamp:desc">Newest First</option>
                <option value="packetCount:desc">Most Packets</option>
                <option value="bytes:desc">Largest Volume</option>
                <option value="classification:asc">Category (A–Z)</option>
              </select>
            </div>
          </div>

          {paged.items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#94A3B8]">
              No flows match your search or protocol filters.
            </div>
          ) : (
            <div className="soc-table-shell overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                    <th className="py-2.5 px-3.5">Category</th>
                    <th className="py-2.5 px-3">Severity</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Destination</th>
                    <th className="py-2.5 px-3">Method &amp; Score</th>
                    <th className="py-2.5 px-3 text-right">Volume</th>
                    <th className="py-2.5 px-3.5 text-right">Origin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] text-xs font-mono tabular-nums">
                  {paged.items.map((flow) => {
                    const severity = flow.severity ?? deriveFlowSeverity(flow.classification);
                    return (
                      <tr key={flow.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                        <td className="py-2.5 px-3.5 font-sans font-semibold text-[#BEF264] whitespace-nowrap">
                          {flow.classification}
                        </td>
                        <td className="py-2.5 px-3 font-sans whitespace-nowrap">
                          <SeverityIndicator severity={severity} />
                        </td>
                        <td className="py-2.5 px-3 text-[#F1F5F9] whitespace-nowrap">
                          {flow.sourceIp}:{flow.sourcePort}
                        </td>
                        <td className="py-2.5 px-3 text-[#F1F5F9] whitespace-nowrap">
                          {flow.destinationIp}:{flow.destinationPort}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-slate-300 whitespace-nowrap">
                          <div>{flow.detectionMethod ?? 'Signature'}</div>
                          <div className="font-mono text-[11px] text-[#94A3B8]">
                            {typeof flow.anomalyScore === 'number'
                              ? `Anomaly ${flow.anomalyScore.toFixed(2)}`
                              : 'Score Unavailable'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300 whitespace-nowrap">
                          {flow.packetCount} pkts · {formatBytes(flow.bytesSent + flow.bytesReceived)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-sans whitespace-nowrap font-medium">
                          <span className={flow.isDemo ? 'text-[#F59E0B]' : 'text-[#34D399]'}>
                            {flow.isDemo ? 'DEMO DATA' : 'ML VERIFIED'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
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
            itemLabel="flows"
          />
        </section>

        {/* Single-Flow Inference Contract Tester */}
        <section className="xl:col-span-4 soc-panel-violet rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#D9F99D] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Live Flow Inference Contract
            </h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Dispatch a single flow vector to <code className="text-[#D9F99D] font-semibold">POST /api/v1/detect/flow</code>.
            Status:{' '}
            <span className={mlHealth?.connected ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
              {mlHealth?.connected ? 'Connected' : 'Detection Engine Disconnected'}
            </span>.
          </p>

          <form onSubmit={handleTestFlowDetection} className="space-y-3">
            <div>
              <label htmlFor="flow-src-ip" className="block text-xs text-slate-300 font-medium mb-1">
                Source IP
              </label>
              <input
                id="flow-src-ip"
                type="text"
                required
                value={srcIp}
                onChange={(e) => setSrcIp(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg soc-input"
              />
            </div>

            <div>
              <label htmlFor="flow-dst-ip" className="block text-xs text-slate-300 font-medium mb-1">
                Destination IP
              </label>
              <input
                id="flow-dst-ip"
                type="text"
                required
                value={dstIp}
                onChange={(e) => setDstIp(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg soc-input"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="flow-dst-port" className="block text-xs text-slate-300 font-medium mb-1">
                  Dst Port
                </label>
                <input
                  id="flow-dst-port"
                  type="number"
                  min={0}
                  max={65535}
                  value={dstPort}
                  onChange={(e) => setDstPort(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg soc-input"
                />
              </div>
              <div>
                <label htmlFor="flow-proto" className="block text-xs text-slate-300 font-medium mb-1">
                  Protocol
                </label>
                <select
                  id="flow-proto"
                  value={protocol}
                  onChange={(e) => setProtocol(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono rounded-lg soc-input"
                >
                  <option value="TCP">TCP</option>
                  <option value="UDP">UDP</option>
                  <option value="ICMP">ICMP</option>
                  <option value="HTTP">HTTP</option>
                </select>
              </div>
              <div>
                <label htmlFor="flow-pkts" className="block text-xs text-slate-300 font-medium mb-1">
                  Packets
                </label>
                <input
                  id="flow-pkts"
                  type="number"
                  min={1}
                  value={packetCount}
                  onChange={(e) => setPacketCount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg soc-input"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={detectLoading}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold rounded-full soc-btn-lime transition-all disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              {detectLoading ? 'Querying ML Service...' : 'Test Flow Classification'}
            </button>
          </form>

          {detectResult && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                {detectResult.connected ? 'Inference Response' : 'Detection Engine Disconnected'}
              </div>
              <pre className="p-3 rounded-md soc-subpanel text-[11px] font-mono text-slate-200 overflow-x-auto">
                {JSON.stringify(detectResult, null, 2)}
              </pre>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
