import express from 'express';
import blogRoutes from './routes/blog.routes';
import commentRoutes from './routes/comment.routes';

import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { errorHandler } from './middlewares/errorHandler';

import authRoutes from './routes/auth.routes';
import userRoutes from './routes/userRoutes';
import adminRoutes from './routes/adminRoutes';
import queryRoutes from './routes/queryRoutes';
import newsletterRoutes from './routes/newsletterRoutes';
import uploadRoutes from './routes/upload.routes';

import adovationRoutes from './routes/events/adovation.routes';
import bidwiseRoutes from './routes/events/bidwise.routes';
import startupExpoRoutes from './routes/events/startupExpo.routes';
import businessHackathonRoutes from './routes/events/businessHackathon.routes';
import treasureApplyRoutes from './routes/events/treasureApply.routes';
import {
  eventAdminRoutes,
  eventPublicRoutes,
  eventTeamRoutes,
} from './routes/events/v2.routes';
import recruitmentRoutes from './routes/recruitment.routes';

const app = express();

// ── Security ──
app.use(helmet());

// ── CORS (allow both local dev & production frontend) ──
const allowedOrigins = ['http://localhost:3000', env.CLIENT_URL].filter(
  Boolean
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, Postman, curl, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin ${origin} not allowed`));
      }
    },
    credentials: true,
  })
);

// Dynamic event forms and email templates need more than the legacy 10 KB limit.
app.use('/api/v2', express.json({ limit: '256kb' }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

// ── Health check (used by Render & keep-alive ping) ──
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/version', (_req, res) => res.json({ version: '1.0.0' }));

// ── Routes ──
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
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

// Dynamic events v2 (legacy event routes remain available during migration).
app.use('/api/v2/admin', eventAdminRoutes);
app.use('/api/v2/events', eventPublicRoutes);
app.use('/api/v2/teams', eventTeamRoutes);

// Recruitment
app.use('/api/recruitment', recruitmentRoutes);

// ── Global error handler (MUST be last) ──
app.use(errorHandler);

export default app;
