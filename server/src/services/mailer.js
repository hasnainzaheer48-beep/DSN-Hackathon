import nodemailer from 'nodemailer';
import { config } from '../config.js';

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(config.smtpHost);
}

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  cachedTransporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    auth: config.smtpUser
      ? {
          user: config.smtpUser,
          pass: config.smtpPass,
        }
      : undefined,
    connectionTimeout: 4000,
    socketTimeout: 4000,
  });
  return cachedTransporter;
}

/**
 * Sends an email via configured SMTP or logs it safely to the server console in mock/dev mode.
 * Never throws so patient-facing actions are never blocked by mail transport errors.
 */
export async function sendEmail({ to, subject, text }) {
  if (!isSmtpConfigured()) {
    console.log('--- CareLoop Email (Mock/Console Mode) ---');
    console.log(`From: ${config.alertFromEmail}`);
    console.log(`To: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(text);
    console.log('------------------------------------------');
    return { status: 'logged' };
  }

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: config.alertFromEmail,
      to,
      subject,
      text,
    });
    return { status: 'sent' };
  } catch (err) {
    console.error('Failed to send SMTP email:', err.message);
    return { status: 'failed' };
  }
}
