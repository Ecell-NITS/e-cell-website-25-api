# Dynamic Event Registration API

Base URL below assumes the backend host is already configured.

Protected endpoints require:

```http
Authorization: Bearer <access-token>
Content-Type: application/json
```

## 1. List events

```http
GET /api/v2/events
```

Public. Optional query: `?status=OPEN` or `?status=CLOSED`. Without a valid
status filter, returns both statuses.

**Response**

```json
{
  "status": "success",
  "count": 1,
  "data": {
    "events": [
      {
        "id": "event-id",
        "title": "Event name",
        "slug": "event-name",
        "posterUrl": "https://example.com/poster.jpg",
        "status": "OPEN",
        "registrationType": "TEAM",
        "minTeamSize": 2,
        "maxTeamSize": 5,
        "allowTeamEdit": true,
        "formConfig": {
          "fields": [],
          "memberFields": []
        }
      }
    ]
  }
}
```

Event objects also include the event description, dates/deadlines, venue,
tagline, other deadlines, creation date, and `_count.registrations`.

## 2. Get event details and the current user's registration

```http
GET /api/v2/events/:slug
```

Public. Send a bearer token optionally; when authenticated, the response
includes the caller's registration if they are the team leader.

**Response**

```json
{
  "status": "success",
  "data": {
    "event": {
      "id": "event-id",
      "title": "Event name",
      "slug": "event-name",
      "posterUrl": "https://example.com/poster.jpg",
      "status": "OPEN",
      "registrationType": "TEAM",
      "minTeamSize": 2,
      "maxTeamSize": 5,
      "allowTeamEdit": true,
      "formConfig": {
        "fields": [],
        "memberFields": []
      }
    },
    "myRegistration": null
  }
}
```

`myRegistration` is `null` if the logged-in user has not registered as leader.

## 3. Register for an event

```http
POST /api/v2/events/:slug/register
```

Authenticated user required. The `leaderEmail` must match the authenticated
account email.

**Request body**

```json
{
  "leaderName": "Team Leader",
  "leaderEmail": "leader@example.com",
  "leaderPhone": "9100000001",
  "teamName": "Team Example",
  "responses": {
    "collegeType": "other",
    "collegeName": "Example Institute",
    "consent": true
  },
  "teamMembers": [
    {
      "name": "Team Member",
      "phone": "9200000001",
      "email": "member@example.com"
    }
  ]
}
```

`responses` keys must match `event.formConfig.fields`; each member object's
keys must match `event.formConfig.memberFields`. `teamName` is required for
`TEAM` events. `teamMembers` must satisfy the event's team-size limits,
including the leader. For `SOLO`, send an empty `teamMembers` array or omit it.

**Success response (`201`)**

```json
{
  "status": "success",
  "message": "Registration submitted successfully!",
  "data": {
    "registration": {
      "id": "registration-id",
      "eventId": "event-id",
      "leaderUserId": "user-id",
      "leaderName": "Team Leader",
      "leaderEmail": "leader@example.com",
      "leaderPhone": "9100000001",
      "teamName": "Team Example",
      "status": "REGISTERED",
      "responses": {},
      "teamMembers": [],
      "createdAt": "2026-12-17T00:00:00.000Z",
      "updatedAt": "2026-12-17T00:00:00.000Z"
    }
  }
}
```

## 4. Get the signed-in leader's registrations

```http
GET /api/v2/teams/me/registrations
```

Authenticated. Returns registrations where the signed-in user is the team
leader. Team members who are not the leader cannot use this endpoint to see
the team's registration.

**Response**

```json
{
  "status": "success",
  "count": 1,
  "data": {
    "registrations": [
      {
        "id": "registration-id",
        "eventId": "event-id",
        "leaderName": "Team Leader",
        "leaderEmail": "leader@example.com",
        "leaderPhone": "9100000001",
        "teamName": "Team Example",
        "status": "REGISTERED",
        "responses": {},
        "teamMembers": [],
        "event": {
          "id": "event-id",
          "title": "Event name",
          "slug": "event-name",
          "posterUrl": "https://example.com/poster.jpg",
          "status": "OPEN",
          "allowTeamEdit": true
        }
      }
    ]
  }
}
```

## 5. Get one team registration

```http
GET /api/v2/teams/:registrationId
```

Authenticated team leader only. A different user gets `403`.

**Response**

```json
{
  "status": "success",
  "data": {
    "registration": {
      "id": "registration-id",
      "eventId": "event-id",
      "leaderName": "Team Leader",
      "leaderEmail": "leader@example.com",
      "leaderPhone": "9100000001",
      "teamName": "Team Example",
      "status": "REGISTERED",
      "responses": {},
      "teamMembers": [],
      "event": {
        "id": "event-id",
        "title": "Event name",
        "slug": "event-name",
        "posterUrl": "https://example.com/poster.jpg",
        "allowTeamEdit": true
      }
    }
  }
}
```

## 6. Edit the leader's team registration

```http
PUT /api/v2/teams/:registrationId
```

Authenticated team leader only. Send the updated registration state:

```json
{
  "leaderName": "Updated Leader Name",
  "leaderEmail": "leader@example.com",
  "leaderPhone": "9100000001",
  "teamName": "Updated Team Name",
  "responses": {
    "collegeType": "other",
    "collegeName": "Updated Institute",
    "consent": true
  },
  "teamMembers": [
    {
      "name": "Updated Member",
      "phone": "9200000001",
      "email": "member@example.com"
    }
  ]
}
```

The leader email cannot be changed. Fields marked `editable: false` in the
event's form configuration cannot be changed. Editing is allowed only while
the registration is `REGISTERED`, `allowTeamEdit` is true, the event is `OPEN`,
and the edit deadline has not passed. The edit deadline is
`teamEditDeadline`, or `registrationDeadline` if no team edit deadline is set.

**Success response**

```json
{
  "status": "success",
  "message": "Team registration updated successfully",
  "data": {
    "registration": {
      "id": "registration-id",
      "leaderName": "Updated Leader Name",
      "leaderEmail": "leader@example.com",
      "leaderPhone": "9100000001",
      "teamName": "Updated Team Name",
      "status": "REGISTERED",
      "responses": {},
      "teamMembers": []
    }
  }
}
```

## 7. SuperAdmin access

All `/api/v2/admin/*` endpoints require a bearer token for a user with the
`SUPERADMIN` role. Other roles receive `403`; missing/invalid tokens receive
`401`. This guide covers event APIs only, not account registration or login.

## 8. Templates

### List templates

```http
GET /api/v2/admin/templates
```

SuperAdmin only. Ensures the default templates exist, then returns:

```json
{
  "status": "success",
  "count": 2,
  "data": {
    "templates": [
      {
        "id": "template-id",
        "name": "Team Standard",
        "slug": "team-standard",
        "isSystem": true,
        "registrationType": "TEAM",
        "minTeamSize": 2,
        "maxTeamSize": 5,
        "formConfig": {
          "fields": [],
          "memberFields": []
        }
      }
    ]
  }
}
```

Default slugs are `team-standard` and `solo-registration`. The solo template
uses `registrationType: "SOLO"` and team sizes of 1.

### Create a template

```http
POST /api/v2/admin/templates
```

SuperAdmin only.

```json
{
  "name": "Startup Team",
  "slug": "startup-team",
  "description": "Startup event registration",
  "registrationType": "TEAM",
  "minTeamSize": 2,
  "maxTeamSize": 4,
  "formConfig": {
    "fields": [
      {
        "key": "collegeType",
        "label": "College type",
        "type": "select",
        "required": true,
        "editable": false,
        "options": ["nit_silchar", "other"]
      },
      {
        "key": "collegeName",
        "label": "College name",
        "type": "text",
        "required": true,
        "visibility": {
          "dependsOn": "collegeType",
          "operator": "equals",
          "value": "other"
        }
      }
    ],
    "memberFields": [
      {
        "key": "name",
        "label": "Member name",
        "type": "text",
        "required": true
      },
      {
        "key": "phone",
        "label": "Member phone",
        "type": "tel",
        "required": true
      }
    ]
  }
}
```

Required: `name`, `formConfig`. `slug`, `description`, registration type, and
team sizes are optional; defaults are `TEAM`, min 1, max 5. Slugs must be
lowercase with letters, digits, or hyphens; the server makes them unique.
`SOLO` templates use team sizes of 1.

Field types: `text`, `email`, `tel`, `number`, `textarea`, `select`, `url`,
`checkbox`, `date`. Visibility operators: `equals`, `not_equals`, `in`,
`not_empty`. Select fields need `options`; field keys must be unique within
their group.

**Response (`201`)**

```json
{
  "status": "success",
  "message": "Template created successfully",
  "data": {
    "template": {
      "id": "template-id",
      "name": "Startup Team",
      "slug": "startup-team",
      "formConfig": {
        "fields": [],
        "memberFields": []
      }
    }
  }
}
```

### Update a template

```http
PATCH /api/v2/admin/templates/:id
```

SuperAdmin only. Send any subset of `name`, `description`, `registrationType`,
`minTeamSize`, `maxTeamSize`, and `formConfig`.

```json
{
  "name": "Updated Startup Team",
  "maxTeamSize": 5
}
```

Returns `200` with `data.template`. Setting `registrationType` to `SOLO`
forces both sizes to 1. `maxTeamSize` must be at least `minTeamSize`.

### Delete a template

```http
DELETE /api/v2/admin/templates/:id
```

SuperAdmin only. System templates cannot be deleted (`400`).

```json
{
  "status": "success",
  "message": "Template deleted successfully"
}
```

## 9. Admin event management

### List events

```http
GET /api/v2/admin/events
GET /api/v2/admin/events?status=OPEN
```

SuperAdmin only. Optional status: `DRAFT`, `OPEN`, `CLOSED`, or `ARCHIVED`.
Returns `{ "status": "success", "count": 1, "data": { "events": [] } }`.
Each event includes its fields and `_count.registrations`. An invalid status
returns `400`.

### Create an event

```http
POST /api/v2/admin/events
```

SuperAdmin only. Use either `templateId` or a custom `formConfig`.

```json
{
  "title": "Startup Weekend",
  "slug": "startup-weekend",
  "tagline": "Build a startup",
  "description": "Event description with at least ten characters.",
  "posterUrl": "https://example.com/poster.jpg",
  "venue": "Online",
  "eventDate": "2027-04-10T09:00:00.000Z",
  "registrationDeadline": "2027-04-01T23:59:59.000Z",
  "teamEditDeadline": "2027-04-02T23:59:59.000Z",
  "otherDeadlines": [
    {
      "label": "Submission",
      "date": "2027-04-05"
    }
  ],
  "whatsappLink": "https://chat.whatsapp.com/example",
  "emailSubject": "Registration confirmation",
  "emailHtmlTemplate": "<p>Thanks for registering</p>",
  "status": "DRAFT",
  "registrationType": "TEAM",
  "minTeamSize": 2,
  "maxTeamSize": 4,
  "allowTeamEdit": true,
  "templateId": "template-id",
  "saveAsTemplate": false,
  "newTemplateName": "Saved template"
}
```

`title` and `description` are required. If using a template, `formConfig` and
registration settings can be inherited. If not using a template, provide
`formConfig`. `saveAsTemplate: true` requires `newTemplateName`. Poster upload
is a separate `POST /api/upload/image` request (see below); put its returned
URL in `posterUrl`.

**Response (`201`)**

```json
{
  "status": "success",
  "message": "Event created successfully",
  "data": {
    "event": {
      "id": "event-id",
      "slug": "startup-weekend",
      "status": "DRAFT",
      "formConfig": {
        "fields": [],
        "memberFields": []
      }
    },
    "createdTemplate": null
  }
}
```

When `saveAsTemplate` is true, `createdTemplate` contains the new template.
The event stores a copy of the selected template's form configuration.

### Get one admin event

```http
GET /api/v2/admin/events/:id
```

SuperAdmin only. Returns `200` with `{ "status": "success", "data": {
"event": {} } }`; event includes `_count.registrations`. Missing ID returns
`404`.

### Update an event

```http
PATCH /api/v2/admin/events/:id
```

SuperAdmin only. Partial update; send fields to change, for example:

```json
{
  "status": "OPEN",
  "posterUrl": "https://example.com/new-poster.jpg",
  "allowTeamEdit": true,
  "registrationDeadline": "2027-04-01T23:59:59.000Z"
}
```

Updatable fields include event details, poster URL, dates/deadlines, status,
registration type/team sizes, edit setting, and `formConfig`. Returns `200`
with `data.event`.

### Delete an event

```http
DELETE /api/v2/admin/events/:id
```

SuperAdmin only. Deletes the event and its related registrations.

```json
{
  "status": "success",
  "message": "Event deleted successfully"
}
```

## 10. Poster image upload

```http
POST /api/upload/image
Authorization: Bearer <access-token>
Content-Type: multipart/form-data
```

Send the file in multipart field `image`. Maximum size is 5 MB; only image
MIME types are accepted. The API uploads to Cloudinary and returns:

```json
{
  "message": "Image uploaded successfully",
  "data": {
    "url": "https://res.cloudinary.com/..."
  }
}
```

Use `data.url` as `posterUrl` when creating or updating the event. The file is
not sent inside the event JSON request.

## 11. Admin registration management and export

All endpoints below require a SuperAdmin bearer token.

### List registrations for an event

```http
GET /api/v2/admin/events/:id/registrations
GET /api/v2/admin/events/:id/registrations?search=Postman
```

Returns `200`:

```json
{
  "status": "success",
  "count": 1,
  "data": {
    "event": {
      "id": "event-id",
      "title": "Startup Weekend",
      "slug": "startup-weekend",
      "registrationType": "TEAM",
      "formConfig": {
        "fields": [],
        "memberFields": []
      }
    },
    "registrations": []
  }
}
```

Optional `search` filters serialized registration data case-insensitively.

### Delete a registration

```http
DELETE /api/v2/admin/events/:id/registrations/:registrationId
```

Both IDs must match. Returns `200` with
`{ "status": "success", "message": "Registration deleted successfully" }`.
Deleting again returns `404`.

### Export registrations

```http
GET /api/v2/admin/events/:id/registrations/export
```

Returns an Excel `.xlsx` file, not JSON. Use a blob/file download in the
frontend. The response includes a `Content-Disposition` filename ending in
`-registrations.xlsx`.

## 12. Registration modes and request limits

- `TEAM`: team member count plus leader must be within event min/max sizes.
- `SOLO`: no team name or additional members; send `teamMembers: []` or omit
  it.
- Only `OPEN` events accept registrations, and only before the registration
  deadline.
- Dynamic registration is limited to 30 requests per authenticated user per
  15 minutes; excess requests return `429`.
- V2 JSON request bodies are limited to 256 KB; oversized requests return
  `413`.

## 13. Legacy coexistence check from the test plan

This is a legacy endpoint, not part of dynamic events v2:

```http
POST /api/events/adovation/check
Content-Type: application/json
```

```json
{
  "email": "legacy-smoke-unique@example.test"
}
```

For an email with no matching legacy application, it returns `200` with JSON
`null`. The dynamic event frontend does not need this endpoint.

## Errors to handle

- `400`: Invalid form values, duplicate participant details, closed registration,
  or edit not allowed. Validation responses may include `errors` with `field`
  and `message`.
- `401`: Missing or invalid login token.
- `403`: User does not have the required SuperAdmin role or is not the
  registration's team leader.
- `404`: Event or registration does not exist.
- `413`: Request body exceeds the allowed size.
- `429`: Registration rate limit exceeded.
