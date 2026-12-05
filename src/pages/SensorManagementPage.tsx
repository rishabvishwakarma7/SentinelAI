import { useState } from 'react';
import { Copy, Plus, Radio, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { StatusText } from '../components/SeverityLabel.tsx';
import type { NetworkSensor, SensorStatus, ToastMessage } from '../types/sentinel.ts';

interface SensorManagementPageProps {
  orgId: string;
  sensors: NetworkSensor[];
  liveSensors: NetworkSensor[];
  canWrite: boolean;
  onRegisterSensor: (payload: {
    id: string;
    name: string;
    interfaceName: string;
    location: string;
  }) => Promise<void> | void;
  onDeleteSensor?: (sensor: NetworkSensor) => Promise<void> | void;
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

export function SensorManagementPage({
  orgId,
  sensors,
  liveSensors,
  canWrite,
  onRegisterSensor,
  onDeleteSensor,
  onNotify,
}: SensorManagementPageProps) {
  const [name, setName] = useState('');
  const [interfaceName, setInterfaceName] = useState('eth0');
  const [location, setLocation] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<SensorStatus | 'ALL'>('ALL');
  const [pendingDelete, setPendingDelete] = useState<NetworkSensor | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || location.trim().length < 2) return;
    const sensorId = `sensor-${Date.now().toString(36)}`;
    void onRegisterSensor({
      id: sensorId,
      name: name.trim(),
      interfaceName: interfaceName.trim() || 'eth0',
      location: location.trim(),
    });
    setName('');
    setLocation('');
  };

  const mergedSensors = liveSensors.length > 0 ? liveSensors : sensors;
  const filteredSensors = mergedSensors.filter((s) => {
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.interfaceName.toLowerCase().includes(q) ||
      s.location.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q)
    );
  });

  const heartbeatSample = `POST /api/sensors/ingest
{
  "orgId": "${orgId}",
  "sensorId": "edge-probe-01",
  "interfaceName": "eth0",
  "location": "dmz-ingress"
}`;

  const handleCopyHeartbeat = async () => {
    try {
      await navigator.clipboard.writeText(heartbeatSample);
      onNotify?.('success', 'Sensor ingest payload copied');
    } catch {
      onNotify?.('error', 'Clipboard copy failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Sensor Registration Form */}
        <section className="xl:col-span-4 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#D9F99D] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-100">Register Passive Sensor</h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            SentinelAI sensors operate in passive span/tap mode only. Automatic traffic blocking
            is strictly disabled.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="sensor-name" className="block text-xs font-medium text-slate-300 mb-1">
                Sensor Name
              </label>
              <input
                id="sensor-name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., AWS VPC Mirror Probe 01"
                className="w-full px-3 py-1.5 text-xs rounded-lg soc-input"
              />
            </div>

            <div>
              <label htmlFor="sensor-iface" className="block text-xs font-medium text-slate-300 mb-1">
                Capture Interface
              </label>
              <input
                id="sensor-iface"
                required
                value={interfaceName}
                onChange={(e) => setInterfaceName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg soc-input"
              />
            </div>

            <div>
              <label htmlFor="sensor-location" className="block text-xs font-medium text-slate-300 mb-1">
                Network Segment / Location
              </label>
              <input
                id="sensor-location"
                required
                minLength={2}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Core DMZ Segment A"
                className="w-full px-3 py-1.5 text-xs rounded-lg soc-input"
              />
            </div>

            <button
              type="submit"
              disabled={!canWrite}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold rounded-lg soc-btn-lime transition-all disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Register Sensor Record
            </button>
          </form>

          <div className="pt-3 border-t border-white/[0.08] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-300">Agent Heartbeat Endpoint</div>
              <button
                type="button"
                onClick={() => void handleCopyHeartbeat()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D9F99D] hover:text-[#ECFCCB]"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                Copy
              </button>
            </div>
            <pre className="p-3 rounded-lg soc-subpanel text-[11px] font-mono text-slate-300 overflow-x-auto">
              {heartbeatSample}
            </pre>
          </div>
        </section>

        {/* Sensor Inventory Table */}
        <section className="xl:col-span-8 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">Sensor Inventory</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {liveSensors.length} active live sensor(s) connected ·{' '}
                {liveSensors.length === 0 ? 'Includes DEMO templates' : 'Live telemetry'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Search sensors"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, interface, segment..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
                />
              </div>
              <select
                aria-label="Filter sensors by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as SensorStatus | 'ALL')}
                className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
              >
                <option value="ALL">All Statuses</option>
                <option value="connected">Connected</option>
                <option value="pending">Pending</option>
                <option value="degraded">Degraded</option>
                <option value="disconnected">Disconnected</option>
              </select>
            </div>
          </div>

          {filteredSensors.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#94A3B8]">
              No sensors match your current filter criteria.
            </div>
          ) : (
            <div className="soc-table-shell overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                    <th className="py-2.5 px-3.5">Name</th>
                    <th className="py-2.5 px-3">Interface</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Origin</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] text-xs">
                  {filteredSensors.map((sensor) => (
                    <tr key={sensor.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                      <td className="py-2.5 px-3.5 font-medium text-[#F1F5F9] whitespace-nowrap">{sensor.name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">{sensor.interfaceName}</td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{sensor.location}</td>
                      <td className="py-2.5 px-3 text-[#94A3B8] whitespace-nowrap">
                        {sensor.isDemo ? 'DEMO DATA' : 'REGISTERED'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <StatusText status={sensor.status} />
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        {!sensor.isDemo && onDeleteSensor ? (
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => setPendingDelete(sensor)}
                            aria-label={`Remove sensor ${sensor.name}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#F87171] hover:text-red-300 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">Template</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove Registered Sensor"
        description={
          pendingDelete
            ? `Remove "${pendingDelete.name}" (${pendingDelete.interfaceName}) from organization sensor inventory?`
            : ''
        }
        confirmLabel="Remove Sensor"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete && onDeleteSensor) {
            void onDeleteSensor(pendingDelete);
            setPendingDelete(null);
          }
        }}
      />
    </div>
  );
}
