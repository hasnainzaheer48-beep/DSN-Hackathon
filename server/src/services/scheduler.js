import cron from 'node-cron';
import { getDb } from '../db/database.js';
import { advanceAllDuePlans } from './dayAdvanceService.js';

let scheduledTask = null;

export function startDayAdvanceScheduler() {
  if (scheduledTask) return scheduledTask;

  // Catch up immediately on server startup for any days elapsed while offline
  try {
    const db = getDb();
    const catchUp = advanceAllDuePlans(db, new Date());
    if (catchUp.plans_advanced > 0 || catchUp.plans_completed > 0) {
      console.log('CareLoop scheduler startup catch-up:', catchUp);
    }
  } catch (err) {
    console.error('Scheduler startup catch-up failed:', err);
  }

  // Run every minute to check for plans whose 24-hour day window has elapsed
  scheduledTask = cron.schedule('* * * * *', () => {
    try {
      const db = getDb();
      advanceAllDuePlans(db, new Date());
    } catch (err) {
      console.error('Scheduler tick error:', err);
    }
  });

  return scheduledTask;
}
