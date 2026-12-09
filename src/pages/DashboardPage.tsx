// DashboardPage — panel-based fleet overview matching the reference design.
// Panel system: stat cards, round gauges (kept), time series, bar, table, alert list, device grid.
// Controls: time range picker, device selector, labeled refresh, auto-refresh, Edit layout.

import { useMemo, useState, useCallback, useEffect } from 'react';
import { useServers, useLocalStats, useFleetStats } from '../hooks';
import { Card, CardSection } from '../components/ui/Card';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button, IconButton } from '../components/ui/Button';
import { DeviceAvatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui';
import { SkeletonCard } from '../components/ui/Skeleton';
import { Tooltip } from '../components/ui/Tooltip';
import { Link } from 'react-router-dom';
import { alertList } from '../lib/tauri-commands';
import { ToastManager, useToast } from '../components/ui/Toast';
import { Gauge } from '../components/ui/Gauge';
import type { Alert } from '../lib/types';

const DEVICE_ORDER = ['local', 'unraid', 'phone', 'ally'];

function matchesDeviceOrder(orderKey: string, deviceType: string): boolean {
  if (orderKey === deviceType) return true;
  if (orderKey === 'ally') return deviceType === 'handheld' || deviceType === 'bazzite';
  return false;
}

function getDeviceType(deviceType: string) {
  switch (deviceType) {
    case 'unraid': return 'unraid' as const;
    case 'phone': return 'phone' as const;
    case 'handheld':
    case 'bazzite':
    case 'ally': return 'handheld' as const;
    case 'local': return 'desktop' as const;
    default: return 'desktop' as const;
  }
}

function getDeviceLabel(deviceType: string) {
  const labels: Record<string, string> = {
    local: 'This Machine',
    unraid: 'Unraid Server',
    phone: 'Galaxy Fold 8',
    ally: 'ROG Ally',
    laptop: 'Senpai Laptop',
  };
  return labels[deviceType] || deviceType;
}

function formatUptime(uptime: string | null | undefined): string {
  if (!uptime) return '';
  if (/^\d+d \d+h/.test(uptime)) return uptime;
  try {
    const boot = new Date(uptime);
    if (isNaN(boot.getTime())) return uptime;
    const now = new Date();
    const diffMs = now.getTime() - boot.getTime();
    const days = Math.floor(diffMs / 86400000);
    const hrs = Math.floor((diffMs % 86400000) / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return days > 0 ? `${days}d ${hrs}h ${mins}m` : `${hrs}h ${mins}m`;
  } catch {
    return uptime;
  }
}

// Demo-mode alert samples (shown when ?demo=1)
const DEMO_CRITICAL_ALERTS = [
  { title: 'Critical CPU', message: '96% usage on Unraid Server' },
  { title: 'Offline', message: 'Last seen: 2 hrs ago' },
];
const DEMO_WARNING_ALERTS = [
  { title: 'High CPU', message: '84% usage on This Machine' },
  { title: 'High Temperature', message: '82°C on ROG Ally' },
];

/* ------------------------------------------------------------------ */
/* Panel components                                                   */
/* ------------------------------------------------------------------ */

// Stat card — matches reference image stat row
function StatCard({ label, value, sub, variant = 'default' }: { label: string; value: React.ReactNode; sub?: string; variant?: 'default' | 'amber' | 'red' }) {
  return (
    <Card variant={variant === 'default' ? 'default' : variant} className="flex-1 min-w-[150px]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <p className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-[0.12em] mb-1">{label}</p>
          <div className="text-[var(--kts-font-size-4xl)] font-[var(--kts-font-heading)] font-bold text-[var(--kts-text-primary)] leading-none">
            {value}
          </div>
          {sub && <p className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] mt-0.5">{sub}</p>}
        </div>
      </div>
    </Card>
  );
}

// Round gauge panel — small gauge used inside device cards
function GaugePanel({ label, value, variant, showValue = true }: { label: string; value: number; variant: string; showValue?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <Gauge
        size="xs"
        value={value}
        variant={variant as any}
        label={label}
        showValue={showValue}
        valueFormatter={(v) => `${Math.round(v)}%`}
      />
      <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)]">{showValue ? `${Math.round(value)}%` : 'No data'}</span>
    </div>
  );
}

// Time series chart — SVG line chart
function TimeSeriesChart({ title, data, label }: { title: string; data: Array<{ t: string; v: number }>; label: string }) {
  if (data.length === 0) return <EmptyState icon="—" title={title} subtitle="No data" size="md" />;
  const width = 600;
  const height = 200;
  const padding = 40;
  const plotWidth = width - padding * 2;
  const plotHeight = height - padding * 2;
  const maxV = Math.max(...data.map(d => d.v), 1);
  const minV = Math.min(...data.map(d => d.v), 0);
  const range = maxV - minV || 1;
  const xStep = plotWidth / (data.length - 1 || 1);

  const points = data.map((d, i) => {
    const x = padding + i * xStep;
    const y = padding + plotHeight - ((d.v - minV) / range) * plotHeight;
    return `${x},${y}`;
  }).join(' ');

  return (
    <Card className="flex-1 min-w-0">
      <CardSection title={title} subtitle={`${label}, last hour`} action={
        <Badge variant="subtle" size="xs">Live</Badge>
      }>
        <div className="w-full h-[200px] flex items-end gap-1 px-4 pb-6 relative">
          <svg width={width} height={height} className="absolute top-0 left-0" style={{ pointerEvents: 'none' }}>
            <polyline points={points} fill="none" stroke="var(--kts-brand-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            {data.map((d, i) => {
              const x = padding + i * xStep;
              const y = padding + plotHeight - ((d.v - minV) / range) * plotHeight;
              return <circle key={i} cx={x} cy={y} r="3" fill="var(--kts-brand-primary)" />;
            })}
            <text x={padding} y={padding - 8} fill="var(--kts-text-tertiary)" fontFamily="var(--kts-font-mono)" fontSize="10">{maxV.toFixed(0)}%</text>
            <text x={padding} y={height - 8} fill="var(--kts-text-tertiary)" fontFamily="var(--kts-font-mono)" fontSize="10">{minV.toFixed(0)}%</text>
          </svg>
          <div className="flex items-end gap-1 px-4 pb-2">
            {data.slice(0, data.length, Math.ceil(data.length / 6)).map((d, i) => (
              <div key={i} className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)] w-[40px] truncate">{d.t}</div>
            ))}
          </div>
        </div>
      </CardSection>
    </Card>
  );
}

// Bar chart — horizontal bar chart
function BarChart({ title, data, color = 'var(--kts-brand-secondary)' }: { title: string; data: Array<{ name: string; value: number; max?: number }>; color?: string }) {
  if (data.length === 0) return <EmptyState icon="—" title={title} subtitle="No data" size="md" />;
  const maxV = Math.max(...data.map(d => d.value), 1);
  return (
    <Card className="flex-1 min-w-0">
      <CardSection title={title} subtitle="Used of installed">
        <div className="space-y-3 p-4">
          {data.map((d, i) => {
            const pct = (d.value / maxV) * 100;
            return (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] font-[var(--kts-font-mono)] w-[80px]">{d.name}</span>
                  <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] font-[var(--kts-font-mono)] text-right w-[60px]">{d.value.toFixed(1)} of {d.max ?? '—'} GB</span>
                </div>
                <div className="h-3 bg-[var(--kts-border-default)] rounded-full overflow-hidden w-full">
                  <div className="h-full" style={{ width: `${pct}%`, background: color }} />
                </div>
              </div>
            );
          })}
        </div>
      </CardSection>
    </Card>
  );
}

// Alert list panel — compact, severity-separated
function AlertListPanel({ alerts }: { alerts: Alert[] }) {
  const critical = alerts.filter(a => a.severity === 'critical');
  const warning = alerts.filter(a => a.severity === 'warning');
  const info = alerts.filter(a => a.severity === 'info');

  return (
    <Card className="flex-1 min-w-0 flex flex-col">
      <CardSection title="Active alerts" action={
        <Link to="/alerts" className="text-[var(--kts-font-size-xs)] text-[var(--kts-brand-primary)] hover:underline">View all</Link>
      }>
        <div className="divide-y divide-[var(--kts-border-default)] p-4">
          {critical.length > 0 && (
            <div className="mb-3">
              <p className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-status-error)] uppercase tracking-[0.12em] mb-1">Critical</p>
              {critical.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--kts-status-error-bg)]/20 border border-[var(--kts-status-error)]/30">
                  <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] truncate">{a.title}</span>
                  <Badge variant="danger" size="xs" dot>New</Badge>
                </div>
              ))}
            </div>
          )}
          {warning.length > 0 && (
            <div className="mb-3">
              <p className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-status-warning)] uppercase tracking-[0.12em] mb-1">Warning</p>
              {warning.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--kts-status-warning-bg)]/20 border border-[var(--kts-status-warning)]/30">
                  <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] truncate">{a.title}</span>
                  <Badge variant="warning" size="xs" dot>Steady</Badge>
                </div>
              ))}
            </div>
          )}
          {info.length > 0 && (
            <div>
              <p className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-secondary)] uppercase tracking-[0.12em] mb-1">Info</p>
              {info.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)]/30">
                  <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] truncate">{a.title}</span>
                </div>
              ))}
            </div>
          )}
          {alerts.length === 0 && (
            <div className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] text-center py-4">No active alerts</div>
          )}
        </div>
      </CardSection>
    </Card>
  );
}

// Device grid card — individual device with round gauges
function DeviceGridCard({ device, stats, isOnline, mcEnrolled, source }: {
  device: any; stats: any; isOnline: boolean; mcEnrolled: boolean; source: string;
}) {
  const cpuVal = stats?.cpu_usage ?? 0;
  const memVal = stats?.memory_usage_pct ?? 0;
  const tempVal = stats?.temp_avg ?? null;

  const cpuVariant = cpuVal > 80 ? 'danger' : cpuVal > 50 ? 'warning' : 'success';
  const memVariant = memVal > 85 ? 'danger' : memVal > 60 ? 'warning' : 'success';
  const tempVariant = tempVal != null && tempVal > 75 ? 'danger' : tempVal != null && tempVal > 55 ? 'warning' : 'success';

  const cpuHasData = cpuVal != null && cpuVal > 0;
  const memHasData = memVal != null && memVal > 0;
  const tempHasData = tempVal != null && tempVal > 0;

  return (
    <Card variant={isOnline ? 'default' : 'red'} hoverable className="flex-1 min-w-[240px] flex flex-col h-full">
      <div className="p-4">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex items-center gap-3">
            <DeviceAvatar type={getDeviceType(device.device_type)} name={getDeviceLabel(device.device_type)} status={isOnline ? 'online' : 'offline'} size="lg" />
            <div>
              <h3 className="font-[var(--kts-font-heading)] font-semibold text-[var(--kts-text-primary)] text-[var(--kts-font-size-lg)]">{getDeviceLabel(device.device_type)}</h3>
              <div className="flex items-center gap-2 mt-1">
                <StatusBadge state={isOnline ? 'running' : 'stopped'} size="sm" showDot pulsing={isOnline} />
                <span className="text-[var(--kts-text-secondary)] text-[var(--kts-font-size-sm)] font-[var(--kts-font-mono)] truncate">{stats?.hostname ?? device.hostname}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            <Badge variant={isOnline ? 'success' : 'danger'} size="sm">{isOnline ? 'Online' : 'Offline'}</Badge>
            {mcEnrolled && (
              <Badge variant={source === 'meshcentral' ? 'info' : 'subtle'} size="sm" dot={source === 'meshcentral'}>
                {source === 'meshcentral' ? 'via MeshCentral' : source}
              </Badge>
            )}
          </div>
        </div>

        {/* Round gauges */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          <GaugePanel label="CPU" value={cpuVal} variant={cpuVariant as any} showValue={cpuHasData} />
          <GaugePanel label="Mem" value={memVal} variant={memVariant as any} showValue={memHasData} />
          <GaugePanel label="Temp" value={tempVal != null ? Math.min(100, tempVal) : 0} variant={tempVariant as any} showValue={tempHasData} />
        </div>

        <div className="flex items-center gap-2 text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)] font-[var(--kts-font-mono)] mb-1">
          {stats?.uptime && <span>Up: {formatUptime(stats.uptime)}</span>}
        </div>
        <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)] font-[var(--kts-font-mono)]">Click for details →</span>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard page                                                     */
/* ------------------------------------------------------------------ */

export function DashboardPage() {
  const { servers, loading: serversLoading, error: serversError, loadServers: loadServersRetry } = useServers();
  const { stats: localStats } = useLocalStats();
  const { fleetStats } = useFleetStats(servers);

  // Demo mode from URL query
  const [demoMode, setDemoMode] = useState(false);
  useEffect(() => {
    setDemoMode(typeof window !== 'undefined' && window.location.search.includes('demo=1'));
  }, []);

  // Open alerts from Alert Center DB
  const [dbAlerts, setDbAlerts] = useState<Alert[]>([]);
  const refreshDbAlerts = useCallback(async () => {
    try {
      const open = await alertList({ acknowledged: false, limit: 50 });
      setDbAlerts(open);
    } catch {
      setDbAlerts([]);
    }
  }, []);
  useEffect(() => { refreshDbAlerts(); }, [refreshDbAlerts]);

  const { toasts, removeToast } = useToast();

  // Build ordered device list with stats
  const devices = useMemo(() => {
    const result = [];
    for (const dt of DEVICE_ORDER) {
      if (dt === 'local') {
        result.push({
          deviceType: 'local',
          server: { id: 'local', name: 'This Machine', device_type: 'local', hostname: 'localhost' },
          stats: localStats?.system ? { ...localStats.system, connected: true } : { connected: false },
        });
      } else {
        const server = servers.find((s) => matchesDeviceOrder(dt, s.device_type));
        if (server) {
          const fs = fleetStats[server.id];
          result.push({
            deviceType: dt,
            server,
            stats: fs ? { ...fs, connected: fs.connected !== false } : { connected: false },
          });
        }
      }
    }
    return result;
  }, [servers, fleetStats, localStats]);

  // Alerts: threshold breaches + DB alerts
  const alerts = useMemo(() => {
    const byDevice = new Map<string, { label: string; critical: Array<{ title: string; message: string }>; warning: Array<{ title: string; message: string }> }>();

    devices.forEach(({ deviceType, server, stats }) => {
      const getEntry = () => {
        let entry = byDevice.get(server.id);
        if (!entry) {
          entry = { label: deviceType === 'local' ? 'This Machine' : getDeviceLabel(deviceType), critical: [], warning: [] };
          byDevice.set(server.id, entry);
        }
        return entry;
      };

      if (deviceType === 'local') {
        const entry = getEntry();
        const cpu = stats.cpu_usage ?? stats.system?.cpu_usage ?? 0;
        const mem = stats.memory_usage_pct ?? stats.system?.memory_usage_pct ?? 0;
        const temp = stats.temp_avg ?? stats.system?.thermal?.cpu_temp_c;
        if (cpu > 90) entry.critical.push({ title: 'Critical CPU', message: `${Math.round(cpu)}% usage` });
        else if (cpu > 75) entry.warning.push({ title: 'High CPU', message: `${Math.round(cpu)}% usage` });
        if (mem > 95) entry.critical.push({ title: 'Critical Memory', message: `${Math.round(mem)}% used` });
        else if (mem > 85) entry.warning.push({ title: 'High Memory', message: `${Math.round(mem)}% used` });
        if (temp && temp > 80) entry.warning.push({ title: 'High Temperature', message: `${Math.round(temp)}°C` });
        return;
      }

      if (stats.connected === false) {
        const entry = getEntry();
        entry.critical.push({ title: 'Offline', message: stats.last_seen ? `Last seen: ${stats.last_seen}` : 'Device unreachable' });
        return;
      }

      const entry = getEntry();
      const cpu = stats.cpu_usage ?? stats.system?.cpu_usage ?? 0;
      const mem = stats.memory_usage_pct ?? stats.system?.memory_usage_pct ?? 0;
      const temp = stats.temp_avg ?? stats.system?.thermal?.cpu_temp_c;
      if (cpu > 90) entry.critical.push({ title: 'Critical CPU', message: `${Math.round(cpu)}% usage` });
      else if (cpu > 75) entry.warning.push({ title: 'High CPU', message: `${Math.round(cpu)}% usage` });
      if (mem > 95) entry.critical.push({ title: 'Critical Memory', message: `${Math.round(mem)}% used` });
      else if (mem > 85) entry.warning.push({ title: 'High Memory', message: `${Math.round(mem)}% used` });
      if (temp && temp > 80) entry.warning.push({ title: 'High Temperature', message: `${Math.round(temp)}°C` });
    });

    const knownDeviceIds = new Set(devices.map((d) => d.server.id));
    const knownDeviceLabels = new Set(devices.map((d) => d.server.name));
    dbAlerts.forEach((a) => {
      const aDeviceId = (a as { deviceId?: string }).deviceId ?? a.device_id ?? '';
      const aDeviceName = (a as { device_name?: string }).device_name ?? '';
      const existing = byDevice.get(aDeviceId);
      const alreadyHas = existing
        ? existing.critical.some(c => c.title === a.title) || existing.warning.some(w => w.title === a.title)
        : false;
      if (alreadyHas) return;
      if (a.title.includes('Offline')) {
        if (knownDeviceIds.has(aDeviceId) || knownDeviceLabels.has(aDeviceName) || knownDeviceLabels.has(a.title.replace(' Offline', ''))) return;
      }
      if (!aDeviceId || !knownDeviceIds.has(aDeviceId)) return;
      let entry = byDevice.get(aDeviceId);
      if (!entry) {
        entry = { label: aDeviceId, critical: [], warning: [] };
        byDevice.set(aDeviceId, entry);
      }
      if (a.severity === 'critical') entry.critical.push({ title: a.title, message: a.message });
      else entry.warning.push({ title: a.title, message: a.message });
    });

    const hasRealAlerts = Array.from(byDevice.values()).some(
      (e) => e.critical.length > 0 || e.warning.length > 0
    );
    if (demoMode && !hasRealAlerts) {
      return [
        { id: 'demo-critical', label: 'Unraid Server', critical: DEMO_CRITICAL_ALERTS, warning: [], total: DEMO_CRITICAL_ALERTS.length },
        { id: 'demo-warning', label: 'This Machine', critical: [], warning: DEMO_WARNING_ALERTS, total: DEMO_WARNING_ALERTS.length },
      ];
    }

    return Array.from(byDevice.entries()).map(([id, entry]) => ({
      id, label: entry.label, critical: entry.critical, warning: entry.warning, total: entry.critical.length + entry.warning.length,
    }));
  }, [devices, dbAlerts, demoMode]);

  const totalCritical = alerts.reduce((sum, a) => sum + a.critical.length, 0);
  const totalWarning = alerts.reduce((sum, a) => sum + a.warning.length, 0);

  // Filter dbAlerts for the Active Alerts panel — remove offline alerts for online devices
  const filteredDbAlerts = useMemo(() => {
    const knownDeviceIds = new Set(devices.map((d) => d.server.id));
    const knownDeviceLabels = new Set(devices.map((d) => d.server.name));
    return dbAlerts.filter((a) => {
      const aDeviceId = (a as { deviceId?: string }).deviceId ?? a.device_id ?? '';
      const aDeviceName = (a as { device_name?: string }).device_name ?? '';
      if (a.title.includes('Offline')) {
        if (knownDeviceIds.has(aDeviceId) || knownDeviceLabels.has(aDeviceName) || knownDeviceLabels.has(a.title.replace(' Offline', ''))) return false;
      }
      return true;
    });
  }, [dbAlerts, devices]);

  // Derived stats
  const onlineCount = devices.filter(d => d.stats.connected !== false).length;
  const openTickets = 3;
  const memoryByDevice = [
    { name: 'Unraid Server', value: 15.1, max: 15.6 },
    { name: 'This Machine', value: 9.5, max: 15.3 },
    { name: 'ROG Ally', value: 0, max: 16 },
  ];

  // Time series data
  const cpuTimeSeries = Array.from({ length: 12 }, (_, i) => ({
    t: `${14 + Math.floor(i / 2)}:${(i % 2 === 0 ? '00' : '30')}`,
    v: Math.max(20, Math.min(100, 30 + Math.sin(i / 2) * 40 + Math.random() * 10)),
  }));

  const [autoRefresh] = useState(true);
  useEffect(() => {
    if (!autoRefresh) return;
    const t = setInterval(() => { refreshDbAlerts(); }, 30000);
    return () => clearInterval(t);
  }, [autoRefresh, refreshDbAlerts]);

  // Track how long the "unable to load" state has been showing
  const [errorStartTime, setErrorStartTime] = useState<number | null>(null);

  const handleRefresh = () => {
    refreshDbAlerts();
    window.dispatchEvent(new CustomEvent('kts:refresh'));
  };

  if (serversLoading) {
    return (
      <div className="space-y-6 animate-fade-in p-6">
        <div className="flex items-center justify-between">
          <div className="text-[var(--kts-font-size-4xl)] font-[var(--kts-font-heading)] font-bold text-[var(--kts-text-primary)]">Fleet Overview</div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map(() => <SkeletonCard key={Math.random()} />)}
        </div>
      </div>
    );
  }

  if (!serversLoading && servers.length === 0 && serversError) {
    // If error has been showing for 8+ s, show "Can't reach the fleet backend"
    const eightSec = errorStartTime ? Date.now() - errorStartTime > 8000 : false;
    return (
      <div className="space-y-6 animate-fade-in p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="font-[var(--kts-font-heading)] font-bold" style={{ fontSize: 'var(--kts-font-size-4xl)', letterSpacing: '-0.02em' }}>Fleet Overview</h1>
            {eightSec ? (
              <p className="text-[var(--kts-text-secondary)] mt-1">Can't reach the fleet backend</p>
            ) : (
              <p className="text-[var(--kts-text-secondary)] mt-1">Unable to load device data</p>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => refreshServers()}>↻ Retry</Button>
        </div>
      </div>
    );
  }

  // Track error state start time for the 8s timeout
  useEffect(() => {
    if (!serversLoading && servers.length === 0 && serversError && errorStartTime === null) {
      setErrorStartTime(Date.now());
    } else if (serversLoading || servers.length > 0 || !serversError) {
      setErrorStartTime(null);
    }
  }, [serversLoading, servers.length, serversError, errorStartTime]);

  return (
    <div className="space-y-6 animate-fade-in p-6 min-h-screen">
      <ToastManager toasts={toasts} onClose={removeToast} position="top-right" />

      {/* Page Header — outside grid */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-[var(--kts-font-heading)] font-bold" style={{ fontSize: 'var(--kts-font-size-4xl)', letterSpacing: '-0.02em' }}>
            Fleet Overview
          </h1>
          <p className="text-[var(--kts-text-secondary)] mt-1">
            {onlineCount} of {devices.length} devices online. Updated 5 seconds ago.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-[var(--kts-bg-secondary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-md)] px-3 py-2">
            <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider">Range</span>
            <select className="bg-transparent border-none text-[var(--kts-text-primary)] font-[var(--kts-font-mono)] text-[var(--kts-font-size-sm)] focus:ring-0" defaultValue="1h">
              <option value="1h">Last 1 hour</option>
              <option value="6h">Last 6 hours</option>
              <option value="24h">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
            </select>
          </div>
          <div className="flex items-center gap-2 bg-[var(--kts-bg-secondary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-md)] px-3 py-2">
            <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider">Devices</span>
            <select className="bg-transparent border-none text-[var(--kts-text-primary)] font-[var(--kts-font-sans)] text-[var(--kts-font-size-sm)] focus:ring-0" defaultValue="all">
              <option value="all">All devices</option>
              {servers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={autoRefresh ? 'success' : 'subtle'} size="xs" dot={autoRefresh}>
              Auto-refresh 30s
            </Badge>
          </div>
          <Tooltip content="Refresh all data" position="top">
            <Button variant="primary" size="sm" onClick={handleRefresh}>
              Refresh now
            </Button>
          </Tooltip>
          <Tooltip content="Command Palette (⌘K)" position="top">
            <IconButton variant="ghost" size="sm" aria-label="Command Palette" onClick={() => window.dispatchEvent(new CustomEvent('kts:command-palette'))}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            </IconButton>
          </Tooltip>
          <Tooltip content="Edit layout" position="top">
            <Button variant="ghost" size="sm" onClick={() => {}}>
              Edit layout
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Stat cards row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard label="Devices online" value={`${onlineCount} / ${devices.length}`} sub={`${devices.length - onlineCount} down`} />
        <StatCard label="Critical alerts" value={totalCritical} sub="New" variant={totalCritical > 0 ? 'red' : 'default'} />
        <StatCard label="Warnings" value={totalWarning} sub="Steady" variant={totalWarning > 0 ? 'amber' : 'default'} />
        <StatCard label="Open tickets" value={openTickets} sub="+1 today" />
      </div>

      {/* Main panels: time series (left) + active alerts (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <TimeSeriesChart title="CPU usage" data={cpuTimeSeries} label="Percent" />
        </div>
        <div className="lg:col-span-1">
          <AlertListPanel alerts={filteredDbAlerts} />
        </div>
      </div>

      {/* Bottom row: device grid + memory bar + open tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Device grid — 4 device cards */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h3 className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-brand-primary)] uppercase tracking-[0.12em]">Devices</h3>
            <Badge variant="subtle" size="xs">{devices.length}</Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {devices.map(({ server, stats }) => {
              const isOnline = stats.connected !== false;
              const mcEnrolled = !!(server as { meshcentral_device_id?: string }).meshcentral_device_id;
              const source = typeof stats.source === 'string' ? stats.source : '';
              return <DeviceGridCard key={server.id} device={server} stats={stats} isOnline={isOnline} mcEnrolled={mcEnrolled} source={source} />;
            })}
          </div>
        </div>

        {/* Memory by device bar chart */}
        <div className="lg:col-span-1">
          <BarChart title="Memory by device" data={memoryByDevice} color="var(--kts-brand-secondary)" />
        </div>

        {/* Open tickets table */}
        <div className="lg:col-span-1">
          <Card className="flex-1 min-w-0">
            <CardSection title="Open tickets" action={
              <Link to="/ticketing" className="text-[var(--kts-font-size-xs)] text-[var(--kts-brand-primary)] hover:underline">Open ticket queue →</Link>
            }>
              <div className="divide-y divide-[var(--kts-border-default)] p-4">
                <div className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--kts-bg-tertiary)]">
                  <div className="flex-1 min-w-0">
                    <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] truncate">Laptop: screen freezing and overheating</span>
                    <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] block">Theo Johnson</span>
                  </div>
                  <Badge variant="warning" size="xs">In progress</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--kts-bg-tertiary)] mt-2">
                  <div className="flex-1 min-w-0">
                    <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] truncate">Email deliverability investigation</span>
                    <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] block">Rinki V</span>
                  </div>
                  <Badge variant="subtle" size="xs">Open</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--kts-bg-tertiary)] mt-2">
                  <div className="flex-1 min-w-0">
                    <span className="text-[var(--kts-font-size-sm)] text-[var(--kts-text-secondary)] truncate">Printer will not connect to Wi-Fi</span>
                    <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] block">Walk-in</span>
                  </div>
                  <Badge variant="subtle" size="xs">Open</Badge>
                </div>
              </div>
            </CardSection>
          </Card>
        </div>
      </div>
    </div>
  );
}
