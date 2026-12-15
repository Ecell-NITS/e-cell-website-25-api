# A-07 — Unread query count route

Task A-07 from `TASKS.md` (backend part). Est part of 0.5 day. Depends on A-03.

## What changed

Added one small route for the unread Messages badge in the admin menu.

`GET /api/query/unread-count`

- Access: ADMIN and SUPERADMIN only (`verifyToken` + `requireRole`).
- Response: `{ "count": <number> }`.
- Wrong role: 403. Database error: 500 `{ "error": "Failed to count unread queries" }`.
- The route is placed before `GET /api/query/:id`, so Express does not treat
  `unread-count` as an id.

## Code changes

| `src/controllers/queryController.ts` | Added `getUnreadCount`: `prisma.query.count({ where: { read: false } })` |
| `src/routes/queryRoutes.ts` | Imported `getUnreadCount`, added `GET /unread-count` with OpenAPI note |

## How the frontend uses it

The admin menu (`AdminNavigation.tsx`) calls this route with `adminApi` only
when the user is ADMIN or SUPERADMIN. It calls again on page change, every
60 s, and when the Messages page sends the `queries:updated` event.
