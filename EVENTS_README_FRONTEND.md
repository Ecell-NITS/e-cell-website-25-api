# Frontend Events Request & Click-Flow Documentation (`ecell-website-2026`)

Companion to [EVENTS_README.md](./EVENTS_README.md). This document traces how the **Next.js frontend** (`d:\e cell\ecell-website-2026`) is coded for events — from **every user click** on event pages and buttons down to the exact **HTTP requests** dispatched (and highlights where the backend `e-cell-website-25-api` Empresario routes are not yet wired into the frontend).

---

## 1. Key Architectural Finding: Two Separate Event Systems

Scanning both repositories reveals an important split between what the frontend currently calls and what `e-cell-website-25-api` serves:

| System | Frontend Pages | Frontend Request Target | Backend Status in `e-cell-website-25-api` |
|---|---|---|---|
| **EIC 2026** *(Active & Wired)* | `/EIC-2026`, `/EIC-2026/*`, `/EIC-2026/register/[branchId]`, `/admin/modules` | `NEXT_PUBLIC_EIC_API_URL` (`/verification/*`, `/api/chairmans-conclave/*`, `/api/stakes-business/*`, `/api/campus-capitalist/*`, `/api/ado-shuffle/*`, `/api/dealroom-escape/*`) | **Not in this repo** — handled by the separate `eic-registration-api` microservice (referenced in `README.md`), though `NEXT_PUBLIC_EIC_API_URL` defaults to `http://localhost:4000` in `.env.example`. |
| **Empresario (5 Events)** | `/EMPRESARIO` (`EventsSection.tsx`) | **None** — cards are static display only (no buttons, forms, `fetch`, or `axios` calls) | **Implemented in `e-cell-website-25-api`** (`/api/events/adovation`, `/bidwise`, `/startupexpo`, `/businesshackathon`, `/treasurehunt`), currently not called by `ecell-website-2026`. |
| **EnGenius & Eminence** | `/ENGENIUS`, `/EMINENCE` | **None** — static showcase pages (Eminence CTA buttons have no click handlers/links) | None. |
| **Landing Page `#events`** | `/` (`Landing/Events.tsx`) | Navigates to `/recruitment` (Recruitment 2026 banner) | `/api/recruitment` in `e-cell-website-25-api`. |

---

## 2. End-to-End Frontend Click -> Request Flow (EIC 2026)

Every live event HTTP request in `ecell-website-2026` originates from either the **EIC 2026 Registration Page** (`/EIC-2026/register/[branchId]`) or the **Admin Modules Page** (`/admin/modules`).

```mermaid
flowchart TD
    U["User on / (Footer 'EIC') or /initiatives ('Explore Modules')"] --> P1["/EIC-2026\nsrc/app/EIC-2026/page.tsx"]
    P1 -->|"Click 'Register Now' card (<Link>)"| P2["Event Detail Page\n/EIC-2026/{adoshuffle | boardroom-trivia |\ncampus-capitalist | chairmans-conclave | the-deal-room}"]
    P2 -->|"1. Select branch in <select>\n2. Click 'Register Now' (<Link>)"| P3["/EIC-2026/register/[branchId]?event=<id>\nsrc/app/EIC-2026/register/[branchId]/page.tsx"]

    P3 -->|"Auto useEffect when\nevent === 'ado-shuffle'"| REQ1["fetch POST\n{API_BASE}/api/ado-shuffle/check\n{ branch }"]
    P3 -->|"Click 'Send OTP to Email' / 'Resend OTP'\n(handleSendOTP)"| REQ2["fetch POST\n{API_BASE}/verification/sendOtp\n{ email }"]
    P3 -->|"Click 'Verify'\n(handleVerifyOTP)"| REQ3["fetch POST\n{API_BASE}/verification/verifyOtp\n{ email, otp }"]
    P3 -->|"Click 'Register for <Event>'\n(handleSubmit, requires otpVerified)"| REQ4["fetch POST\n{API_BASE}{event.apiPath}/register\n{ branch, contactEmail, members }"]
    P3 -->|"Click 'Submit Video & Poster'\n(handleSubmission, AdoShuffle only)"| REQ5["fetch POST\n{API_BASE}/api/ado-shuffle/submit\n{ branch, contactEmail, videoLink, posterLink }"]

    A1["Admin on /admin/modules\nsrc/app/admin/modules/page.tsx"] -->|"Click 'EIC 2026' card"| A2["Modules View"]
    A2 -->|"Click any Module Card\n(fetchRegistrations)"| REQ6["axios.get\n{API_BASE}{module.apiPath}/all"]
```

---

## 3. Environment & HTTP Client Configuration in Frontend

| File | Role in Event Requests | Details |
|---|---|---|
| [.env.example](file:///d:/e%20cell/ecell-website-2026/.env.example) | Defines API base URLs | `NEXT_PUBLIC_API_URL=http://localhost:4000` (main backend) and `NEXT_PUBLIC_EIC_API_URL=http://localhost:4000` (EIC registration API). |
| [src/lib/api.ts](file:///d:/e%20cell/ecell-website-2026/src/lib/api.ts) | Auth-aware Axios instance | BaseURL = `NEXT_PUBLIC_API_URL`, `withCredentials: true`, injects `Authorization: Bearer <localStorage.accessToken>`, auto-refreshes via `POST /api/auth/refresh` on `401`. **NOT used by event pages.** |
| [src/lib/axios.ts](file:///d:/e%20cell/ecell-website-2026/src/lib/axios.ts) | Secondary Axios instance | BaseURL = `${NEXT_PUBLIC_API_URL}/api`. **NOT used by event pages.** |
| [src/app/EIC-2026/register/[branchId]/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/register/[branchId]/page.tsx) | Direct `fetch()` calls | Uses `EIC_API_URL = process.env.NEXT_PUBLIC_EIC_API_URL`, `REGISTRATIONS_OPEN = !!EIC_API_URL`, `API_BASE = (EIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "")`. Sends **plain `fetch()`** without `Authorization` headers or `credentials: "include"`. |
| [src/app/admin/modules/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/admin/modules/page.tsx) | Direct `axios.get()` calls | Uses `API_CONFIGURED = !!process.env.NEXT_PUBLIC_EIC_API_URL`, `API_BASE = (EIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "")`. Imports raw `axios` directly (no auth interceptor). |

> **Important Gate (`REGISTRATIONS_OPEN` / `API_CONFIGURED`):** If `NEXT_PUBLIC_EIC_API_URL` is undefined or empty at build/runtime, `/EIC-2026/register/[branchId]` renders a `"Registrations Closed"` lock screen and `/admin/modules` renders `"Module Data Unavailable"`, preventing all event requests.

---

## 4. Complete Frontend Event File Inventory

| Area | File Path | Interactive Elements / Requests |
|---|---|---|
| **Initiatives Index** | [src/app/initiatives/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/initiatives/page.tsx) | Renders `events` from `src/content/events.ts`; `"Explore Modules →"` `<Link>` routes to `/ENGENIUS`, `/EMPRESARIO`, `/EIC-2026`, `/EMINENCE`. |
| **Initiatives Data** | [src/content/events.ts](file:///d:/e%20cell/ecell-website-2026/src/content/events.ts) | Defines `EnGenius`, `Empresario`, `EIC`, `Eminence`, `Srijan` (`Srijan` has no `href`). |
| **Landing Footer** | [src/components/Landing/Footer.tsx](file:///d:/e%20cell/ecell-website-2026/src/components/Landing/Footer.tsx) | `"Other Links"` section links to `/ENGENIUS`, `/EMPRESARIO`, `/EIC-2026`, `/EMINENCE`. |
| **Landing Events** | [src/components/Landing/Events.tsx](file:///d:/e%20cell/ecell-website-2026/src/components/Landing/Events.tsx) | Displays Recruitment 2026 poster; `"Register Now"` navigates to `/recruitment` (not event APIs). |
| **EIC Preloader** | [src/components/Preloader/ClientLayout.tsx](file:///d:/e%20cell/ecell-website-2026/src/components/Preloader/ClientLayout.tsx) | Intercepts `pathname.startsWith("/EIC-2026")` and plays a 2000ms Monopoly-themed preloader before revealing content. |
| **EIC Hub** | [src/app/EIC-2026/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/page.tsx) | 5 Title Deed cards link to `/EIC-2026/{campus-capitalist, boardroom-trivia, chairmans-conclave, adoshuffle, the-deal-room}`. |
| **EIC Event Pages (×5)** | [adoshuffle/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/adoshuffle/page.tsx), [boardroom-trivia/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/boardroom-trivia/page.tsx), [campus-capitalist/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/campus-capitalist/page.tsx), [chairmans-conclave/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/chairmans-conclave/page.tsx), [the-deal-room/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/the-deal-room/page.tsx) | Branch `<select>` (`CSE`, `EE`, `ECE`, `EIE`, `CE`, `ME`) + `"Register Now"` `<Link>` routing to `/EIC-2026/register/${branch}?event=${eventId}` (alerts if no branch selected). |
| **EIC Registration & Submission** | [src/app/EIC-2026/register/[branchId]/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EIC-2026/register/%5BbranchId%5D/page.tsx) | **All 5 participant `fetch()` requests** (`/check`, `/verification/sendOtp`, `/verification/verifyOtp`, `/register`, `/submit`). |
| **Admin Modules Dashboard** | [src/app/admin/modules/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/admin/modules/page.tsx) | **Admin `axios.get()` request** to `${API_BASE}${module.apiPath}/all` + client-side Excel export (`xlsx`). |
| **Empresario Pages** | [src/app/EMPRESARIO/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EMPRESARIO/page.tsx), [EventsSection.tsx](file:///d:/e%20cell/ecell-website-2026/src/components/EMPRESARIO/EventsSection.tsx), [EventCard.tsx](file:///d:/e%20cell/ecell-website-2026/src/components/EMPRESARIO/EventCard.tsx) | Purely static display for `BUSINESS HACKATHON`, `TREASURE HUNT`, `BID-WISE`, `ADOVATION`, `STARTUP EXPO` — zero click actions or API calls. |
| **EnGenius & Eminence** | [src/app/ENGENIUS/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/ENGENIUS/page.tsx), [src/app/EMINENCE/page.tsx](file:///d:/e%20cell/ecell-website-2026/src/app/EMINENCE/page.tsx), [CTASection.tsx](file:///d:/e%20cell/ecell-website-2026/src/components/EMINENCE/CTASection.tsx) | Static showcase pages; no event API calls. |

---

## 5. Click-by-Click Request Mapping (`src/app/EIC-2026/register/[branchId]/page.tsx`)

### 5.1 URL & Initialization
- **URL Pattern**: `/EIC-2026/register/[branchId]?event=<eventId>`
  - `branchId` is uppercased (`CSE`, `EE`, `ECE`, `EIE`, `CE`, `ME`); invalid branches render `"Invalid Registration Link"`.
  - `?event=` pre-populates `selectedEvent` (`select#event-select`).
- **Event-to-API Path Table (`EVENTS` array)**:

| Dropdown `id` | Event Name | `apiPath` | Team Size (`min`–`max`) | `hasSubmission` |
|---|---|---|---|---|
| `chairmans-conclave` | Chairman's Conclave | `/api/chairmans-conclave` | `2`–`2` | `false` |
| `boardroom-trivia` | Boardroom Trivia | `/api/stakes-business` | `4`–`4` | `false` |
| `campus-capitalist` | Campus Capitalist | `/api/campus-capitalist` | `3`–`5` | `false` |
| `ado-shuffle` | AdoShuffle | `/api/ado-shuffle` | `5`–`5` | `true` |
| `dealroom-escape` | The Deal Room | `/api/dealroom-escape` | `4`–`4` | `false` |

### 5.2 Branch Email Whitelist (`PERMITTED_EMAILS`)
Before sending OTP or submitting registration, the frontend validates `contactEmail.trim().toLowerCase()` against a hardcoded 3-email allowlist per branch (`PERMITTED_EMAILS[branch]`). Unlisted emails are blocked client-side with `"Email does not have permission"`.

### 5.3 Every User Action -> Code Handler -> HTTP Request

| User Action / Trigger | UI Element | Handler / Hook | Guard Conditions | HTTP Method & URL | JSON Request Body | Frontend State Update on Success |
|---|---|---|---|---|---|---|
| **Select `ado-shuffle` (or load `?event=ado-shuffle`)** | `select#event-select` | `useEffect` (`checkRegistration`) | `currentEvent?.hasSubmission && branch` | `POST ${API_BASE}/api/ado-shuffle/check` | `{ "branch": "CSE" }` | Sets `existingRegistration` (`{ videoLink, posterLink, contactEmail }` or `null`). Unlocks Submission Round UI if registered. |
| **Click `"Add Member"`** | `<button onClick={addMember}>` | `addMember` | `members.length < currentEvent.maxMembers` | *No network request* | — | Appends `{ name: "", year: 1, phone: "" }` to `members`. |
| **Click `"Remove"`** | `<button onClick={() => removeMember(i)}>` | `removeMember` | `members.length > currentEvent.minMembers` | *No network request* | — | Removes member at index `i`. |
| **Click `"Send OTP to Email"` or `"Resend OTP"`** | `<button onClick={handleSendOTP}>` | `handleSendOTP` | Valid email format + present in `PERMITTED_EMAILS[branch]` + not cooling down (`otpCooldown === 0`) | `POST ${API_BASE}/verification/sendOtp` | `{ "email": "<lowercase-email>" }` | Sets `otpSent = true`, `otpCooldown = 60` (1s interval countdown), shows success toast. |
| **Click `"Verify"`** | `<button onClick={handleVerifyOTP}>` | `handleVerifyOTP` | `otpValue.length === 6` (digits only) | `POST ${API_BASE}/verification/verifyOtp` | `{ "email": "<lowercase-email>", "otp": "<6-digits>" }` | Sets `otpVerified = true`, unlocking `#register-btn`. Editing `contactEmail` afterward resets `otpVerified` & `otpSent` to `false`. |
| **Click `"Register for <Event>"`** | `<button id="register-btn" onClick={handleSubmit}>` | `handleSubmit` | `otpVerified === true` + `validate()` passes (permitted email, every member `name.trim().length >= 2`, unique 10-digit numeric `phone`) | `POST ${API_BASE}${currentEvent.apiPath}/register` | `{ "branch": "CSE", "contactEmail": "...", "members": [{ "name": "...", "year": 1, "phone": "9876543210" }] }` | Shows success toast and resets `contactEmail`, `otp*`, `errors`, and `members` to initial empty slots. |
| **Click `"Submit Video & Poster"`** *(AdoShuffle only)* | `<button onClick={handleSubmission}>` | `handleSubmission` | `existingRegistration` exists & lacks links; `submissionEmail` non-empty; `submissionVideoLink` & `submissionPosterLink` pass `new URL(...)` | `POST ${API_BASE}/api/ado-shuffle/submit` | `{ "branch": "CSE", "contactEmail": "...", "videoLink": "https://...", "posterLink": "https://..." }` | Updates `existingRegistration` with `videoLink` & `posterLink`, clears submission inputs, switches UI to `"Submission completed successfully"`. |

---

## 6. Click-by-Click Request Mapping (`src/app/admin/modules/page.tsx`)

The Admin Modules dashboard lets admins inspect registrations per EIC module and export them to Excel.

| User Action | UI Element | Handler | Guard / View Transition | HTTP Method & URL | Response Handling |
|---|---|---|---|---|---|
| **Click `"EIC 2026"` card** | `<div onClick={...}>` | Inline handler | Transitions `view`: `"EVENTS"` -> `"MODULES"`. If `!API_CONFIGURED`, displays warning instead of module cards. | *No network request* | Sets `selectedEvent = EIC_EVENT`. |
| **Click Module Card (`"View Registrations"`)** | `<button onClick={...}>` | `fetchRegistrations(m)` | Transitions `view`: `"MODULES"` -> `"RESPONSES"`, clears `search`. | `GET ${API_BASE}${module.apiPath}/all` *(via `axios.get`)* | Extracts array from `res.data.data` or `res.data` into `registrations` state; renders structured cards. |
| **Click `"Retry Connection"`** | `<button onClick={() => fetchRegistrations(selectedModule)}>` | `fetchRegistrations` | Shown only when `error` is truthy. | `GET ${API_BASE}${selectedModule.apiPath}/all` *(via `axios.get`)* | Retries loading module registrations. |
| **Type in Search box** | `<input value={search}>` | `setSearch` + `useMemo` | `filteredRegistrations` runs `JSON.stringify(r).toLowerCase().includes(...)` | *No network request* | Filters displayed cards and export set client-side. |
| **Click `"Export to CSV"`** | `<button onClick={exportExcel}>` | `exportExcel` | `filteredRegistrations.length > 0` | *No network request* | Flattens `id`, `branch`, `contactEmail`, dynamic fields, and `Member i *` columns into `${selectedModule.name}_Registrations.xlsx` using `xlsx`. |

---

## 7. Mismatch & Integration Notes (Frontend vs. `e-cell-website-25-api`)

1. **Empresario Backend Exists, Frontend Forms Do Not**:
   - `e-cell-website-25-api` has full `/register`, `/all`, `/check`, `/single` routes for **Adovation**, **BID-WISE**, **Startup Expo**, **Business Hackathon**, and **Treasure Hunt** under `/api/events/*`.
   - In `ecell-website-2026`, `/EMPRESARIO` (`EventsSection.tsx`) only displays static cards for those exact 5 events with no registration modal, page, or API calls.
2. **EIC 2026 Frontend Exists, Backend Lives Elsewhere**:
   - `ecell-website-2026` actively sends requests to `/verification/sendOtp`, `/verification/verifyOtp`, and `/api/{chairmans-conclave, stakes-business, campus-capitalist, ado-shuffle, dealroom-escape}/*` via `NEXT_PUBLIC_EIC_API_URL`.
   - Those routes are **not** mounted in `e-cell-website-25-api/src/app.ts`; they target the separate `eic-registration-api` service.
3. **No Auth Header on Admin Modules Fetch**:
   - `/admin/modules` calls `axios.get(`${API_BASE}${module.apiPath}/all`)` using raw `axios` rather than `src/lib/api.ts`, so no JWT `Bearer` token or refresh cookie is attached to `GET .../all`.
4. **Hardcoded Branch Lead Allowlist**:
   - On `/EIC-2026/register/[branchId]`, `PERMITTED_EMAILS` is hardcoded in the client bundle, meaning email authorization is enforced in frontend JS before `/verification/sendOtp` or `/register` is ever called.
