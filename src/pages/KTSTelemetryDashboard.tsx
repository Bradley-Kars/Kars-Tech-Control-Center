import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardSection } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Label } from '../components/ui/Label';
import {
  listCustomers,
  listTickets,
  listComments,
  authMe,
} from '../lib/bridge';
import type {
  Customer,
  Ticket,
  TicketComment,
  TicketStatus,
  TicketPriority,
} from '../lib/types';

/* ------------------------------------------------------------------ */
/* KTSTelemetryDashboard — KTS Master Control telemetry dashboard     */
/* Sources: GET /health, GET /kts/customers, GET /kts/tickets,       */
/*          GET /kts/tickets/:id/comments                             */
/* Surface: Monitor — glanceable telemetry, density over decoration.  */
/* ------------------------------------------------------------------ */

const STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

const STATUS_VARIANT: Record<TicketStatus, BadgeVariant> = {
  open: 'brand',
  in_progress: 'success',
  resolved: 'subtle-success',
  closed: 'subtle-danger',
};

const PRIORITY_LABEL: Record<TicketPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

const PRIORITY_VARIANT: Record<TicketPriority, BadgeVariant> = {
  low: 'subtle',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
};

type BadgeVariant =
  | 'default'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'brand'
  | 'amber'
  | 'subtle'
  | 'subtle-success'
  | 'subtle-warning'
  | 'subtle-danger'
  | 'subtle-info';

type StatusBreakdown = Record<TicketStatus, number>;
type PriorityBreakdown = Record<TicketPriority, number>;

function countByStatus(tickets: Ticket[]): StatusBreakdown {
  const counts: StatusBreakdown = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
  for (const t of tickets) counts[t.status] = (counts[t.status] ?? 0) + 1;
  return counts;
}

function countByPriority(tickets: Ticket[]): PriorityBreakdown {
  const counts: PriorityBreakdown = { low: 0, medium: 0, high: 0, urgent: 0 };
  for (const t of tickets) counts[t.priority] = (counts[t.priority] ?? 0) + 1;
  return counts;
}

function formatNumber(n: number): string {
  return n.toLocaleString();
}

export function KTSTelemetryDashboard() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [health, setHealth] = useState<{ ok: boolean; latencyMs?: number } | null>(null);
  const [commentsByTicket, setCommentsByTicket] = useState<Record<string, TicketComment[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const start = performance.now();
    fetch('http://127.0.0.1:8799/health')
      .then(async (res) => {
        if (!mounted) return;
        const latencyMs = Math.round(performance.now() - start);
        setHealth({ ok: res.ok, latencyMs });
      })
      .catch((err) => {
        if (!mounted) return;
        setHealth({ ok: false, latencyMs: Math.round(performance.now() - start) });
        setError(err instanceof Error ? err.message : 'Health check failed');
      });

    const loadData = async () => {
      try {
        const [custRes, ticketRes] = await Promise.all([
          listCustomers(),
          listTickets(),
        ]);
        setCustomers(custRes || []);
        setTickets(ticketRes || []);

        // Fetch comments for each ticket (bounded to avoid request storm)
        const commentMap: Record<string, TicketComment[]> = {};
        for (const t of ticketRes ?? []) {
          try {
            const comments = await listComments(t.id);
            commentMap[t.id] = comments || [];
          } catch {
            commentMap[t.id] = [];
          }
        }
        setCommentsByTicket(commentMap);
        if (mounted) setLoading(false);
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load telemetry');
          setLoading(false);
        }
      }
    };

    loadData();
    return () => { mounted = false; };
  }, []);

  const statusBreakdown = useMemo(() => countByStatus(tickets), [tickets]);
  const priorityBreakdown = useMemo(() => countByPriority(tickets), [tickets]);
  const totalComments = useMemo(
    () => Object.values(commentsByTicket).reduce((s, c) => s + c.length, 0),
    [commentsByTicket],
  );

  const healthStatus = useMemo(() => {
    if (!health) return { label: 'Checking…', variant: 'subtle' as BadgeVariant };
    return health.ok
      ? { label: `Healthy (${health.latencyMs}ms)`, variant: 'success' as BadgeVariant }
      : { label: 'Unhealthy', variant: 'danger' as BadgeVariant };
  }, [health]);

  if (loading) {
    return (
      <div className="p-6 flex h-full items-center justify-center">
        <div className="text-[var(--kts-text-secondary)]">Loading KTS telemetry…</div>
      </div>
    );
  }

  return (
    <div className="kts-telemetry-dashboard h-full w-full flex flex-col gap-6 p-6" data-testid="kts-telemetry-dashboard">
      {error && (
        <Card variant="amber" className="p-4">
          <div className="flex items-start gap-3">
            <span className="text-lg">⚠</span>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[var(--kts-text-primary)]">{error}</div>
            </div>
          </div>
        </Card>
      )}

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-[var(--kts-font-heading)] font-semibold text-[var(--kts-text-primary)] tracking-tight">
            KTS Telemetry Dashboard
          </h1>
          <p className="text-[var(--kts-text-secondary)] text-[var(--kts-font-size-sm)] mt-0.5">
            Read-only telemetry sourced from the live backend ({healthStatus.label})
          </p>
        </div>
        <Badge variant={healthStatus.variant} size="sm" dot={health.ok}>
          API Health
        </Badge>
      </div>

      {/* Top row: headline metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card padded={false}>
          <CardSection title="Customers" subtitle={`${formatNumber(customers.length)} total`}>
            <div className="text-[var(--kts-font-size-4xl)] font-[var(--kts-font-heading)] font-bold text-[var(--kts-text-primary)] tracking-tight">
              {formatNumber(customers.length)}
            </div>
          </CardSection>
        </Card>

        <Card padded={false}>
          <CardSection title="Tickets" subtitle={`${formatNumber(tickets.length)} total`}>
            <div className="text-[var(--kts-font-size-4xl)] font-[var(--kts-font-heading)] font-bold text-[var(--kts-text-primary)] tracking-tight">
              {formatNumber(tickets.length)}
            </div>
          </CardSection>
        </Card>

        <Card padded={false}>
          <CardSection title="Comments" subtitle={`${formatNumber(totalComments)} total`}>
            <div className="text-[var(--kts-font-size-4xl)] font-[var(--kts-font-heading)] font-bold text-[var(--kts-text-primary)] tracking-tight">
              {formatNumber(totalComments)}
            </div>
          </CardSection>
        </Card>

        <Card padded={false}>
          <CardSection title="API Health" subtitle="GET /health on 8799">
            <Badge variant={healthStatus.variant} size="sm" dot={health.ok}>
              {healthStatus.label}
            </Badge>
          </CardSection>
        </Card>
      </div>

      {/* Middle row: status breakdown + priority distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ticket status breakdown */}
        <Card padded={false}>
          <CardSection title="Ticket Status" subtitle="Breakdown by status">
            <div className="space-y-3">
              {(['open', 'in_progress', 'resolved', 'closed'] as TicketStatus[]).map((status) => {
                const count = statusBreakdown[status];
                const pct = tickets.length > 0 ? Math.round((count / tickets.length) * 100) : 0;
                return (
                  <div key={status} className="flex items-center gap-4">
                    <Badge variant={STATUS_VARIANT[status]} size="sm" className="text-[var(--kts-font-size-xs)]">
                      {STATUS_LABEL[status]}
                    </Badge>
                    <div className="flex-1 min-w-0">
                      <div className="w-full bg-[var(--kts-bg-tertiary)] rounded-full h-2">
                        <div
                          className="h-2 rounded-full"
                          style={{
                            background:
                              status === 'open'
                                ? 'var(--kts-brand-primary)'
                                : status === 'in_progress'
                                  ? 'var(--kts-status-running)'
                                  : status === 'resolved'
                                    ? 'var(--kts-status-running-bg)'
                                    : 'var(--kts-status-error)',
                            width: `${Math.max(2, pct)}%`,
                          }}
                        />
                      </div>
                    </div>
                    <span className="text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] w-8 text-right">
                      {count}
                    </span>
                  </div>
                );
              })}
              <div className="pt-2 border-t border-[var(--kts-border-default)] flex items-center justify-between text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">
                <span>Total</span>
                <span>{formatNumber(tickets.length)}</span>
              </div>
            </div>
          </CardSection>
        </Card>

        {/* Ticket priority distribution */}
        <Card padded={false}>
          <CardSection title="Priority Distribution" subtitle="Breakdown by priority">
            <div className="space-y-3">
              {(['low', 'medium', 'high', 'urgent'] as TicketPriority[]).map((priority) => {
                const count = priorityBreakdown[priority];
                const pct = tickets.length > 0 ? Math.round((count / tickets.length) * 100) : 0;
                return (
                  <div key={priority} className="flex items-center gap-4">
                    <Badge variant={PRIORITY_VARIANT[priority]} size="sm" className="text-[var(--kts-font-size-xs)]">
                      {PRIORITY_LABEL[priority]}
                    </Badge>
                    <div className="flex-1 min-w-0">
                      <div className="w-full bg-[var(--kts-bg-tertiary)] rounded-full h-2">
                        <div
                          className="h-2 rounded-full"
                          style={{
                            background:
                              priority === 'low'
                                ? 'var(--kts-bg-secondary)'
                                : priority === 'medium'
                                  ? 'var(--kts-brand-primary-bg)'
                                  : priority === 'high'
                                    ? 'var(--kts-status-warning-bg)'
                                    : 'var(--kts-status-error-bg)',
                            width: `${Math.max(2, pct)}%`,
                          }}
                        />
                      </div>
                    </div>
                    <span className="text-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] w-8 text-right">
                      {count}
                    </span>
                  </div>
                );
              })}
              <div className="pt-2 border-t border-[var(--kts-border-default)] flex items-center justify-between text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">
                <span>Total</span>
                <span>{formatNumber(tickets.length)}</span>
              </div>
            </div>
          </CardSection>
        </Card>
      </div>

      {/* Bottom row: comment volume per ticket */}
      <Card padded={false}>
        <CardSection title="Comment Volume per Ticket" subtitle="Comment count per ticket">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--kts-border-default)]">
                  <th className="p-3 font-[var(--kts-font-mono)] text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">Ticket ID</th>
                  <th className="p-3 font-[var(--kts-font-mono)] text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">Title</th>
                  <th className="p-3 font-[var(--kts-font-mono)] text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">Status</th>
                  <th className="p-3 font-[var(--kts-font-mono)] text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] text-right">Comments</th>
                </tr>
              </thead>
              <tbody>
                {tickets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-[var(--kts-text-tertiary)]">
                      No tickets.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => {
                    const comments = commentsByTicket[t.id] ?? [];
                    return (
                      <tr key={t.id} className="border-b border-[var(--kts-border-default)]">
                        <td className="p-3 font-mono text-[var(--kts-font-size-xs)] text-[var(--kts-text-secondary)]">
                          {t.id}
                        </td>
                        <td className="p-3 text-[var(--kts-font-size-xs)] text-[var(--kts-text-primary)]">
                          {t.title}
                        </td>
                        <td className="p-3">
                          <Badge variant={STATUS_VARIANT[t.status]} size="xs" className="text-[var(--kts-font-size-xs)]">
                            {STATUS_LABEL[t.status]}
                          </Badge>
                        </td>
                        <td className="p-3 text-[var(--kts-font-mono)] text-[var(--kts-font-size-xs)] text-[var(--kts-text-primary)] text-right">
                          {comments.length}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardSection>
      </Card>
    </div>
  );
}

export default KTSTelemetryDashboard;