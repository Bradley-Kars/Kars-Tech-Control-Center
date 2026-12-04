import { useState, useEffect, useCallback } from 'react';
import type { ServerConfig, GpuInfo } from '../../lib/types';
import {
  getGpuInfo,
  getDockerContainers,
  meshcentralReboot,
  meshcentralShutdown,
  getArrayInfo,
  getPhoneDeviceInfo,
  getPhoneBattery,
  getPhoneMemory,
  getPhoneCpu,
  getPhoneStorage,
  getKdeConnectNotifications,
  getKdeConnectMpris,
  getAdGuardStats,
  getMySpeedSummary,
  steamdeckGetBattery,
  steamdeckGetThermal,
  steamdeckGetDeskflowStatus,
  steamdeckGetSystemStats,
  steamdeckGetDisk,
  steamdeckGetGpu,
  getLocalSystemStats,
} from '../../lib/tauri-commands';
import { CardSection, Button, EmptyState, StatusPill, ProgressBar } from '../../components/ui';

type Page =
  | 'dashboard'
  | 'phone'
  | 'steamdeck'
  | 'docker'
  | 'storage'
  | 'system'
  | 'network'
  | 'nextcloud'
  | 'lidarr'
  | 'homeassistant'
  | 'myspeed'
  | 'adguard';

interface Props {
  servers: ServerConfig[];
  stats: any;
  onRefresh: () => void;
  onNavigate?: (page: Page) => void;
}

function StatCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <CardSection title={title}>
      <div className="flex flex-col items-start gap-1">
        <div className="font-mono font-bold text-[var(--kts-text-primary)]">{value}</div>
        {subtitle && <div className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)]">{subtitle}</div>}
      </div>
    </CardSection>
  );
}

function EmptyStatCard({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <CardSection title={title}>
      <EmptyState icon="—" title={title} subtitle={subtitle || "No data available"} size="sm" />
    </CardSection>
  );
}

function humanUptime(iso: string | null | undefined): string {
  if (!iso) return 'Not available';
  try {
    const boot = new Date(iso);
    if (isNaN(boot.getTime())) return 'Not available';
    const now = new Date();
    const diffMs = now.getTime() - boot.getTime();
    const days = Math.floor(diffMs / 86400000);
    const hrs = Math.floor((diffMs % 86400000) / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return days > 0 ? `${days}d ${hrs}h ${mins}m` : `${hrs}h ${mins}m`;
  } catch {
    return 'Not available';
  }
}

export function Dashboard({ servers, stats, onRefresh, onNavigate: _onNavigate }: Props) {
  const unraidServer = servers.find((s) => s.device_type === 'unraid');
  const phoneServer = servers.find((s) => s.device_type === 'phone');
  const steamdeckServer = servers.find((s) => s.device_type === 'steamdeck');

  const [localData, setLocalData] = useState<any>(null);
  const [gpu, setGpu] = useState<GpuInfo | null>(null);
  const [containers, setContainers] = useState<any[]>([]);
  const [arrayInfo, setArrayInfo] = useState<any>(null);
  const [phoneDeviceInfo, setPhoneDeviceInfo] = useState<any>(null);
  const [phoneBattery, setPhoneBattery] = useState<any>(null);
  const [phoneMemory, setPhoneMemory] = useState<any>(null);
  const [phoneCpu, setPhoneCpu] = useState<any>(null);
  const [phoneStorage, setPhoneStorage] = useState<any>(null);
  const [phoneNotifications, setPhoneNotifications] = useState<any[]>([]);
  const [phoneMpris, setPhoneMpris] = useState<any>(null);
  const [steamdeckBattery, setSteamdeckBattery] = useState<any>(null);
  const [steamdeckThermal, setSteamdeckThermal] = useState<any>(null);
  const [steamdeckDeskflow, setSteamdeckDeskflow] = useState(false);
  const [steamdeckStats, setSteamdeckStats] = useState<any>(null);
  const [steamdeckDisk, setSteamdeckDisk] = useState<any>(null);
  const [steamdeckGpu, setSteamdeckGpu] = useState<any>(null);
  const [adguardStats, setAdguardStats] = useState<any>(null);
  const [myspeedStats, setMyspeedStats] = useState<any>(null);

  const refreshLocal = useCallback(async () => {
    try {
      const data = await getLocalSystemStats();
      setLocalData(data && data.system ? data : null);
    } catch (e) {
      console.error('getLocalSystemStats failed:', e);
      setLocalData(null);
    }
  }, []);

  const refreshGpu = useCallback(async () => {
    if (!unraidServer) return;
    try {
      const g = await getGpuInfo(unraidServer.id);
      setGpu(g);
    } catch (e) {
      console.error(`getGpuInfo(${unraidServer.id}) failed:`, e);
      setGpu(null);
    }
  }, [unraidServer]);

  const refreshContainers = useCallback(async () => {
    if (!unraidServer) return;
    try {
      const c = await getDockerContainers(unraidServer.id);
      setContainers(c || []);
    } catch (e) {
      console.error(`getDockerContainers(${unraidServer.id}) failed:`, e);
      setContainers([]);
    }
  }, [unraidServer]);

  const refreshArray = useCallback(async () => {
    if (!unraidServer) return;
    try {
      const info = await getArrayInfo(unraidServer.id);
      setArrayInfo(info || null);
    } catch (e) {
      console.error('getArrayInfo failed:', e);
      setArrayInfo(null);
    }
  }, []);

  const refreshPhone = useCallback(async () => {
    if (!phoneServer) return;
    try {
      const dev = await getPhoneDeviceInfo(phoneServer.id);
      setPhoneDeviceInfo(dev);
      const [bat, mem, cpu, storage, notif, mpris] = await Promise.allSettled([
        getPhoneBattery(phoneServer.id),
        getPhoneMemory(phoneServer.id),
        getPhoneCpu(phoneServer.id),
        getPhoneStorage(phoneServer.id),
        getKdeConnectNotifications(phoneServer.id),
        getKdeConnectMpris(phoneServer.id),
      ]);
      if (bat.status === 'fulfilled') setPhoneBattery(bat.value);
      if (mem.status === 'fulfilled') setPhoneMemory(mem.value);
      if (cpu.status === 'fulfilled') setPhoneCpu(cpu.value);
      if (storage.status === 'fulfilled') setPhoneStorage(storage.value);
      if (notif.status === 'fulfilled') setPhoneNotifications(notif.value || []);
      if (mpris.status === 'fulfilled') setPhoneMpris(mpris.value);
    } catch (e) {
      console.error('Phone refresh failed:', e);
    }
  }, [phoneServer]);

  const refreshSteamdeck = useCallback(async () => {
    if (!steamdeckServer) return;
    try {
      const [bat, therm, desk, stats, disk, gpuRes] = await Promise.allSettled([
        steamdeckGetBattery(steamdeckServer.id),
        steamdeckGetThermal(steamdeckServer.id),
        steamdeckGetDeskflowStatus(steamdeckServer.id),
        steamdeckGetSystemStats(steamdeckServer.id),
        steamdeckGetDisk(steamdeckServer.id),
        steamdeckGetGpu(steamdeckServer.id),
      ]);
      if (bat.status === 'fulfilled') setSteamdeckBattery(bat.value);
      if (therm.status === 'fulfilled') setSteamdeckThermal(therm.value);
      if (desk.status === 'fulfilled') setSteamdeckDeskflow(desk.value?.connected ?? false);
      if (stats.status === 'fulfilled') setSteamdeckStats(stats.value);
      if (disk.status === 'fulfilled') setSteamdeckDisk(disk.value);
      if (gpuRes.status === 'fulfilled') setSteamdeckGpu(gpuRes.value);
    } catch (e) {
      console.error('Steam Deck refresh failed:', e);
    }
  }, [steamdeckServer]);

  const refreshAdguard = useCallback(async () => {
    if (!unraidServer) return;
    try {
      const stats = await getAdGuardStats(unraidServer.id);
      setAdguardStats(stats);
    } catch (e) {
      console.error(`getAdGuardStats(${unraidServer.id}) failed:`, e);
      setAdguardStats(null);
    }
  }, [unraidServer]);

  const refreshMyspeed = useCallback(async () => {
    if (!unraidServer) return;
    try {
      const stats = await getMySpeedSummary(unraidServer.id);
      setMyspeedStats(stats);
    } catch (e) {
      console.error(`getMySpeedSummary(${unraidServer.id}) failed:`, e);
      setMyspeedStats(null);
    }
  }, [unraidServer]);

  useEffect(() => {
    refreshLocal();
    refreshGpu();
    refreshContainers();
    refreshArray();
    refreshPhone();
    refreshSteamdeck();
    refreshAdguard();
    refreshMyspeed();
    const interval = setInterval(() => {
      refreshLocal();
      refreshGpu();
      refreshContainers();
      refreshArray();
      refreshPhone();
      refreshSteamdeck();
      refreshAdguard();
      refreshMyspeed();
    }, 10000);
    return () => clearInterval(interval);
  }, [
    refreshLocal,
    refreshGpu,
    refreshContainers,
    refreshArray,
    refreshPhone,
    refreshSteamdeck,
    refreshAdguard,
    refreshMyspeed,
  ]);

  const memTotalMB = stats?.memory_total_mb || (stats?.memory_total_bytes ? stats.memory_total_bytes / (1024 * 1024) : 0);
  const memUsedMB = stats?.memory_used_mb || (stats?.memory_used_bytes ? stats.memory_used_bytes / (1024 * 1024) : 0);
  const memPct = stats?.memory_usage_pct || (memTotalMB > 0 ? (memUsedMB / memTotalMB * 100) : 0);
  const cpuPct = stats?.cpu_usage || 0;
  const cpuCores = stats?.cpu_cores || stats?.cpu_threads || 1;
  const memUsedGB = (memUsedMB / 1024).toFixed(1);
  const memTotalGB = (memTotalMB / 1024).toFixed(0);

  const running = containers.filter((c) => c.state === 'running').length;
  const stopped = containers.filter((c) => c.state !== 'running').length;

  let uptime = stats?.uptime || '';
  if (uptime && uptime.includes('T')) {
    try {
      const boot = new Date(uptime);
      const now = new Date();
      const diffMs = now.getTime() - boot.getTime();
      const days = Math.floor(diffMs / 86400000);
      const hrs = Math.floor((diffMs % 86400000) / 3600000);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      uptime = days > 0 ? `${days}d ${hrs}h ${mins}m` : `${hrs}h ${mins}m`;
    } catch {}
  }

  const localSys = localData?.system;
  const localThermal = localData?.thermal;
  const localGpu = localData?.gpu;

  // Device card renderer - shared 5-card grid
  const deviceCard = (
    title: string,
    status: 'online' | 'offline' | 'unknown',
    cards: React.ReactNode[]
  ) => (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="kicker mb-0">{title}</h2>
        <StatusPill status={status} size="sm" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">{cards}</div>
    </section>
  );

  const statCard = (
    title: string,
    value: React.ReactNode,
    subtitle?: string
  ) => (
    <CardSection title={title}>
      <div className="flex flex-col items-start gap-1">
        <div className="font-mono font-bold text-[var(--kts-text-primary)]">{value}</div>
        {subtitle && <div className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)]">{subtitle}</div>}
      </div>
    </CardSection>
  );

  // Build device cards
  const buildDeviceCards = (
    sys: any,
    thermal: any,
    gpuData: any
  ): React.ReactNode[] => [
    statCard(
      'CPU',
      sys?.cpu_usage != null ? `${Math.round(sys.cpu_usage)}%` : 'Not available',
      sys?.cpu_cores ? `${sys.cpu_cores} cores` : 'Core count unavailable'
    ),
    statCard(
      'Memory',
      sys?.memory_usage_pct != null ? `${Math.round(sys.memory_usage_pct)}%` : 'Not available',
      sys?.memory_total_mb
        ? `${Math.round(sys.memory_used_mb / 1024)} / ${Math.round(sys.memory_total_mb / 1024)} GB`
        : 'Memory data unavailable'
    ),
    gpuData?.model
      ? statCard(
          'GPU',
          gpuData.utilization != null ? `${Math.round(Number(gpuData.utilization))}%` : 'Not available',
          `${gpuData.model}`
        )
      : statCard('GPU', 'No GPU', 'Integrated or discrete GPU not detected'),
    statCard(
      'Temperature',
      thermal?.cpu_temp_c != null ? `${Math.round(thermal.cpu_temp_c)}°C` : 'Not available',
      thermal?.fan_speed_rpm ? `${thermal.fan_speed_rpm} RPM` : 'Fan speed unavailable'
    ),
    statCard(
      'System',
      humanUptime(sys?.uptime),
      [
        sys?.hostname && `Hostname: ${sys.hostname}`,
        sys?.kernel && `Kernel: ${sys.kernel}`,
      ]
        .filter(Boolean)
        .join('  ·  ') || 'System details unavailable'
    ),
  ];

  const localRow = localSys ? (
    deviceCard('This System', 'online', buildDeviceCards(localSys, localThermal, localGpu))
  ) : (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="kicker mb-0">This System</h2>
        <StatusPill status="unknown" size="sm" />
      </div>
      <EmptyState
        icon="🖥"
        title="System telemetry unavailable"
        subtitle="Local system stats could not be loaded. The backend /local/system/stats endpoint may be unreachable."
        size="md"
      />
    </section>
  );

  const unraidRow = unraidServer ? (
    deviceCard(
      'Unraid Server',
      stats?.array_state ? 'online' : 'unknown',
      [
        statCard(
          'CPU',
          stats?.cpu_usage != null ? `${Math.round(stats.cpu_usage)}%` : 'Not available',
          `${cpuCores} cores`
        ),
        statCard(
          'Memory',
          stats?.memory_usage_pct != null ? `${Math.round(stats.memory_usage_pct)}%` : 'Not available',
          `${memUsedGB} / ${memTotalGB} GB`
        ),
        gpu
          ? statCard('GPU', gpu.utilization != null ? `${Math.round(Number(gpu.utilization))}%` : 'Not available', gpu.name)
          : statCard('GPU', 'No GPU', 'GPU telemetry unavailable'),
        statCard(
          'Temperature',
          stats?.temp_avg != null ? `${Math.round(stats.temp_avg)}°C` : 'Not available',
          stats?.temp_hottest && stats?.temp_hottest_value != null
            ? `Hottest: ${Math.round(stats.temp_hottest_value)}°C (${stats.temp_hottest})`
            : 'Temperature sensors unavailable'
        ),
        statCard(
          'Array',
          stats?.array_state || 'Not available',
          stats?.hostname || unraidServer.hostname
        ),
      ]
    )
  ) : (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="kicker mb-0">Unraid Server</h2>
        <StatusPill status="offline" size="sm" />
      </div>
      <EmptyState
        icon="🗄"
        title="Unraid server not configured"
        subtitle="Add Unraid from the connection screen to see live stats, array state, and Docker containers."
        size="md"
      />
    </section>
  );

  const phoneRow = phoneServer ? (
    deviceCard(
      'Galaxy Fold 8',
      phoneBattery != null || phoneCpu != null ? 'online' : 'unknown',
      [
        statCard(
          'CPU',
          phoneCpu?.usage_pct != null ? `${Math.round(phoneCpu.usage_pct)}%` : 'Not available',
          phoneCpu?.cores ? `${phoneCpu.cores} cores` : 'Core count unavailable'
        ),
        statCard(
          'Memory',
          phoneMemory?.used_pct != null ? `${Math.round(phoneMemory.used_pct)}%` : 'Not available',
          phoneMemory
            ? `${Math.round(phoneMemory.available_mb / 1024)} GB free`
            : 'Memory data unavailable'
        ),
        statCard('GPU', 'No GPU', 'Phone GPU telemetry not available via ADB'),
        statCard(
          'Battery',
          phoneBattery?.level != null ? `${Math.round(phoneBattery.level)}%` : 'Not available',
          phoneBattery?.temperature != null ? `${Math.round(phoneBattery.temperature)}°C` : 'Battery temp unavailable'
        ),
        statCard(
          'System',
          phoneDeviceInfo?.model || 'Not available',
          [
            phoneDeviceInfo?.android_version && `Android ${phoneDeviceInfo.android_version}`,
            phoneDeviceInfo?.api_level && `API ${phoneDeviceInfo.api_level}`,
          ]
            .filter(Boolean)
            .join('  ·  ') || 'Device info unavailable'
        ),
      ]
    )
  ) : (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="kicker mb-0">Galaxy Fold 8</h2>
        <StatusPill status="offline" size="sm" />
      </div>
      <EmptyState
        icon="📱"
        title="Phone not configured"
        subtitle="Add Galaxy Fold 8 from the connection screen to see battery, storage, and notifications."
        size="md"
      />
    </section>
  );

  const steamdeckRow = steamdeckServer ? (
    deviceCard(
      'ROG Ally',
      steamdeckStats != null ? 'online' : 'offline',
      [
        statCard(
          'CPU',
          steamdeckStats?.cpu_usage != null ? `${Math.round(steamdeckStats.cpu_usage)}%` : 'Not available',
          steamdeckStats?.cpu_cores ? `${steamdeckStats.cpu_cores} cores` : ''
        ),
        statCard(
          'Memory',
          steamdeckStats?.memory_usage_pct != null ? `${Math.round(steamdeckStats.memory_usage_pct)}%` : 'Not available',
          steamdeckStats
            ? `${Math.round(steamdeckStats.memory_used_mb / 1024)} / ${Math.round(steamdeckStats.memory_total_mb / 1024)} GB`
            : ''
        ),
        steamdeckGpu?.model
          ? statCard(
              'GPU',
              steamdeckGpu.utilization != null ? `${Math.round(Number(steamdeckGpu.utilization))}%` : 'Not available',
              steamdeckGpu.model
            )
          : statCard('GPU', 'No GPU', 'GPU data unavailable'),
        statCard(
          'Temperature',
          steamdeckThermal?.cpu_temp_c != null ? `${Math.round(steamdeckThermal.cpu_temp_c)}°C` : 'Not available',
          steamdeckThermal?.gpu_temp_c != null ? `GPU: ${Math.round(steamdeckThermal.gpu_temp_c)}°C` : ''
        ),
        statCard(
          'System',
          humanUptime(steamdeckStats?.uptime),
          steamdeckStats?.hostname || steamdeckServer.hostname
        ),
      ]
    )
  ) : null;

  const arrayCap = arrayInfo?.capacity?.disks;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-heading font-bold">Dashboard</h1>
        <Button variant="ghost" size="sm" onClick={onRefresh}>
          ↻ Refresh
        </Button>
      </div>

      {localRow}
      {unraidRow}
      {steamdeckRow}
      {phoneRow}

      {unraidServer && (
        <section className="space-y-3">
          <h2 className="kicker mb-0">Services</h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <CardSection title="Docker">
              {containers.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[var(--kts-status-running)]" />
                      <span className="text-sm font-mono">{running} running</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[var(--kts-status-error)]" />
                      <span className="text-sm font-mono">{stopped} stopped</span>
                    </div>
                    <div className="text-sm text-muted">{containers.length} total</div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted">No containers</div>
              )}
            </CardSection>

            <CardSection title="AdGuard Home">
              {adguardStats ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-[var(--kts-status-running)]" />
                    <span className="text-sm">Protection Active</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-muted">Queries</div>
                      <div className="font-mono font-bold">
                        {(adguardStats.dns_queries?.total || 0).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Blocked</div>
                      <div className="font-mono font-bold text-[var(--kts-status-error)]">
                        {(adguardStats.blocked?.domains || 0).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Active clients</div>
                      <div className="font-mono">{adguardStats.clients?.active || 0}</div>
                    </div>
                    <div>
                      <div className="text-muted">Filters</div>
                      <div className="font-mono">{adguardStats.filters?.enabled || 0}</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted">Loading...</div>
              )}
            </CardSection>

            <CardSection title="Internet Speed">
              {myspeedStats?.stats ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <div className="text-muted">↓ Download</div>
                      <div className="font-mono font-bold text-[var(--kts-status-running)]">
                        {myspeedStats.stats.avg_download?.toFixed(0) || '—'} Mbps
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">↑ Upload</div>
                      <div className="font-mono font-bold text-[var(--kts-brand-primary)]">
                        {myspeedStats.stats.avg_upload?.toFixed(0) || '—'} Mbps
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">⏱ Ping</div>
                      <div className="font-mono">{myspeedStats.stats.avg_ping?.toFixed(1) || '—'} ms</div>
                    </div>
                  </div>
                  <div className="text-xs text-muted">
                    Based on {myspeedStats.stats.total_tests || 0} tests
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted">Loading...</div>
              )}
            </CardSection>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="kicker mb-0">Device Insights</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          {unraidServer && (
            <CardSection title="Array">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted text-sm">State</span>
                  <StatusPill
                    status={arrayInfo?.state?.toLowerCase() === 'started' ? 'online' : 'offline'}
                    size="sm"
                  />
                </div>
                {arrayCap && arrayCap.total ? (
                  <>
                    <ProgressBar label="Used" value={(arrayCap.used / arrayCap.total) * 100} showValue />
                    <div className="flex justify-between text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)] mt-0.5">
                      <span>{Math.round(arrayCap.used / (1024 ** 3))} TB used</span>
                      <span>{Math.round(arrayCap.free / (1024 ** 3))} TB free</span>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-muted">Array capacity unavailable</div>
                )}
              </div>
            </CardSection>
          )}
          {phoneServer && (
            <CardSection title="Phone Storage">
              {phoneStorage && phoneStorage.total_gb > 0 ? (
                <>
                  <ProgressBar
                    label="Used"
                    value={phoneStorage.used_pct}
                    showValue
                    variant={
                      phoneStorage.used_pct > 85
                        ? 'danger'
                        : phoneStorage.used_pct > 70
                        ? 'warning'
                        : 'default'
                    }
                  />
                  <div className="flex justify-between text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)] mt-0.5">
                    <span>{phoneStorage.used_gb.toFixed(1)} GB used</span>
                    <span>{phoneStorage.free_gb.toFixed(1)} GB free</span>
                  </div>
                </>
              ) : (
                <div className="text-sm text-muted">No storage data</div>
              )}
            </CardSection>
          )}
          {steamdeckServer && (
            <CardSection title="Battery & Disk">
              <div className="space-y-2">
                {steamdeckBattery ? (
                  <div className="flex items-center justify-between">
                    <span className="text-muted text-sm">Battery</span>
                    <span className="font-mono text-[var(--kts-text-primary)]">
                      {steamdeckBattery.percentage}%{steamdeckBattery.charging ? ' ⚡' : ''}
                    </span>
                  </div>
                ) : (
                  <div className="text-sm text-muted">Battery data unavailable</div>
                )}
                {steamdeckDisk && steamdeckDisk.usage_pct > 0 ? (
                  <>
                    <ProgressBar
                      label="Disk"
                      value={steamdeckDisk.usage_pct}
                      showValue
                      variant={
                        steamdeckDisk.usage_pct > 85
                          ? 'danger'
                          : steamdeckDisk.usage_pct > 70
                          ? 'warning'
                          : 'default'
                      }
                    />
                    <div className="flex justify-between text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)] mt-0.5">
                      <span>
                        {steamdeckDisk.used_gb?.toFixed(1)} / {steamdeckDisk.total_gb?.toFixed(1)} GB
                      </span>
                      <span>{steamdeckDisk.usage_pct?.toFixed(0)}%</span>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-muted">Disk data unavailable</div>
                )}
                <div className="flex items-center justify-between mt-2">
                  <span className="text-muted text-sm">Deskflow</span>
                  <StatusPill status={steamdeckDeskflow ? 'online' : 'offline'} size="sm" />
                </div>
              </div>
            </CardSection>
          )}
          {phoneServer && (
            <CardSection title="Notifications">
              {phoneNotifications.length > 0 ? (
                <>
                  {phoneNotifications.slice(0, 3).map((n: any) => (
                    <div key={n.id} className="text-sm truncate">
                      <span className="text-muted">{n.app_name}:</span> {n.title}
                    </div>
                  ))}
                  {phoneNotifications.length > 3 && (
                    <div className="text-xs text-muted">+{phoneNotifications.length - 3} more</div>
                  )}
                </>
              ) : (
                <div className="text-sm text-muted">No notifications</div>
              )}
            </CardSection>
          )}
          {phoneServer && (
            <CardSection title="Now Playing">
              {phoneMpris && phoneMpris.title ? (
                <>
                  <div className="font-medium truncate text-[var(--kts-text-primary)]">
                    {phoneMpris.title}
                  </div>
                  {phoneMpris.artist && (
                    <div className="text-sm text-muted truncate">{phoneMpris.artist}</div>
                  )}
                  <div className="text-xs text-muted">
                    {phoneMpris.is_playing ? '▶ Playing' : '⏸ Paused'}
                  </div>
                </>
              ) : (
                <div className="text-sm text-muted">Nothing playing</div>
              )}
            </CardSection>
          )}
        </div>
      </section>

      {unraidServer && (
        <CardSection title="Server Actions">
          <div className="flex gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                if (window.confirm('Reboot server?')) {
                  await meshcentralReboot(unraidServer.id);
                  window.alert('Reboot command sent');
                }
              }}
            >
              🔄 Reboot
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                if (window.confirm('Shutdown server?')) {
                  await meshcentralShutdown(unraidServer.id);
                  window.alert('Shutdown command sent');
                }
              }}
            >
              ⏻ Shutdown
            </Button>
          </div>
        </CardSection>
      )}

      {!unraidServer && !phoneServer && !steamdeckServer && (
        <div className="text-center py-12">
          <div className="text-4xl mb-4">🖥</div>
          <h2 className="text-lg font-heading font-bold mb-2">No Servers</h2>
          <p className="text-sm text-muted">Add a server to get started.</p>
        </div>
      )}
    </div>
  );
}
