import express from 'express';
import blogRoutes from './routes/blog.routes';
import commentRoutes from './routes/comment.routes';

import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env, isProduction, isTest } from './config/env';
import { errorHandler } from './middlewares/errorHandler';
import { AppError } from './utils/AppError';
import { globalLimiter } from './middlewares/rateLimiter';
import { logger } from './utils/logger';
import prisma from './utils/prisma';

import authRoutes from './routes/auth.routes';
import userRoutes from './routes/userRoutes';
import adminRoutes from './routes/adminRoutes';
import adminBlogRoutes from './routes/adminBlogRoutes';
import adminEmailRoutes from './routes/adminEmailRoutes';
import adminTeamRoutes from './routes/adminTeamRoutes';
import webinarRoutes from './routes/webinarRoutes';
import queryRoutes from './routes/queryRoutes';
import newsletterRoutes from './routes/newsletterRoutes';
import uploadRoutes from './routes/upload.routes';

import adovationRoutes from './routes/events/adovation.routes';
import bidwiseRoutes from './routes/events/bidwise.routes';
import startupExpoRoutes from './routes/events/startupExpo.routes';
import businessHackathonRoutes from './routes/events/businessHackathon.routes';
import treasureApplyRoutes from './routes/events/treasureApply.routes';
import recruitmentRoutes from './routes/recruitment.routes';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger';

const app = express();

// Do not advertise the stack.
app.disable('x-powered-by');

// ── Security headers (CSP tuned for the frontend's inline styles and images) ──
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Frontend pages use inline styles (Tailwind/Next); Swagger UI (dev only) needs inline scripts.
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        scriptSrc: isProduction
          ? ["'self'"]
          : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https:',
          'http://localhost:*',
          'http://127.0.0.1:*',
        ],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        connectSrc: ["'self'", env.CLIENT_URL, env.BACKEND_URL],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// ── Proxy trust ──
// Hosting (Render etc.) puts one reverse proxy in front of the app. Without
// this, req.ip is the proxy IP and one rate limit bucket is shared by all
// users. 1 means "trust the first hop only".
if (isProduction) {
  app.set('trust proxy', 1);
}

// ── CORS (production frontend only in production; local dev also in dev) ──
const allowedOrigins = [
  ...(isProduction ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000']),
  env.CLIENT_URL,
].filter(Boolean);
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, Postman, curl, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new AppError(`CORS: origin ${origin} not allowed`, 403));
      }
    },
    credentials: true,
  })
);

// ── Body parsing ──
// Default JSON body limit stays at 10kb. Blog bodies and email campaign HTML
// are legitimately larger, so those routes get a higher limit before the
// default parser runs.
const largeJson = express.json({ limit: '200kb' });
app.use(['/api/blog', '/api/admin/blogs', '/api/admin/email'], largeJson);
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

// ── Rate limiting (global) ──
app.use(globalLimiter);

// ── Health check (used by Render & keep-alive ping) ──
app.get('/health', async (_req, res) => {
  try {
    await prisma.$runCommandRaw({ ping: 1 });
    return res.status(200).json({ status: 'ok', database: 'ok' });
  } catch (error) {
    logger.error({ err: error }, 'Health check: database ping failed');
    return res.status(503).json({ status: 'error', database: 'unreachable' });
  }
});
app.get('/version', (_req, res) => res.json({ version: '1.0.0' }));

// ── Swagger docs (development only; disabled in production) ──
if (!isProduction && !isTest) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  // Raw JSON of the spec (for Postman, codegen, other tools)
  app.get('/api-docs.json', (_req, res) => res.json(swaggerSpec));
}

// ── Routes ──
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/blogs', adminBlogRoutes);
app.use('/api/admin/email', adminEmailRoutes);
app.use('/api/admin', adminTeamRoutes);
app.use('/api/webinars', webinarRoutes);
app.use('/api/query', queryRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/comment', commentRoutes);

// Events
app.use('/api/events/adovation', adovationRoutes);
app.use('/api/events/bidwise', bidwiseRoutes);
app.use('/api/events/startupexpo', startupExpoRoutes);
app.use('/api/events/businesshackathon', businessHackathonRoutes);
app.use('/api/events/treasurehunt', treasureApplyRoutes);

// Recruitment
app.use('/api/recruitment', recruitmentRoutes);

// ── Global error handler (MUST be last) ──
app.use(errorHandler);

export default app;
