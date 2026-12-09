import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardSection, Button, Badge } from '../components/ui';
import { useAppContext } from '../context/AppContext';
import { alertList, alertDelete } from '../lib/tauri-commands';
import type { Alert } from '../lib/types';

function safeDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString();
}

function relativeDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString();
}

export function NotificationsPage() {
  const {
    notificationsEnabled,
    setNotificationsEnabled,
  } = useAppContext();

  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAlerts = useCallback(async () => {
    try {
      const data = await alertList({ acknowledged: false, limit: 50 });
      setAlerts(data);
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleDismiss = async (alert: Alert) => {
    try {
      await alertDelete(alert.id!);
      setAlerts(prev => prev.filter(a => a.id !== alert.id));
    } catch {
      // Ignore dismiss errors
    }
  };

  // Group alerts by relative date
  const grouped = useMemo(() => {
    const groups = new Map<string, Alert[]>();
    alerts.forEach(a => {
      const key = relativeDate(a.created_at);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(a);
    });
    // Sort groups: Today first, then Yesterday, then older
    return Array.from(groups.entries()).sort(([a], [b]) => {
      const order: Record<string, number> = { Today: 0, Yesterday: 1 };
      const oa = order[a] ?? 99;
      const ob = order[b] ?? 99;
      return oa - ob;
    });
  }, [alerts]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-heading font-bold">Notifications</h1>
          <Button variant="ghost" size="sm">Back</Button>
        </div>
        <div className="flex items-center justify-center h-full">
          <div className="text-[var(--kts-text-secondary)]">Loading…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-heading font-bold">Notifications</h1>
        <Button variant="ghost" size="sm">Back</Button>
      </div>

      {/* Desktop notifications toggle */}
      <Card className="w-full">
        <CardSection title="Desktop notifications" subtitle="Get notified when a device goes offline or a drive fails">
          <div className="flex items-center justify-between">
            <span className="text-[var(--kts-text-secondary)] text-sm">Enable desktop notifications</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
              />
              <div className="w-9 h-5 bg-[var(--kts-border-default)] rounded-full peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-[var(--kts-brand-primary)] peer-checked:bg-[var(--kts-brand-primary)] transition-colors peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:left-[2px] after:top-[2px] after:w-3 after:h-3 after:bg-white after:rounded-full peer-checked:after:border-white transition-all"></div>
            </label>
          </div>
          <p className="mt-2 text-[var(--kts-text-secondary)] text-xs">
            When enabled, you'll receive desktop notifications for fleet events like device offline alerts and drive failures.
          </p>
        </CardSection>
      </Card>

      {/* Alert list grouped by date */}
      {grouped.length === 0 ? (
        <Card className="w-full">
          <CardSection title="Recent Alerts" subtitle="No unacknowledged alerts">
            <p className="text-[var(--kts-text-secondary)] text-sm text-center py-4">Fleet is quiet.</p>
          </CardSection>
        </Card>
      ) : (
        <Card className="w-full">
          <CardSection title="Recent Alerts" subtitle={alerts.length + ' unacknowledged'}>
            <div className="space-y-4">
              {grouped.map(([date, dateAlerts]) => (
                <div key={date}>
                  <h3 className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider px-4 py-2 mb-1 border-b border-[var(--kts-border-default)]">
                    {date}
                  </h3>
                  <div className="divide-y divide-[var(--kts-border-default)]">
                    {dateAlerts.map((alert) => (
                      <div key={alert.id} className="p-4 flex items-start justify-between gap-4 hover:bg-[var(--kts-bg-tertiary)] transition-colors">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: alert.severity === 'critical' ? 'var(--kts-status-error)' : alert.severity === 'warning' ? 'var(--kts-status-warning)' : 'var(--kts-status-info)' }} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="font-medium text-[var(--kts-text-primary)] text-[var(--kts-font-size-sm)]">{alert.title}</span>
                              <Badge variant={alert.severity === 'critical' ? 'danger' : alert.severity === 'warning' ? 'warning' : 'info'} size="xs" dot>{alert.severity}</Badge>
                              <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">{safeDate(alert.created_at)}</span>
                            </div>
                            <p className="text-[var(--kts-text-secondary)] text-sm mt-1 truncate">{alert.message}</p>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => { e.stopPropagation(); handleDismiss(alert); }}
                          aria-label={`Dismiss "${alert.title}"`}
                        >
                          Dismiss
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardSection>
        </Card>
      )}
    </div>
  );
}
