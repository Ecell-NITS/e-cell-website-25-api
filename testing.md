# Dynamic Events API v2 — Postman Test Plan

This guide covers the backend work described in [workflow.md](./workflow.md).
For auth endpoint request tracing, see
[AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md).
Run it against a local or staging database only. Do not use production for
create, update, duplicate, or delete tests.

## 1. Before testing

1. In `e-cell-website-25-api`, check that `.env` points to a dedicated test
   MongoDB database and contains at least `DATABASE_URL` and `JWT_SECRET`.
   Brevo credentials are only needed if you want to test delivery of
   confirmation emails.
2. Push the Prisma schema and generate the client:

   ```powershell
   pnpm exec prisma db push
   pnpm build
   ```

3. Start the API:

   ```powershell
   pnpm dev
   ```

4. In Postman, create an environment with these variables:

   | Variable | Initial value |
   |---|---|
   | `baseUrl` | `http://localhost:4000` (or your staging API URL) |
   | `superAdminToken` | *(set after SuperAdmin login)* |
   | `adminToken` | *(set after Admin login)* |
   | `clientToken` | *(set after Client login; authorization test only)* |
   | `otherLeaderToken` | *(set after a second test user login)* |
   | `templateId` | *(set from the template-list response)* |
   | `systemTeamTemplateId` | *(set from the template-list response)* |
   | `soloTemplateId` | *(set from the template-list response)* |
   | `teamEventId` | *(set from the created event response)* |
   | `teamEventSlug` | *(set from the created event response)* |
   | `registrationId` | *(set from a registration response)* |
   | `soloEventId` | *(set from the solo-event response)* |
   | `soloEventSlug` | *(set from the solo-event response)* |

5. For JSON requests, use **Body → raw → JSON** and set:

   ```http
   Content-Type: application/json
   ```

6. For protected requests, use **Authorization → Bearer Token** and select
   the corresponding token variable. The admin endpoints require a user whose
   database role is `SUPERADMIN`; `ADMIN` is not sufficient.

### Create four test accounts and set their database roles

Use only a disposable test database. Register four distinct accounts using
these endpoints. **Registration always creates a `CLIENT`**; do not send a
`role` field in the registration request.

For each email below, first request an OTP:

```http
POST {{baseUrl}}/api/auth/send-otp
Content-Type: application/json
```

```json
{
  "email": "test-superadmin@example.test"
}
```

Expect `200 OK` and `"OTP sent successfully"`. In development, the OTP is
printed in the backend console; otherwise use the email. It expires after five
minutes. Then register each account separately:

> **Registration rate limit:** `/api/auth/register` allows 3 attempts per IP
> per hour. From one machine, use existing test accounts for the remaining
> account, wait for the limit to reset, or temporarily raise the limit for
> local testing only. Do not weaken the production limit.

```http
POST {{baseUrl}}/api/auth/register
Content-Type: application/json
```

Dummy request bodies (replace `otp` with the actual six-digit code):

```json
{
  "name": "Postman SuperAdmin",
  "email": "test-superadmin@example.test",
  "password": "TestOnly-2026!",
  "otp": "123456"
}
```

```json
{
  "name": "Postman Admin",
  "email": "test-admin@example.test",
  "password": "TestOnly-2026!",
  "otp": "123456"
}
```

```json
{
  "name": "Postman Client One",
  "email": "test-client-one@example.test",
  "password": "TestOnly-2026!",
  "otp": "123456"
}
```

```json
{
  "name": "Postman Client Two",
  "email": "test-client-two@example.test",
  "password": "TestOnly-2026!",
  "otp": "123456"
}
```

Each registration should return `201 Created` and
`data.user.role: "CLIENT"`. Do not call `/api/auth/verify-otp` before
`/api/auth/register`; registration consumes the OTP itself.

After all four accounts exist, connect MongoDB Compass, Atlas Data Explorer,
or `mongosh` to the **same test database used by the backend**. The Prisma
`User` model maps to the MongoDB `users` collection. Change only the `role`
field:

```javascript
db.getName(); // Confirm this is the disposable test database first.

db.users.updateOne(
  { email: "test-superadmin@example.test" },
  { $set: { role: "SUPERADMIN" } }
);
db.users.updateOne(
  { email: "test-admin@example.test" },
  { $set: { role: "ADMIN" } }
);
db.users.updateOne(
  { email: "test-client-one@example.test" },
  { $set: { role: "CLIENT" } }
);
db.users.updateOne(
  { email: "test-client-two@example.test" },
  { $set: { role: "CLIENT" } }
);
```

Expected for each update: `matchedCount: 1`. Verify the four roles:

```javascript
db.users.find(
  {
    email: {
      $in: [
        "test-superadmin@example.test",
        "test-admin@example.test",
        "test-client-one@example.test",
        "test-client-two@example.test"
      ]
    }
  },
  { email: 1, role: 1 }
);
```

Expected role values are exactly `SUPERADMIN`, `ADMIN`, `CLIENT`, and
`CLIENT`. These are enum values; do not use lowercase or a display name.

### Log in and save the four tokens

After updating the database, sign in again for each account so each JWT
contains the updated role:

```http
POST {{baseUrl}}/api/auth/login
Content-Type: application/json
```

```json
{
  "email": "test-superadmin@example.test",
  "password": "TestOnly-2026!"
}
```

Expected: `200 OK`, `status: "success"`, and `data.accessToken`. Save each
response token as `superAdminToken`, `adminToken`, `clientToken`, or
`otherLeaderToken` in Postman's Tests tab. Repeat the login request with each
of the other three emails.

Example Tests script for the SuperAdmin login (change the variable name for
each other account):

```javascript
pm.test("Login succeeded", () => {
  pm.response.to.have.status(200);
});
pm.environment.set("superAdminToken", pm.response.json().data.accessToken);
```

Check the roles with `GET {{baseUrl}}/api/auth/me` using each token. Expect
`data.user.role` to match the database. For event-v2 authorization, expect
`SUPERADMIN` to access `/api/v2/admin/*`; `ADMIN` and both `CLIENT` users
should receive `403 Forbidden`. Use the two client tokens for registration,
duplicate-participant, and team-ownership tests.

## 2. Response conventions

- Successful JSON responses generally include `status: "success"`.
- Operational errors generally return:

  ```json
  {
    "status": "error",
    "message": "Reason for failure"
  }
  ```

- Request-schema validation returns `400 Bad Request` with
  `message: "Validation failed"` and an `errors` array.
- Runtime dynamic-form validation returns `400 Bad Request` with
  `status: "error"`, `message: "Validation failed"`, and field-level errors.
- Authentication failures should be `401`; insufficient role/ownership should
  be `403`; missing events should be `404`.

## 3. Authorization checks

Run these before creating test data.

| Test | Request | Expected |
|---|---|---|
| Admin endpoint with no token | `GET {{baseUrl}}/api/v2/admin/events` | `401 Unauthorized` |
| Admin endpoint with invalid token | Same request, `Authorization: Bearer invalid` | `401 Unauthorized` |
| Admin endpoint as CLIENT | Same request, `Authorization: Bearer {{clientToken}}` | `403 Forbidden` |
| Admin endpoint as ADMIN | Same request with an `ADMIN` token, if available | `403 Forbidden` |
| Admin endpoint as SUPERADMIN | Same request with `superAdminToken` | `200 OK` |
| Registration without login | `POST {{baseUrl}}/api/v2/events/{{teamEventSlug}}/register` with no token | `401 Unauthorized` |
| Team endpoint without login | `GET {{baseUrl}}/api/v2/teams/me/registrations` with no token | `401 Unauthorized` |

Pass if only the SuperAdmin can use `/api/v2/admin/*`, and registration/team
endpoints reject unauthenticated callers.

## 4. Templates

### 4.1 Check and seed the two default templates

```http
GET {{baseUrl}}/api/v2/admin/templates
Authorization: Bearer {{superAdminToken}}
```

Expected: `200 OK`; `data.templates` contains both:

- `slug: "solo-registration"`, `registrationType: "SOLO"`,
  `minTeamSize: 1`, `maxTeamSize: 1`
- `slug: "team-standard"`, `registrationType: "TEAM"`,
  `minTeamSize: 2`, `maxTeamSize: 5`

Save their IDs if testing both registration types. Calling this endpoint again
should not create additional copies of either system template.

### 4.2 Create a reusable custom team template

```http
POST {{baseUrl}}/api/v2/admin/templates
Authorization: Bearer {{superAdminToken}}
```

```json
{
  "name": "Postman Team Template",
  "slug": "postman-team-template",
  "description": "Temporary template for API testing",
  "registrationType": "TEAM",
  "minTeamSize": 2,
  "maxTeamSize": 4,
  "formConfig": {
    "fields": [
      {
        "key": "collegeType",
        "label": "College Type",
        "type": "select",
        "required": true,
        "editable": false,
        "options": ["nit_silchar", "other"]
      },
      {
        "key": "collegeName",
        "label": "College Name",
        "type": "text",
        "required": true,
        "visibility": {
          "dependsOn": "collegeType",
          "operator": "equals",
          "value": "other"
        }
      },
      {
        "key": "leaderScholarId",
        "label": "Leader Scholar ID",
        "type": "text",
        "required": true,
        "visibility": {
          "dependsOn": "collegeType",
          "operator": "equals",
          "value": "nit_silchar"
        }
      },
      {
        "key": "consent",
        "label": "Consent",
        "type": "checkbox",
        "required": true
      },
      {
        "key": "portfolioUrl",
        "label": "Portfolio URL",
        "type": "url",
        "required": false
      },
      {
        "key": "experience",
        "label": "Prior Experience",
        "type": "textarea",
        "required": false,
        "minLength": 5
      },
      {
        "key": "yearsExperience",
        "label": "Years of Experience",
        "type": "number",
        "required": false
      },
      {
        "key": "availableDate",
        "label": "Available Date",
        "type": "date",
        "required": false
      },
      {
        "key": "otherCollegeDetails",
        "label": "Other College Details",
        "type": "text",
        "required": true,
        "visibility": {
          "dependsOn": "collegeType",
          "operator": "not_equals",
          "value": "nit_silchar"
        }
      },
      {
        "key": "otherCollegeRegion",
        "label": "Other College Region",
        "type": "text",
        "required": true,
        "visibility": {
          "dependsOn": "collegeType",
          "operator": "in",
          "value": ["other"]
        }
      },
      {
        "key": "portfolioNotes",
        "label": "Portfolio Notes",
        "type": "text",
        "required": true,
        "visibility": {
          "dependsOn": "portfolioUrl",
          "operator": "not_empty"
        }
      }
    ],
    "memberFields": [
      {
        "key": "name",
        "label": "Member Name",
        "type": "text",
        "required": true,
        "minLength": 2
      },
      {
        "key": "phone",
        "label": "Member Phone",
        "type": "tel",
        "required": true
      },
      {
        "key": "email",
        "label": "Member Email",
        "type": "email",
        "required": false
      },
      {
        "key": "memberCode",
        "label": "Member Code",
        "type": "text",
        "required": true,
        "editable": false
      },
      {
        "key": "scholarId",
        "label": "Member Scholar ID",
        "type": "text",
        "required": true,
        "editable": false,
        "visibility": {
          "dependsOn": "collegeType",
          "operator": "equals",
          "value": "nit_silchar"
        }
      }
    ]
  }
}
```

Expected: `201 Created`, `data.template` has an ID and the submitted
configuration. Save `data.template.id` as `templateId`.

### 4.3 Validate template handling

Run each case:

1. `GET /api/v2/admin/templates` — the new template is listed.
2. `PATCH /api/v2/admin/templates/{{templateId}}` with
   `{"name":"Postman Team Template Updated"}` — expect `200 OK` and the
   changed name.
3. `PATCH` with a select field that has no `options` — expect `400` validation.
4. `PATCH` with `minTeamSize: 5` and `maxTeamSize: 2` — expect `400`.
5. `DELETE /api/v2/admin/templates/{{systemTeamTemplateId}}` — expect `400`;
   system templates cannot be deleted.
6. Keep the custom template until its event tests are complete. Delete it in
   the cleanup section.

## 5. Create and manage a team event

### 5.1 Create a draft event from the test template

```http
POST {{baseUrl}}/api/v2/admin/events
Authorization: Bearer {{superAdminToken}}
```

```json
{
  "title": "Postman Dynamic Team Event",
  "slug": "postman-dynamic-team-event",
  "description": "Temporary event used to test the dynamic event API.",
  "posterUrl": "https://example.com/event-poster.jpg",
  "venue": "Online",
  "eventDate": "2027-04-10T09:00:00.000Z",
  "registrationDeadline": "2027-04-01T23:59:59.000Z",
  "teamEditDeadline": "2027-04-02T23:59:59.000Z",
  "whatsappLink": "https://chat.whatsapp.com/example",
  "status": "DRAFT",
  "templateId": "{{templateId}}"
}
```

Expected: `201 Created`; response contains `data.event`, `data.event.id`,
`data.event.slug`, copied `data.event.formConfig`, and
`data.createdTemplate` (normally `null`). Save the event ID and returned slug
as `teamEventId` and `teamEventSlug`.

### 5.2 Verify form-config snapshot and save-as-template

1. Before changing the template, note the event's
   `data.event.formConfig.fields` labels.
2. `GET /api/v2/admin/templates`, copy the test template's full
   `formConfig`, change one field label, and send it in
   `PATCH /api/v2/admin/templates/{{templateId}}`.
3. Fetch `GET /api/v2/admin/events/{{teamEventId}}`. The event must still have
   the original field label; changing a reusable template must not change an
   event that already copied its configuration.
4. Optionally create another event with the same event details but send
   `formConfig` directly instead of `templateId`, plus
   `"saveAsTemplate": true` and `"newTemplateName": "Postman Saved Template"`.
   Expect `201 Created` and a non-null `data.createdTemplate` with its own ID.
   Record that ID for cleanup.

### 5.3 Check draft visibility

1. `GET /api/v2/admin/events` — expect the new draft in `data.events`.
2. `GET /api/v2/admin/events/{{teamEventId}}` — expect `200 OK`.
3. `GET /api/v2/events` — confirm the draft is **not** returned.
4. `GET /api/v2/events/{{teamEventSlug}}` — expect `404 Not Found`.

### 5.4 Open the event

```http
PATCH {{baseUrl}}/api/v2/admin/events/{{teamEventId}}
Authorization: Bearer {{superAdminToken}}
```

```json
{
  "status": "OPEN"
}
```

Expected: `200 OK`; `data.event.status` is `OPEN`.

Then:

- `GET /api/v2/events?status=OPEN` — returns the event.
- `GET /api/v2/events/{{teamEventSlug}}` — returns `200 OK`, including
  `data.event.formConfig` and `data.myRegistration` (`null` before registration).
- Public results must not include `DRAFT` or `ARCHIVED` events.

### 5.5 Update-event validation

Try a valid partial update, e.g. `{"tagline":"Postman test"}` — expect `200`.
Try invalid `{"status":"INVALID"}` or `{"minTeamSize":5,"maxTeamSize":2}` —
expect `400` with validation errors.

## 6. Registration tests

Use a different token for each test account. The registration request requires
`leaderPhone`; leader name/email can fall back to the authenticated user's
profile, but include them explicitly for repeatable tests.

### 6.1 Successful team registration

```http
POST {{baseUrl}}/api/v2/events/{{teamEventSlug}}/register
Authorization: Bearer {{clientToken}}
```

```json
{
  "leaderName": "Postman Leader One",
  "leaderEmail": "leader-one@example.test",
  "leaderPhone": "9100000001",
  "teamName": "Postman Team One",
  "responses": {
    "collegeType": "other",
    "collegeName": "Example Institute",
    "consent": true,
    "portfolioUrl": "https://example.test/portfolio",
    "experience": "Built sample projects",
    "yearsExperience": 2,
    "availableDate": "2027-01-15",
    "otherCollegeDetails": "Test value",
    "otherCollegeRegion": "North East",
    "portfolioNotes": "Portfolio is public"
  },
  "teamMembers": [
    {
      "name": "Postman Member One",
      "phone": "9200000001",
      "email": "member-one@example.test",
      "memberCode": "CODE-ONE"
    }
  ]
}
```

Expected: `201 Created`, `status: "success"`, message
`"Registration submitted successfully!"`, and
`data.registration.status: "REGISTERED"`. Save its ID as `registrationId`.
The member count includes the leader, so this is a valid two-person team.

If Brevo is configured, check the leader's inbox for the confirmation email.
Email delivery failure should not undo a successful database registration.

### 6.2 Dynamic form and team-size validation

Run these with an unused test account/event registration each time:

| Change to the valid request | Expected |
|---|---|
| Remove `responses.collegeName` while `collegeType` is `"other"` | `400`; `collegeName` required |
| Set `collegeType` to `"nit_silchar"` and omit `leaderScholarId` | `400`; `leaderScholarId` required |
| Set `collegeType` to `"nit_silchar"` and omit a member's `scholarId` | `400`; visible member field required |
| Set `collegeType` to `"other"` and omit `leaderScholarId` and member `scholarId` | Does not fail those hidden fields |
| Set `collegeType` to `"nit_silchar"`, include leader/member scholar IDs, and omit college-name/other-college fields | Does not fail the hidden fields |
| Set `teamMembers` to `[]` for the template's minimum team size of 2 | `400`; team too small |
| Send more than 3 `teamMembers` for `maxTeamSize: 4` | `400`; team too large |
| Use a non-10-digit leader/member phone | `400` validation |
| Use an invalid member email | `400` validation |
| Use an unsupported `select` option | `400` validation |
| Send `consent: false` for the required checkbox | `400` validation |
| Send non-numeric text for an optional `number` field | `400` validation |
| Send an invalid date string for a configured `date` field | `400` validation |
| Send a non-HTTP(S) value for a configured `url` field | `400` validation |
| Send fewer than 5 characters for `experience` | `400` validation |
| Set `portfolioUrl` to an invalid URL | `400` validation |
| With `collegeType: "nit_silchar"`, include scholar IDs but omit `otherCollegeRegion` / `otherCollegeDetails` | Those `not_equals` / `in`-dependent required fields remain hidden |
| Omit both `portfolioUrl` and `portfolioNotes` | `not_empty`-dependent field remains hidden; request is accepted |
| Provide `portfolioUrl` but omit `portfolioNotes` | `400`; the visible conditional field is required |
| Duplicate a phone/email within the same team | `400` validation |
| Include duplicate field keys / invalid form config while creating a template | `400` validation |

Runtime form-validation failures should include an `errors` array with the
field path and a human-readable message.

### 6.3 Duplicate registration and cross-team duplicate members

1. Resend the successful request from 6.1 with the same leader token. Expect
   `400` and `"You have already registered for this event"`.
2. Register a second team with `otherLeaderToken`, a new leader email, a new
   leader phone, and a new team name, but reuse the first team's member phone.
   Expect `400` and a message that the phone is already registered.
3. Repeat with a new phone but reuse `member-one@example.test` as a member
   email. Expect `400` and a message that the email is already registered.
4. Optionally submit two requests concurrently with the same phone/email from
   different test accounts. Only one should succeed; the other should fail
   with `400`. This checks the database unique-index protection as well as the
   pre-check.

Use unique test values for each new successful registration attempt.

## 7. Team-owner and edit tests

Use the successful registration's `registrationId`.

Run the successful and locked-field edit checks first, while the event is
`OPEN`, `allowTeamEdit` is true, and `teamEditDeadline` is in the future.
For the state-blocking checks, set each condition, make the request, then
restore the event before proceeding to the next check.

| Test | Request | Expected |
|---|---|---|
| List the caller's registrations | `GET /api/v2/teams/me/registrations` with `clientToken` | `200`; contains the caller's registration and event |
| Read own registration | `GET /api/v2/teams/{{registrationId}}` with `clientToken` | `200`; includes registration and event |
| Read another user's registration | Same GET with `otherLeaderToken` | `403 Forbidden` |
| Edit another user's registration | `PUT /api/v2/teams/{{registrationId}}` with `otherLeaderToken` | `403 Forbidden` |
| Edit own registration while event is open and edit deadline is future | `PUT` with `clientToken` and full registration state | `200`; updated state is returned |
| Change locked `responses.collegeType` from its saved value | Same PUT | `400`; locked field cannot be modified |
| Change a member field configured `editable: false` | Same PUT | `400`; locked member field cannot be modified |
| Attempt to change `leaderEmail` | Same PUT with a different leader email | `400`; leader email cannot be changed |

For the successful PUT, use **the full saved registration state**, not just the
changed field. Example (adjust values to match the saved registration):

```json
{
  "leaderName": "Postman Leader One Updated",
  "leaderEmail": "leader-one@example.test",
  "leaderPhone": "9100000001",
  "teamName": "Postman Team One Updated",
  "responses": {
    "collegeType": "other",
    "collegeName": "Example Institute",
    "otherCollegeDetails": "Test value",
    "otherCollegeRegion": "North East",
    "consent": true
  },
  "teamMembers": [
    {
      "name": "Postman Member One",
      "phone": "9200000001",
      "email": "member-one@example.test",
      "memberCode": "CODE-ONE"
    }
  ]
}
```

After successful/locked-field tests, check the edit restrictions:

1. Set `allowTeamEdit` to `false` as SuperAdmin; PUT own registration. Expect
   `400` and a team-editing-disabled message. Restore `allowTeamEdit: true`.
2. Set status to `CLOSED`; PUT own registration. Expect `400` and a closed
   event message. Reopen the event.
3. Set `teamEditDeadline` to a timestamp in the past; PUT own registration.
   Expect `400` and an edit-deadline-passed message. Restore a future deadline
   before continuing.

### 7.1 Registration closure and deadline

Run after all positive team-edit tests:

1. Set event status to `CLOSED`.
2. `GET /api/v2/events?status=CLOSED` — expect the event to be listed.
3. `GET /api/v2/events/{{teamEventSlug}}` — expect `200 OK`.
4. Try registering again — expect `400` with a registration-closed message.
5. Reopen the event, set `registrationDeadline` to a timestamp in the past,
   then attempt registration — expect `400` with a deadline-passed message.

## 8. Solo registration

Create a second event using the default `solo-registration` template:

```http
POST {{baseUrl}}/api/v2/admin/events
Authorization: Bearer {{superAdminToken}}
```

```json
{
  "title": "Postman Solo Test Event",
  "slug": "postman-solo-test-event",
  "description": "Temporary solo event used to test solo registration.",
  "eventDate": "2027-04-10T09:00:00.000Z",
  "registrationDeadline": "2027-04-01T23:59:59.000Z",
  "status": "OPEN",
  "templateId": "{{soloTemplateId}}"
}
```

Expect `201 Created`; save `data.event.id` and `data.event.slug` as
`soloEventId` and `soloEventSlug`. Use a valid authenticated user token:

```http
POST {{baseUrl}}/api/v2/events/{{soloEventSlug}}/register
Authorization: Bearer {{otherLeaderToken}}
```

```json
{
  "leaderName": "Solo Test User",
  "leaderEmail": "solo-user@example.test",
  "leaderPhone": "9300000001",
  "responses": {
    "collegeType": "other",
    "collegeName": "Example Institute"
  },
  "teamMembers": []
}
```

Expected: `201 Created`, registration type `SOLO`, and no team name or
additional members. For negative tests:

- `collegeType: "other"` without `collegeName` => `400`.
- `collegeType: "nit_silchar"` without `scholarId` => `400`.
- Add a `teamMembers` entry => `400`; solo registrations do not accept members.

## 9. Admin registration management and Excel export

All requests require `superAdminToken`.

1. `GET /api/v2/admin/events/{{teamEventId}}/registrations`
   - Expect `200`; includes the event's `formConfig` and registrations.
2. Add `?search=Postman` to filter results.
   - Expect only matching registrations.
3. `GET /api/v2/admin/events`
   - Expect events with registration counts in `_count.registrations`.
4. `GET /api/v2/admin/events?status=OPEN`
   - Expect only `OPEN` events.
5. `GET /api/v2/admin/events/{{teamEventId}}/registrations/export`
   - Expect a downloadable `.xlsx` response.
   - Verify the workbook opens and has registration metadata, leader fields,
     dynamic response columns in configured form order, and member columns.
6. Delete a test registration:

   ```http
   DELETE {{baseUrl}}/api/v2/admin/events/{{teamEventId}}/registrations/{{registrationId}}
   Authorization: Bearer {{superAdminToken}}
   ```

   Expect `200 OK`; it should no longer appear in registrations or export.
   Try deleting the same ID again; expect `404 Not Found`.

## 10. Event lifecycle, delete, and cleanup

1. Set status to `ARCHIVED`. Public `GET /api/v2/events` must omit it, and
   `GET /api/v2/events/{{teamEventSlug}}` must return `404`.
2. Verify an invalid event ID/slug returns `404` (or a clear client error),
   rather than a success-shaped empty event.
3. Optional legacy coexistence smoke test (use a unique, nonexistent email):

   ```http
   POST {{baseUrl}}/api/events/adovation/check
   Content-Type: application/json
   ```

   ```json
   {
     "email": "legacy-smoke-unique@example.test"
   }
   ```

   Expect `200 OK` with JSON `null`. This confirms the old route is still
   mounted without creating a registration. Do not use the legacy `/all`
   endpoint for this smoke test.
4. Delete every created test event last (the team event, `soloEventId`, and
   any extra event used for save-as-template testing):

   ```http
   DELETE {{baseUrl}}/api/v2/admin/events/{{teamEventId}}
   Authorization: Bearer {{superAdminToken}}
   ```

   Expect `200 OK`; the event and its related registrations/member identifiers
   should be removed. Repeat with each test event ID.
5. Delete the custom test template and any `data.createdTemplate` returned by
   save-as-template testing after their events are deleted. Expect `200 OK`.
   Do not delete the two system templates.

## 11. Request-size limit and registration rate limit (optional)

Run these on local/staging, not production:

- Send a valid JSON body larger than 10 KB but less than 256 KB to the v2
  registration endpoint. It should reach normal authentication/validation
  handling and **not** fail with `413`.
- Send a valid JSON body larger than 256 KB to a v2 endpoint. Expect
  `413 Request Entity Too Large` with
  `"Request body exceeds the allowed size"`.
- Registration is limited to 30 requests per authenticated user per 15
  minutes. If deliberately testing this, use a disposable account and expect
  request 31 to return `429`; do not run this test during normal manual testing.

## 12. Overall pass criteria

The backend is ready for frontend integration when all applicable checks above
pass:

- Only SuperAdmins can use admin APIs.
- Public APIs expose only `OPEN`/`CLOSED` events; registration only succeeds
  for `OPEN` events before the deadline.
- Dynamic fields, conditional visibility, required fields, team sizes, and
  duplicate participant identifiers are enforced server-side.
- Authenticated team leaders can read/update only their own registration and
  cannot edit locked fields or edit after the deadline/closure.
- Admin registration listing and `.xlsx` export work.
- Legacy `/api/events/*` endpoints still work.
- Confirmation-email errors do not undo a saved registration.

Record failures with the Postman request, response status/body, event status,
and relevant IDs. Do not include bearer tokens or passwords in shared reports.
