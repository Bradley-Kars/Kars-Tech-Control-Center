// MC-1b — Ticketing section with live sandbox bridge + OFF-1 fallback with distinct states.
// Three-pane email client layout: left rail (views, customers, New Ticket),
// middle ticket list, right reading pane.

import { useEffect, useMemo, useState } from 'react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import {
  ticketingOverview,
  ticketingCreateTicket,
  ticketingAddWorklog,
  ticketingChangeStatus,
} from '../../lib/bridge';

interface TicketRow {
  id: string;
  title: string;
  status: string;
  client_id: string;
  hours: number;
  total: number;
  invoice_number: string | null;
  no_charge: boolean;
  created_at?: string;
}

interface InvoiceRow {
  number: string;
  ticket_id: string;
  total: number;
  no_charge: boolean;
}

interface Overview {
  open: number;
  critical: number;
  overdue: number;
  tickets_total: number;
  invoices_total: number;
  collected: number;
  outstanding: number;
}

type OfflineReason = 'none' | 'unreachable' | 'unauthorized' | 'bad_response';

interface TicketingOverview {
  overview: Overview;
  tickets: TicketRow[];
  invoices: InvoiceRow[];
  from_mock: boolean;
  offline_reason: 'none' | 'unreachable' | 'unauthorized' | 'bad_response';
}

const BRIDGE_URL_DEFAULT = 'http://127.0.0.1:8799';

const SEVERITY_CONFIG: Record<string, { variant: string; label: string }> = {
  new: { variant: 'subtle', label: 'New' },
  triaged: { variant: 'info', label: 'Triaged' },
  'in-progress': { variant: 'warning', label: 'In Progress' },
  waiting: { variant: 'warning', label: 'Waiting' },
  resolved: { variant: 'success', label: 'Resolved' },
  closed: { variant: 'success', label: 'Closed' },
};

function StatCard({ label, value, tone }: { label: string; value: number | string; tone?: 'default' | 'amber' | 'red' }) {
  return (
    <Card variant={tone ?? 'subtle'} className="flex-1 min-w-[140px]" data-testid={`stat-${label.toLowerCase()}`}>
      <div className="text-sm font-medium text-[var(--kts-text-secondary)]">{label}</div>
      <div className="text-3xl font-bold text-[var(--kts-text-primary)] mt-1" data-testid={`stat-${label.toLowerCase()}-value`}>{value}</div>
    </Card>
  );
}

function offlineReasonLabel(reason: string): string {
  switch (reason) {
    case 'unreachable':
      return 'Unreachable (network/timeout)';
    case 'unauthorized':
      return 'Unauthorized (401)';
    case 'bad_response':
      return 'Bad response (parse/format error)';
    default:
      return 'Unknown';
  }
}

export function TicketingPage() {
  const [data, setData] = useState<TicketingOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TicketRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createPriority, setCreatePriority] = useState('medium');
  const [createCategory, setCreateCategory] = useState('');
  const [worklogEntry, setWorklogEntry] = useState('');
  const [worklogHours, setWorklogHours] = useState(0.5);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewFilter, setViewFilter] = useState('all'); // all, open, critical, my-tickets

  useEffect(() => {
    let mounted = true;
    ticketingOverview()
      .then((res) => {
        if (mounted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          console.error('[ticketing] bridge failed:', err);
          setLoading(false);
        }
      });
    return () => { mounted = false; };
  }, []);

  // Create ticket
  const handleCreateTicket = async () => {
    if (!createTitle.trim()) return;
    try {
      const created = await ticketingCreateTicket({
        title: createTitle,
        priority: createPriority,
        category: createCategory || undefined,
      });
      setData((d) => ({
        ...d!,
        tickets: [created, ...(d?.tickets ?? [])],
        overview: {
          ...d!.overview,
          tickets_total: d!.overview.tickets_total + 1,
        },
      }));
      setCreateTitle('');
      setCreatePriority('medium');
      setCreateCategory('');
      setCreating(false);
    } catch (err) {
      console.error('[ticketing] create failed:', err);
      alert(`Failed to create ticket: ${err}`);
    }
  };

  // Add worklog entry
  const handleAddWorklog = async () => {
    if (!selected) return;
    if (!worklogEntry.trim()) return;
    try {
      await ticketingAddWorklog(selected.id, {
        date: new Date().toISOString().split('T')[0],
        mode: 'remote',
        hours: worklogHours,
        payment: 'uninvoiced',
        entry: worklogEntry,
      });
      setWorklogEntry('');
      setWorklogHours(0.5);
      const refreshed = await ticketingOverview();
      setData(refreshed);
      setSelected(refreshed.tickets.find((t: any) => t.id === selected.id) ?? null);
    } catch (err) {
      console.error('[ticketing] worklog failed:', err);
      alert(`Failed to add worklog: ${err}`);
    }
  };

  // Change ticket status
  const handleChangeStatus = async (newStatus: string) => {
    if (!selected) return;
    try {
      await ticketingChangeStatus(selected.id, newStatus);
      const refreshed = await ticketingOverview();
      setData(refreshed);
      setSelected(refreshed.tickets.find((t: any) => t.id === selected.id) ?? selected);
    } catch (err) {
      console.error('[ticketing] status change failed:', err);
      alert(`Failed to change status: ${err}`);
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6" data-testid="ticketing-page">
        <div className="text-center opacity-50">Loading ticketing…</div>
      </div>
    );
  }

  const { overview, tickets, from_mock, offline_reason } = data ?? {
    overview: { open: 0, critical: 0, overdue: 0, tickets_total: 0, invoices_total: 0, collected: 0, outstanding: 0 },
    tickets: [],
    invoices: [],
    from_mock: true,
    offline_reason: 'none',
  };

  const isLiveData = !from_mock && offline_reason === 'none';

  // Filter tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const matchesSearch = !searchQuery ||
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.client_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.id.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesView = viewFilter === 'all' ||
        (viewFilter === 'open' && t.status !== 'resolved' && t.status !== 'closed') ||
        (viewFilter === 'critical' && t.status === 'critical') ||
        (viewFilter === 'my-tickets' && t.client_id !== 'Unassigned');
      return matchesSearch && matchesView;
    });
  }, [tickets, searchQuery, viewFilter]);

  // Customer list with counts for left rail
  const customers = useMemo(() => {
    const counts = new Map<string, number>();
    tickets.forEach((t) => {
      const key = t.client_id || 'Unassigned';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [tickets]);

  return (
    <div className="p-6 h-full flex flex-col gap-6" data-testid="ticketing-page">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-heading font-bold">Ticket Queue</h1>
          <p className="text-[var(--kts-text-secondary)] text-xs">
            {overview.open} open · {overview.critical} critical · {overview.tickets_total} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          {from_mock && <Badge variant="info">MC-1 · mock data</Badge>}
          {!from_mock && <Badge variant="success">MC-1b · live bridge</Badge>}
          <Button onClick={() => setCreating(!creating)}>
            {creating ? 'Cancel' : 'New Ticket'}
          </Button>
        </div>
      </div>

      {/* OFF-1 offline banner */}
      {data?.offline_reason && data.offline_reason !== 'none' && (
        <Card variant="amber" className="p-4">
          <div className="flex items-center gap-2">
            <span className="text-lg">⚠</span>
            <div>
              <div className="font-semibold">OFF-1 — {offlineReasonLabel(data.offline_reason)}</div>
              <div className="text-sm opacity-80">
                Could not reach the ticketing bridge at <code>127.0.0.1:8799</code>. Showing mock data as fallback.
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Create ticket form (inline in left rail when creating) */}
      {creating && (
        <Card variant="subtle" className="p-4">
          <div className="text-sm font-semibold mb-2">New Ticket</div>
          <div className="space-y-2">
            <div className="flex flex-col gap-1">
              <Label>Title</Label>
              <Input
                value={createTitle}
                onChange={(e) => setCreateTitle(e.currentTarget.value)}
                placeholder="Ticket title"
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-col gap-1">
                <Label>Priority</Label>
                <select
                  value={createPriority}
                  onChange={(e) => setCreatePriority(e.currentTarget.value)}
                  className="border rounded px-2 py-1 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="flex-col gap-1">
                <Label>Category</Label>
                <Input
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.currentTarget.value)}
                  placeholder="e.g. support, hardware, network"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-2">
              <Button
                onClick={handleCreateTicket}
                disabled={!createTitle.trim()}
              >
                Create
              </Button>
              <Button
                onClick={() => {
                  setCreating(false);
                  setCreateTitle('');
                  setCreatePriority('medium');
                  setCreateCategory('');
                }}
                variant="outline"
              >
                Cancel
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Three-pane layout */}
      <div className="flex-1 flex gap-4 min-h-[400px]">
        {/* LEFT RAIL: Views + Customers + New Ticket */}
        <div className="flex-none w-[320px] flex flex-col gap-4">
          <Card padded={false}>
            <div className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider">Views</span>
              </div>
              <div className="space-y-1">
                <button
                  onClick={() => { setViewFilter('all'); setSelected(null); }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${viewFilter === 'all' ? 'bg-[var(--kts-brand-primary-alpha)] text-[var(--kts-brand-primary)]' : 'text-[var(--kts-text-secondary)] hover:bg-[var(--kts-bg-tertiary)]'}`}
                >
                  <span className="font-medium">All tickets</span>
                  <span className="ml-auto text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">{tickets.length}</span>
                </button>
                <button
                  onClick={() => { setViewFilter('open'); setSelected(null); }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${viewFilter === 'open' ? 'bg-[var(--kts-brand-primary-alpha)] text-[var(--kts-brand-primary)]' : 'text-[var(--kts-text-secondary)] hover:bg-[var(--kts-bg-tertiary)]'}`}
                >
                  <span className="font-medium">Open</span>
                  <span className="ml-auto text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">{overview.open}</span>
                </button>
                <button
                  onClick={() => { setViewFilter('critical'); setSelected(null); }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${viewFilter === 'critical' ? 'bg-[var(--kts-brand-primary-alpha)] text-[var(--kts-brand-primary)]' : 'text-[var(--kts-text-secondary)] hover:bg-[var(--kts-bg-tertiary)]'}`}
                >
                  <span className="font-medium">Critical</span>
                  <span className="ml-auto text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">{overview.critical}</span>
                </button>
                <button
                  onClick={() => { setViewFilter('my-tickets'); setSelected(null); }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${viewFilter === 'my-tickets' ? 'bg-[var(--kts-brand-primary-alpha)] text-[var(--kts-brand-primary)]' : 'text-[var(--kts-text-secondary)] hover:bg-[var(--kts-bg-tertiary)]'}`}
                >
                  <span className="font-medium">Assigned to me</span>
                  <span className="ml-auto text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">{tickets.filter(t => t.client_id !== 'Unassigned').length}</span>
                </button>
              </div>
            </div>
          </Card>

          <Card padded={false}>
            <div className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider">Customers</span>
              </div>
              <div className="space-y-1">
                {customers.map(({ name, count }) => (
                  <button
                    key={name}
                    onClick={() => {
                      setViewFilter('all');
                      setSelected(null);
                      setSearchQuery(name);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-sm transition-colors text-[var(--kts-text-secondary)] hover:bg-[var(--kts-bg-tertiary)] hover:text-[var(--kts-text-primary)]"
                  >
                    <span className="font-medium truncate">{name}</span>
                    <span className="ml-auto text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">{count}</span>
                  </button>
                ))}
                {customers.length === 0 && (
                  <div className="px-3 py-2 text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">No customers</div>
                )}
              </div>
            </div>
          </Card>

          <Card variant="subtle" padded={false}>
            <div className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider">Quick actions</span>
              </div>
              <Button onClick={() => setCreating(!creating)} className="w-full" variant="outline">
                {creating ? 'Cancel' : 'New Ticket'}
              </Button>
            </div>
          </Card>

          <div className="flex-1" />
        </div>

        {/* MIDDLE PANE: Ticket list */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="relative flex-1">
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.currentTarget.value)}
                placeholder="Search tickets…"
                className="pl-9"
              />
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--kts-text-tertiary)]">🔍</div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={viewFilter === 'all' ? 'subtle' : 'info'} size="xs" dot={viewFilter !== 'all'}>
                {viewFilter.replace('-', ' ')}
              </Badge>
              <Button variant="ghost" size="sm" onClick={() => { setViewFilter('all'); setSearchQuery(''); }}>
                Clear
              </Button>
            </div>
          </div>

          <Card padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="ticket-table">
                <thead>
                  <tr className="text-left border-b border-[var(--kts-border-default)]">
                    <th className="p-3 font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em] text-[10px] w-20">Customer</th>
                    <th className="p-3 font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em] text-[10px]">Title</th>
                    <th className="p-3 font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em] text-[10px] w-24">Status</th>
                    <th className="p-3 font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em] text-[10px] w-16 text-right">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-[var(--kts-text-secondary)]">
                        No tickets found
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((t) => {
                      const cfg = SEVERITY_CONFIG[t.status] ?? { variant: 'subtle', label: t.status };
                      return (
                        <tr
                          key={t.id}
                          className={`border-b border-[var(--kts-border-default)] cursor-pointer hover:bg-[var(--kts-bg-tertiary)] transition-colors ${selected?.id === t.id ? 'bg-[var(--kts-brand-primary-alpha)]' : ''}`}
                          onClick={() => setSelected(t)}
                          data-testid={`ticket-row-${t.id}`}
                        >
                          <td className="p-3 font-mono">{t.client_id}</td>
                          <td className="p-3 truncate max-w-[200px]">{t.title}</td>
                          <td className="p-3">
                            <Badge variant={cfg.variant as any} size="xs" dot>
                              {cfg.label}
                            </Badge>
                          </td>
                          <td className="p-3 text-right font-mono text-[var(--kts-text-tertiary)] text-[10px]">
                            {t.created_at ?? '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex-1" />
        </div>

        {/* RIGHT PANE: Reading pane */}
        <div className="flex-none w-[420px] flex flex-col min-w-0">
          {selected ? (
            <Card variant="dual" className="flex-1 flex flex-col" data-testid="ticket-detail">
              <div className="p-4 border-b border-[var(--kts-border-default)] flex-shrink-0">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h2 className="font-[var(--kts-font-heading)] font-bold text-[var(--kts-text-primary)] text-[var(--kts-font-size-lg)] leading-tight">
                      {selected.title}
                    </h2>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)]">{selected.id}</span>
                      <Badge variant={SEVERITY_CONFIG[selected.status]?.variant ?? 'subtle'} size="xs">
                        {SEVERITY_CONFIG[selected.status]?.label ?? selected.status}
                      </Badge>
                      <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">
                        {selected.client_id === 'Unassigned' ? 'Unassigned' : selected.client_id}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <Button variant="ghost" size="sm" onClick={() => handleChangeStatus('new')}>
                    New
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleChangeStatus('triaged')}>
                    Triaged
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleChangeStatus('in-progress')}>
                    In Progress
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleChangeStatus('waiting')}>
                    Waiting
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleChangeStatus('resolved')}>
                    Resolved
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleChangeStatus('closed')}>
                    Closed
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {/* Description */}
                <div className="mb-6">
                  <h3 className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider mb-2">Description</h3>
                  <div className="prose prose-sm max-w-none text-[var(--kts-text-secondary)]">
                    {selected.title} — {selected.client_id === 'Unassigned' ? 'Customer: Unassigned' : `Customer: ${selected.client_id}`}.
                  </div>
                </div>

                {/* Thread */}
                <div className="mb-6">
                  <h3 className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider mb-3">Thread</h3>
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-[var(--kts-brand-primary)] flex items-center justify-center text-[var(--kts-font-mono)] text-[10px] font-bold">
                        {selected.client_id.charAt(0)}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-baseline gap-2 mb-1">
                          <span className="font-medium text-[var(--kts-text-primary)] text-[var(--kts-font-size-sm)]">
                            {selected.client_id === 'Unassigned' ? 'Unassigned' : selected.client_id}
                          </span>
                          <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">
                            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-[var(--kts-text-secondary)] text-sm leading-relaxed">
                          {selected.title}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Composer */}
              <div className="p-4 border-t border-[var(--kts-border-default)] bg-[var(--kts-bg-secondary)] flex-shrink-0">
                <div className="space-y-3">
                  <div className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-tertiary)] uppercase tracking-wider mb-1">Add a comment</div>
                  <div className="relative">
                    <Input
                      value={worklogEntry}
                      onChange={(e) => setWorklogEntry(e.currentTarget.value)}
                      placeholder="Write a comment…"
                      className="pr-14"
                    />
                    <Button
                      onClick={() => {
                        if (!worklogEntry.trim()) return;
                        handleAddWorklog();
                      }}
                      className="absolute right-2 top-2"
                      variant="primary"
                      size="sm"
                    >
                      Send
                    </Button>
                  </div>
                  <div className="flex items-center gap-4 text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">
                    <span>Hours: {worklogHours}</span>
                    <input
                      type="number"
                      value={worklogHours}
                      onChange={(e) => setWorklogHours(parseFloat(e.currentTarget.value) || 0.5)}
                      step="0.5"
                      min="0.5"
                      className="w-16 bg-[var(--kts-bg-primary)] border border-[var(--kts-border-default)] rounded px-2 py-1 text-sm text-[var(--kts-text-primary)]"
                    />
                    <span className="ml-auto text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">
                      Payment: uninvoiced
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <Card variant="subtle" className="flex-1 flex flex-col items-center justify-center text-center">
              <div className="space-y-2">
                <span className="text-2xl">📭</span>
                <p className="text-[var(--kts-text-secondary)]">Select a ticket to view details</p>
                <p className="text-[var(--kts-text-tertiary)] text-xs">Open a ticket from the list to read and respond.</p>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Stat cards at bottom */}
      <div className="flex flex-wrap gap-4">
        <StatCard label="Open" value={overview.open} />
        <StatCard label="Critical" value={overview.critical} tone={overview.critical > 0 ? 'red' : undefined} />
        <StatCard
          label="Overdue"
          value={isLiveData ? 'n/a' : overview.overdue}
          tone={!isLiveData && overview.overdue > 0 ? 'amber' : undefined}
        />
        <StatCard label="Tickets" value={overview.tickets_total} />
        <StatCard label="Invoices" value={overview.invoices_total} />
        <StatCard label="Collected" value={isLiveData ? 'n/a' : overview.collected} />
      </div>

      {/* Settings placeholder */}
      <Card variant="subtle" className="mt-4" data-testid="ticketing-settings">
        <div className="p-4">
          <div className="text-sm font-semibold mb-1">Bridge connection</div>
          <div className="text-sm opacity-70 space-y-1">
            <div>Default URL: <code>{BRIDGE_URL_DEFAULT}</code> (loopback only).</div>
            <div>
              MC-1b reads the bridge URL and token from <code>~/.config/master-control/config.private.json</code>
              (mode 0o600). Token never enters the frontend, never in servers.json, never logged.
            </div>
            <div>
              Set <code>use_live_bridge: true</code> and provide <code>bridge_token</code> to enable live data.
              Current mode: {from_mock ? 'MC-1 (mock)' : data?.offline_reason && data.offline_reason !== 'none' ? 'OFF-1 (' + offlineReasonLabel(data.offline_reason) + ')' : 'MC-1b (live)'}.
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
