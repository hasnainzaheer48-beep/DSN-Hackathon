import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signToken, requireAuth } from '../middleware/auth.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in a few minutes.' },
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const registerDoctorSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Please enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

router.post('/login', authLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email and password are required' });
  }

  const { email, password } = parsed.data;
  const db = getDb();
  const user = db
    .prepare('SELECT id, name, email, password_hash, role, doctor_id, phone FROM users WHERE LOWER(email) = LOWER(?)')
    .get(email.trim());

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    doctor_id: user.doctor_id ?? null,
    phone: user.phone ?? null,
  };
  const token = signToken(safeUser);
  return res.json({ token, user: safeUser });
});

router.post('/register-doctor', authLimiter, (req, res) => {
  const parsed = registerDoctorSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid registration details',
      details: parsed.error.issues,
    });
  }

  const { name, email, password } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
    .get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const insertRes = db
    .prepare(
      "INSERT INTO users (name, email, password_hash, role, doctor_id, phone) VALUES (?, ?, ?, 'doctor', NULL, NULL)"
    )
    .run(name.trim(), normalizedEmail, hashPassword(password));

  const safeUser = {
    id: Number(insertRes.lastInsertRowid),
    name: name.trim(),
    email: normalizedEmail,
    role: 'doctor',
    doctor_id: null,
    phone: null,
  };
  const token = signToken(safeUser);
  return res.status(201).json({ token, user: safeUser });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

export default router;
