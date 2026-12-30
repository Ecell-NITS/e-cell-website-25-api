import cron from 'node-cron';
import prisma from '../utils/prisma';

export const startResourceScheduler = () => {
  cron.schedule(
    '* * * * *',
    async () => {
      const now = new Date();

      console.log(`[Resource Scheduler] Checking at ${now.toISOString()}`);

      try {
        const result = await prisma.resource.updateMany({
          where: {
            status: 'SCHEDULED',
            isDeleted: false,
            scheduledAt: {
              lte: now,
            },
          },
          data: {
            status: 'PUBLISHED',
            publishedAt: now,
            scheduledAt: null,
          },
        });

        console.log(
          `[Resource Scheduler] Published ${result.count} resource(s).`
        );
      } catch (error) {
        console.error('[Resource Scheduler] Error:', error);
      }
    },
    {
      timezone: 'Asia/Kolkata',
      noOverlap: true,
    }
  );

  console.log('[Resource Scheduler] Started. Checking every minute.');
};
