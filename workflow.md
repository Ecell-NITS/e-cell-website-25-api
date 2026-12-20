Dynamic Event Management System – Proposed Workflow
Part 1: Overall Workflow
1. Admin Dashboard
•	Admin opens /admin/events and views all existing events, their status, deadlines and registration counts.
•	Admin can create, edit, close or delete events and view/manage registrations.
2. Create a New Event
•	Admin clicks Add Event.
•	Admin has two default templates:
o	Solo Registration
o	Team Standard
•	Admin can select either template or create a completely new event with a different registration structure.
•	Admin enters event details such as title, poster, description, venue, event date, registration deadline, other relevant deadlines and WhatsApp group link.
3. Customize Registration Form
•	Admin can modify the selected template by adding, removing or editing fields.
•	Admin can save the modified form as a new reusable template.
•	Alternatively, admin can build a completely new registration form for a different event type.
•	Admin previews the form and clicks Create Event.
4. Automatic Website Integration
•	The created event automatically appears on the main website according to its status.
•	Participants click Register Now to access the event's registration page.
•	The registration form is automatically generated according to the structure configured by the admin.
5. Participant Registration
•	Participants fill in and submit the registration form.
•	The system validates the information, checks for duplicate registrations and saves the responses.
•	A confirmation email is sent with relevant event details and the WhatsApp group link.
•	Once a team successfully registers, its registration is displayed as Event Registered.
•	The team leader gets the permission to edit team details and manage team members after registration.
6. Registration Management
•	Admin can view registrations for each event from the dashboard.
•	Responses are displayed in a structured format.
•	Admin can manage registrations and export them to Excel.
________________________________________
Part 2: Technical Implementation Workflow
1. Database Design
Create three main collections/models:
•	EventTemplate: Stores reusable form templates, their fields and team configurations.
•	Event: Stores event details, deadlines, status and its registration form configuration.
•	EventRegistration: Stores participant details, team information and submitted form responses.
Each event will store its own copy of the form configuration so that modifying a reusable template later does not affect previously created events.
2. Backend API Development
Develop a centralized set of APIs:
Public APIs
•	GET /api/v2/events – Fetch available events.
•	GET /api/v2/events/:slug – Fetch event details and form configuration.
•	POST /api/v2/events/:slug/register – Submit a registration.
Admin APIs
•	Create, update and delete events.
•	Create, update and fetch templates.
•	Fetch registrations for individual events.
•	Export registration data.
Team APIs
•	Fetch registered team details.
•	Allow the team leader to update team information and members.
•	Verify that only the authorized team leader can make changes.
All admin and team management APIs will be protected using authentication and role-based authorization.
3. Dynamic Form Builder (Admin Side)
•	Build a reusable form builder where admins can add, remove and modify supported field types.
•	Allow configuration of field labels, input types, required status, options and conditional visibility.
•	Provide a live preview of the registration form.
•	Allow admins to save customized forms as reusable templates or use them only for the current event.
4. Dynamic Event Rendering (Frontend)
•	Create one reusable event details page using a dynamic route such as /events/[slug].
•	Fetch event details and its form configuration from the backend.
•	Use a reusable DynamicRegistrationForm component to generate the form based on the saved configuration.
•	Different events will display different forms without requiring separate frontend pages for each event.
5. Registration Processing (Backend)
When a participant submits the form:
•	Fetch the event and its saved form configuration.
•	Check event status, registration deadlines and other applicable restrictions.
•	Dynamically generate validation rules based on the configured fields.
•	Validate participant and team details.
•	Check duplicate registrations.
•	Save the registration in the database.
•	Send a confirmation email using Brevo.
•	Mark the team registration as registered.
6. Team Management
•	Display successfully registered events and their registration status to the team.
•	Provide a team management section for the team leader.
•	Allow the team leader to edit permitted team details and add, remove or update members.
•	Validate changes and update the database.
•	Ensure that only the team leader can modify their team's registration.
7. Admin Registration Management
•	Fetch registrations using the event ID.
•	Display responses dynamically according to the fields configured for that event.
•	Provide Excel export for registration data.
8. Main Website Integration
•	Connect the existing events section with the new public APIs.
•	Fetch and display events dynamically.
•	Ensure registration availability depends on event status and configured deadlines.
________________________________________
Part 3: Backend Architecture, Security & Implementation Guardrails
1. Role-Based Access Control (SuperAdmin Enforcement)
•	All `/api/v2/admin/*` endpoints (events, templates, registrations, export) must use `protect` and `restrictTo(Role.SUPERADMIN)` (`src/middlewares/authMiddleware.ts`) so role validity is verified against MongoDB on every request.
•	Regular `ADMIN` and `CLIENT` users must receive HTTP `403 Forbidden`.
2. Authentication & Team Leader Ownership
•	Unlike legacy `/api/events/*` routes, `POST /api/v2/events/:slug/register` and all `/api/v2/teams/*` endpoints must require user authentication (`protect`).
•	Store `leaderUserId` (linked to `User.id`) on `EventRegistration` during registration so team management endpoints can strictly verify `registration.leaderUserId === req.user.id`.
3. Database Indexing & Duplicate Member Prevention
•	In addition to `EventTemplate`, `Event`, and `EventRegistration`, include a normalized `EventRegistrationMember` collection (or indexed top-level fields) to enforce atomic duplicate prevention inside `prisma.$transaction`.
•	Store canonical top-level identifiers (`eventId`, `leaderUserId`, `leaderEmail`, `leaderPhone`, `teamName`) alongside the dynamic `responses` JSON so Prisma/MongoDB unique indexes (`[eventId, leaderEmail]`, `[eventId, memberPhone]`, `[eventId, memberEmail]`) remain enforceable.
4. Event Lifecycle & Post-Registration Edit Rules
•	Define explicit event statuses: `DRAFT`, `OPEN`, `CLOSED`, `ARCHIVED`. Public `GET /api/v2/events` must exclude `DRAFT` and `ARCHIVED` events.
•	Store `registrationType` (`SOLO` | `TEAM`), `minTeamSize`, `maxTeamSize`, and an optional `teamEditDeadline` on `Event`.
•	Mark fields as editable or locked in the form schema so team leaders can only modify permitted details/members before `teamEditDeadline` (or while registration edits are enabled).
5. Deterministic Conditional Visibility & Dynamic Validation
•	Represent conditional visibility rules using a shared declarative format (e.g. `{ dependsOn, operator, value }`) stored in `Event.formConfig`.
•	Both the frontend `DynamicRegistrationForm` and the backend runtime Zod validator must evaluate these conditions identically (e.g. skipping `required` validation when a field is hidden).
6. Request Size, Uploads & Dependencies
•	Increase the JSON body limit beyond the global `10kb` (`src/app.ts`) for `/api/v2` event/template creation routes (e.g. `256kb`) to accommodate complex form schemas and descriptions.
•	Existing `/api/upload/image` (`src/routes/upload.routes.ts`) only accepts images up to 5MB via Cloudinary; if dynamic forms need document/PDF uploads, add a dedicated file-upload endpoint or use URL fields.
•	Install an Excel generation library (e.g. `exceljs`) for backend `.xlsx` export, flattening dynamic `responses` columns in the exact order defined by `Event.formConfig`.
7. Reliability, Rate Limiting & Legacy Coexistence
•	Apply `rateLimiter` (`src/middlewares/rateLimiter.ts`) on `POST /api/v2/events/:slug/register`.
•	Keep Brevo confirmation email sending (`src/utils/email.ts`) inside a non-blocking `try/catch` after the database transaction commits so transient email errors do not fail valid registrations.
•	Keep existing legacy `/api/events/*` routes active until the frontend fully migrates to `/api/v2/events`.
________________________________________
Main Objective
To build a centralized and flexible event management system where admins can use the two default templates, customize and save new templates, or create entirely new registration forms for different event types. The system will dynamically handle event pages, registration forms, validation, team management and response management without requiring developers to build separate pages and APIs for every event.
 Caution:The admin means SuperAdmin here .Omly SuperAdmin should jhabe permission to this new dynamic feature that is integrated 
