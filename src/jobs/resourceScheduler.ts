import cron from 'node-cron';
import prisma from '../utils/prisma';

let schedulerTask: ReturnType<typeof cron.schedule> | null = null;
let activeExecution: Promise<void> | null = null;

const publishDueResources = async (): Promise<void> => {
  const now = new Date();

  try {
    const dueResources = await prisma.resource.findMany({
      where: {
        status: 'SCHEDULED',
        isDeleted: false,
        scheduledAt: {
          lte: now,
        },
      },
      select: {
        id: true,
        publishedAt: true,
      },
    });

    let publishedCount = 0;

    for (const resource of dueResources) {
      const result = await prisma.resource.updateMany({
        where: {
          id: resource.id,
          status: 'SCHEDULED',
          isDeleted: false,
          scheduledAt: {
            lte: now,
          },
        },
        data: {
          status: 'PUBLISHED',
          publishedAt: resource.publishedAt ?? now,
          scheduledAt: null,
        },
      });

      publishedCount += result.count;
    }

    // Only log when at least one resource was published.
    if (publishedCount > 0) {
      console.log(
        `[Resource Scheduler] Published ${publishedCount} resource(s).`
      );
    }
  } catch (error) {
    console.error('[Resource Scheduler] Error:', error);
  }
};

export const startResourceScheduler = (): void => {
  // Prevent accidentally starting multiple scheduler instances.
  if (schedulerTask) {
    return;
  }

  schedulerTask = cron.schedule(
    '* * * * *',
    async () => {
      const execution = publishDueResources();
      activeExecution = execution;

      try {
        await execution;
      } finally {
        if (activeExecution === execution) {
          activeExecution = null;
        }
      }
    },
    {
      timezone: 'Asia/Kolkata',
      noOverlap: true,
    }
  );

  console.log('[Resource Scheduler] Started. Checking every minute.');
};

export const stopResourceScheduler = async (): Promise<void> => {
  if (!schedulerTask) {
    return;
  }

  const task = schedulerTask;

  // Prevent future scheduled executions.
  await task.stop();

  // Wait for an already-running publication cycle to finish.
  if (activeExecution) {
    await activeExecution;
  }

  schedulerTask = null;

  console.log('[Resource Scheduler] Stopped.');
};
