// KTS Master Control — HTTP bridge client (replaces Tauri `invoke`).
// Pure fetch layer: no Tauri, no Node `fs`. Testable with `fetch` mocked.
//
// Every function below mirrors a former `src/lib/tauri-commands.ts`
// `invoke('<command>', ...)` wrapper, so existing callers keep working once
// `tauri-commands.ts` delegates to this module. Endpoint paths are best-guess
// REST paths and are concentrated here so they can be re-pointed in one place
// when the real bridge contract is known.

export class BridgeError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'BridgeError';
    this.status = status;
  }
}

const DEFAULT_BASE_URL = 'http://kars-tech-solutions.tailf6d3b4.ts.net:8799';
const REQUEST_TIMEOUT_MS = 10_000;

function getBaseUrl(): string {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="bridge-url"]');
    const content = meta?.getAttribute('content');
    if (content) return content;
  }
  return DEFAULT_BASE_URL;
}

function getToken(): string {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="bridge-token"]');
    const content = meta?.getAttribute('content');
    if (content) return content;
  }
  return '';
}

/**
 * Single fetch entry point for every former Tauri `invoke` operation.
 * Resolves the bridge base URL, attaches the `X-API-Token`, applies a
 * timeout, parses JSON responses, and throws a `BridgeError` on non-ok.
 */
export async function bridgeRequest(method: string, path: string, body?: unknown): Promise<any> {
  const url = getBaseUrl() + path;
  const headers: Record<string, string> = { 'X-API-Token': getToken() };
  const bodyAllowed = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  if (body !== undefined && bodyAllowed) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: bodyAllowed && body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      let detail = res.statusText;
      try {
        const json = await res.json();
        detail = json.error ?? json.message ?? detail;
      } catch {
        // not JSON — keep statusText
      }
      throw new BridgeError(res.status, String(detail));
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) return res.json();
    return res.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

/* ------------------------------------------------------------------ */
/* Servers & devices                                                  */
/* ------------------------------------------------------------------ */

export async function getServers(): Promise<any> {
  return bridgeRequest('GET', '/servers');
}

export async function saveServer(config: unknown): Promise<any> {
  return bridgeRequest('POST', '/servers', config);
}

export async function removeServer(id: string): Promise<any> {
  return bridgeRequest('DELETE', `/servers/${encodeURIComponent(id)}`);
}

export async function getSystemStats(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/system/stats`);
}

export async function getLocalSystemStats(): Promise<any> {
  return bridgeRequest('GET', '/local/system/stats');
}

export async function meshcentralGetFleetStats(): Promise<any> {
  return bridgeRequest('GET', '/meshcentral/fleet/stats');
}

export async function meshcentralGetSystemStats(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/servers/${encodeURIComponent(serverId)}/stats`);
}

export async function meshcentralGetProcesses(serverId: string, limit?: number): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/servers/${encodeURIComponent(serverId)}/processes${buildQs({ limit: limit ? String(limit) : undefined })}`);
}

export async function meshcentralListDevices(): Promise<any> {
  return bridgeRequest('GET', '/meshcentral/devices');
}

export async function meshcentralGetDeviceStatus(deviceId: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/devices/${encodeURIComponent(deviceId)}/status`);
}

export async function meshcentralExecuteBatch(
  deviceIds: string[],
  commands: { command: string; args?: string[] }[],
): Promise<any> {
  return bridgeRequest('POST', '/meshcentral/execute-batch', { device_ids: deviceIds, commands });
}

export async function meshcentralSyncFleet(): Promise<any> {
  return bridgeRequest('POST', '/meshcentral/sync-fleet');
}

export async function meshcentralGetTerminalUrl(deviceId: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/devices/${encodeURIComponent(deviceId)}/terminal-url`);
}

export async function meshcentralGetFileManagerUrl(deviceId: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/devices/${encodeURIComponent(deviceId)}/file-manager-url`);
}

export async function meshcentralGetEnrollmentInfo(deviceType: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/enrollment-info${buildQs({ device_type: deviceType })}`);
}

export async function meshcentralShellFleet(
  serverIds: string[],
  command: string,
  timeoutSecs?: number,
): Promise<any> {
  return bridgeRequest('POST', '/meshcentral/shell/fleet', { serverIds, command, timeoutSecs });
}

export async function meshcentralReboot(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/meshcentral/servers/${encodeURIComponent(serverId)}/reboot`);
}

export async function meshcentralShutdown(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/meshcentral/servers/${encodeURIComponent(serverId)}/shutdown`);
}

export async function testConnection(config: unknown): Promise<any> {
  return bridgeRequest('POST', '/servers/test-connection', config);
}

export async function getTailscalePeers(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/tailscale/peers`);
}

export async function getArrayInfo(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/array`);
}

/* ------------------------------------------------------------------ */
/* Docker                                                             */
/* ------------------------------------------------------------------ */

export async function getDockerContainers(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/docker/containers`);
}

export async function dockerStart(serverId: string, container: string): Promise<any> {
  return bridgeRequest(
    'POST',
    `/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(container)}/start`,
  );
}

export async function dockerStop(serverId: string, container: string): Promise<any> {
  return bridgeRequest(
    'POST',
    `/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(container)}/stop`,
  );
}

export async function dockerRestart(serverId: string, container: string): Promise<any> {
  return bridgeRequest(
    'POST',
    `/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(container)}/restart`,
  );
}

export async function dockerRemove(serverId: string, container: string): Promise<any> {
  return bridgeRequest(
    'DELETE',
    `/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(container)}`,
  );
}

export async function dockerLogs(
  serverId: string,
  container: string,
  lines: number,
): Promise<any> {
  return bridgeRequest(
    'GET',
    `/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(
      container,
    )}/logs?lines=${lines}`,
  );
}

/* ------------------------------------------------------------------ */
/* Unraid storage / system / network                                  */
/* ------------------------------------------------------------------ */

export async function getDisks(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/disks`);
}

export async function getSmartData(serverId: string, device: string): Promise<any> {
  return bridgeRequest(
    'GET',
    `/servers/${encodeURIComponent(serverId)}/disks/${encodeURIComponent(device)}/smart`,
  );
}

export async function getShares(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/shares`);
}

export async function getProcesses(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/processes`);
}

export async function getSyslog(serverId: string, lines: number): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/syslog?lines=${lines}`);
}

export async function getUserScripts(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/user-scripts`);
}

export async function runUserScript(serverId: string, script: string): Promise<any> {
  return bridgeRequest('POST', `/servers/${encodeURIComponent(serverId)}/user-scripts/${encodeURIComponent(script)}/run`);
}

export async function getPlugins(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/plugins`);
}

export async function getNetworkInterfaces(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/network/interfaces`);
}

export async function getGpuInfo(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/gpu`);
}

/* ------------------------------------------------------------------ */
/* Alerts                                                             */
/* ------------------------------------------------------------------ */

export async function alertList(filter?: unknown): Promise<any> {
  return bridgeRequest('GET', `/alerts${buildQs(filter as Record<string, string | undefined>)}`);
}

export async function alertGet(id: number): Promise<any> {
  return bridgeRequest('GET', `/alerts/${id}`);
}

export async function alertCreate(
  severity: string,
  title: string,
  message: string,
  deviceId?: string,
  source: string = 'manual',
  autoAckRule?: string,
): Promise<any> {
  return bridgeRequest('POST', '/alerts', { severity, title, message, deviceId, source, autoAckRule });
}

export async function alertDelete(id: number): Promise<any> {
  return bridgeRequest('DELETE', `/alerts/${id}`);
}

export async function alertAcknowledge(id: number, acknowledgedBy: string): Promise<any> {
  return bridgeRequest('POST', `/alerts/${id}/acknowledge`, { acknowledgedBy });
}

export async function alertAcknowledgeAll(
  deviceId?: string,
  acknowledgedBy: string = 'user',
): Promise<any> {
  return bridgeRequest('POST', '/alerts/acknowledge-all', { deviceId, acknowledgedBy });
}

export async function alertEvaluateAutoAck(): Promise<any> {
  return bridgeRequest('POST', '/alerts/auto-ack');
}

export async function alertEvaluate(): Promise<any> {
  return bridgeRequest('POST', '/alerts/evaluate');
}

/* ------------------------------------------------------------------ */
/* Nextcloud                                                          */
/* ------------------------------------------------------------------ */

export async function getNextcloudInfo(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/nextcloud/info`);
}

export async function getNextcloudStatus(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/nextcloud/status`);
}

export async function getNextcloudStorage(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/nextcloud/storage`);
}

export async function getNextcloudUsers(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/nextcloud/users`);
}

export async function getNextcloudActivity(serverId: string, limit?: number): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/nextcloud/activity${buildQs({ limit: limit ? String(limit) : undefined })}`);
}

/* ------------------------------------------------------------------ */
/* Lidarr                                                             */
/* ------------------------------------------------------------------ */

export async function getLidarrStatus(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/lidarr/status`);
}

export async function getLidarrHealth(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/lidarr/health`);
}

export async function getLidarrArtists(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/lidarr/artists`);
}

export async function getLidarrAlbums(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/lidarr/albums`);
}

export async function getLidarrWanted(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/lidarr/wanted`);
}

export async function getLidarrQueue(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/lidarr/queue`);
}

export async function getLidarrDiskspace(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/lidarr/diskspace`);
}

export async function lidarrRefreshArtist(serverId: string, artistId: number): Promise<any> {
  return bridgeRequest('POST', `/servers/${encodeURIComponent(serverId)}/lidarr/artists/${artistId}/refresh`);
}

export async function lidarrSearchMissing(serverId: string, artistId: number): Promise<any> {
  return bridgeRequest('POST', `/servers/${encodeURIComponent(serverId)}/lidarr/artists/${artistId}/search-missing`);
}

/* ------------------------------------------------------------------ */
/* Home Assistant                                                     */
/* ------------------------------------------------------------------ */

export async function getHomeAssistantStates(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/homeassistant/states`);
}

export async function getHomeAssistantConfig(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/homeassistant/config`);
}

export async function getHomeAssistantAreas(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/homeassistant/areas`);
}

export async function getHomeAssistantDevices(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/homeassistant/devices`);
}

export async function getHomeAssistantEntities(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/homeassistant/entities`);
}

export async function homeAssistantToggle(serverId: string, entityId: string): Promise<any> {
  return bridgeRequest(
    'POST',
    `/servers/${encodeURIComponent(serverId)}/homeassistant/entities/${encodeURIComponent(entityId)}/toggle`,
  );
}

export async function homeAssistantTurnOn(serverId: string, entityId: string): Promise<any> {
  return bridgeRequest('POST', `/servers/${encodeURIComponent(serverId)}/homeassistant/entities/${encodeURIComponent(entityId)}/on`);
}

export async function homeAssistantTurnOff(serverId: string, entityId: string): Promise<any> {
  return bridgeRequest('POST', `/servers/${encodeURIComponent(serverId)}/homeassistant/entities/${encodeURIComponent(entityId)}/off`);
}

/* ------------------------------------------------------------------ */
/* MySpeed                                                            */
/* ------------------------------------------------------------------ */

export async function getMySpeedSummary(serverId: string, limit?: number): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/myspeed/summary${buildQs({ limit: limit ? String(limit) : undefined })}`);
}

export async function getMySpeedTests(serverId: string, limit: number): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/myspeed/tests?limit=${limit}`);
}

export async function getMySpeedServers(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/myspeed/servers`);
}

/* ------------------------------------------------------------------ */
/* AdGuard Home                                                       */
/* ------------------------------------------------------------------ */

export async function getAdGuardStatus(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/adguard/status`);
}

export async function getAdGuardStats(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/adguard/stats`);
}

export async function getAdGuardQueryLog(
  serverId: string,
  limit: number,
  offset: number,
): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/adguard/query-log?limit=${limit}&offset=${offset}`);
}

export async function getAdGuardClients(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/adguard/clients`);
}

export async function getAdGuardFilters(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/adguard/filters`);
}

export async function getAdGuardDhcp(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/servers/${encodeURIComponent(serverId)}/adguard/dhcp`);
}

export async function adguardEnable(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/servers/${encodeURIComponent(serverId)}/adguard/enable`);
}

export async function adguardDisable(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/servers/${encodeURIComponent(serverId)}/adguard/disable`);
}

/* ------------------------------------------------------------------ */
/* Phone                                                              */
/* ------------------------------------------------------------------ */

export async function getPhoneDeviceInfo(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/device-info`);
}

export async function getPhoneBattery(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/battery`);
}

export async function getPhoneThermal(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/thermal`);
}

export async function getPhoneStorage(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/storage`);
}

export async function getPhoneMemory(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/memory`);
}

export async function getPhoneCpu(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/cpu`);
}

export async function getPhoneScreen(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/screen`);
}

export async function getPhoneNetwork(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/network`);
}

export async function getPhoneApps(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/apps`);
}

export async function getPhoneProcesses(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/processes`);
}

export async function getPhoneActivity(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/activity`);
}

export async function phoneSetScreen(serverId: string, on: boolean): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/screen?on=${on}`);
}

export async function phoneSetBrightness(serverId: string, value: number): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/brightness?value=${value}`);
}

export async function phoneSetAutoBrightness(serverId: string, enabled: boolean): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/auto-brightness?enabled=${enabled}`);
}

export async function phoneVolumeUp(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/volume/up`);
}

export async function phoneVolumeDown(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/volume/down`);
}

export async function phoneReboot(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/reboot`);
}

export async function launchRustdesk(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/rustdesk/launch`);
}

export async function phoneScreenshot(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/screenshot`);
}

export async function phoneScreenshotSave(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/screenshot/save`);
}

export async function phoneForceStopApp(serverId: string, packageName: string): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/apps/${encodeURIComponent(packageName)}/force-stop`);
}

export async function phoneGetSmsInbox(serverId: string, limit?: number): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/sms/inbox${buildQs({ limit: limit ? String(limit) : undefined })}`);
}

export async function phoneGetSmsByAddress(serverId: string, address: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/sms/by-address?address=${encodeURIComponent(address)}`);
}

export async function phoneGetSmsConversations(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/sms/conversations`);
}

export async function phoneSendSms(serverId: string, address: string, body: string): Promise<any> {
  return bridgeRequest('POST', `/phone/${encodeURIComponent(serverId)}/sms/send?address=${encodeURIComponent(address)}&body=${encodeURIComponent(body)}`);
}

export async function phoneGetContacts(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/contacts`);
}

export async function phoneGetCallLog(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/phone/${encodeURIComponent(serverId)}/call-log`);
}

/* ------------------------------------------------------------------ */
/* KDE Connect                                                        */
/* ------------------------------------------------------------------ */

export async function getKdeConnectBattery(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/kdeconnect/${encodeURIComponent(serverId)}/battery`);
}

export async function getKdeConnectNotifications(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/kdeconnect/${encodeURIComponent(serverId)}/notifications`);
}

export async function getKdeConnectNotification(_serverId: string, id: string): Promise<any> {
  return bridgeRequest('GET', `/kdeconnect/notifications/${encodeURIComponent(id)}`);
}

export async function getKdeConnectMpris(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/mpris');
}

export async function kdeConnectMprisPlay(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/kdeconnect/${encodeURIComponent(serverId)}/mpris/play`);
}

export async function kdeConnectMprisPause(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/kdeconnect/${encodeURIComponent(serverId)}/mpris/pause`);
}

export async function kdeConnectMprisPlayPause(_serverId: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/mpris/play-pause');
}

export async function kdeConnectMprisNext(_serverId: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/mpris/next');
}

export async function kdeConnectMprisPrevious(_serverId: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/mpris/previous');
}

export async function kdeConnectMprisSetVolume(_serverId: string, volume: number): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/mpris/volume', { volume });
}

export async function getKdeConnectConnectivity(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/connectivity');
}

export async function getKdeConnectTelephony(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/telephony');
}

export async function kdeConnectRingDevice(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/kdeconnect/${encodeURIComponent(serverId)}/ring`);
}

export async function kdeConnectSendPing(serverId: string, message: string): Promise<any> {
  return bridgeRequest('POST', `/kdeconnect/${encodeURIComponent(serverId)}/ping?message=${encodeURIComponent(message)}`);
}

export async function kdeConnectSendSms(_serverId: string, number: string, message: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/sms/send', { number, message });
}

export async function kdeConnectSendClipboard(_serverId: string, text: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/clipboard/send', { text });
}

export async function kdeConnectGetClipboard(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/clipboard');
}

export async function getKdeConnectContacts(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/contacts');
}

export async function kdeConnectSftpList(_serverId: string, path: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/sftp/list', { path });
}

export async function kdeConnectShareFile(_serverId: string, path: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/share/file', { path });
}

export async function kdeConnectShareUrl(_serverId: string, url: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/share/url', { url });
}

export async function kdeConnectShareText(_serverId: string, text: string): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/share/text', { text });
}

export async function getKdeConnectConversations(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/conversations');
}

export async function replyKdeConnectConversation(
  _serverId: string,
  threadId: number,
  message: string,
): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/conversations/reply', { threadId, message });
}

export async function requestKdeConnectConversation(
  _serverId: string,
  threadId: number,
): Promise<any> {
  return bridgeRequest('POST', '/kdeconnect/conversations/request', { threadId });
}

export async function kdeConnectListDevices(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/kdeconnect/devices');
}

/* ------------------------------------------------------------------ */
/* Steam Deck / ROG Ally                                              */
/* ------------------------------------------------------------------ */

export async function steamdeckGetSystemStats(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/steamdeck/${encodeURIComponent(serverId)}/stats`);
}

export async function steamdeckGetBattery(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/steamdeck/${encodeURIComponent(serverId)}/battery`);
}

export async function steamdeckGetThermal(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/steamdeck/${encodeURIComponent(serverId)}/thermal`);
}

export async function steamdeckGetDisk(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/steamdeck/${encodeURIComponent(serverId)}/disk`);
}

export async function steamdeckGetNetwork(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/steamdeck/${encodeURIComponent(serverId)}/network`);
}

export async function steamdeckGetGpu(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/steamdeck/${encodeURIComponent(serverId)}/gpu`);
}

export async function steamdeckLaunchRustdesk(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/steamdeck/${encodeURIComponent(serverId)}/rustdesk/launch`);
}

export async function steamdeckGetDeskflowStatus(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/steamdeck/${encodeURIComponent(serverId)}/deskflow`);
}

export async function allyProvision(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/steamdeck/${encodeURIComponent(serverId)}/provision`);
}

export async function allyLaunchAgent(serverId: string): Promise<any> {
  return bridgeRequest('POST', `/steamdeck/${encodeURIComponent(serverId)}/agent/launch`);
}

/* ------------------------------------------------------------------ */
/* MeshCentral transport (shell / files / docker)                     */
/* ------------------------------------------------------------------ */

export async function meshcentralShellExec(
  serverId: string,
  command: string,
  timeoutSecs?: number,
): Promise<any> {
  return bridgeRequest(
    'POST',
    `/meshcentral/servers/${encodeURIComponent(serverId)}/shell/exec?command=${encodeURIComponent(command)}&timeout_secs=${timeoutSecs ?? 30}`,
  );
}

export async function meshcentralShellBatch(
  serverId: string,
  commands: string[],
  timeoutSecs?: number,
): Promise<any> {
  const qs = commands.length ? `?commands=${commands.map(encodeURIComponent).join('&commands=')}` : '';
  return bridgeRequest(
    'POST',
    `/meshcentral/servers/${encodeURIComponent(serverId)}/shell/batch${qs}${qs ? '&' : '?'}timeout_secs=${timeoutSecs ?? 30}`,
  );
}

export async function meshcentralReadFile(serverId: string, path: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/servers/${encodeURIComponent(serverId)}/files/read?path=${encodeURIComponent(path)}`);
}

export async function meshcentralWriteFile(
  serverId: string,
  path: string,
  content: string,
  mode?: number,
): Promise<any> {
  return bridgeRequest(
    'POST',
    `/meshcentral/servers/${encodeURIComponent(serverId)}/files/write?path=${encodeURIComponent(path)}&content=${encodeURIComponent(content)}&mode=${mode ?? ''}`,
  );
}

export async function meshcentralListDir(serverId: string, path: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/servers/${encodeURIComponent(serverId)}/files/list?path=${encodeURIComponent(path)}`);
}

export async function meshcentralDockerContainers(serverId: string): Promise<any> {
  return bridgeRequest('GET', `/meshcentral/servers/${encodeURIComponent(serverId)}/docker/containers`);
}

export async function meshcentralDockerStart(
  serverId: string,
  container: string,
): Promise<any> {
  return bridgeRequest(
    'POST',
    `/meshcentral/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(container)}/start`,
  );
}

export async function meshcentralDockerStop(
  serverId: string,
  container: string,
): Promise<any> {
  return bridgeRequest(
    'POST',
    `/meshcentral/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(container)}/stop`,
  );
}

export async function meshcentralDockerRestart(
  serverId: string,
  container: string,
): Promise<any> {
  return bridgeRequest(
    'POST',
    `/meshcentral/servers/${encodeURIComponent(serverId)}/docker/containers/${encodeURIComponent(container)}/restart`,
  );
}

/* ------------------------------------------------------------------ */
/* Metrics / Prometheus                                               */
/* ------------------------------------------------------------------ */

export async function metricRecord(
  deviceId: string,
  metric: string,
  value: number,
): Promise<any> {
  return bridgeRequest('POST', '/metrics', { device_id: deviceId, metric, value });
}

export async function metricQuery(
  deviceId: string,
  metric: string,
  from: string,
  to?: string,
  limit?: number,
): Promise<any> {
  return bridgeRequest(
    'GET',
    `/metrics/query?device_id=${encodeURIComponent(deviceId)}&metric=${encodeURIComponent(metric)}&from=${encodeURIComponent(from)}${to ? `&to=${encodeURIComponent(to)}` : ''}${limit ? `&limit=${limit}` : ''}`,
  );
}

export async function metricQueryMulti(
  deviceIds: string[],
  metrics: string[],
  from: string,
  to?: string,
): Promise<any> {
  return bridgeRequest('POST', '/metrics/query-multi', { deviceIds, metrics, from, to });
}

export async function metricCollectAll(): Promise<any> {
  return bridgeRequest('POST', '/metrics/collect-all');
}

export async function promQueryRange(
  baseUrl: string,
  query: string,
  start: string,
  end: string,
  step: string,
): Promise<any> {
  return bridgeRequest(
    'GET',
    `/prometheus/query-range?base_url=${encodeURIComponent(baseUrl)}&query=${encodeURIComponent(query)}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&step=${encodeURIComponent(step)}`,
  );
}

export async function prometheusHealth(baseUrl: string): Promise<any> {
  return bridgeRequest('GET', `/prometheus/health?base_url=${encodeURIComponent(baseUrl)}`);
}

export async function pollPrometheusAlerts(baseUrl: string): Promise<any> {
  return bridgeRequest('POST', `/alerts/poll/prometheus?base_url=${encodeURIComponent(baseUrl)}`);
}

export async function pollMeshcentralStatusChanges(): Promise<any> {
  return bridgeRequest('POST', '/alerts/poll/meshcentral');
}

export async function pollAllAlertSources(prometheusBaseUrl: string): Promise<any> {
  return bridgeRequest('POST', `/alerts/poll/all?prometheus_base_url=${encodeURIComponent(prometheusBaseUrl)}`);
}

/* ------------------------------------------------------------------ */
/* Embedded terminal                                                  */
/* ------------------------------------------------------------------ */

export interface TerminalChunk {
  session_id: string;
  data: number[];
  closed: boolean;
  exit_status: number | null;
}

export async function terminalOpen(
  serverId: string,
  cols: number,
  rows: number,
  _onChunk: (chunk: TerminalChunk) => void,
): Promise<string> {
  return bridgeRequest('POST', '/terminal/open', { serverId, cols, rows });
}

export async function terminalWrite(sessionId: string, data: string): Promise<any> {
  return bridgeRequest('POST', `/terminal/${encodeURIComponent(sessionId)}/write`, { sessionId, data });
}

export async function terminalResize(
  sessionId: string,
  cols: number,
  rows: number,
): Promise<any> {
  return bridgeRequest('POST', `/terminal/${encodeURIComponent(sessionId)}/resize?cols=${cols}&rows=${rows}`);
}

export async function terminalClose(sessionId: string): Promise<any> {
  return bridgeRequest('DELETE', `/terminal/${encodeURIComponent(sessionId)}`);
}

/* ------------------------------------------------------------------ */
/* OpenCode chat                                                      */
/* ------------------------------------------------------------------ */

export async function opencodeStart(): Promise<any> {
  return bridgeRequest('POST', '/opencode/start');
}

export async function opencodeStop(): Promise<any> {
  return bridgeRequest('POST', '/opencode/stop');
}

export async function opencodeStatus(): Promise<any> {
  return bridgeRequest('GET', '/opencode/status');
}

export async function opencodeNewSession(title?: string): Promise<any> {
  return bridgeRequest('POST', `/opencode/sessions${buildQs({ title })}`);
}

export async function opencodeSendMessage(
  sessionId: string,
  message: string,
  agent?: string,
): Promise<any> {
  return bridgeRequest('POST', `/opencode/sessions/${encodeURIComponent(sessionId)}/message`, {
    sessionId,
    message,
    agent,
  });
}

export async function opencodeGetHistory(sessionId: string): Promise<any> {
  return bridgeRequest('GET', `/opencode/sessions/${encodeURIComponent(sessionId)}/history`);
}

export async function opencodeAbort(sessionId: string): Promise<any> {
  return bridgeRequest('POST', `/opencode/sessions/${encodeURIComponent(sessionId)}/abort`);
}

/* ------------------------------------------------------------------ */
/* Hermes chat                                                        */
/* ------------------------------------------------------------------ */

export async function hermesStart(): Promise<any> {
  return bridgeRequest('POST', '/hermes/start');
}

export async function hermesStop(): Promise<any> {
  return bridgeRequest('POST', '/hermes/stop');
}

export async function hermesStatus(): Promise<any> {
  return bridgeRequest('GET', '/hermes/status');
}

export async function hermesNewSession(title?: string): Promise<any> {
  return bridgeRequest('POST', '/hermes/sessions', { title });
}

export async function hermesSendMessage(
  sessionId: string,
  message: string,
  agent?: string,
): Promise<any> {
  return bridgeRequest('POST', `/hermes/sessions/${encodeURIComponent(sessionId)}/message`, {
    sessionId,
    message,
    agent,
  });
}

export async function hermesGetHistory(sessionId: string): Promise<any> {
  return bridgeRequest('GET', `/hermes/sessions/${encodeURIComponent(sessionId)}/history`);
}

export async function hermesAbort(sessionId: string): Promise<any> {
  return bridgeRequest('POST', `/hermes/sessions/${encodeURIComponent(sessionId)}/abort`);
}

/* ------------------------------------------------------------------ */
/* Ticketing (TicketingPage calls these via invoke strings today)     */
/* ------------------------------------------------------------------ */

export async function ticketingOverview(): Promise<any> {
  return bridgeRequest('GET', '/tickets?all=true');
}

export async function ticketingCreateTicket(payload: {
  title: string;
  priority?: string;
  type?: string;
  category?: string;
}): Promise<any> {
  return bridgeRequest('POST', '/tickets', payload);
}

export async function ticketingAddWorklog(
  ticketId: string,
  entry: { date: string; mode: string; hours: number; payment: string; entry: string },
): Promise<any> {
  return bridgeRequest('POST', `/tickets/${encodeURIComponent(ticketId)}/worklog`, entry);
}

export async function ticketingChangeStatus(ticketId: string, status: string): Promise<any> {
  return bridgeRequest('POST', `/tickets/${encodeURIComponent(ticketId)}/status`, { status });
}

/* ------------------------------------------------------------------ */
/* KTS Master Control — Customers / Tickets / Comments / Auth         */
/* Contract locked 2026-11-15:                                        */
/*   GET/POST   /customers                                            */
/*   GET/PATCH  /customers/:id                                        */
/*   GET/POST   /tickets        (query: customer_id, status, priority, assigned_to, search) */
/*   GET/PATCH  /tickets/:id                                            */
/*   GET/POST   /tickets/:id/comments                                   */
/*   POST       /auth/login                                           */
/*   POST       /auth/logout                                          */
/*   GET        /auth/me                                              */
/* ------------------------------------------------------------------ */

function buildQs(query?: Record<string, string | undefined>): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== '') params.set(k, v);
  }
  return params.toString() ? '?' + params.toString() : '';
}

export async function listCustomers(query?: ListCustomersQuery): Promise<any> {
  return bridgeRequest('GET', `/kts/customers${buildQs(query as Record<string, string | undefined>)}`);
}

export async function getCustomer(id: string): Promise<any> {
  return bridgeRequest('GET', `/kts/customers/${encodeURIComponent(id)}`);
}

export async function createCustomer(payload: CreateCustomerRequest): Promise<any> {
  return bridgeRequest('POST', '/kts/customers', payload);
}

export async function updateCustomer(id: string, payload: UpdateCustomerRequest): Promise<any> {
  return bridgeRequest('PATCH', `/kts/customers/${encodeURIComponent(id)}`, payload);
}

export async function listTickets(query?: ListTicketsQuery): Promise<any> {
  return bridgeRequest('GET', `/kts/tickets${buildQs(query as Record<string, string | undefined>)}`);
}

export async function getTicket(id: string): Promise<any> {
  return bridgeRequest('GET', `/kts/tickets/${encodeURIComponent(id)}`);
}

export async function createTicket(payload: CreateTicketRequest): Promise<any> {
  return bridgeRequest('POST', '/kts/tickets', payload);
}

export async function updateTicket(id: string, payload: UpdateTicketRequest): Promise<any> {
  return bridgeRequest('PATCH', `/kts/tickets/${encodeURIComponent(id)}`, payload);
}

export async function deleteTicket(id: string): Promise<any> {
  return bridgeRequest('DELETE', `/kts/tickets/${encodeURIComponent(id)}`);
}

export async function listComments(ticketId: string): Promise<any> {
  return bridgeRequest('GET', `/kts/tickets/${encodeURIComponent(ticketId)}/comments`);
}

export async function createComment(ticketId: string, payload: CreateCommentRequest): Promise<any> {
  return bridgeRequest('POST', `/kts/tickets/${encodeURIComponent(ticketId)}/comments`, payload);
}

export async function authLogin(payload: LoginRequest): Promise<any> {
  return bridgeRequest('POST', '/auth/login', payload);
}

export async function authLogout(): Promise<any> {
  return bridgeRequest('POST', '/auth/logout');
}

export async function authMe(): Promise<any> {
  return bridgeRequest('GET', '/auth/me');
}

/* ------------------------------------------------------------------ */
/* Defined in tauri-commands.ts but not imported by src (kept for       */
/* completeness of the re-export surface).                            */
/* ------------------------------------------------------------------ */

export async function getRestServiceHealth(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/services/health');
}

export async function getPlexIdentity(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/services/plex/identity');
}

export async function getPlexLibraries(_serverId: string): Promise<any> {
  return bridgeRequest('GET', '/services/plex/libraries');
}
