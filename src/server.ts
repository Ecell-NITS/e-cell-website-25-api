import app from './app';
import { env } from './config/env';
import { logger } from './utils/logger';
import prisma from './utils/prisma';
import { recoverStaleCampaigns } from './services/campaignSender';

const PORT = env.PORT;

// ── Keep-alive self-ping (prevents Render free tier from sleeping) ──
const PING_INTERVAL = 10 * 60 * 1000; // 10 minutes

function startKeepAlive() {
  if (env.NODE_ENV !== 'production') return;

  setInterval(async () => {
    try {
      const res = await fetch(`${env.BACKEND_URL}/health`);
      logger.info(`[keep-alive] pinged /health — ${res.status}`);
    } catch (err) {
      logger.error({ err }, '[keep-alive] ping failed');
    }
  }, PING_INTERVAL);

  logger.info(`[keep-alive] self-ping every ${PING_INTERVAL / 60000} min`);
}

const server = app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  startKeepAlive();
  // A crash stops the send loop. Mark any leftover SENDING campaign as FAILED.
  void recoverStaleCampaigns();
});

// Log unexpected failures instead of letting the process die silently.
process.on('unhandledRejection', reason => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', error => {
  logger.fatal({ err: error }, 'Uncaught exception, shutting down');
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(1));
  });
});

// Graceful shutdown for container hosts (Render, Docker, etc.).
const shutdown = (signal: string) => {
  logger.info(`${signal} received, shutting down gracefully`);
  server.close(() => {
    void recoverStaleCampaigns()
      .then(() => prisma.$disconnect())
      .finally(() => process.exit(0));
  });
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
