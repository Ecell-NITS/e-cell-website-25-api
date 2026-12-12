# Swagger API Docs — Change Record

## 1. Purpose

The backend had 75 API operations and no written API docs. A new frontend developer, or a tester with Postman, had to read the route files to learn each path, body and status code.

The goal was one page that lists every endpoint, testable in a browser, and one JSON file that tools can import. The docs must stay correct by themselves: they are written next to the route they describe, so a route edit and its doc sit in the same file and the same review.
So that with a single import from the file the postman tests of all the endpoints can be set up easily.

## 2. Files changed


| # | File | Purpose of the change | Lines added |
| --- | --- | --- | --- |
| 1 | `src/config/swagger.ts` | **New.** Holds the spec: title, version, server URL, Bearer auth scheme and the 9 tags. Reads route files for `@openapi` blocks.
| 2 | `src/app.ts` | Mounts the docs page at `/api-docs` and the raw JSON at `/api-docs.json`, before the routes and before `errorHandler`.
| 3 | `src/routes/auth.routes.ts` | Documents signup, OTP, login, refresh, logout, password reset and profile routes. Says which routes need a token. 
| 4 | `src/routes/blog.routes.ts` | Documents blog create, edit, draft, like, publish and delete. Marks the two admin-only routes.
| 5 | `src/routes/recruitment.routes.ts` | Documents the tech and other recruitment forms, including the two admin list routes. 
| 6 | `src/routes/queryRoutes.ts` | Documents the contact form and the admin read, read-status and delete routes.
| 7 | `src/routes/events/treasureApply.routes.ts` | Documents the Treasure Hunt form: register, list, check and single.
| 8 | `src/routes/events/adovation.routes.ts` | Documents the Adovation form routes.
| 9 | `src/routes/events/bidwise.routes.ts` | Documents the BidWise form routes.
| 10 | `src/routes/events/businessHackathon.routes.ts` | Documents the Business Hackathon form routes.
| 11 | `src/routes/events/startupExpo.routes.ts` | Documents the Startup Expo form routes.
| 12 | `src/routes/newsletterRoutes.ts` | Documents subscribe, check-email, admin list and unsubscribe.
| 13 | `src/routes/adminRoutes.ts` | Documents the three SUPERADMIN routes: list users, make admin, make client.
| 14 | `src/routes/comment.routes.ts` | Documents the comment create and delete routes.
| 15 | `src/routes/upload.routes.ts` | Documents the image upload route and its multipart body. 
| 16 | `src/routes/userRoutes.ts` | Documents the logged-in dashboard route.


## 3. How the docs work

1. `swagger-jsdoc` reads the `apis` globs in `src/config/swagger.ts`:
   - `./src/routes/**/*.ts` for `npm run dev`
   - `./dist/src/routes/**/*.js` for the built app
   Both are listed so the docs also work in production builds.
2. It joins every `@openapi` YAML block into one OpenAPI 3.0.3 object.
3. `app.ts` serves that object in two ways:
   - `/api-docs` — the Swagger UI page, for people reference for one view of the api endpoints.
   - `/api-docs.json` — the same object as JSON, for Postman, codegen or tests.

## 4. What each doc block says

Every block keeps the same small shape:

- `tags` — the group, one of the 9 tags.
- `summary` — one short line.
- `security` — `bearerAuth` only on routes that need a token.
- `requestBody` or `parameters` — only the fields the validator reads.
- `responses` — short descriptions, with the real status codes.

Shared schemas were not used. Each block stands alone. A reader opens one route file and sees the full contract without jumping to another file. The cost is some repeated text; the benefit is that the docs survive a route being moved.