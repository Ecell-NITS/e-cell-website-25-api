import app from './app';
import { env } from './config/env';
import {
  startResourceScheduler,
  stopResourceScheduler,
} from './jobs/resourceScheduler';
import prisma from './utils/prisma';

const PORT = env.PORT;

// ── Keep-alive self-ping (prevents Render free tier from sleeping) ──
const PING_INTERVAL = 10 * 60 * 1000; // 10 minutes

let keepAliveTimer: ReturnType<typeof setInterval> | undefined;

function startKeepAlive() {
  if (env.NODE_ENV !== 'production') return;

  keepAliveTimer = setInterval(async () => {
    try {
      const res = await fetch(`${env.BACKEND_URL}/health`);
      console.log(`[keep-alive] pinged /health — ${res.status}`);
    } catch (err) {
      console.error('[keep-alive] ping failed:', err);
    }
  }, PING_INTERVAL);

  console.log(`[keep-alive] self-ping every ${PING_INTERVAL / 60000} min`);
}

const server = app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  startKeepAlive();
  startResourceScheduler();
});

// ── Graceful shutdown ──

let isShuttingDown = false;

const shutdown = async (signal: 'SIGINT' | 'SIGTERM'): Promise<void> => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`[shutdown] ${signal} received. Shutting down gracefully...`);

  // Prevent new keep-alive pings.
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = undefined;
  }

  // Stop accepting new HTTP connections and wait for active ones.
  const serverClosed = new Promise<void>((resolve, reject) => {
    server.close(error => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });

  let shutdownFailed = false;

  try {
    await stopResourceScheduler();
  } catch (error) {
    shutdownFailed = true;
    console.error('[shutdown] Failed to stop resource scheduler:', error);
  }

  try {
    await serverClosed;
  } catch (error) {
    shutdownFailed = true;
    console.error('[shutdown] Failed to close HTTP server:', error);
  }

  try {
    await prisma.$disconnect();
  } catch (error) {
    shutdownFailed = true;
    console.error('[shutdown] Failed to disconnect Prisma:', error);
  }

  console.log('[shutdown] Shutdown complete.');

  process.exitCode = shutdownFailed ? 1 : 0;
};

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
