import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { simulateNextDayForDoctor } from '../services/dayAdvanceService.js';

const router = express.Router();

router.post('/simulate-next-day', requireAuth, requireRole('doctor'), (req, res) => {
  const db = getDb();
  const result = simulateNextDayForDoctor(db, req.user.id, new Date());
  return res.json(result);
});

export default router;
