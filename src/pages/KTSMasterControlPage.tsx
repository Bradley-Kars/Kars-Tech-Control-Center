import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Table } from '../components/ui/Table';
import type { Column } from '../components/ui/Table';
import { Modal } from '../components/ui/Modal';
import {
  listCustomers,
  listTickets,
  getTicket,
  createTicket,
  updateTicket,
  deleteTicket,
  createComment,
} from '../lib/bridge';
import type {
  Customer,
  Ticket,
  TicketComment,
  TicketStatus,
  TicketPriority,
  CreateTicketRequest,
  UpdateTicketRequest,
  CreateCommentRequest,
} from '../lib/types';

/* ------------------------------------------------------------------ */
/* Domain constants — locked enums (do not invent values)             */
/* ------------------------------------------------------------------ */

const STATUSES: TicketStatus[] = ['open', 'in_progress', 'resolved', 'closed'];
const PRIORITIES: TicketPriority[] = ['low', 'medium', 'high', 'urgent'];

const STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

const STATUS_VARIANT: Record<TicketStatus, 'brand' | 'info' | 'success' | 'subtle'> = {
  open: 'brand',
  in_progress: 'info',
  resolved: 'success',
  closed: 'info',
};

const PRIORITY_LABEL: Record<TicketPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

const PRIORITY_VARIANT: Record<TicketPriority, 'subtle' | 'info' | 'warning' | 'danger'> = {
  low: 'subtle',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
};

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function shortId(id?: string | null): string {
  if (!id) return '—';
  return id.slice(0, 8);
}

/* Enriched ticket row: API embeds `customer`; types.ts may not declare it. */
type TicketRow = Ticket & { customer?: Customer | null };

/* ------------------------------------------------------------------ */
/* KTS Master Control — dense ticket triage dashboard                 */
/* Queue table + detail modal (not crammed inline).                   */
/* ------------------------------------------------------------------ */

export function KTSMasterControlPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterStatus, setFilterStatus] = useState<TicketStatus | ''>('');
  const [filterPriority, setFilterPriority] = useState<TicketPriority | ''>('');
  const [filterCustomer, setFilterCustomer] = useState<string>('');
  const [filterSearch, setFilterSearch] = useState('');

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<TicketRow | null>(null);
  const [comments, setComments] = useState<TicketComment[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit mode (title / description / assigned)
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAssigned, setEditAssigned] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPriority, setNewPriority] = useState<TicketPriority>('medium');
  const [newInternal, setNewInternal] = useState(false);

  /* ----------------------------- load ----------------------------- */

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [custRes, ticketRes] = await Promise.all([listCustomers(), listTickets()]);
      setCustomers(Array.isArray(custRes) ? custRes : []);
      setTickets(Array.isArray(ticketRes) ? ticketRes : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  /* ------------------------ customer resolution ------------------- */

  const customerById = useMemo(() => {
    const map = new Map<string, Customer>();
    customers.forEach((c) => map.set(c.id, c));
    return map;
  }, [customers]);

  const resolveCustomer = useCallback(
    (t: TicketRow): Customer | null => {
      if (t.customer) return t.customer;
      const cid = (t as unknown as { customer_id?: string | null }).customer_id;
      if (cid && customerById.has(cid)) return customerById.get(cid)!;
      return null;
    },
    [customerById],
  );

  /* --------------------------- filter ----------------------------- */

  const filtered = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filterStatus && t.status !== filterStatus) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterCustomer === '__unassigned__') {
        const cid = (t as unknown as { customer_id?: string | null }).customer_id;
        if (cid) return false;
      } else if (filterCustomer) {
        const cust = resolveCustomer(t);
        if (!cust || cust.id !== filterCustomer) return false;
      }
      if (q) {
        const cust = resolveCustomer(t);
        const hay = `${t.title} ${t.description} ${cust?.name ?? ''} ${cust?.email ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, filterStatus, filterPriority, filterCustomer, filterSearch, resolveCustomer]);

  const statusCounts = useMemo(() => {
    const counts: Record<TicketStatus, number> = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
    tickets.forEach((t) => { counts[t.status] = (counts[t.status] ?? 0) + 1; });
    return counts;
  }, [tickets]);

  /* --------------------------- detail ----------------------------- */

  const openDetail = useCallback(async (t: TicketRow) => {
    setSelected(t);
    setDetailOpen(true);
    setEditing(false);
    setCommentBody('');
    setComments([]);
    try {
      const full = await getTicket(t.id);
      if (full) {
        setSelected(full as TicketRow);
        setComments(Array.isArray(full.comments) ? full.comments : []);
      }
    } catch {
      // keep row-level data if detail fetch fails
    }
  }, []);

  const closeDetail = useCallback(() => {
    setDetailOpen(false);
    setSelected(null);
    setEditing(false);
  }, []);

  const patchSelected = useCallback(
    async (updates: UpdateTicketRequest) => {
      if (!selected) return;
      try {
        const updated = await updateTicket(selected.id, updates);
        const merged = { ...selected, ...updated } as TicketRow;
        setSelected(merged);
        setTickets((prev) => prev.map((t) => (t.id === selected.id ? merged : t)));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update ticket');
      }
    },
    [selected],
  );

  const beginEdit = useCallback(() => {
    if (!selected) return;
    setEditTitle(selected.title);
    setEditDescription(selected.description ?? '');
    setEditAssigned(selected.assigned_to ?? '');
    setEditing(true);
  }, [selected]);

  const saveEdit = useCallback(async () => {
    if (!selected) return;
    setSavingEdit(true);
    try {
      const payload: UpdateTicketRequest = {
        title: editTitle.trim(),
        description: editDescription.trim(),
        assigned_to: editAssigned.trim() || undefined,
      };
      const updated = await updateTicket(selected.id, payload);
      const merged = { ...selected, ...updated } as TicketRow;
      setSelected(merged);
      setTickets((prev) => prev.map((t) => (t.id === selected.id ? merged : t)));
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save ticket');
    } finally {
      setSavingEdit(false);
    }
  }, [selected, editTitle, editDescription, editAssigned]);

  const confirmDelete = useCallback(async () => {
    if (!selected) return;
    // Gate (change-guard #2): confirm with the exact title + id.
    const ok = window.confirm(
      `Delete this ticket permanently?\n\n"${selected.title}"\nID: ${selected.id}\n\nThis cannot be undone.`,
    );
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteTicket(selected.id);
      setTickets((prev) => prev.filter((t) => t.id !== selected.id));
      closeDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete ticket');
    } finally {
      setDeleting(false);
    }
  }, [selected, closeDetail]);

  const addComment = useCallback(async () => {
    if (!selected || !commentBody.trim()) return;
    setCommenting(true);
    try {
      const payload: CreateCommentRequest = { author: 'agent@kts.local', body: commentBody.trim() };
      const created = await createComment(selected.id, payload);
      setComments((prev) => [...prev, created]);
      setCommentBody('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add comment');
    } finally {
      setCommenting(false);
    }
  }, [selected, commentBody]);

  /* --------------------------- create ----------------------------- */

  const submitCreate = useCallback(async () => {
    if (!newTitle.trim()) return;
    if (!newInternal && !newCustomerId) {
      setError('Select a customer, or mark the ticket Internal.');
      return;
    }
    setCreating(true);
    try {
      const payload: CreateTicketRequest = {
        title: newTitle.trim(),
        description: newDescription.trim(),
        priority: newPriority,
        ...(newInternal ? { internal: true } : { customer_id: newCustomerId }),
      };
      const created = await createTicket(payload);
      setTickets((prev) => [created as TicketRow, ...prev]);
      setCreateOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewPriority('medium');
      setNewCustomerId('');
      setNewInternal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ticket');
    } finally {
      setCreating(false);
    }
  }, [newCustomerId, newTitle, newDescription, newPriority, newInternal]);

  /* --------------------------- columns ---------------------------- */

  const columns: Column<TicketRow>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'ID',
        width: '104px',
        cell: (row) => (
          <span className="font-[var(--kts-font-mono)] text-[var(--kts-text-secondary)]" title={row.id}>
            {shortId(row.id)}
          </span>
        ),
      },
      {
        key: 'customer',
        header: 'Customer',
        width: '170px',
        cell: (row) => {
          const cust = resolveCustomer(row);
          return cust ? (
            <span className="text-[var(--kts-text-primary)]">{cust.name}</span>
          ) : (
            <span className="text-[var(--kts-text-secondary)] italic">Unassigned</span>
          );
        },
      },
      {
        key: 'title',
        header: 'Title',
        minWidth: '240px',
        cell: (row) => (
          <span className="text-[var(--kts-text-primary)] font-medium" title={row.title}>
            {row.title}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        width: '130px',
        cell: (row) => (
          <Badge variant={STATUS_VARIANT[row.status]} size="sm" className="whitespace-nowrap">
            {STATUS_LABEL[row.status]}
          </Badge>
        ),
      },
      {
        key: 'priority',
        header: 'Priority',
        width: '110px',
        cell: (row) => (
          <Badge variant={PRIORITY_VARIANT[row.priority]} size="sm" className="whitespace-nowrap">
            {PRIORITY_LABEL[row.priority]}
          </Badge>
        ),
      },
      {
        key: 'assigned_to',
        header: 'Assigned',
        width: '120px',
        cell: (row) =>
          row.assigned_to ? (
            <span className="font-[var(--kts-font-mono)] text-[var(--kts-text-secondary)]" title={row.assigned_to}>
              {shortId(row.assigned_to)}
            </span>
          ) : (
            <span className="text-[var(--kts-text-secondary)] italic">Unassigned</span>
          ),
      },
      {
        key: 'updated_at',
        header: 'Updated',
        width: '130px',
        cell: (row) => (
          <span className="text-[var(--kts-text-secondary)] font-[var(--kts-font-mono)] whitespace-nowrap">
            {fmtDate(row.updated_at)}
          </span>
        ),
      },
    ],
    [resolveCustomer],
  );

  const selectedCustomer = selected ? resolveCustomer(selected) : null;

  /* ----------------------------- render --------------------------- */

  return (
    <div className="flex flex-col gap-5 p-6 h-full overflow-hidden" data-testid="kts-master-control">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1
            className="font-[var(--kts-font-heading)] font-bold text-[var(--kts-text-primary)]"
            style={{ fontSize: 'var(--kts-font-size-3xl)' }}
          >
            Ticket Queue
          </h1>
          <p className="text-[var(--kts-text-secondary)] mt-1" style={{ fontSize: 'var(--kts-font-size-sm)' }}>
            {tickets.length} ticket{tickets.length === 1 ? '' : 's'}
            {' · '}
            {statusCounts.open} open · {statusCounts.in_progress} in progress · {statusCounts.resolved} resolved
          </p>
        </div>
        <div className="flex items-center gap-2 flex-nowrap">
          <Button variant="ghost" size="sm" onClick={loadAll} className="whitespace-nowrap">
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)} className="whitespace-nowrap">
            + New Ticket
          </Button>
        </div>
      </div>

      {error && (
        <Card variant="red" className="p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[var(--kts-text-primary)]" style={{ fontSize: 'var(--kts-font-size-sm)' }}>
              ⚠ {error}
            </span>
            <Button variant="ghost" size="xs" onClick={() => setError(null)}>Dismiss</Button>
          </div>
        </Card>
      )}

      {/* Toolbar — filters, each its own control, no wrap */}
      <Card padded={false} className="px-4 py-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Label htmlFor="f-status" className="whitespace-nowrap">Status</Label>
            <select
              id="f-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.currentTarget.value as TicketStatus | '')}
              className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-2 py-1 text-[var(--kts-text-primary)] whitespace-nowrap"
              style={{ fontSize: 'var(--kts-font-size-sm)' }}
            >
              <option value="">All</option>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="f-priority" className="whitespace-nowrap">Priority</Label>
            <select
              id="f-priority"
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.currentTarget.value as TicketPriority | '')}
              className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-2 py-1 text-[var(--kts-text-primary)] whitespace-nowrap"
              style={{ fontSize: 'var(--kts-font-size-sm)' }}
            >
              <option value="">All</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="f-customer" className="whitespace-nowrap">Customer</Label>
            <select
              id="f-customer"
              value={filterCustomer}
              onChange={(e) => setFilterCustomer(e.currentTarget.value)}
              className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-2 py-1 text-[var(--kts-text-primary)] whitespace-nowrap"
              style={{ fontSize: 'var(--kts-font-size-sm)', minWidth: '150px' }}
            >
              <option value="">All</option>
              <option value="__unassigned__">Unassigned</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[180px]">
            <Input
              placeholder="Search tickets…"
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.currentTarget.value)}
              size="sm"
            />
          </div>
        </div>
      </Card>

      {/* Queue table */}
      <Card padded={false} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--kts-border-default)] flex items-center justify-between">
          <span className="kicker text-[var(--kts-brand-primary)]" style={{ fontSize: 'var(--kts-font-size-xs)' }}>
            {filtered.length} shown
          </span>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          <Table
            columns={columns}
            data={filtered}
            keyAccessor={(row) => row.id}
            onRowClick={openDetail}
            loading={loading}
            emptyMessage="No tickets match the current filters."
            striped
            hoverable
          />
        </div>
      </Card>

      {/* ------------------------- Detail modal --------------------- */}
      <Modal
        isOpen={detailOpen}
        onClose={closeDetail}
        size="xl"
        title={selected ? selected.title : 'Ticket'}
        description={selected ? `${shortId(selected.id)} · created ${fmtDateTime(selected.created_at)}` : undefined}
        footer={
          <div className="flex items-center justify-between gap-3 w-full">
            <div className="flex gap-2">
              {!editing ? (
                <Button variant="outline" size="sm" onClick={beginEdit} className="whitespace-nowrap">Edit</Button>
              ) : (
                <>
                  <Button variant="primary" size="sm" onClick={saveEdit} loading={savingEdit} className="whitespace-nowrap">Save</Button>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(false)} className="whitespace-nowrap">Cancel</Button>
                </>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="danger" size="sm" onClick={confirmDelete} loading={deleting} className="whitespace-nowrap">
                Delete
              </Button>
              <Button variant="ghost" size="sm" onClick={closeDetail} className="whitespace-nowrap">Close</Button>
            </div>
          </div>
        }
      >
        {selected && (
          <div className="flex flex-col gap-5">
            {/* Status / priority / assigned row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1">
                <Label>Status</Label>
                <select
                  value={selected.status}
                  onChange={(e) => patchSelected({ status: e.currentTarget.value as TicketStatus })}
                  className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-3 py-2 text-[var(--kts-text-primary)]"
                  style={{ fontSize: 'var(--kts-font-size-sm)' }}
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <Label>Priority</Label>
                <select
                  value={selected.priority}
                  onChange={(e) => patchSelected({ priority: e.currentTarget.value as TicketPriority })}
                  className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-3 py-2 text-[var(--kts-text-primary)]"
                  style={{ fontSize: 'var(--kts-font-size-sm)' }}
                >
                  {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <Label>Assigned agent</Label>
                {editing ? (
                  <Input value={editAssigned} onChange={(e) => setEditAssigned(e.currentTarget.value)} size="sm" placeholder="agent UUID (optional)" />
                ) : (
                  <div
                    className="px-3 py-2 rounded-[var(--kts-radius-base)] bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] font-[var(--kts-font-mono)] text-[var(--kts-text-secondary)]"
                    style={{ fontSize: 'var(--kts-font-size-sm)' }}
                  >
                    {selected.assigned_to ? shortId(selected.assigned_to) : 'Unassigned'}
                  </div>
                )}
              </div>
            </div>

            {/* Customer contact block */}
            <div className="rounded-[var(--kts-radius-base)] bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] p-4">
              <div className="kicker text-[var(--kts-brand-primary)] mb-2" style={{ fontSize: 'var(--kts-font-size-xs)' }}>Customer</div>
              {selectedCustomer ? (
                <div className="flex flex-col gap-1">
                  <span className="text-[var(--kts-text-primary)] font-semibold">{selectedCustomer.name}</span>
                  <span className="text-[var(--kts-text-secondary)]" style={{ fontSize: 'var(--kts-font-size-sm)' }}>{selectedCustomer.email}</span>
                  {selectedCustomer.phone && (
                    <span className="text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]" style={{ fontSize: 'var(--kts-font-size-xs)' }}>{selectedCustomer.phone}</span>
                  )}
                </div>
              ) : (
                <span className="text-[var(--kts-text-secondary)] italic">
                  {selected.internal ? 'Internal ticket — no customer by design' : 'Unassigned — no customer linked'}
                </span>
              )}
            </div>

            {/* Title (edit) + description */}
            <div className="flex flex-col gap-1">
              {editing && (
                <div className="flex flex-col gap-1 mb-2">
                  <Label>Title</Label>
                  <Input value={editTitle} onChange={(e) => setEditTitle(e.currentTarget.value)} size="sm" />
                </div>
              )}
              <Label>Description</Label>
              {editing ? (
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.currentTarget.value)}
                  rows={5}
                  className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-3 py-2 text-[var(--kts-text-primary)]"
                  style={{ fontSize: 'var(--kts-font-size-sm)' }}
                />
              ) : (
                <p className="text-[var(--kts-text-secondary)] whitespace-pre-wrap" style={{ fontSize: 'var(--kts-font-size-sm)', lineHeight: 1.6 }}>
                  {selected.description || '—'}
                </p>
              )}
            </div>

            {/* Timestamps */}
            <div className="grid grid-cols-2 gap-4 text-[var(--kts-text-tertiary)]" style={{ fontSize: 'var(--kts-font-size-xs)' }}>
              <div><span className="font-[var(--kts-font-mono)]">Created: </span>{fmtDateTime(selected.created_at)}</div>
              <div><span className="font-[var(--kts-font-mono)]">Resolved: </span>{selected.resolved_at ? fmtDateTime(selected.resolved_at) : '—'}</div>
            </div>

            {/* Comments */}
            <div className="flex flex-col gap-3 border-t border-[var(--kts-border-default)] pt-4">
              <div className="kicker text-[var(--kts-brand-primary)]" style={{ fontSize: 'var(--kts-font-size-xs)' }}>
                Comments · {comments.length}
              </div>
              <div className="flex flex-col gap-3 max-h-[240px] overflow-y-auto">
                {comments.length === 0 ? (
                  <span className="text-[var(--kts-text-tertiary)] italic" style={{ fontSize: 'var(--kts-font-size-sm)' }}>No comments yet.</span>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="rounded-[var(--kts-radius-base)] bg-[var(--kts-bg-tertiary)] p-3">
                      <div className="flex items-baseline justify-between gap-2 mb-1">
                        <span className="text-[var(--kts-text-primary)] font-semibold" style={{ fontSize: 'var(--kts-font-size-xs)' }}>{c.author}</span>
                        <span className="text-[var(--kts-text-tertiary)] font-[var(--kts-font-mono)]" style={{ fontSize: 'var(--kts-font-size-xs)' }}>{fmtDateTime(c.created_at)}</span>
                      </div>
                      <p className="text-[var(--kts-text-secondary)] whitespace-pre-wrap" style={{ fontSize: 'var(--kts-font-size-sm)' }}>{c.body}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="flex flex-col gap-2">
                <textarea
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.currentTarget.value)}
                  rows={3}
                  placeholder="Write a comment…"
                  className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-3 py-2 text-[var(--kts-text-primary)]"
                  style={{ fontSize: 'var(--kts-font-size-sm)' }}
                />
                <div>
                  <Button variant="primary" size="sm" onClick={addComment} loading={commenting} disabled={!commentBody.trim()} className="whitespace-nowrap">
                    Post comment
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ------------------------- Create modal --------------------- */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        size="lg"
        title="New Ticket"
        description="Agent-created — customer does not self-submit."
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)} className="whitespace-nowrap">Cancel</Button>
            <Button variant="primary" size="sm" onClick={submitCreate} loading={creating} disabled={!newTitle.trim() || (!newInternal && !newCustomerId)} className="whitespace-nowrap">
              Create ticket
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <Label>Customer</Label>
              <select
                value={newCustomerId}
                disabled={newInternal}
                onChange={(e) => setNewCustomerId(e.currentTarget.value)}
                className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-3 py-2 text-[var(--kts-text-primary)] disabled:opacity-50"
                style={{ fontSize: 'var(--kts-font-size-sm)' }}
              >
                <option value="">{newInternal ? 'Internal — no customer' : 'Select customer…'}</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <label className="flex items-center gap-2 mt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newInternal}
                  onChange={(e) => { setNewInternal(e.currentTarget.checked); if (e.currentTarget.checked) setNewCustomerId(''); }}
                  style={{ accentColor: 'var(--kts-brand-primary)' }}
                />
                <span className="text-[var(--kts-text-secondary)]" style={{ fontSize: 'var(--kts-font-size-xs)' }}>
                  Internal ticket (no customer)
                </span>
              </label>
            </div>
            <div className="flex flex-col gap-1">
              <Label>Priority</Label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.currentTarget.value as TicketPriority)}
                className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-3 py-2 text-[var(--kts-text-primary)]"
                style={{ fontSize: 'var(--kts-font-size-sm)' }}
              >
                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label>Title</Label>
            <Input value={newTitle} onChange={(e) => setNewTitle(e.currentTarget.value)} size="sm" placeholder="Short summary" />
          </div>
          <div className="flex flex-col gap-1">
            <Label>Description</Label>
            <textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.currentTarget.value)}
              rows={4}
              placeholder="Describe the issue…"
              className="bg-[var(--kts-bg-tertiary)] border border-[var(--kts-border-default)] rounded-[var(--kts-radius-base)] px-3 py-2 text-[var(--kts-text-primary)]"
              style={{ fontSize: 'var(--kts-font-size-sm)' }}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default KTSMasterControlPage;
