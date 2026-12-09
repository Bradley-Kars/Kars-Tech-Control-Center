import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from 'react';
import { Card, CardSection } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { Table } from '../components/ui/Table';
import { Badge } from '../components/ui/Badge';
import { listTickets } from '../lib/bridge';
import type {
  Customer,
  Ticket,
  TicketStatus,
  TicketPriority,
  CreateCommentRequest
} from '../lib/types';

const STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed'
};

const PRIORITY_LABEL: Record<TicketPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent'
};

const VIEW_CONFIG: Array<{
  key: TicketStatus | 'all' | 'unassigned';
  label: string;
}> = [
  { key: 'all', label: 'All tickets' },
  { key: 'open', label: 'Open' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'closed', label: 'Closed' },
  { key: 'unassigned', label: 'Unassigned' },
];

const DEMO_TICKETS: Ticket[] = [
  {
    id: 'demo-001',
    title: 'Laptop: Windows corruption, drive replacement',
    description: 'Customer: Dawn Espe\nChannel: email thread\n\nRepair chronology:\n- Initial contact: laptop screen freezing and overheating\n- Hands-on diagnostics: battery and CMOS reset\n- Diagnosis: corrupted Windows installation as primary culprit\n- Quote: $195 for ~3 hours labor',
    status: 'closed',
    priority: 'medium',
    customer_id: 'demo-cust-1',
    customer: { id: 'demo-cust-1', name: 'Dawn Espe', email: 'dawn@example.com', phone: '555-0101', company: 'Dawn Espe Consulting', status: 'active', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
    created_at: '2026-12-03T03:24:00Z',
    updated_at: '2026-12-03T03:24:00Z',
    resolved_at: null,
    comments: [],
    assigned_to: 'agent-001',
  },
  {
    id: 'demo-002',
    title: 'Laptop: screen freezing and overheating, diagnosed as physical damage',
    description: 'Customer: Theo Johnson\nChannel: phone\n\nScreen freezes during video calls.\nOverheats when charging.\nPhysical damage suspected on hinge area.',
    status: 'in_progress',
    priority: 'medium',
    customer_id: 'demo-cust-2',
    customer: { id: 'demo-cust-2', name: 'Theo Johnson', email: 'theo@example.com', phone: '555-0102', company: 'Theo Johnson Design', status: 'active', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
    created_at: '2026-11-20T14:30:00Z',
    updated_at: '2026-12-02T09:15:00Z',
    resolved_at: null,
    comments: [
      {
        id: 'demo-c-1',
        ticket_id: 'demo-002',
        author: 'agent-001',
        body: 'Receiving unit tomorrow for bench diagnostics.',
        created_at: '2026-12-01T10:00:00Z',
      },
    ],
    assigned_to: 'agent-001',
  },
  {
    id: 'demo-003',
    title: 'Email deliverability investigation',
    description: 'Customer: Rinki V\nChannel: support portal\n\nOutbound emails to Gmail addresses being bounced.\nSPF/DKIM records need review.',
    status: 'closed',
    priority: 'high',
    customer_id: 'demo-cust-3',
    customer: { id: 'demo-cust-3', name: 'Rinki V', email: 'rinki@example.com', phone: '555-0103', company: 'Rinki V LLC', status: 'active', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
    created_at: '2026-11-15T08:00:00Z',
    updated_at: '2026-11-20T16:45:00Z',
    resolved_at: '2026-11-20T16:45:00Z',
    comments: [],
    assigned_to: 'agent-002',
  },
];

function formatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimeAgo(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const seconds = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hrs ago`;
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours > 0 ? `${days} days ${remainingHours} hrs ago` : `${days} days ago`;
}

export function TicketQueuePage() {
  const [demoMode, setDemoMode] = useState(false);
  useEffect(() => {
    setDemoMode(typeof window !== 'undefined' && window.location.search.includes('demo=1'));
  }, []);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<TicketStatus | 'all' | 'unassigned'>('all');
  const [filterPriority, setFilterPriority] = useState<TicketPriority | ''>('');
  const [filterSearch, setFilterSearch] = useState('');

  const [commentBody, setCommentBody] = useState('');
  const [commenting, setCommenting] = useState(false);

  const [openCreate, setOpenCreate] = useState(false);
  const [openEditTitle, setOpenEditTitle] = useState<{ id: string; title: string } | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);

  const loadCustomers = useCallback(async () => {
    if (demoMode) {
      setCustomers(DEMO_TICKETS.map((t) => t.customer!).filter(Boolean));
      return;
    }
    try {
      const data = await listCustomers();
      setCustomers(data || []);
    } catch {
      setCustomers([]);
    }
  }, [demoMode]);

  const loadTickets = useCallback(async () => {
    const isDemo = typeof window !== 'undefined' && window.location.search.includes('demo=1');
    setLoading(true);
    setError(null);
    try {
      let data: Ticket[];
      if (isDemo) {
        data = DEMO_TICKETS;
        setCustomers(DEMO_TICKETS.map((t) => t.customer!).filter(Boolean));
      } else {
        const query: Record<string, string> = {};
        if (view !== 'all' && view !== 'unassigned') {
          query.status = view;
        }
        if (filterPriority) query.priority = filterPriority;
        if (filterSearch) query.search = filterSearch;
        data = await listTickets(query as never);
      }
      setTickets(data || []);
      if (!selectedTicket && data.length > 0) {
        setSelectedTicket(data[0]);
        setFocusedIndex(0);
      } else if (data.length === 0) {
        setSelectedTicket(null);
        setFocusedIndex(null);
      }
    } catch (err) {
      setTickets([]);
      setSelectedTicket(null);
      setFocusedIndex(null);
      setError(
        err instanceof Error ? err.message : 'Failed to load tickets',
      );
    } finally {
      setLoading(false);
    }
  }, [demoMode, view, filterPriority, filterSearch, selectedTicket]);

  const handleRefresh = () => loadTickets();

  useEffect(() => {
    loadCustomers();
    loadTickets();
  }, [loadCustomers, loadTickets]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (view === 'unassigned') {
        return !t.customer_id;
      }
      if (view !== 'all' && t.status !== view) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterSearch) {
        const q = filterSearch.toLowerCase();
        const c = customers.find((c) => c.id === t.customer_id);
        if (
          !t.title.toLowerCase().includes(q) &&
          !t.description.toLowerCase().includes(q) &&
          !c?.name.toLowerCase().includes(q) &&
          !c?.email.toLowerCase().includes(q)
        )
          return false;
      }
      return true;
    });
  }, [tickets, view, filterPriority, filterSearch, customers]);

  const statusCounts = useMemo(() => {
    const counts: Record<TicketStatus, number> = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
    for (const t of tickets) counts[t.status] = (counts[t.status] ?? 0) + 1;
    return counts;
  }, [tickets]);

  const viewCounts: Record<string, number> = useMemo(() => {
    return {
      all: tickets.length,
      open: statusCounts.open,
      in_progress: statusCounts.in_progress,
      resolved: statusCounts.resolved,
      closed: statusCounts.closed,
      unassigned: tickets.filter((t) => !t.customer_id).length,
    };
  }, [tickets, statusCounts]);

  const handleSelectTicket = useCallback((ticket: Ticket) => {
    setSelectedTicket(ticket);
    const idx = filteredTickets.findIndex((x) => x.id === ticket.id);
    setFocusedIndex(idx >= 0 ? idx : 0);
  }, [filteredTickets]);

  const handleViewClick = useCallback((key: TicketStatus | 'all' | 'unassigned') => {
    setView(key);
    setFilterPriority('');
    setFilterSearch('');
  }, []);

  const handleCreateTicket = async () => {
    if (openCreate) {
      setOpenCreate(false);
      return;
    }
    setOpenCreate(true);
  };

  const handleUpdateTicket = useCallback(
    async (id: string, updates: { title?: string; description?: string; status?: TicketStatus; priority?: TicketPriority; assigned_to?: string }) => {
      try {
        const updated = await updateTicket(id, updates);
        setTickets((prev) => prev.map((t) => (t.id === id ? updated : t)));
        setSelectedTicket((prev) => (prev?.id === id ? updated : prev));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update ticket');
      }
    },
    []
  );

  const handleSaveTitle = async () => {
    if (!openEditTitle || !editTitleValue.trim()) {
      setOpenEditTitle(null);
      return;
    }
    await handleUpdateTicket(openEditTitle.id, { title: editTitleValue.trim() });
    setOpenEditTitle(null);
  };

  const handleDeleteTicket = async () => {
    if (!deleteConfirmId) return;
    if (!window.confirm(`Delete ticket "${deleteConfirmId}"?`)) {
      setDeleteConfirmId(null);
      return;
    }
    setDeleting(deleteConfirmId);
    try {
      await deleteTicket(deleteConfirmId);
      setTickets((prev) => prev.filter((t) => t.id !== deleteConfirmId));
      setSelectedTicket((prev) => (prev?.id === deleteConfirmId ? null : prev));
      setFocusedIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete ticket');
    } finally {
      setDeleting(null);
      setDeleteConfirmId(null);
    }
  };

  const handleAddComment = useCallback(async () => {
    if (!selectedTicket || !commentBody.trim()) return;
    setCommenting(true);
    try {
      const payload: CreateCommentRequest = { author: 'agent-001', body: commentBody.trim() };
      await createComment(selectedTicket.id, payload);
      setCommentBody('');
      const refreshed = await getTicket(selectedTicket.id);
      setTickets((prev) =>
        prev.map((t) => (t.id === selectedTicket.id ? refreshed : t))
      );
      setSelectedTicket((prev) => (prev?.id === selectedTicket.id ? refreshed : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add comment');
    } finally {
      setCommenting(false);
    }
  }, [selectedTicket, commentBody]);

  const isViewActive = (key: TicketStatus | 'all' | 'unassigned') => key === view;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (filteredTickets.length === 0) return;
        const current = focusedIndex ?? 0;
        const next = e.key === 'ArrowUp' ? Math.max(0, current - 1) : Math.min(filteredTickets.length - 1, current + 1);
        setFocusedIndex(next);
        setSelectedTicket(filteredTickets[next]);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (focusedIndex !== null && filteredTickets[focusedIndex]) {
          setSelectedTicket(filteredTickets[focusedIndex]);
        }
      } else if (e.key === '/') {
        e.preventDefault();
        const searchInput = document.querySelector('.kts-search-input') as HTMLInputElement | null;
        searchInput?.focus();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setOpenCreate(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredTickets, focusedIndex]);

  // Error state — full page banner, no "No tickets" text when request failed
  if (error) {
    return (
      <div className="kts-ticket-queue h-full w-full flex flex-col p-6" data-testid="kts-ticket-queue">
        <Card variant="red" className="p-4 mx-4">
          <div className="flex items-start gap-3">
            <span className="text-lg">⚠</span>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[var(--kts-text-primary)]">{error}</div>
              <Button variant="ghost" size="sm" onClick={() => setError(null)}>Dismiss</Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="kts-ticket-queue h-full w-full flex flex-col gap-0 p-0" data-testid="kts-ticket-queue">
      {/* Left rail: Views + Customers + New Ticket */}
      <aside className="lg:flex lg:w-[320px] bg-[var(--kts-bg-secondary)] border-r border-[var(--kts-border-default)] flex-shrink-0">
        <div className="p-4 space-y-6">
          {/* Views */}
          <div className="flex flex-col gap-1">
            <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em]">Views</span>
            <div className="flex flex-col gap-1">
              {VIEW_CONFIG.map((v) => {
                const active = isViewActive(v.key);
                return (
                  <Button
                    key={v.key}
                    variant={active ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => handleViewClick(v.key)}
                    className="w-full text-left justify-start"
                  >
                    {v.label}
                    <span className="ml-auto text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">
                      {viewCounts[v.key]}
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Customers */}
          <div className="flex flex-col gap-1">
            <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em]">Customers</span>
            <div className="flex flex-col gap-1">
              {customers.map((c) => {
                const count = tickets.filter((t) => t.customer_id === c.id).length;
                return (
                  <Button
                    key={c.id}
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedTicket(null);
                      setFocusedIndex(null);
                    }}
                    className="w-full text-left justify-start"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="truncate">{c.name}</span>
                      <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)]">{count}</span>
                    </div>
                  </Button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[var(--kts-border-default)]">
          <Button variant="amber" size="sm" onClick={handleCreateTicket} className="w-full">
            + New Ticket
          </Button>
        </div>
      </aside>

      {/* Main content: Ticket list + Right pane */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Ticket list header */}
        <header className="flex items-center justify-between gap-4 px-4 py-3 bg-[var(--kts-bg-secondary)] border-b border-[var(--kts-border-default)] z-10 shrink-0">
          <div className="flex items-center gap-4 shrink-0">
            <h1 className="font-[var(--kts-font-heading)] font-bold text-[var(--kts-font-size-2xl)] text-[var(--kts-text-primary)] tracking-tight">
              Tickets
            </h1>
            <p className="text-[var(--kts-text-secondary)] mt-1">
              {filteredTickets.length} ticket{filteredTickets.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative flex-1 w-[260px]">
              <Input
                placeholder="Search tickets… (/ to focus)"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.currentTarget.value)}
                className="w-full pl-9 kts-search-input"
              />
              <div className="absolute left-2.5 top-2.5 text-[var(--kts-text-tertiary)]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleRefresh}>Refresh</Button>
          </div>
        </header>

        {/* Ticket list */}
        <div className="flex-1 overflow-y-auto border-b border-[var(--kts-border-default)] bg-[var(--kts-bg-secondary)] px-4 py-3">
          {filteredTickets.length === 0 && !loading && !error && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <EmptyState
                icon={<span className="text-2xl opacity-20">🎫</span>}
                title="No tickets match the current filters"
                message="Adjust your filters or reset them to see all tickets."
                tone="default"
              />
            </div>
          )}
          {filteredTickets.length > 0 && (
            <Table
              columns={[
                {
                  key: 'customer',
                  header: 'Customer',
                  width: '180px',
                  cell: (t: Ticket) => {
                    const c = customers.find((x) => x.id === t.customer_id);
                    return c?.name ?? 'Unassigned';
                  },
                },
                {
                  key: 'title',
                  header: 'Title',
                  width: '300px',
                  cell: (t: Ticket) => t.title,
                },
                {
                  key: 'status',
                  header: 'Status',
                  width: '100px',
                  cell: (t: Ticket) => (
                    <Badge status={t.status} size="xs"/>
                  ),
                },
                {
                  key: 'priority',
                  header: 'Priority',
                  width: '80px',
                  cell: (t: Ticket) => (
                    <Badge priority={t.priority} size="xs"/>
                  ),
                },
                {
                  key: 'updated',
                  header: 'Updated',
                  width: '100px',
                  cell: (t: Ticket) => formatTimeAgo(t.updated_at),
                },
              ]}
              data={filteredTickets}
              keyAccessor={(t) => t.id}
              rowClassName={(t) => {
                const isSelected = selectedTicket?.id === t.id;
                const isFocused = focusedIndex !== null && filteredTickets[focusedIndex]?.id === t.id;
                return [
                  isSelected ? 'bg-[var(--kts-amber)]' : '',
                  isFocused ? 'ring-2 ring-[var(--kts-teal)] ring-offset-2 ring-offset-[var(--kts-bg-secondary)]' : '',
                ].filter(Boolean).join(' ');
              }}
              onRowClick={(t) => handleSelectTicket(t)}
            />
          )}
        </div>
      </div>

      {/* Right pane: Ticket detail (reading pane) */}
      {selectedTicket && (
        <div className="flex-1 flex flex-col bg-[var(--kts-bg-primary)] border-l border-[var(--kts-border-default)] overflow-hidden">
          <div className="p-4 border-b border-[var(--kts-border-default)] flex items-start justify-between gap-4 shrink-0">
            <div className="flex-1 min-w-0">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-10 h-10 rounded-md flex items-center justify-center bg-[var(--kts-bg-tertiary)] font-[var(--kts-font-mono)] font-bold text-[var(--kts-font-size-xs)]">
                  {selectedTicket.customer?.name.slice(0, 1).toUpperCase() ?? '?'}
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="font-[var(--kts-font-heading)] font-bold text-[var(--kts-font-size-lg)] text-[var(--kts-text-primary)] tracking-tight leading-snug">
                    {selectedTicket.title}
                  </h2>
                  <div className="flex items-center gap-3 mt-1">
                    <Badge status={selectedTicket.status} size="xs"/>
                    <Badge priority={selectedTicket.priority} size="xs"/>
                    <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">
                      {formatDateTime(selectedTicket.created_at)}
                    </span>
                  </div>
                  <p className="text-[var(--kts-text-secondary)] text-[var(--kts-font-size-sm)] mt-1 whitespace-pre-line">{selectedTicket.description}</p>
                </div>
              </div>
              <div className="flex items-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setOpenEditTitle({ id: selectedTicket.id, title: selectedTicket.title })}>
                  Edit Title
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDeleteConfirmId(selectedTicket.id)}>
                  Delete
                </Button>
              </div>
            </div>
          </div>

          {/* Comments + composer */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-[200px] overflow-y-auto p-4">
              {(selectedTicket.comments ?? []).length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center py-12">
                  <div className="text-[var(--kts-text-tertiary)]">No comments yet.</div>
                  <p className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] mt-2">Be the first to add a comment.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {(selectedTicket.comments ?? []).map((c) => (
                    <div key={c.id} className="flex gap-3">
                      <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-[var(--kts-bg-tertiary)] text-[var(--kts-font-size-xs)] font-semibold">
                        {c.author.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-medium text-[var(--kts-text-primary)] text-[var(--kts-font-size-sm)]">{c.author}</span>
                          <span className="text-[var(--kts-font-size-xs)] text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]">{formatDateTime(c.created_at)}</span>
                        </div>
                        <p className="text-[var(--kts-text-primary)] text-[var(--kts-font-size-sm)] leading-relaxed mt-1">{c.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--kts-border-default)] p-4 bg-[var(--kts-bg-secondary)]">
              <div className="flex flex-col gap-2">
                <label className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em]">Add a comment</label>
                <div className="relative">
                  <textarea
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.currentTarget.value)}
                    placeholder="Write a comment…"
                    className="w-full border border-[var(--kts-border-default)] rounded-md bg-[var(--kts-bg-secondary)] p-3 text-[var(--kts-text-secondary)] text-sm focus:border-[var(--kts-teal)] focus:ring-0 min-h-[80px]"
                    rows={3}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleAddComment}
                    disabled={!commentBody.trim() || commenting}
                    loading={commenting}
                  >
                    Send
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit title modal */}
      {openEditTitle && (
        <Card variant="amber" className="absolute inset-0 flex items-center justify-center z-50 p-4">
          <CardSection title="Edit Ticket Title" className="max-w-sm w-full">
            <Input
              value={editTitleValue}
              onChange={(e) => setEditTitleValue(e.currentTarget.value)}
              placeholder="Ticket title…"
              className="w-full"
              autoFocus
            />
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="ghost" size="sm" onClick={() => setOpenEditTitle(null)}>
                Cancel
              </Button>
              <button variant="primary" size="sm" onClick={handleSaveTitle}>Save</button>
            </div>
          </CardSection>
        </Card>
      )}

      {/* Delete confirm modal */}
      {deleteConfirmId && !deleting && (
        <Card variant="red" className="absolute inset-0 flex items-center justify-center z-50 p-4">
          <CardSection title="Delete Ticket" className="max-w-sm w-full">
            <p className="text-[var(--kts-text-secondary)] mb-4">
              Are you sure you want to delete this ticket? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setDeleteConfirmId(null)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDeleteTicket}>
                Delete
              </Button>
            </div>
          </CardSection>
        </Card>
      )}

      {/* New ticket modal */}
      {openCreate && (
        <Card variant="amber" className="absolute inset-0 flex items-center justify-center z-50 p-4">
          <CardSection title="New Ticket" className="max-w-md w-full">
            <p className="text-[var(--kts-text-secondary)] text-[var(--kts-font-size-sm)] mb-4">
              Ticket creation form will be wired to backend when ready.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setOpenCreate(false)}>
                Cancel
              </Button>
            </div>
          </CardSection>
        </Card>
      )}
    </div>
  );
}

export const KTSMasterControlPage = TicketQueuePage;
export default TicketQueuePage;
