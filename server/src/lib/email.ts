import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export interface EmailSender {
  sendPasswordResetEmail(email: string, token: string): Promise<void>;
}

class ConsoleEmailSender implements EmailSender {
  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const resetUrl = `${env.APP_BASE_URL}/reset-password?token=${token}`;
    logger.info(`[email:dev] Password reset link for ${email}: ${resetUrl}`);
  }
}

class SMTPEmailSender implements EmailSender {
  private transporter: nodemailer.Transporter;

  constructor(transportUrl: string) {
    this.transporter = nodemailer.createTransport(transportUrl);
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const resetUrl = `${env.APP_BASE_URL}/reset-password?token=${token}`;
    try {
      await this.transporter.sendMail({
        from: env.EMAIL_FROM,
        to: email,
        subject: 'Reset your Treehouse password',
        text: `You requested a password reset for your Treehouse account.\n\nClick the link below to set a new password:\n${resetUrl}\n\nThis link is valid for 1 hour. If you did not request this, you can ignore this email.`,
        html: `<p>You requested a password reset for your Treehouse account.</p><p><a href="${resetUrl}">Click here to set a new password</a></p><p>This link is valid for 1 hour. If you did not request this, you can safely ignore this email.</p>`,
      });
      logger.info(`[email] Password reset email dispatched to ${email}`);
    } catch (err) {
      logger.error({ err }, '[email] Failed to send password reset email');
    }
  }
}

export const emailSender: EmailSender = env.EMAIL_TRANSPORT_URL
  ? new SMTPEmailSender(env.EMAIL_TRANSPORT_URL)
  : new ConsoleEmailSender();
