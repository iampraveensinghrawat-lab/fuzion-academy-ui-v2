import nodemailer from 'nodemailer';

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
  fromName?: string;
}): Promise<EmailDeliveryResult> {
  const { to, subject, textBody, htmlBody, fromName } = params;
  const senderLabel = (fromName || 'Shine Your Skill').replace(/[<>"]/g, '').trim() || 'Shine Your Skill';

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
        process.env.EMAIL_FROM?.trim() || `${senderLabel} <${smtpUser}>`;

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
        process.env.EMAIL_FROM?.trim() || `${senderLabel} <onboarding@resend.dev>`;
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
  academyName?: string;
  academyHelpline?: string;
  academyLocation?: string;
  primaryHex?: string;
}): Promise<EmailDeliveryResult> {
  const { to, name, resetUrl, role, academyName, academyHelpline, academyLocation, primaryHex } = params;
  const brandName = (academyName || 'Shine Your Skill').trim() || 'Shine Your Skill';
  const safeBrandName = escapeHtml(brandName);
  const safeName = escapeHtml(name || 'Learner');
  const safeRole = escapeHtml(role.toUpperCase());
  const safeUrl = escapeHtml(resetUrl);
  const safeHelpline = academyHelpline ? escapeHtml(academyHelpline.trim()) : '';
  const safeAccent =
    primaryHex && /^#[0-9a-fA-F]{6}$/.test(primaryHex.trim()) ? primaryHex.trim() : '#0F5132';

  const footerLineText = [
    brandName,
    academyLocation?.trim() || '',
  ]
    .filter(Boolean)
    .join(' • ');

  const subject = `Reset Your ${brandName} Password`;
  const textBody = [
    `Hello ${name || 'there'},`,
    '',
    `We received a request to reset the password for your ${brandName} (${role}) account.`,
    'Click the link below to create a new password (valid for 15 minutes, single-use):',
    '',
    resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
    '',
    footerLineText,
    ...(academyHelpline?.trim() ? [`Helpline: ${academyHelpline.trim()}`] : []),
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 560px; margin: 0 auto; background: #f8f7f4; padding: 24px; border-radius: 16px;">
      <div style="background: ${safeAccent}; padding: 24px; border-radius: 12px 12px 0 0; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px;">${safeBrandName}</h1>
        <p style="margin: 6px 0 0; font-size: 12px; opacity: 0.88;">${safeRole} PORTAL • PASSWORD RESET</p>
      </div>
      <div style="background: #ffffff; padding: 24px; border-radius: 0 0 12px 12px; border: 1px solid #e3e7e4; border-top: 0;">
        <p style="margin: 0 0 12px; color: #131a15; font-size: 14px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 20px; color: #3f4a43; font-size: 14px; line-height: 1.5;">
          We received a request to reset your ${safeBrandName} account password. Click the button below to choose a new password. This link expires in <strong>15 minutes</strong> and can only be used once.
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: ${safeAccent}; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 14px; padding: 12px 28px; border-radius: 10px;">
            Reset Password
          </a>
        </div>
        <p style="margin: 16px 0 6px; color: #5c665f; font-size: 12px;">Or copy and paste this link into your browser:</p>
        <p style="margin: 0 0 20px; word-break: break-all; font-size: 12px; color: ${safeAccent};">${safeUrl}</p>
        <hr style="border: none; border-top: 1px solid #e3e7e4; margin: 20px 0;" />
        <p style="margin: 0; color: #5c665f; font-size: 11px;">
          If you did not request a password reset, please ignore this email.${safeHelpline ? ` Need help? Call ${safeHelpline}.` : ''}
        </p>
      </div>
    </div>
  `;

  return deliverEmail({ to, subject, textBody, htmlBody, fromName: brandName });
}
