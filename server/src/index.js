import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { seedDatabase } from './db/seed.js';
import authRoutes from './routes/auth.js';
import plansRoutes from './routes/plans.js';
import patientsRoutes from './routes/patients.js';
import myRoutes from './routes/my.js';
import demoRoutes from './routes/demo.js';
import alertsRoutes from './routes/alerts.js';
import { startDayAdvanceScheduler } from './services/scheduler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(__dirname, '../../client/dist');

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Auto-seed demo users and sample records on first boot
seedDatabase({ reset: false });
startDayAdvanceScheduler();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'careloop-server' });
});

app.use('/api/auth', authRoutes);
app.use('/api/plans', plansRoutes);
app.use('/api/patients', patientsRoutes);
app.use('/api/my', myRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/alerts', alertsRoutes);

// Serve built React frontend in production when client/dist exists
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(config.port, '0.0.0.0', () => {
  console.log(`CareLoop server running on http://0.0.0.0:${config.port}`);
});
