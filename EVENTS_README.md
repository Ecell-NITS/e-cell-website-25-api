# Events System Documentation (`e-cell-website-25-api`)

Complete end-to-end architectural and file-by-file reference for all **5 event registration flows** in `e-cell-website-25-api`.

> **Supported Events:**
> 1. **Adovation** (`/api/events/adovation`)
> 2. **BID-WISE** (`/api/events/bidwise`)
> 3. **Startup Expo** (`/api/events/startupexpo`)
> 4. **Business Hackathon** (`/api/events/businesshackathon`)
> 5. **Treasure Hunt** (`/api/events/treasurehunt`)

---

## 1. End-to-End Request Lifecycle

Every event request travels through the following pipeline from HTTP ingress to MongoDB persistence and Brevo email dispatch:

```mermaid
flowchart TD
    A["Client HTTP Request"] --> B["src/server.ts\nListens on env.PORT (default 4000)"]
    B --> C["src/app.ts\n1. helmet()\n2. cors(localhost:3000, env.CLIENT_URL, credentials: true)\n3. express.json({ limit: '10kb' })\n4. cookieParser()"]
    C --> D{"Route Mount\n/api/events/*"}

    D -->|/api/events/adovation| R1["src/routes/events/adovation.routes.ts"]
    D -->|/api/events/bidwise| R2["src/routes/events/bidwise.routes.ts"]
    D -->|/api/events/startupexpo| R3["src/routes/events/startupExpo.routes.ts"]
    D -->|/api/events/businesshackathon| R4["src/routes/events/businessHackathon.routes.ts"]
    D -->|/api/events/treasurehunt| R5["src/routes/events/treasureApply.routes.ts"]

    R1 & R2 & R3 & R4 & R5 --> E{"Endpoint Type"}

    E -->|"POST /register"| V["src/middlewares/events/validate.ts\nschema.parse(req.body)\n400 on ZodError"]
    E -->|"GET /all\nPOST /check\nPOST /single"| CTRL["Event Controller\nsrc/controllers/events/*.ts"]
    V -->|Valid| CTRL

    CTRL -->|"Prisma Client\nsrc/utils/prisma.ts"| DB[("MongoDB Atlas\nvia prisma/schema.prisma")]
    CTRL -->|"POST /register only\nsrc/utils/email.ts"| MAIL["Brevo Transactional Email\n(non-blocking try/catch)"]
    CTRL -->|Unhandled error / next(err)| ERR["src/middlewares/errorHandler.ts"]
    CTRL -->|Success| RES["HTTP 200 JSON Response"]
```

### Step-by-Step Registration Flow (`POST /api/events/<event>/register`)
1. **Server & Global Middlewares (`src/server.ts` -> `src/app.ts`)**:
   - `helmet()` attaches security headers.
   - `cors()` allows requests with no `Origin`, `http://localhost:3000`, or `env.CLIENT_URL` with `credentials: true`.
   - `express.json({ limit: '10kb' })` parses the JSON payload (rejects bodies > 10 KB).
   - `cookieParser()` parses cookies.
   - Note: **No authentication middleware (`verifyToken`) or rate limiter (`rateLimiter`)** is mounted on any `/api/events/*` route.
2. **Router Dispatch (`src/routes/events/*.routes.ts`)**:
   - Matches `POST /register` and executes `validate(<eventSchema>)` before the controller.
3. **Request Body Validation (`src/middlewares/events/validate.ts` + `src/validators/events/*.validator.ts`)**:
   - Runs `schema.parse(req.body)`.
   - If validation fails (`ZodError`), immediately responds with HTTP `400`:
     ```json
     {
       "message": "Validation failed",
       "errors": [ /* ZodIssue[] */ ]
     }
     ```
   - Note: `validate` does not overwrite `req.body` with the parsed value; controllers read raw `req.body`.
4. **Duplicate & Conflict Checks (`src/controllers/events/*.ts`)**:
   - Every event checks whether `teamLeaderEmail` already exists in its primary collection (`prisma.<event>.findFirst({ where: { teamLeaderEmail } })`) and returns `400` if found.
   - **Adovation**, **BID-WISE**, and **Business Hackathon** also collect leader + all team members' phone numbers and check the corresponding `*Members` collection (`adovationMembers`, `bidWiseMembers`, `businessHackathonMembers`) for phone conflicts, returning `400` if any phone is already registered.
   - **Treasure Hunt** additionally checks `teamViceCaptainPhone` uniqueness on `prisma.treasureHunt`.
   - **Startup Expo** only checks `teamLeaderEmail` (no member-table check).
5. **Atomic Database Write (`prisma.$transaction` via `src/utils/prisma.ts`)**:
   - Creates the main team registration document in MongoDB (with `teamMembers` embedded as a composite `type[]` array).
   - For all events except **Startup Expo**, also inserts all team participants into the secondary `*Members` collection inside the same `$transaction` using `createMany`.
   - Sets `teamLeaderScholarId` / member `scholarId` to `null` when `collegeType !== 'nit_silchar'`, and `collegeName` to `null` when `collegeType !== 'other'` (except Adovation's `teamMembers`, which passes `req.body.teamMembers` directly).
6. **Confirmation Email (`src/utils/email.ts`)**:
   - After the DB transaction succeeds, calls `sendEmail({ email: teamLeaderEmail, subject, message, html })` using `@getbrevo/brevo` (`env.BREVO_API_KEY`, `env.BREVO_EMAIL`).
   - Wrapped in its own `try/catch`: an email failure is logged with `console.error(...)` and **does not** fail the HTTP registration response.
   - Each email includes an event-specific HTML template and WhatsApp group invite link.
7. **HTTP Response**:
   - Returns HTTP `200` with:
     ```json
     {
       "message": "Registration submitted successfully!",
       "registration": { /* created Prisma document */ }
     }
     ```

---

## 2. Complete Inventory of Event-Related Files

| Layer | File Path | Purpose |
|---|---|---|
| **Entry Point** | [src/server.ts](file:///d:/e%20cell/e-cell-website-25-api/src/server.ts) | Starts Express server on `env.PORT`; runs 10-min `/health` keep-alive in production. |
| **App Setup** | [src/app.ts](file:///d:/e%20cell/e-cell-website-25-api/src/app.ts) | Configures Helmet, CORS, JSON body limit (`10kb`), mounts all 5 event routers, attaches `errorHandler`. |
| **Config** | [src/config/env.ts](file:///d:/e%20cell/e-cell-website-25-api/src/config/env.ts) | Loads `.env` (`PORT`, `CLIENT_URL`, `BACKEND_URL`, `DATABASE_URL`, `BREVO_API_KEY`, `BREVO_EMAIL`, `JWT_SECRET`). |
| **DB Client** | [src/utils/prisma.ts](file:///d:/e%20cell/e-cell-website-25-api/src/utils/prisma.ts) | Exports default `PrismaClient` singleton used by all 5 event controllers. |
| **DB Schema** | [prisma/schema.prisma](file:///d:/e%20cell/e-cell-website-25-api/prisma/schema.prisma) | MongoDB models (`Adovation`, `BidWise`, `BusinessHackathon`, `StartupExpo`, `TreasureHunt` + 4 `*Members` collections + embedded `type`s). |
| **Email Utility** | [src/utils/email.ts](file:///d:/e%20cell/e-cell-website-25-api/src/utils/email.ts) | `sendEmail` helper backed by `@getbrevo/brevo` transactional emails API. |
| **Validation Middleware** | [src/middlewares/events/validate.ts](file:///d:/e%20cell/e-cell-website-25-api/src/middlewares/events/validate.ts) | Generic Zod middleware `validate(schema)` returning `400` on `ZodError`. |
| **Error Middleware** | [src/middlewares/errorHandler.ts](file:///d:/e%20cell/e-cell-website-25-api/src/middlewares/errorHandler.ts) | Global Express error handler (`AppError`, `ZodError`, Prisma `P2002`/`P2025`, fallback `500`). |
| **Route: Adovation** | [src/routes/events/adovation.routes.ts](file:///d:/e%20cell/e-cell-website-25-api/src/routes/events/adovation.routes.ts) | Mounts `/register`, `/all`, `/check`, `/single` for Adovation. |
| **Route: BID-WISE** | [src/routes/events/bidwise.routes.ts](file:///d:/e%20cell/e-cell-website-25-api/src/routes/events/bidwise.routes.ts) | Mounts `/register`, `/all`, `/check`, `/single` for BID-WISE. |
| **Route: Business Hackathon** | [src/routes/events/businessHackathon.routes.ts](file:///d:/e%20cell/e-cell-website-25-api/src/routes/events/businessHackathon.routes.ts) | Mounts `/register`, `/all`, `/check`, `/single` for Business Hackathon. |
| **Route: Startup Expo** | [src/routes/events/startupExpo.routes.ts](file:///d:/e%20cell/e-cell-website-25-api/src/routes/events/startupExpo.routes.ts) | Mounts `/register`, `/all`, `/check`, `/single` for Startup Expo. |
| **Route: Treasure Hunt** | [src/routes/events/treasureApply.routes.ts](file:///d:/e%20cell/e-cell-website-25-api/src/routes/events/treasureApply.routes.ts) | Mounts `/register`, `/all`, `/check`, `/single` for Treasure Hunt. |
| **Validator: Adovation** | [src/validators/events/advocation.validator.ts](file:///d:/e%20cell/e-cell-website-25-api/src/validators/events/advocation.validator.ts) | Exports `adovationSchema` *(note filename spelling: `advocation.validator.ts`)*. |
| **Validator: BID-WISE** | [src/validators/events/bidwise.validator.ts](file:///d:/e%20cell/e-cell-website-25-api/src/validators/events/bidwise.validator.ts) | Exports `bidWiseSchema`. |
| **Validator: Business Hackathon** | [src/validators/events/businessHackathon.validator.ts](file:///d:/e%20cell/e-cell-website-25-api/src/validators/events/businessHackathon.validator.ts) | Exports `businessHackathonSchema`. |
| **Validator: Startup Expo** | [src/validators/events/startupExpo.validator.ts](file:///d:/e%20cell/e-cell-website-25-api/src/validators/events/startupExpo.validator.ts) | Exports `startupExpoSchema`. |
| **Validator: Treasure Hunt** | [src/validators/events/treasureApply.validator.ts](file:///d:/e%20cell/e-cell-website-25-api/src/validators/events/treasureApply.validator.ts) | Exports `treasureHuntSchema`. |
| **Controller: Adovation** | [src/controllers/events/Adovation.ts](file:///d:/e%20cell/e-cell-website-25-api/src/controllers/events/Adovation.ts) | CRUD/check handlers & Brevo confirmation email for Adovation. |
| **Controller: BID-WISE** | [src/controllers/events/Bid-wise.ts](file:///d:/e%20cell/e-cell-website-25-api/src/controllers/events/Bid-wise.ts) | CRUD/check handlers & Brevo confirmation email for BID-WISE. |
| **Controller: Business Hackathon** | [src/controllers/events/BusinessApply.ts](file:///d:/e%20cell/e-cell-website-25-api/src/controllers/events/BusinessApply.ts) | CRUD/check handlers & Brevo confirmation email for Business Hackathon. |
| **Controller: Startup Expo** | [src/controllers/events/StartupExpo.ts](file:///d:/e%20cell/e-cell-website-25-api/src/controllers/events/StartupExpo.ts) | CRUD/check handlers & Brevo confirmation email for Startup Expo. |
| **Controller: Treasure Hunt** | [src/controllers/events/treasureApply.ts](file:///d:/e%20cell/e-cell-website-25-api/src/controllers/events/treasureApply.ts) | CRUD/check handlers & Brevo confirmation email for Treasure Hunt. |

---

## 3. Shared Infrastructure Details

### `src/app.ts`
- **Security & Parsing**: `helmet()`, `cors(...)`, `express.json({ limit: '10kb' })`, `cookieParser()`.
- **Event Base Paths**:
  - `/api/events/adovation` -> `adovationRoutes`
  - `/api/events/bidwise` -> `bidwiseRoutes`
  - `/api/events/startupexpo` -> `startupExpoRoutes`
  - `/api/events/businesshackathon` -> `businessHackathonRoutes`
  - `/api/events/treasurehunt` -> `treasureApplyRoutes`
- **Error Handling**: `app.use(errorHandler)` registered last.

### `src/middlewares/events/validate.ts`
- Signature: `validate = (schema: z.ZodTypeAny) => (req, res, next) => ...`
- Calls `schema.parse(req.body)`.
- On `ZodError`: returns `res.status(400).json({ message: 'Validation failed', errors: err.issues })`.
- On any other error: forwards to `next(err)`.

### `src/utils/prisma.ts`
- Instantiates `new PrismaClient()` as default export.
- Note: The codebase also has `src/prisma/client.ts` (named export `prisma`, used by `adminController.ts`), whereas all event controllers use `src/utils/prisma.ts`.

### `src/utils/email.ts`
- Initializes `new BrevoClient({ apiKey: env.BREVO_API_KEY })`.
- `sendEmail({ email, subject, message, html })` sends via `brevo.transactionalEmails.sendTransacEmail(...)` with sender `{ name: 'ECELL NIT Silchar', email: env.BREVO_EMAIL }`.
- Logs `messageId` in `NODE_ENV === 'development'`.

---

## 4. API Endpoint Matrix (All 5 Events)

Every event router exposes the same 4 sub-routes under its mount path:

| Sub-Route | Method | Middleware | Controller Action | Request Input | Success Response | Error Responses |
|---|---|---|---|---|---|---|
| `/register` | `POST` | `validate(<schema>)` | `create*Application` | Event JSON body | `200`: `{ message: "Registration submitted successfully!", registration }` | `400` (Zod / duplicate leader / member conflict), `500` (DB/server error) |
| `/all` | `GET` | None | `get*Applications` | None | `200`: Array of all registration documents (`prisma.<model>.findMany()`) | `500`: `{ message: "Failed to fetch applications." }` |
| `/check` | `POST` | None | `check*Application` | `{ email: string }` | `200`: Matching registration object or `null` (`findFirst` by `teamLeaderEmail`) | `500`: `{ message: "Error checking application." }` |
| `/single` | `POST` | None | `getSingle*Application` | `{ email: string }` | `200`: Matching registration object or `null` (`findFirst` by `teamLeaderEmail`) | `500`: `{ message: "Error fetching application." }` (Adovation) or `"Error checking application."` (others, aliased to `check*Application`) |

---

## 5. Event-by-Event Deep Dive

### 5.1 Adovation
- **Mount Path**: `/api/events/adovation`
- **Files**:
  - Route: `src/routes/events/adovation.routes.ts`
  - Validator: `src/validators/events/advocation.validator.ts` (`adovationSchema`)
  - Controller: `src/controllers/events/Adovation.ts`
  - DB Models: `Adovation` (embedded `AdovationTeamMember[]`), `AdovationMembers` (`@@unique([memberPhone, memberName])`)
- **Validation Rules (`adovationSchema`)**:
  - `teamName`, `teamLeaderName`: `string().min(2)`
  - `teamLeaderEmail`: `string().email()`
  - `teamLeaderPhone`: `string().length(10)`
  - `teamLeaderScholarId`: `string().optional()`
  - `collegeType`: `'nit_silchar' | 'other'`
  - `collegeName`: `string().nullable().optional()` (required if `collegeType === 'other'`)
  - `department`, `year`: `string().optional()`
  - `teamMembers`: array (`min(2)`, `max(5)` -> **3 to 6 total** including leader) of `{ name: min(2), phone: length(10), scholarId?: string }`
  - If `collegeType === 'nit_silchar'`: `teamLeaderScholarId` and every `teamMembers[i].scholarId` are required.
- **Controller Flow (`createAdovationApplication`)**:
  1. Checks `prisma.adovation.findFirst({ where: { teamLeaderEmail } })` -> `400` if exists.
  2. Builds `allMembers` = `[leader, ...teamMembers]`, checks `prisma.adovationMembers.findMany({ where: { memberPhone: { in: phones } } })` -> `400` if any phone exists.
  3. Runs `prisma.$transaction`: creates `Adovation` doc + `adovationMembers.createMany(...)`.
  4. Sends Brevo email (`"Adovation Registration Successful"`, WhatsApp link `https://chat.whatsapp.com/Bu9slXJZwgUJxoorSpnv5v`).
  5. Responds `200` `{ message, registration }`.
- **Implementation Notes**:
  - `createAdovationApplication` has its outer `try/catch` commented out, so unexpected exceptions (e.g., `P2002`) pass to Express 5 -> global `errorHandler`.
  - `teamMembers` is saved directly from `req.body.teamMembers` without stripping extra fields or nulling `scholarId` for `'other'`.
  - `getSingleAdovationApplication` is implemented separately (same query as `checkAdovationApplication`).

---

### 5.2 BID-WISE
- **Mount Path**: `/api/events/bidwise`
- **Files**:
  - Route: `src/routes/events/bidwise.routes.ts`
  - Validator: `src/validators/events/bidwise.validator.ts` (`bidWiseSchema`)
  - Controller: `src/controllers/events/Bid-wise.ts`
  - DB Models: `BidWise` (embedded `BidWiseTeamMember[]`), `BidWiseMembers` (`@@unique([memberPhone, memberName])`)
- **Validation Rules (`bidWiseSchema`)**:
  - `teamName`, `teamLeaderName`: `string().min(2)`
  - `teamLeaderEmail`: `string().email()`
  - `teamLeaderPhone`: `string().length(10)`
  - `teamLeaderScholarId`: `string().optional()`
  - `collegeType`: `'nit_silchar' | 'other'`
  - `collegeName`: `string().nullable().optional()` (required if `collegeType === 'other'`)
  - `department`, `year`: `string().optional()`
  - `teamMembers`: array (`min(2)`, `max(4)` -> **3 to 5 total** including leader) of `{ name: min(2), phone: length(10), email?: email }`
  - If `collegeType === 'nit_silchar'`: only `teamLeaderScholarId` is required (member scholar IDs are not collected).
- **Controller Flow (`createBidWiseApplication`)**:
  1. Checks `prisma.bidWise.findFirst({ where: { teamLeaderEmail } })` -> `400` if exists.
  2. Checks `prisma.bidWiseMembers.findMany` by `memberPhone` across `[leader, ...teamMembers]` -> `400` on conflict.
  3. Runs `prisma.$transaction`: creates `BidWise` (mapping `teamMembers` to `{ name, phone }`) + `bidWiseMembers.createMany` (including `memberEmail: member.email || null`).
  4. Sends Brevo email (`"BID-WISE Registration Successful"`, WhatsApp link `https://chat.whatsapp.com/ErJ71BadeFP0jz8K16NoJ5`).
  5. Responds `200` `{ message, registration }`.
- **Implementation Notes**:
  - `getSingleBidWiseApplication` aliases `checkBidWiseApplication`.
  - Also exports legacy names: `getBidWiseTeams`, `createBidWise`, `checkBidWise`, `getSingleBidWise`.

---

### 5.3 Business Hackathon
- **Mount Path**: `/api/events/businesshackathon`
- **Files**:
  - Route: `src/routes/events/businessHackathon.routes.ts`
  - Validator: `src/validators/events/businessHackathon.validator.ts` (`businessHackathonSchema`)
  - Controller: `src/controllers/events/BusinessApply.ts`
  - DB Models: `BusinessHackathon` (embedded `BusinessTeamMember[]`), `BusinessHackathonMembers` (`@@unique([memberPhone, memberName])`)
- **Validation Rules (`businessHackathonSchema`)**:
  - `teamName`, `teamLeaderName`: `string().min(1)`
  - `teamLeaderEmail`: `string().email()`
  - `teamLeaderPhone`: `string().length(10)`
  - `teamLeaderScholarId`: `string().optional()`
  - `collegeType`: `'nit_silchar' | 'other'`
  - `collegeName`: `string().nullable().optional()` (required if `collegeType === 'other'`)
  - `department`, `year`: `string().optional()`
  - `teamMembers`: array (`min(2)`, `max(4)` -> **3 to 5 total** including leader) of `{ name: min(1), phone: length(10), scholarId?: string }`
  - If `collegeType === 'nit_silchar'`: `teamLeaderScholarId` and every `teamMembers[i].scholarId` are required.
- **Controller Flow (`createBusinessHackathonApplication`)**:
  1. Performs an extra manual check for `!teamName || !teamLeaderName || !teamLeaderEmail || !teamLeaderPhone`.
  2. Checks `prisma.businessHackathon.findFirst({ where: { teamLeaderEmail } })` -> `400` if exists.
  3. Checks `prisma.businessHackathonMembers.findMany` by `memberPhone` across `[leader, ...teamMembers]` -> `400` on conflict.
  4. Runs `prisma.$transaction`: creates `BusinessHackathon` + `businessHackathonMembers.createMany`.
  5. Sends Brevo email (`"Business Hackathon Registration Successful"`, WhatsApp link `https://chat.whatsapp.com/IWEUUgfo7vNA4HLjuJcvFk`).
  6. Responds `200` `{ message, registration }`.
- **Implementation Notes**:
  - On `500` error, returns `{ message: 'Something went wrong!', error: String(error) }`.
  - `getSingleBusinessHackathonApplication` aliases `checkBusinessHackathonApplication`.
  - Also exports legacy names: `getBusinessHackathonTeams`, `createBusinessHackathon`, `checkBusinessHackathon`, `getSingleBusinessHackathon`.

---

### 5.4 Startup Expo
- **Mount Path**: `/api/events/startupexpo`
- **Files**:
  - Route: `src/routes/events/startupExpo.routes.ts`
  - Validator: `src/validators/events/startupExpo.validator.ts` (`startupExpoSchema`)
  - Controller: `src/controllers/events/StartupExpo.ts`
  - DB Models: `StartupExpo` (embedded `StartupExpoTeamMember[]`) — **No `*Members` collection**
- **Validation Rules (`startupExpoSchema`)**:
  - `teamName`, `teamLeaderName`: `string().min(1)`
  - `teamLeaderEmail`: `string().min(1)` + regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`
  - `teamLeaderPhone`: `string().length(10)`
  - `teamLeaderScholarId`: `string().optional()`
  - `businessDescription`: `string().min(10)`
  - `driveLink`: `string().optional()` matching `/^https?:\/\/.+/` when provided
  - `collegeType`: `'nit_silchar' | 'other'`
  - `collegeName`: `string().nullable().optional()` (required if `collegeType === 'other'`)
  - `department`, `year`: `string().optional()`
  - `teamMembers`: **optional** array (no min/max) of `{ name: min(1), phone: length(10), scholarId?: string }`
  - If `collegeType === 'nit_silchar'`: `teamLeaderScholarId` required, and if `teamMembers` is provided, every `teamMembers[i].scholarId` is required.
- **Controller Flow (`createStartupExpoApplication`)**:
  1. Checks `prisma.startupExpo.findFirst({ where: { teamLeaderEmail } })` -> `400` if exists.
  2. Runs `prisma.$transaction` with a single `tx.startupExpo.create(...)` (defaults `teamMembers` to `[]`, `driveLink` to `null` if falsy).
  3. Sends Brevo email (`"Startup Expo Registration Successful"`, WhatsApp link `https://chat.whatsapp.com/BTwQrnsh0uWAYSYc6ooqm0`).
  4. Responds `200` `{ message, registration }`.
- **Implementation Notes**:
  - Only event without a separate `*Members` table or member-phone conflict check.
  - `getSingleStartupExpoApplication` aliases `checkStartupExpoApplication`.

---

### 5.5 Treasure Hunt
- **Mount Path**: `/api/events/treasurehunt`
- **Files**:
  - Route: `src/routes/events/treasureApply.routes.ts`
  - Validator: `src/validators/events/treasureApply.validator.ts` (`treasureHuntSchema`)
  - Controller: `src/controllers/events/treasureApply.ts`
  - DB Models: `TreasureHunt` (embedded `TreasureTeamMember[]`), `TreasureHuntMembers` (`@@unique([memberName, memberPhone])`)
- **Validation Rules (`treasureHuntSchema`)**:
  - `teamName`, `teamLeaderName`: `string().min(1)`
  - `teamLeaderEmail`: `string().min(1)` + regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`
  - `teamLeaderPhone`: `string().length(10)`
  - `teamLeaderScholarId`: `string().optional()`
  - `teamViceCaptainName`: `string().min(1)`
  - `teamViceCaptainPhone`: `string().length(10)`
  - `teamViceCaptainScholarId`: `string().optional()`
  - `collegeType`: `'nit_silchar' | 'other'`
  - `collegeName`: `string().nullable().optional()` (required if `collegeType === 'other'`)
  - `department`, `year`: `string().optional()`
  - `teamMembers` (excluding leader & vice captain): array (`min(1)`, `max(3)` -> **3 to 5 total** including leader & vice captain) of `{ name: min(1), scholarId?: string }`
  - If `collegeType === 'nit_silchar'`: `teamLeaderScholarId`, `teamViceCaptainScholarId`, and every `teamMembers[i].scholarId` are required.
- **Controller Flow (`createTreasureHuntApplication`)**:
  1. Checks `prisma.treasureHunt.findFirst({ where: { teamLeaderEmail } })` -> `400` if exists.
  2. Checks `prisma.treasureHunt.findFirst({ where: { teamViceCaptainPhone } })` -> `400` if exists.
  3. Runs `prisma.$transaction`:
     - Creates `TreasureHunt` document.
     - Inserts leader (`memberEmail`, `memberPhone`), vice captain (`memberEmail: null`, `memberPhone`), and each team member (`memberEmail: null`, `memberPhone: null`) into `TreasureHuntMembers`.
  4. Sends Brevo email (`"Treasure Hunt Registration Successful"`, WhatsApp link `https://chat.whatsapp.com/F1fZsCel6i85ijbRPNGMFe`).
  5. Responds `200` `{ message, registration }`.
- **Implementation Notes**:
  - Does **not** pre-check `treasureHuntMembers` before the transaction.
  - Because `teamMembers` have `memberPhone: null` in `TreasureHuntMembers` and the schema defines `@@unique([memberName, memberPhone])`, two different teams having a member with the exact same `memberName` (and `null` phone) can trigger a MongoDB unique constraint error (`500` caught by controller).
  - `getSingleTreasureHuntApplication` aliases `checkTreasureHuntApplication`.
  - Also exports legacy names: `getTreasureApplications`, `createTreasureApplication`, `checkTreasureApplication`.

---

## 6. Database Schema Summary (`prisma/schema.prisma`)

All event models use MongoDB (`@id @default(auto()) @map("_id") @db.ObjectId`) and enforce `@unique` on `teamLeaderEmail`.

| Model | Collection Role | Unique Constraints | Embedded `teamMembers` Type | Member-Tracking Model |
|---|---|---|---|---|
| `BusinessHackathon` | Event ID 1 registrations | `teamLeaderEmail` | `BusinessTeamMember[]` (`name`, `phone`, `scholarId?`) | `BusinessHackathonMembers` (`@@unique([memberPhone, memberName])`) |
| `TreasureHunt` | Event ID 2 registrations | `teamLeaderEmail` | `TreasureTeamMember[]` (`name`, `scholarId?`) + top-level vice-captain fields | `TreasureHuntMembers` (`@@unique([memberName, memberPhone])`) |
| `BidWise` | Event ID 3 registrations | `teamLeaderEmail` | `BidWiseTeamMember[]` (`name`, `phone`) | `BidWiseMembers` (`@@unique([memberPhone, memberName])`) |
| `Adovation` | Event ID 4 registrations | `teamLeaderEmail` | `AdovationTeamMember[]` (`name`, `phone`, `scholarId?`) | `AdovationMembers` (`@@unique([memberPhone, memberName])`) |
| `StartupExpo` | Event ID 5 registrations | `teamLeaderEmail` | `StartupExpoTeamMember[]` (`name`, `phone`, `scholarId?`) + `businessDescription`, `driveLink?` | *None* |

---

## 7. Operational & Security Observations (Current State)

1. **Public Access on All Event Routes**: Neither `verifyToken` nor `requireRole` is attached to `/api/events/*`. In particular, `GET /api/events/<event>/all` exposes all teams' names, emails, phone numbers, and scholar IDs publicly, and `POST /check` / `POST /single` accept an arbitrary `{ email }` without auth.
2. **No Rate Limiting on Event Routes**: `src/middlewares/rateLimiter.ts` is not applied to any `/api/events/*` route (only `express.json({ limit: '10kb' })` in `src/app.ts` bounds payload size).
3. **Email Template Year String**: All 5 HTML email headers hardcode `2025` (e.g., `Adovation 2025`), while footers dynamically render `new Date().getFullYear()`.
4. **Inconsistent Error Handling**:
   - `Adovation.ts` has `try/catch` commented out in `createAdovationApplication` (delegates unexpected errors to global `errorHandler`), whereas the other 4 controllers catch errors and return `500` directly.
   - `BusinessApply.ts` returns `error: String(error)` in its `500` response.
5. **Startup Expo & Treasure Hunt Conflict Checks**:
   - `StartupExpo` has no member-level duplicate check across teams.
   - `TreasureHunt` checks `teamLeaderEmail` and `teamViceCaptainPhone` on `TreasureHunt`, but does not check `teamLeaderPhone` or pre-query `TreasureHuntMembers`.

---

## 8. Dynamic Event API v2

The dynamic event system described in `workflow.md` is mounted alongside the
legacy `/api/events/*` endpoints. Its route definitions live in
`src/routes/events/v2.routes.ts`.

### Public and participant routes

| Method | Path | Access |
|---|---|---|
| `GET` | `/api/v2/events` | Public; returns only `OPEN` and `CLOSED` events |
| `GET` | `/api/v2/events/:slug` | Public; includes the form configuration; a valid optional bearer token also returns the caller's registration |
| `POST` | `/api/v2/events/:slug/register` | Authenticated; rate-limited; registration fields are validated against that event's form configuration |
| `GET` | `/api/v2/teams/me/registrations` | Authenticated team leader |
| `GET` | `/api/v2/teams/:registrationId` | Authenticated registration owner only |
| `PUT` | `/api/v2/teams/:registrationId` | Authenticated registration owner only; sends the updated registration state |

### SuperAdmin routes

Every route below requires a valid bearer token and `Role.SUPERADMIN`; the role
is reloaded from MongoDB by `protect` on each request.

| Method | Path | Purpose |
|---|---|---|
| `GET`, `POST` | `/api/v2/admin/templates` | List (seeding the two defaults when needed) or create a template |
| `PATCH`, `DELETE` | `/api/v2/admin/templates/:id` | Update or delete a non-system template |
| `GET`, `POST` | `/api/v2/admin/events` | List events or create one from a template/custom form |
| `GET`, `PATCH`, `DELETE` | `/api/v2/admin/events/:id` | Read, update, or delete an event |
| `GET` | `/api/v2/admin/events/:id/registrations` | List registrations; optional `search` query |
| `DELETE` | `/api/v2/admin/events/:id/registrations/:registrationId` | Delete a registration |
| `GET` | `/api/v2/admin/events/:id/registrations/export` | Download `.xlsx` with configured response fields in form order |

Dynamic-event JSON requests support bodies up to 256 KB. Registration writes
store the authenticated `leaderUserId`; member phones and participant emails
are indexed per event so concurrent duplicate registrations are rejected by
MongoDB unique indexes inside the transaction. After pulling schema changes,
apply them to the configured MongoDB database with `pnpm exec prisma db push`
before testing these endpoints. The legacy event routes remain mounted.
