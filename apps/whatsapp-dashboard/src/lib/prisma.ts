import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma || new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// Server-side Background Queue Worker for automatic Scheduled Messages
if (typeof window === 'undefined') {
  const globalForWorker = globalThis as unknown as { queueWorkerStarted?: boolean };
  if (!globalForWorker.queueWorkerStarted) {
    globalForWorker.queueWorkerStarted = true;
    console.log('--- WACM Server-side Background Queue Worker Starting ---');

    // Runs every 8 seconds to check and dispatch scheduled messages
    setInterval(async () => {
      try {
        const { processNextQueueItem } = require('../actions/broadcast');
        const res = await processNextQueueItem(5, 10);
        if (res.success && res.processed) {
          console.log(`[Queue Worker] Successfully sent scheduled message to ${res.recipient} (Delay Applied: ${res.delayApplied}s)`);
        }
      } catch (err: any) {
        // Silently capture any database or connection errors during server startup
      }
    }, 8000);
  }
}
