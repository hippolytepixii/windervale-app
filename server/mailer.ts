// Zero-dependency Resend Email Client for Windervale

const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const RESEND_FROM = (process.env.RESEND_FROM_EMAIL || 'Windervale <onboarding@resend.dev>').trim();

export function isEmailDeliveryEnabled(): boolean {
  return Boolean(RESEND_API_KEY);
}

export function getMailerDiagnostics() {
  return {
    enabled: isEmailDeliveryEnabled(),
    provider: 'resend',
    from: RESEND_FROM,
  };
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!isEmailDeliveryEnabled()) {
    return { ok: false, error: 'RESEND_API_KEY not configured' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to: [options.to],
        subject: options.subject,
        html: options.html,
        text: options.text,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      const msg = data?.message || data?.error || `HTTP ${res.status}`;
      console.error('[WINDERVALE MAILER] Resend send failed:', msg);
      return { ok: false, error: msg };
    }

    console.log(`[WINDERVALE MAILER] Email sent to ${options.to} (id=${data?.id || 'ok'})`);
    return { ok: true, id: data?.id };
  } catch (err: any) {
    console.error('[WINDERVALE MAILER] Network error sending email:', err);
    return { ok: false, error: err?.message || 'Network error' };
  }
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendPasswordResetEmail(
  toEmail: string,
  recipientName: string,
  resetCode: string,
  expiresLabel = '30 minutes'
): Promise<{ ok: boolean; error?: string }> {
  const safeName = escapeHtml(recipientName || 'Practitioner');
  const safeCode = escapeHtml(resetCode);

  const html = `
    <div style="background:#fbf6f0;padding:32px 16px;font-family:Georgia,serif;color:#000000;">
      <div style="max-width:520px;margin:0 auto;background:#ffffff;border:2.5px solid #000000;padding:32px;">
        <div style="border-bottom:2px solid #000000;padding-bottom:12px;margin-bottom:24px;font-family:monospace;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;font-weight:bold;">
          WINDERVALE &middot; ACCOUNT RECOVERY
        </div>
        <h1 style="font-size:24px;margin:0 0 12px 0;font-weight:bold;">Reset your password</h1>
        <p style="font-size:15px;line-height:1.6;margin:0 0 20px 0;">
          Hi ${safeName},<br/><br/>
          We received a request to reset your Windervale password. Enter the one-time recovery code below on <strong>wvlab.tech</strong> under <em>Forgot Password &rarr; Have Reset Code</em>:
        </p>
        <div style="background:#fbf6f0;border:2px solid #000000;padding:18px;text-align:center;margin:24px 0;">
          <span style="font-family:monospace;font-size:24px;font-weight:bold;letter-spacing:0.18em;color:#000000;">
            ${safeCode}
          </span>
        </div>
        <p style="font-family:monospace;font-size:12px;color:#444444;line-height:1.5;margin:0 0 20px 0;">
          This code expires in ${escapeHtml(expiresLabel)} and can only be used once. If you did not request a password reset, you can safely ignore this email.
        </p>
        <div style="border-top:1px solid #dddddd;padding-top:14px;font-family:monospace;font-size:11px;color:#666666;">
          Windervale &middot; https://wvlab.tech
        </div>
      </div>
    </div>
  `;

  const text = [
    `Hi ${recipientName || 'Practitioner'},`,
    '',
    'We received a request to reset your Windervale password.',
    `Your one-time recovery code is: ${resetCode}`,
    '',
    'Go to https://wvlab.tech, open Forgot Password -> Have Reset Code, and enter this code with your new password.',
    `This code expires in ${expiresLabel} and can only be used once.`,
    '',
    'If you did not request this, you can safely ignore this email.',
    '',
    'Windervale',
  ].join('\n');

  return sendEmail({
    to: toEmail,
    subject: `Your Windervale recovery code: ${resetCode}`,
    html,
    text,
  });
}
