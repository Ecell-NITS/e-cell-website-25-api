# Authentication Request Flow

This document follows authentication requests from Express ingress through
their route middleware, controller, database/external-service work, and final
response. Endpoints below are mounted under `/api/auth` by
[src/app.ts](./src/app.ts) and defined in
[src/routes/auth.routes.ts](./src/routes/auth.routes.ts).

For four throwaway test accounts and role setup, see
[testing.md](./testing.md). The persisted role values are `SUPERADMIN`,
`ADMIN`, and `CLIENT`.

## 1. Common request pipeline

```text
Postman / browser / frontend
  -> Express app
     -> Helmet
     -> CORS
     -> express.json({ limit: "10kb" })
     -> cookieParser()
     -> /api/auth router
        -> route-specific rate limiter, if configured
        -> protect / restrictTo, for protected routes
        -> controller
           -> Zod validation (where implemented)
           -> Prisma/MongoDB and/or external provider
           -> response, redirect, or next(error)
     -> global errorHandler (for errors passed to next)
```

The legacy auth JSON body limit is 10 KB. Bearer access tokens go in:

```http
Authorization: Bearer <accessToken>
```

Refresh tokens are not sent as bearer tokens. The API sets an HTTP-only
`refreshToken` cookie; Postman must keep and resend that cookie for refresh.

## 2. Route map

| Method and path | Route middleware | Handler |
|---|---|---|
| `POST /api/auth/send-otp` | Shared OTP limiter: 5 combined requests per IP per 15 minutes | `utils/Otp.sendOtp` |
| `POST /api/auth/verify-otp` | Shared OTP limiter: 5 combined requests per IP per 15 minutes | `utils/Otp.verifyOtp` |
| `POST /api/auth/checkEmail` | None | `controllers/auth/email.controller.checkEmail` |
| `POST /api/auth/register` | Registration limiter: 3 per IP per hour | `controllers/auth/register.controller.register` |
| `POST /api/auth/login` | Login limiter: 20 per IP per 15 minutes | `controllers/auth/login.controller.login` |
| `POST /api/auth/refresh` | Refresh cookie required; no `protect` middleware | `login.controller.refresh` |
| `POST /api/auth/logout` | Refresh cookie optional; no `protect` middleware | `login.controller.logout` |
| `POST /api/auth/forgot-password` | None | `password.controller.forgotPassword` |
| `POST /api/auth/reset-password` | None | `password.controller.resetPassword` |
| `GET /api/auth/google` | None | `google.controller.googleRedirect` |
| `GET /api/auth/google/callback` | Google OAuth callback | `google.controller.googleCallback` |
| `GET /api/auth/public-profile/:id` | Public | `profile.controller.getPublicProfile` |
| `GET /api/auth/me` | `protect` | `profile.controller.getMe` |
| `PATCH /api/auth/edit-profile` | `protect` | `profile.controller.updateProfile` |
| `PATCH /api/auth/update-password` | `protect` | `password.controller.updatePassword` |
| `DELETE /api/auth/delete-account` | `protect` | `profile.controller.deleteAccount` |
| `GET /api/auth/all-accounts` | `protect`, then ADMIN or SUPERADMIN | `profile.controller.getAllUsers` |

`protect` and `restrictTo` are from
[src/middlewares/authMiddleware.ts](./src/middlewares/authMiddleware.ts).
The `protect` middleware verifies the JWT, loads the current user from MongoDB,
and sets `req.user`; `restrictTo` then checks the database role.

## 3. Registration: OTP to new account

### Request path

```text
POST /api/auth/send-otp
  -> auth router's OTP limiter
  -> sendOtp
     -> generate 6-digit OTP
     -> delete previous OTPs for this email
     -> insert new Otp record in MongoDB
     -> attempt Brevo email
     -> 200 response

POST /api/auth/register
  -> auth router's registration limiter
  -> register
     -> registerSchema validates name/email/password
     -> find existing User by email
     -> find latest Otp for email
     -> check 5-minute age and compare submitted OTP
     -> bcrypt hash password (10 rounds)
     -> Prisma transaction:
          delete OTPs for email
          create User (role defaults to CLIENT, isVerified=true)
          create RefreshToken (expires in 30 days)
     -> sign access JWT
     -> set refreshToken cookie
     -> 201 response
```

### Send OTP request

```http
POST /api/auth/send-otp
Content-Type: application/json
```

```json
{
  "email": "new-user@example.test"
}
```

Expected response:

```json
{
  "message": "OTP sent successfully"
}
```

The handler logs the OTP to the backend console and tries to send it with
Brevo. A Brevo error is caught; the OTP record can still be created and the
handler can still respond `200`. The OTP is intended to expire after 5 minutes.

### Register request

Send the OTP in the registration request itself:

```http
POST /api/auth/register
Content-Type: application/json
```

```json
{
  "name": "Postman Client",
  "email": "new-user@example.test",
  "password": "TestOnly-2026!",
  "otp": "123456"
}
```

Expected: `201 Created`, `data.user.role` is `CLIENT`, and
`data.accessToken` is present. Registration also sets an HTTP-only
`refreshToken` cookie.

**Important:** Do not call `/api/auth/verify-otp` before `/api/auth/register`
if registration will use the same OTP. A successful verify request deletes the
OTP record; registration then cannot find it. For normal signup, request an OTP
and send it directly to `/register`.

Failure paths include `400` for an existing email, absent/expired/mismatched
OTP, or invalid signup data. Registration is limited to 3 attempts per IP per
hour.

## 4. Login

### Request path

```text
POST /api/auth/login
  -> auth router's login limiter
  -> login
     -> loginSchema validates email/password
     -> find User by email
     -> reject Google-only account password login
     -> bcrypt.compare submitted password
     -> sign access JWT (7 days; id, email, role)
     -> delete this user's previous refresh tokens
     -> create new RefreshToken (30 days)
     -> set HTTP-only refreshToken cookie
     -> return sanitized user and accessToken
```

Request:

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{
  "email": "new-user@example.test",
  "password": "TestOnly-2026!"
}
```

Expected: `200 OK`, `status: "success"`, `data.user`, and
`data.accessToken`. `data.user` includes the database role; the password is
omitted from the JSON response.

Incorrect credentials return `401`. A Google-only account receives `403` and
should use Google sign-in. Login allows 20 requests per IP per 15 minutes.

## 5. Refresh and logout

### Refresh access token

The browser/Postman cookie jar sends the cookie issued by registration or
login:

```text
POST /api/auth/refresh
Cookie: refreshToken=<httpOnly cookie>
  -> read cookie through cookieParser
  -> find RefreshToken in MongoDB and include its User
  -> reject missing, revoked, or expired token
  -> delete the used refresh token and expired tokens for that user
  -> sign a new access JWT (7 days)
  -> create a rotated refresh token (30 days)
  -> set replacement cookie and return accessToken
```

Expected: `200 OK` with `data.accessToken` and a replacement
`Set-Cookie: refreshToken=...`. The previous refresh token has been consumed;
use the new cookie for the next refresh. Missing/invalid cookies return `401`.

### Logout

```http
POST /api/auth/logout
Cookie: refreshToken=<current cookie>
```

If the cookie resolves to a stored token, the handler deletes all refresh
tokens belonging to that user, clears the cookie, and returns:

```json
{
  "status": "success",
  "message": "Logged out"
}
```

Logout does not require `protect`. It removes refresh tokens, but an already
issued access JWT is not individually revoked and remains usable until it
expires (or the user is deleted).

## 6. OTP verification and email lookup

### `POST /api/auth/verify-otp`

Request body:

```json
{
  "email": "new-user@example.test",
  "otp": "123456"
}
```

Flow: OTP limiter -> `verifyOtp` -> find the latest OTP record for the email
-> compare values -> delete the OTP -> respond `200` with
`"OTP verified successfully"`. Missing or mismatched codes return `400`.

The current `verifyOtp` handler does not call the shared expiry helper; the
5-minute expiry is checked by registration and password reset instead. A
successful verify consumes the code.

### `POST /api/auth/checkEmail`

Request body:

```json
{
  "email": "new-user@example.test"
}
```

Flow: `checkEmail` -> `prisma.user.findUnique` -> response `200`:

```json
{
  "exists": false,
  "message": "Email not found."
}
```

When found, `exists` is `true` and message is `"Email exists."`. This endpoint
is public and should only be used where the client needs this lookup behavior.

## 7. Forgot, reset, and update password

### Forgot password

```http
POST /api/auth/forgot-password
Content-Type: application/json
```

```json
{
  "email": "existing-user@example.test"
}
```

Flow: validate email -> find User -> if absent, return generic `200` message
without confirming account existence -> if present, delete prior OTPs, create
a new OTP, send reset email, return generic `200` response.

### Reset password

```http
POST /api/auth/reset-password
Content-Type: application/json
```

```json
{
  "email": "existing-user@example.test",
  "otp": "123456",
  "newPassword": "NewTestPassword-2026!"
}
```

Flow: validate body -> find OTP -> check equality and 5-minute expiry -> find
User -> bcrypt hash new password (12 rounds) -> update User -> delete used OTP
-> return `200` `"Password reset successful"`. Invalid/expired OTP returns
`400`; missing user returns `404`. The handler does not revoke existing
refresh tokens or already-issued access JWTs.

### Update password while logged in

```http
PATCH /api/auth/update-password
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{
  "currentPassword": "TestOnly-2026!",
  "newPassword": "NewTestPassword-2026!"
}
```

Flow: `protect` validates token and loads user -> validate request -> read
stored password -> bcrypt compare current password -> hash new password (12
rounds) -> update User -> return `200` `"Password updated"`. Wrong current
password returns `401`. This route is after `router.use(protect)`.
It does not revoke other sessions' refresh tokens or previously issued access
JWTs.

## 8. Google OAuth

1. Browser navigates to `GET /api/auth/google`.
2. `googleRedirect` builds Google's consent URL with the configured client ID,
   backend callback URL, `openid email profile` scopes, and a random `state`
   parameter; Express redirects the browser to Google.
3. Google redirects to `GET /api/auth/google/callback?code=...`.
4. `googleCallback` exchanges the code for Google tokens, fetches Google user
   information, then finds or creates the local MongoDB User. New Google users
   default to `CLIENT`.
5. Backend creates a 7-day access JWT and a 7-day refresh token, sets the
   refresh cookie, then redirects to:

   ```text
   {CLIENT_URL}/auth/google/callback?token=...&user=...
   ```

This flow requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`BACKEND_URL`, and `CLIENT_URL`. It is a browser redirect flow, not a regular
Postman JSON login. The current callback does not validate the returned OAuth
`state`; treat this as an implementation caveat during review.

## 9. Profile and account endpoints

These are also mounted under `/api/auth`.

- `GET /public-profile/:id`: public; fetches a limited profile by user ID.
- `GET /me`: protected; loads the current profile from MongoDB and returns
  `data.user`.
- `PATCH /edit-profile`: protected; updates the current user's profile.
  Supplying `role` from a CLIENT is rejected with `403`; role assignment for
  the four test accounts is described in [testing.md](./testing.md).
- `DELETE /delete-account`: protected; deletes the current user. Related
  records configured with cascade deletion may also be removed; use only a
  disposable test account.
- `GET /all-accounts`: protected and additionally requires `ADMIN` or
  `SUPERADMIN`; returns user records.

The user-admin routes under `/api/admin` are separate from `/api/auth`:
`GET /api/admin/users`, `PUT /api/admin/make-admin/:userId`, and
`PUT /api/admin/make-client/:userId` require a SuperAdmin. Dynamic event
management under `/api/v2/admin/*` also requires a SuperAdmin.

## 10. Postman end-to-end checks

1. **Signup:** `POST /api/auth/send-otp`, then `POST /api/auth/register` with
   the code. Expect `201`, role `CLIENT`, access token, and refresh cookie.
2. **Login:** `POST /api/auth/login`. Expect `200`; save `data.accessToken`.
3. **Protected route:** call `GET /api/auth/me` with the bearer token. Expect
   `200` and the matching user.
4. **Refresh:** call `POST /api/auth/refresh` while Postman sends the refresh
   cookie. Expect a new access token and rotated cookie.
5. **Logout:** call `POST /api/auth/logout` with the latest cookie. Expect
   `200`; a refresh attempt with the consumed cookie should fail with `401`.
6. **Access control:** try a protected profile route without a token (`401`),
   then with a valid token (`200`). Try `/api/auth/all-accounts` with CLIENT
   (`403`) and ADMIN/SUPERADMIN (`200`).
7. **Password:** use forgot/reset with a test account, then login with the new
   password. Separately test update-password with the old current password.
8. **Role refresh:** after changing a test user's `role` in MongoDB, log in
   again before testing endpoints that authorize from the JWT role.

Do not share OTPs, passwords, bearer tokens, refresh cookies, or OAuth callback
URLs containing access tokens in bug reports.
