import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.get('/', requireAuth, requireRole('doctor'), (req, res) => {
  const db = getDb();
  const alerts = db
    .prepare(
      `SELECT a.*, u.name AS patient_name, u.email AS patient_email, u.phone AS patient_phone
       FROM alerts a
       JOIN users u ON u.id = a.patient_id
       WHERE u.doctor_id = ?
       ORDER BY a.acknowledged ASC, a.id DESC`
    )
    .all(req.user.id)
    .map((a) => ({
      ...a,
      acknowledged: Boolean(a.acknowledged),
    }));

  const unreadCount = alerts.filter((a) => !a.acknowledged).length;
  res.json({ alerts, unread_count: unreadCount });
});

router.post('/:id/acknowledge', requireAuth, requireRole('doctor'), (req, res) => {
  const alertId = Number(req.params.id);
  if (!Number.isInteger(alertId) || alertId <= 0) {
    return res.status(400).json({ error: 'Invalid alert id' });
  }

  const db = getDb();
  const owned = db
    .prepare(
      `SELECT a.*
       FROM alerts a
       JOIN users u ON u.id = a.patient_id
       WHERE a.id = ? AND u.doctor_id = ?`
    )
    .get(alertId, req.user.id);

  if (!owned) {
    return res.status(404).json({ error: 'Alert not found' });
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE alerts SET acknowledged = 1, acknowledged_at = ? WHERE id = ?').run(
    nowIso,
    alertId
  );

  const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertId);
  return res.json({
    alert: {
      ...updated,
      acknowledged: Boolean(updated.acknowledged),
    },
  });
});

export default router;
