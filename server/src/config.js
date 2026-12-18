import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env so monorepo scripts and server share one config file
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  port: Number(process.env.PORT) || 3001,
  jwtSecret: process.env.JWT_SECRET || 'careloop-dev-secret',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  useMockGemini: process.env.USE_MOCK_GEMINI === 'true',
  dbPath:
    process.env.DB_PATH ||
    (process.env.RAILWAY_VOLUME_MOUNT_PATH
      ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'careloop.db')
      : path.resolve(__dirname, '../data/careloop.db')),
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  alertFromEmail: process.env.ALERT_FROM_EMAIL || 'alerts@careloop.test',
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:5173',
};
