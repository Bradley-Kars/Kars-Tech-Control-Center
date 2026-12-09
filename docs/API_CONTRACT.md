# KTS Master Control — API Contract (locked 2026-11-15)

Transport: HTTP bridge at `127.0.0.1:8799`, client layer `src/lib/bridge.ts`,
re-exported via `src/lib/tauri-commands.ts`. Auth: `X-API-Token` header +
session cookie for MVP. Ticket creation is agent-only (customers do not
self-submit in MVP). No SLA/response-time tracking in initial contract.

## Domain

- **Customer** 1:N **Ticket**. Ticket N:1 **TicketComment**.
- IDs: UUID. Timestamps: ISO8601. `resolved_at` nullable.
- Ticket `status`: `open` | `in_progress` | `resolved` | `closed`
- Ticket `priority`: `low` | `medium` | `high` | `urgent`

## Types (src/lib/types.ts)

`Customer`, `Ticket`, `TicketComment`, `TicketStatus`, `TicketPriority`,
plus `ListCustomersQuery`, `CreateCustomerRequest`, `UpdateCustomerRequest`,
`ListTicketsQuery`, `CreateTicketRequest`, `UpdateTicketRequest`,
`CreateCommentRequest`, `LoginRequest`, `LoginResponse`, `AuthUser`.

## Endpoints

### Customers

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/customers` | — | `Customer[]` (query: `search`, `status`) |
| POST | `/customers` | `CreateCustomerRequest` | `Customer` |
| GET | `/customers/:id` | — | `Customer` |
| PATCH | `/customers/:id` | `UpdateCustomerRequest` | `Customer` |

### Tickets

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/tickets` | — | `Ticket[]` (query: `customer_id`, `status`, `priority`, `assigned_to`, `search`) |
| POST | `/tickets` | `CreateTicketRequest` | `Ticket` (agent-only) |
| GET | `/tickets/:id` | — | `Ticket` (customer + comments embedded) |
| PATCH | `/tickets/:id` | `UpdateTicketRequest` | `Ticket` |

### Comments

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/tickets/:id/comments` | — | `TicketComment[]` |
| POST | `/tickets/:id/comments` | `CreateCommentRequest` | `TicketComment` |

### Auth

| Method | Path | Body | Response |
|--------|------|------|----------|
| POST | `/auth/login` | `LoginRequest` | `LoginResponse` |
| POST | `/auth/logout` | — | `204` |
| GET | `/auth/me` | — | `AuthUser` |

## Bridge functions (src/lib/bridge.ts)

`listCustomers`, `getCustomer`, `createCustomer`, `updateCustomer`,
`listTickets`, `getTicket`, `createTicket`, `updateTicket`,
`listComments`, `createComment`, `authLogin`, `authLogout`, `authMe`.

## Notes for @web-dev

Single dense dashboard: ticket queue left, customer card right. Query params
`customer_id`/`status`/`priority`/`assigned_to`/`search` drive the queue
filters; `GET /tickets/:id` returns the ticket with its customer and comments
for the right-hand card.

## Open (not in MVP)

- Customer `status` enum (active/inactive TBD)
- Customer self-submission / portal
- SLA / response-time tracking