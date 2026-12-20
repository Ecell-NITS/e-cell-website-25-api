# Dynamic Event Registration API (v2)

Base API prefix:

- Public event routes: `/api/v2/events`
- Team/participant routes: `/api/v2/teams`
- SuperAdmin routes: `/api/v2/admin`

Protected requests use:

```http
Authorization: Bearer <access-token>
Content-Type: application/json
```

Standard success shape:

```json
{
  "status": "success",
  "data": {}
}
```

Standard error shape:

```json
{
  "status": "error",
  "message": "Human-readable error"
}
```

Schema validation errors may add:

```json
{
  "errors": [
    {
      "field": "leaderPhone",
      "message": "Leader phone must be a valid 10-digit number"
    }
  ]
}
```

## Shared concepts

### Poster upload

There is no dedicated poster-upload field or multipart event creation endpoint. To add an event poster:

1. Upload the image with `POST /api/upload/image`.
2. Send the returned `data.url` as `posterUrl` when creating or updating the event.

**Upload request**

```http
POST /api/upload/image
Authorization: Bearer <access-token>
Content-Type: multipart/form-data
```

Multipart field name: `image`

Limits:

- Maximum file size: 5 MB
- Accepted MIME type: images only
- Stored in the Cloudinary `ecell-blogs` folder
- Returned image format: WebP

**Upload output**

```json
{
  "message": "Image uploaded successfully",
  "data": {
    "url": "https://res.cloudinary.com/.../poster.webp"
  }
}
```

Then use that URL in `POST /api/v2/admin/events` or `PATCH /api/v2/admin/events/:id`:

```json
{
  "posterUrl": "https://res.cloudinary.com/.../poster.webp"
}
```

The event validator requires `posterUrl` to be a valid URL.

### Event statuses

- `DRAFT`: Hidden from public event APIs.
- `OPEN`: Accepts registrations.
- `CLOSED`: Publicly visible but not registrable.
- `ARCHIVED`: Hidden from public event APIs.

### Registration types

- `SOLO`: No additional team members.
- `TEAM`: The leader plus `1 + teamMembers.length` people must fit `minTeamSize` and `maxTeamSize`.

Team size limits include the leader.

### Form configuration

```json
{
  "fields": [],
  "memberFields": []
}
```

Each form field can contain:

```json
{
  "key": "collegeType",
  "label": "College Type",
  "type": "text",
  "required": true,
  "editable": true,
  "placeholder": "Select a college",
  "options": [],
  "minLength": 1,
  "maxLength": 100,
  "pattern": "^[A-Za-z]+$",
  "visibility": {
    "dependsOn": "collegeType",
    "operator": "equals",
    "value": "other"
  }
}
```

Supported field types:

- `text`
- `email`
- `tel`
- `number`
- `textarea`
- `select`
- `url`
- `checkbox`
- `date`

Supported visibility operators:

- `equals`
- `not_equals`
- `in`
- `not_empty`

Submit dynamic top-level values through `responses`. Submit additional people through `teamMembers`. Member fields use `memberFields`.

---

# Public event routes

## 1. List public events

**Request**

```http
GET /api/v2/events
```

**Access**

- Public
- Authentication is optional and does not change this endpoint's public event result.

**Optional query**

```text
status=OPEN
status=CLOSED
```

If no valid status is supplied, both `OPEN` and `CLOSED` events are returned.

**Output**

```json
{
  "status": "success",
  "count": 2,
  "data": {
    "events": []
  }
}
```

Each event includes its public metadata, status, registration limits, `allowTeamEdit`, `formConfig`, and `_count.registrations`.

---

## 2. Get event details

**Request**

```http
GET /api/v2/events/:slug
```

**Access**

- Public
- Optional bearer token

**Input**

- `slug`: Event URL slug
- Optional `Authorization: Bearer <token>`

**Output**

```json
{
  "status": "success",
  "data": {
    "event": {},
    "myRegistration": null
  }
}
```

`myRegistration` is included for a valid logged-in user only when that user is the team leader for a registration on this event. `DRAFT` and `ARCHIVED` events return `404`.

---

## 3. Register for an event

**Request**

```http
POST /api/v2/events/:slug/register
```

**Access**

- Authenticated user
- Maximum 30 registration requests per 15 minutes per user/IP

**Input**

```json
{
  "leaderName": "Postman Leader",
  "leaderEmail": "leader@example.test",
  "leaderPhone": "9100000001",
  "teamName": "Postman Team",
  "responses": {
    "collegeType": "other",
    "collegeName": "Example Institute",
    "consent": true
  },
  "teamMembers": [
    {
      "name": "Postman Member",
      "phone": "9200000001",
      "email": "member@example.test"
    }
  ]
}
```

**Frontend rules**

- `leaderName`, `leaderPhone`, `teamName`, `responses`, and `teamMembers` are validated by the event's dynamic form configuration.
- `leaderPhone` must be exactly 10 digits.
- `leaderEmail` must match the logged-in account email after trimming and lowercasing. It should not be presented as editable or, at minimum, must be sent with the account email.
- If `leaderName` or `leaderEmail` is omitted, the backend falls back to the authenticated account.
- `teamName` is required for `TEAM` events.
- Team size includes the leader.
- Member phone and email values must be unique inside the team.
- A phone or email cannot be reused by another team for the same event.
- `SOLO` registrations must not send `teamMembers`.
- For `TEAM` registrations, `teamMembers.length + 1` must be within the event limits.
- Registration requires the event to be `OPEN` and before `registrationDeadline`.

**Output**

```json
{
  "status": "success",
  "message": "Registration submitted successfully!",
  "data": {
    "registration": {}
  }
}
```

The registration record contains `id`, leader details, team name, `status`, `responses`, `teamMembers`, and timestamps.

---

# Team/participant routes

## 4. List current user's registrations

**Request**

```http
GET /api/v2/teams/me/registrations
```

**Access**

- Authenticated user
- Returns only registrations where the user is the leader

**Input**

- Bearer token only

**Output**

```json
{
  "status": "success",
  "count": 1,
  "data": {
    "registrations": []
  }
}
```

Each registration includes a selected event summary.

---

## 5. Get one own registration

**Request**

```http
GET /api/v2/teams/:registrationId
```

**Access**

- Authenticated team leader only
- Another leader receives `403`

**Input**

- `registrationId`: Dynamic event registration ID

**Output**

```json
{
  "status": "success",
  "data": {
    "registration": {}
  }
}
```

The registration includes its event summary.

---

## 6. Update an own registration

**Request**

```http
PUT /api/v2/teams/:registrationId
```

**Access**

- Authenticated team leader only
- Another leader receives `403`

**Input**

Use the full registration state:

```json
{
  "leaderName": "Postman Leader Updated",
  "leaderEmail": "leader@example.test",
  "leaderPhone": "9100000001",
  "teamName": "Postman Team Updated",
  "responses": {},
  "teamMembers": []
}
```

**Edit conditions**

- Registration status must remain `REGISTERED`.
- Event `allowTeamEdit` must be `true`.
- Event status must be `OPEN`.
- Editing must occur before `teamEditDeadline`, or `registrationDeadline` when no team-edit deadline exists.
- `leaderEmail` cannot be changed after registration.
- Fields with `editable: false` cannot be changed in `responses`.
- Member fields with `editable: false` cannot be changed.
- Existing locked values are preserved when omitted or submitted unchanged.
- Team-size, duplicate, and dynamic-form validations are reapplied.

**Output**

```json
{
  "status": "success",
  "message": "Team registration updated successfully",
  "data": {
    "registration": {}
  }
}
```

The backend replaces member and email indexes transactionally and returns the updated registration.

---

# SuperAdmin routes

Every route in this section requires:

```http
Authorization: Bearer <access-token>
```

The authenticated user must have `role: SUPERADMIN`. Missing or invalid authentication returns `401`; insufficient role returns `403`.

## 7. List templates

**Request**

```http
GET /api/v2/admin/templates
```

**Output**

```json
{
  "status": "success",
  "count": 1,
  "data": {
    "templates": []
  }
}
```

Calling this endpoint also ensures default system templates exist.

---

## 8. Create a template

**Request**

```http
POST /api/v2/admin/templates
```

**Input**

```json
{
  "name": "General Hackathon",
  "slug": "general-hackathon",
  "description": "Standard team registration",
  "registrationType": "TEAM",
  "minTeamSize": 2,
  "maxTeamSize": 5,
  "formConfig": {
    "fields": [],
    "memberFields": []
  }
}
```

**Frontend rules**

- `name` must have at least 2 characters.
- Optional `slug` must be lowercase alphanumeric with hyphens.
- `registrationType` is `SOLO` or `TEAM`; it defaults to `TEAM`.
- `minTeamSize` and `maxTeamSize` must be between 1 and 20.
- `maxTeamSize` must be greater than or equal to `minTeamSize`.
- Duplicate form keys are rejected.

**Output:** `201` with `{ template }`.

---

## 9. Update a template

**Request**

```http
PATCH /api/v2/admin/templates/:id
```

**Input**

```json
{
  "name": "Updated Hackathon",
  "description": "Updated description",
  "registrationType": "TEAM",
  "minTeamSize": 2,
  "maxTeamSize": 6,
  "formConfig": {
    "fields": [],
    "memberFields": []
  }
}
```

All fields are optional. Switching to `SOLO` forces min and max team size to `1`.

**Output:** `200` with `{ template }`.

---

## 10. Delete a template

**Request**

```http
DELETE /api/v2/admin/templates/:id
```

**Output**

```json
{
  "status": "success",
  "message": "Template deleted successfully"
}
```

System/default templates cannot be deleted.

---

## 11. List events for admin

**Request**

```http
GET /api/v2/admin/events
```

**Optional query**

```text
status=DRAFT
status=OPEN
status=CLOSED
status=ARCHIVED
```

**Output**

```json
{
  "status": "success",
  "count": 1,
  "data": {
    "events": []
  }
}
```

Admin events include the complete event record and `_count.registrations`.

---

## 12. Create an event

**Request**

```http
POST /api/v2/admin/events
```

**Input**

```json
{
  "title": "Annual Hackathon",
  "slug": "annual-hackathon",
  "tagline": "Build, pitch, repeat",
  "description": "Detailed event description",
  "posterUrl": "https://example.com/poster.jpg",
  "venue": "Main Auditorium",
  "eventDate": "2026-03-10T10:00:00+05:30",
  "registrationDeadline": "2026-03-08T23:59:59+05:30",
  "teamEditDeadline": "2026-03-09T23:59:59+05:30",
  "otherDeadlines": [
    {
      "label": "Submission",
      "date": "2026-03-10"
    }
  ],
  "whatsappLink": "https://chat.whatsapp.com/example",
  "emailSubject": "Registration confirmed",
  "emailHtmlTemplate": "<p>Thank you for registering</p>",
  "status": "DRAFT",
  "registrationType": "TEAM",
  "minTeamSize": 2,
  "maxTeamSize": 5,
  "allowTeamEdit": true,
  "templateId": "optional-template-id",
  "formConfig": {
    "fields": [],
    "memberFields": []
  },
  "saveAsTemplate": false,
  "newTemplateName": "Optional template name"
}
```

**Frontend rules**

- `title` must have at least 2 characters.
- `description` must have at least 10 characters.
- Provide either `templateId` or custom `formConfig`.
- If `templateId` is used, missing registration settings are inherited from the template.
- Slugs are lowercase, unique, and generated from the title when omitted.
- ISO date strings are recommended.
- Switching to `SOLO` forces team sizes to `1`.
- `saveAsTemplate=true` requires `newTemplateName`.
- Valid status values are `DRAFT`, `OPEN`, `CLOSED`, and `ARCHIVED`.

**Output:** `201` with `{ event, createdTemplate }`.

---

## 13. Get one event for admin

**Request**

```http
GET /api/v2/admin/events/:id
```

**Output**

```json
{
  "status": "success",
  "data": {
    "event": {}
  }
}
```

The event includes `_count.registrations`.

---

## 14. Update an event

**Request**

```http
PATCH /api/v2/admin/events/:id
```

**Input**

All fields are optional. Send only fields that should change:

```json
{
  "title": "Updated Event Name",
  "tagline": "Updated tagline",
  "description": "Updated event description",
  "posterUrl": "https://example.com/new-poster.jpg",
  "venue": "New venue",
  "eventDate": "2026-03-11T10:00:00+05:30",
  "registrationDeadline": "2026-03-09T23:59:59+05:30",
  "teamEditDeadline": "2026-03-10T23:59:59+05:30",
  "otherDeadlines": [],
  "whatsappLink": "https://chat.whatsapp.com/example",
  "emailSubject": "Updated subject",
  "emailHtmlTemplate": "<p>Updated email</p>",
  "status": "OPEN",
  "registrationType": "TEAM",
  "minTeamSize": 2,
  "maxTeamSize": 6,
  "allowTeamEdit": true,
  "formConfig": {
    "fields": [],
    "memberFields": []
  }
}
```

Use `null` for optional fields in update requests when clearing values is required.

**Output**

```json
{
  "status": "success",
  "message": "Event updated successfully",
  "data": {
    "event": {}
  }
}
```

---

## 15. Delete an event

**Request**

```http
DELETE /api/v2/admin/events/:id
```

Deleting an event cascades to its registrations and registration indexes.

**Output**

```json
{
  "status": "success",
  "message": "Event deleted successfully"
}
```

---

## 16. List/search registrations for an event

**Request**

```http
GET /api/v2/admin/events/:id/registrations
```

**Optional query**

```text
search=leader@example.test
```

Search is a case-insensitive string search across the serialized registration record.

**Output**

```json
{
  "status": "success",
  "count": 1,
  "data": {
    "event": {
      "id": "event-id",
      "title": "Event title",
      "slug": "event-slug",
      "registrationType": "TEAM",
      "formConfig": {}
    },
    "registrations": []
  }
}
```

This endpoint exposes leader and member data to SuperAdmins.

---

## 17. Delete an event registration

**Request**

```http
DELETE /api/v2/admin/events/:id/registrations/:registrationId
```

Both IDs must belong to the same event.

**Output**

```json
{
  "status": "success",
  "message": "Registration deleted successfully"
}
```

Deleting a registration also removes its cascading member and email index records.

---

## 18. Export registrations as Excel

**Request**

```http
GET /api/v2/admin/events/:id/registrations/export
```

**Output**

- `200 OK`
- `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- `Content-Disposition: attachment; filename="<event-slug>-registrations.xlsx"`
- Binary `.xlsx` response

The workbook includes registration ID, status, registration time, team name for team events, leader details, dynamic form responses, and member fields.

---

# Registration state behavior

## Registration lifecycle

Registration status values:

- `REGISTERED`
- `CANCELLED`

Participants cannot currently cancel or change status through the dynamic team endpoints. `CANCELLED` registrations remain blocked from team editing.

## Duplicate prevention

For a dynamic event, the backend prevents:

- The same account from registering twice.
- The same leader email from registering twice.
- A participant phone in another registration.
- A participant email in another registration.
- Duplicate phone or email values inside the same team.

## Locked fields

During team editing:

- Top-level fields with `editable: false` cannot differ from the saved value.
- Member fields with `editable: false` cannot differ from the saved member value.
- The leader email cannot differ from the saved account email.

## Important frontend integration notes

1. Fetch event details before rendering the form.
2. Use `event.formConfig.fields` for top-level fields.
3. Use `event.formConfig.memberFields` for the team-member form.
4. Use `event.registrationType`, `minTeamSize`, and `maxTeamSize` to enforce UI limits.
5. Hide or disable registration controls unless `event.status === "OPEN"`.
6. Before rendering edit controls, check `allowTeamEdit`, status, and `teamEditDeadline`.
7. Send the account email as `leaderEmail`; the backend rejects mismatched leader emails.
8. Render `validation.errors` by `field` for field-level feedback.
9. Treat `401` as session/authentication failure and `403` as authorization failure.
10. For Excel export, handle the response as a Blob and use the `Content-Disposition` filename.
