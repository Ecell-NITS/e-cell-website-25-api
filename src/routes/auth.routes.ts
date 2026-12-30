import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { protect, restrictTo } from '../middlewares/authMiddleware';
import { Role } from '@prisma/client';
import { sendOtp, verifyOtp } from '../utils/Otp'; // Import OTP utilities

// Import from controllers
import * as registerController from '../controllers/auth/register.controller';
import * as loginController from '../controllers/auth/login.controller';
import * as passwordController from '../controllers/auth/password.controller';
import * as profileController from '../controllers/auth/profile.controller';
import * as googleController from '../controllers/auth/google.controller';
import { checkEmail } from '../controllers/auth/email.controller';

const router = Router();

// Stricter rate limiting for different endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  message: 'Too many requests from this IP, please try again later',
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Only 5 OTP requests per 15 min (reduced from 20)
  message: 'Too many OTP requests, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // Only 3 registration attempts per hour (reduced from 10)
  message: 'Too many registration attempts, please try again later',
});

// --- OTP Routes ---
// User hits this FIRST to get the code
/**
 * @openapi
 * /api/auth/send-otp:
 *   post:
 *     tags: [Auth]
 *     summary: Send a 6-digit OTP to an email
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: OTP generated. Send mail may fail silently, OTP is still saved. }
 *       429: { description: Too many OTP requests }
 */
router.post('/send-otp', otpLimiter, sendOtp);
/**
 * @openapi
 * /api/auth/verify-otp:
 *   post:
 *     tags: [Auth]
 *     summary: Check an OTP against the email
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, otp]
 *             properties:
 *               email: { type: string, format: email }
 *               otp: { type: string, minLength: 6, maxLength: 6 }
 *     responses:
 *       200: { description: OTP is valid }
 *       400: { description: OTP is missing, wrong or expired }
 *       429: { description: Too many attempts }
 */
router.post('/verify-otp', otpLimiter, verifyOtp);
/**
 * @openapi
 * /api/auth/checkEmail:
 *   post:
 *     tags: [Auth]
 *     summary: Check if an account already uses this email
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: Returns `exists` true or false }
 *       400: { description: Email is required }
 */
router.post('/checkEmail', authLimiter, checkEmail);

// --- Google OAuth ---
/**
 * @openapi
 * /api/auth/google:
 *   get:
 *     tags: [Auth]
 *     summary: Start Google sign-in
 *     description: Redirects the browser to the Google consent screen.
 *     responses:
 *       302: { description: Redirect to Google }
 */
router.get('/google', googleController.googleRedirect);
/**
 * @openapi
 * /api/auth/google/callback:
 *   get:
 *     tags: [Auth]
 *     summary: Google sign-in callback
 *     description: Exchanges the code, then redirects to the frontend with the access token in the URL. Sets the refresh token cookie.
 *     parameters:
 *       - name: code
 *         in: query
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       302: { description: Redirect to the frontend callback page }
 *       400: { description: Missing or invalid code }
 */
router.get('/google/callback', googleController.googleCallback);

// --- Auth Routes ---
// 1. Register: Middleware verifies OTP first. If valid, controller creates verified user.
/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Create an account after OTP check
 *     description: Needs a fresh OTP from /api/auth/send-otp. Sets the refresh token cookie.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, name, otp]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 6 }
 *               name: { type: string, minLength: 2 }
 *               otp: { type: string, minLength: 6, maxLength: 6 }
 *               bio: { type: string }
 *               linkedin: { type: string }
 *               github: { type: string }
 *               instagram: { type: string }
 *               facebook: { type: string }
 *     responses:
 *       201: { description: User created, returns the user and an access token }
 *       400: { description: Email in use, or OTP wrong or expired }
 *       429: { description: Too many registration attempts }
 */
router.post('/register', registerLimiter, registerController.register);

// 2. Login & Logout
/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in with email and password
 *     description: Sets the refresh token cookie and returns an access token (valid 7 days).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200: { description: Returns the user and an access token }
 *       401: { description: Wrong email or password }
 *       403: { description: Account uses Google sign-in }
 *       429: { description: Too many requests }
 */
router.post('/login', authLimiter, loginController.login);
/**
 * @openapi
 * /api/auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Get a new access token
 *     description: Reads the refresh token from the `refreshToken` cookie. Rotates the cookie.
 *     responses:
 *       200: { description: Returns a new access token }
 *       401: { description: No, invalid or expired refresh token }
 */
router.post('/refresh', loginController.refresh);
/**
 * @openapi
 * /api/auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Log out
 *     description: Deletes all refresh tokens for the user and clears the cookie.
 *     responses:
 *       200: { description: Logged out }
 */
router.post('/logout', loginController.logout);

// --- Password Management ---
// Forgot Password flow usually follows the same OTP pattern:
/**
 * @openapi
 * /api/auth/forgot-password:
 *   post:
 *     tags: [Auth]
 *     summary: Send a password reset OTP
 *     description: Always returns 200, so the caller cannot learn if the email exists. The OTP is printed in the server log and sent by mail.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: OTP sent if the account exists }
 */
router.post('/forgot-password', authLimiter, passwordController.forgotPassword);
/**
 * @openapi
 * /api/auth/reset-password:
 *   post:
 *     tags: [Auth]
 *     summary: Set a new password with an OTP
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, otp, newPassword]
 *             properties:
 *               email: { type: string, format: email }
 *               otp: { type: string, minLength: 6, maxLength: 6 }
 *               newPassword: { type: string, minLength: 6 }
 *     responses:
 *       200: { description: Password changed }
 *       400: { description: OTP wrong or expired }
 *       404: { description: User not found }
 */
router.post('/reset-password', authLimiter, passwordController.resetPassword);

// --- Profiles ---
/**
 * @openapi
 * /api/auth/public-profile/{id}:
 *   get:
 *     tags: [Auth]
 *     summary: Read a public profile
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Name, bio, picture and social links }
 *       404: { description: User not found }
 */
router.get('/public-profile/:id', profileController.getPublicProfile);

// --- Protected Routes (Requires Login) ---
router.use(protect);
/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Read the logged-in user
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: The current user }
 *       401: { description: Not logged in }
 */
router.get('/me', profileController.getMe);
/**
 * @openapi
 * /api/auth/edit-profile:
 *   patch:
 *     tags: [Auth]
 *     summary: Update the logged-in profile
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               bio: { type: string }
 *               picture: { type: string }
 *               role: { type: string, description: Only an ADMIN or SUPERADMIN can send this }
 *               linkedin: { type: string }
 *               github: { type: string }
 *               instagram: { type: string }
 *               facebook: { type: string }
 *     responses:
 *       200: { description: Updated user }
 *       401: { description: Not logged in }
 *       403: { description: Tried to change role without rights }
 */
router.patch('/edit-profile', profileController.updateProfile);
/**
 * @openapi
 * /api/auth/update-password:
 *   patch:
 *     tags: [Auth]
 *     summary: Change the password while logged in
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string, minLength: 6 }
 *     responses:
 *       200: { description: Password changed }
 *       401: { description: Not logged in, or wrong current password }
 */
router.patch('/update-password', passwordController.updatePassword);
/**
 * @openapi
 * /api/auth/delete-account:
 *   delete:
 *     tags: [Auth]
 *     summary: Delete the logged-in account
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Account deleted }
 *       401: { description: Not logged in }
 */
router.delete('/delete-account', profileController.deleteAccount);

// --- Admin Only ---
/**
 * @openapi
 * /api/auth/all-accounts:
 *   get:
 *     tags: [Auth]
 *     summary: List all accounts
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: All users with id, name, email, role }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.get(
  '/all-accounts',
  restrictTo(Role.SUPERADMIN),
  profileController.getAllUsers
);

export default router;
