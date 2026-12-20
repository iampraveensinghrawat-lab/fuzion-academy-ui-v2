import nodemailer from 'nodemailer';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export interface EmailDeliveryResult {
  sent: boolean;
  configured: boolean;
  provider?: 'resend' | 'smtp';
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isEmailDeliveryConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasExplicitSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  const hasGmail = Boolean(
    process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()
  );
  return hasResend || hasExplicitSmtp || hasGmail;
}

async function deliverEmail(params: {
  to: string;
  subject: string;
  textBody: string;
  htmlBody: string;
}): Promise<EmailDeliveryResult> {
  const { to, subject, textBody, htmlBody } = params;

  // 1. Prefer SMTP / Gmail App Password if configured
  const smtpHost = process.env.SMTP_HOST?.trim() || (process.env.GMAIL_USER ? 'smtp.gmail.com' : '');
  const smtpUser = process.env.SMTP_USER?.trim() || process.env.GMAIL_USER?.trim() || '';
  const smtpPass =
    process.env.SMTP_PASS?.trim() || process.env.GMAIL_APP_PASSWORD?.trim() || '';

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = parseInt(process.env.SMTP_PORT || '465', 10) || 465;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const fromAddress =
        process.env.EMAIL_FROM?.trim() || `Fuzion Academy <${smtpUser}>`;

      await transporter.sendMail({
        from: fromAddress,
        to,
        subject,
        text: textBody,
        html: htmlBody,
      });

      return { sent: true, configured: true, provider: 'smtp' };
    } catch (err: any) {
      return {
        sent: false,
        configured: true,
        provider: 'smtp',
        error: err?.message || 'SMTP email delivery failed',
      };
    }
  }

  // 2. Resend HTTP API fallback if RESEND_API_KEY is configured
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const fromAddress =
        process.env.EMAIL_FROM?.trim() || 'Fuzion Academy <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [to],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return {
          sent: false,
          configured: true,
          provider: 'resend',
          error: data?.message || `Resend API error (${res.status})`,
        };
      }

      return { sent: true, configured: true, provider: 'resend' };
    } catch (err: any) {
      return {
        sent: false,
        configured: true,
        provider: 'resend',
        error: err?.message || 'Resend email delivery failed',
      };
    }
  }

  return {
    sent: false,
    configured: false,
    error: 'Email delivery service is not configured on the server.',
  };
}

/**
 * Send a branded password reset email via configured Resend API or SMTP (including Gmail App Password).
 */
export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
  role: string;
}): Promise<EmailDeliveryResult> {
  const { to, name, resetUrl, role } = params;
  const safeName = escapeHtml(name || 'Learner');
  const safeRole = escapeHtml(role.toUpperCase());
  const safeUrl = escapeHtml(resetUrl);

  const subject = 'Reset Your Fuzion Academy Password';
  const textBody = [
    `Hello ${name || 'there'},`,
    '',
    `We received a request to reset the password for your Fuzion Academy (${role}) account.`,
    'Click the link below to create a new password (valid for 15 minutes, single-use):',
    '',
    resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
    '',
    `${ACADEMY_CONFIG.name} • ${ACADEMY_CONFIG.location}`,
    `Helpline: ${ACADEMY_CONFIG.helpline}`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 560px; margin: 0 auto; background: #f8fafc; padding: 24px; border-radius: 16px;">
      <div style="background: linear-gradient(135deg, #1a2b6b, #4338ca); padding: 24px; border-radius: 12px 12px 0 0; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px;">Fuzion Academy</h1>
        <p style="margin: 6px 0 0; font-size: 12px; opacity: 0.85;">${safeRole} PORTAL • PASSWORD RESET</p>
      </div>
      <div style="background: #ffffff; padding: 24px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0; border-top: 0;">
        <p style="margin: 0 0 12px; color: #0f172a; font-size: 14px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 20px; color: #334155; font-size: 14px; line-height: 1.5;">
          We received a request to reset your Fuzion Academy account password. Click the button below to choose a new password. This link expires in <strong>15 minutes</strong> and can only be used once.
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 14px; padding: 12px 28px; border-radius: 10px;">
            Reset Password
          </a>
        </div>
        <p style="margin: 16px 0 6px; color: #64748b; font-size: 12px;">Or copy and paste this link into your browser:</p>
        <p style="margin: 0 0 20px; word-break: break-all; font-size: 12px; color: #4f46e5;">${safeUrl}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="margin: 0; color: #64748b; font-size: 11px;">
          If you did not request a password reset, please ignore this email. Need help? Call ${ACADEMY_CONFIG.helpline}.
        </p>
      </div>
    </div>
  `;

  return deliverEmail({ to, subject, textBody, htmlBody });
}

/**
 * Send a 6-digit OTP code to verify real inbox ownership during public signup.
 */
export async function sendEmailVerificationOtp(params: {
  to: string;
  name?: string;
  otpCode: string;
  role: string;
}): Promise<EmailDeliveryResult> {
  const { to, name, otpCode, role } = params;
  const safeName = escapeHtml(name?.trim() || 'Learner');
  const safeRole = escapeHtml((role || 'student').toUpperCase());
  const safeOtp = escapeHtml(otpCode);

  const subject = `${otpCode} is your Fuzion Academy verification code`;
  const textBody = [
    `Hello ${name?.trim() || 'there'},`,
    '',
    `Your ${ACADEMY_CONFIG.name} (${role || 'student'}) email verification code is:`,
    '',
    otpCode,
    '',
    'This code expires in 10 minutes. Verifying your email ensures you can securely recover your password anytime via Forgot Password.',
    '',
    'If you did not start a registration, you can safely ignore this email.',
    '',
    `${ACADEMY_CONFIG.name} • ${ACADEMY_CONFIG.location}`,
    `Helpline: ${ACADEMY_CONFIG.helpline}`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 560px; margin: 0 auto; background: #f7f6f3; padding: 24px; border-radius: 16px;">
      <div style="background: linear-gradient(135deg, #0f5132, #15803d); padding: 24px; border-radius: 12px 12px 0 0; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px;">${escapeHtml(ACADEMY_CONFIG.name)}</h1>
        <p style="margin: 6px 0 0; font-size: 12px; opacity: 0.9;">${safeRole} REGISTRATION • EMAIL VERIFICATION</p>
      </div>
      <div style="background: #ffffff; padding: 24px; border-radius: 0 0 12px 12px; border: 1px solid #e3e7e4; border-top: 0;">
        <p style="margin: 0 0 12px; color: #131a15; font-size: 14px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 18px; color: #374151; font-size: 14px; line-height: 1.5;">
          Enter this 6-digit code to verify your email address. Verifying your email ensures you can recover your password anytime via <strong>Forgot Password</strong>.
        </p>
        <div style="text-align: center; margin: 24px 0; padding: 18px; background: #ecfdf5; border: 1px dashed #10b981; border-radius: 12px;">
          <span style="font-family: 'Courier New', Courier, monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0f5132;">${safeOtp}</span>
        </div>
        <p style="margin: 0 0 18px; color: #64748b; font-size: 12px; text-align: center;">
          This code expires in <strong>10 minutes</strong>. Do not share it with anyone.
        </p>
        <hr style="border: none; border-top: 1px solid #e3e7e4; margin: 20px 0;" />
        <p style="margin: 0; color: #64748b; font-size: 11px;">
          If you did not request this code, please ignore this email. Need help? Call ${escapeHtml(ACADEMY_CONFIG.helpline)}.
        </p>
      </div>
    </div>
  `;

  return deliverEmail({ to, subject, textBody, htmlBody });
}
