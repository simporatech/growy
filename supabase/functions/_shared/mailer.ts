// Branded HTML Email Utility for Growy via Resend REST API

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const FROM_ADDRESS = 'Growy by SIMPORA <noreply@simpora.dev>';
const APP_URL = Deno.env.get('APP_URL') ?? 'https://growy.simpora.dev';

function formatFriendlyDate(iso: string | null | undefined): string {
  if (!iso) return 'the end of your billing period';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function wrapHtmlLayout(params: {
  preheader: string;
  badge: string;
  badgeTone?: 'mint' | 'coral' | 'amber';
  title: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const badgeColor =
    params.badgeTone === 'coral'
      ? '#FF6B6B'
      : params.badgeTone === 'amber'
        ? '#FBBF24'
        : '#97f2cc';

  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<tr>
          <td style="padding-top: 24px;">
            <a href="${params.ctaUrl}" style="display:inline-block;background-color:#97f2cc;color:#1a1a1a;font-family:Inter,Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:12px;">
              ${params.ctaLabel}
            </a>
          </td>
        </tr>`
      : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${params.title}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#1a1a1a;color:#FFFFFF;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${params.preheader}</span>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#1a1a1a;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#333333;border:1px solid rgba(255,255,255,0.1);border-radius:24px;padding:36px 32px;">
            <tr>
              <td style="padding-bottom:22px;">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="vertical-align:middle;padding-right:10px;">
                      <img src="https://growy.simpora.dev/assets/brand/growy-logo.png" width="34" height="34" alt="Growy" style="display:block;border:0;outline:none;border-radius:8px;" />
                    </td>
                    <td style="vertical-align:middle;">
                      <span style="font-size:19px;font-weight:800;letter-spacing:0.08em;color:#FFFFFF;">GR<span style="color:#97f2cc;">O</span>WY</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:14px;">
                <span style="display:inline-block;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600;color:${badgeColor};border:1px solid ${badgeColor};background-color:rgba(255,255,255,0.04);">
                  ${params.badge}
                </span>
              </td>
            </tr>
            <tr>
              <td style="font-size:22px;font-weight:700;line-height:1.3;color:#FFFFFF;padding-bottom:12px;">
                ${params.title}
              </td>
            </tr>
            <tr>
              <td style="font-size:14px;line-height:1.65;color:#D1D1D6;">
                ${params.bodyHtml}
              </td>
            </tr>
            ${ctaBlock}
            <tr>
              <td style="padding-top:28px;border-top:1px solid rgba(255,255,255,0.1);margin-top:28px;font-size:12px;color:#A1A1AA;line-height:1.6;">
                <span style="font-weight:700;letter-spacing:0.12em;color:#FFFFFF;">SIMP<span style="color:#97f2cc;">O</span>RA</span> · Growy Personal Finance Intelligence<br />
                Questions? Reply or contact <a href="mailto:support@simpora.dev" style="color:#97f2cc;text-decoration:none;">support@simpora.dev</a>.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendResendEmail(to: string, subject: string, html: string): Promise<void> {
  const apiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  if (!apiKey || !to) {
    console.warn('Skipping email send (missing RESEND_API_KEY or recipient):', subject);
    return;
  }

  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to: [to],
      subject,
      html,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error('Resend API error:', res.status, errText);
  } else {
    console.log('Resend email sent:', subject, 'to', to);
  }
}

export async function sendSubscriptionConfirmedEmail(params: {
  to: string;
  planName: string;
  billingCycle: string;
  isTrial: boolean;
  nextBillingDate?: string | null;
}): Promise<void> {
  const dateLabel = formatFriendlyDate(params.nextBillingDate);
  const subject = params.isTrial
    ? `Your 30-day ${params.planName} trial is active`
    : `Welcome to ${params.planName}`;

  const html = wrapHtmlLayout({
    preheader: subject,
    badge: params.isTrial ? '30-Day Free Trial Active' : 'Subscription Confirmed',
    badgeTone: 'mint',
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;">Your <strong>${params.planName}</strong> (${params.billingCycle}) plan is now active.</p>
      <p style="margin:0 0 12px;">${
        params.isTrial
          ? `Your free trial runs until <strong>${dateLabel}</strong>. You won't be charged until then, and you can cancel anytime.`
          : `Your next billing date is <strong>${dateLabel}</strong>.`
      }</p>
      <p style="margin:0;">Unlocked benefits include expanded or unlimited accounts, transactions, budgets, recurring rules, loans, Growy Intelligence insights, and multi-device sync.</p>
    `,
    ctaLabel: 'Open Growy',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendCancellationScheduledEmail(params: {
  to: string;
  planName: string;
  accessEndsAt?: string | null;
}): Promise<void> {
  const dateLabel = formatFriendlyDate(params.accessEndsAt);
  const subject = `Your ${params.planName} cancellation is scheduled`;

  const html = wrapHtmlLayout({
    preheader: `Auto-renewal is off. You keep ${params.planName} access until ${dateLabel}.`,
    badge: 'Cancellation Scheduled',
    badgeTone: 'amber',
    title: 'Auto-renewal has been turned off',
    bodyHtml: `
      <p style="margin:0 0 12px;">We've scheduled the cancellation of your <strong>${params.planName}</strong> subscription.</p>
      <p style="margin:0 0 12px;">You will continue to enjoy full <strong>${params.planName}</strong> access until <strong>${dateLabel}</strong>.</p>
      <p style="margin:0;">After that date, your account will safely return to the Free plan. Zero data will be deleted — any items above Free limits simply become read-only until you upgrade again.</p>
    `,
    ctaLabel: 'Manage Subscription',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendRenewalReminderEmail(params: {
  to: string;
  planName: string;
  renewalDate?: string | null;
  amountLabel: string;
  isTrial: boolean;
}): Promise<void> {
  const dateLabel = formatFriendlyDate(params.renewalDate);
  const subject = params.isTrial
    ? `Reminder: Your ${params.planName} trial ends in 3 days`
    : `Upcoming ${params.planName} renewal on ${dateLabel}`;

  const html = wrapHtmlLayout({
    preheader: `${params.planName} renews on ${dateLabel} for ${params.amountLabel}.`,
    badge: 'Upcoming Renewal · 3 Days',
    badgeTone: 'mint',
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;">This is a friendly reminder that your <strong>${params.planName}</strong> plan is scheduled to renew on <strong>${dateLabel}</strong> for <strong>${params.amountLabel}</strong>.</p>
      <p style="margin:0;">If you'd like to switch plans, update your payment method, or cancel before renewal, you can manage your billing directly inside Growy Settings.</p>
    `,
    ctaLabel: 'Manage Billing in Growy',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendPaymentFailedGraceEmail(params: {
  to: string;
  planName: string;
  graceEndsAt?: string | null;
  portalUrl?: string;
}): Promise<void> {
  const dateLabel = formatFriendlyDate(params.graceEndsAt);
  const subject = `Action required: Payment failed for ${params.planName}`;

  const html = wrapHtmlLayout({
    preheader: `Update your payment method before ${dateLabel} to keep ${params.planName}.`,
    badge: '7-Day Grace Period',
    badgeTone: 'coral',
    title: 'Your recent payment did not go through',
    bodyHtml: `
      <p style="margin:0 0 12px;">We couldn't process the latest renewal payment for your <strong>${params.planName}</strong> subscription.</p>
      <p style="margin:0 0 12px;">Your access remains active during a <strong>7-day grace period</strong> ending on <strong>${dateLabel}</strong>. Please update your payment method before that deadline to avoid downgrading to Free.</p>
      <p style="margin:0;">Even if downgraded, 100% of your financial data stays preserved.</p>
    `,
    ctaLabel: 'Update Payment Method',
    ctaUrl: params.portalUrl || APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendInactivityWarningEmail(params: {
  to: string;
}): Promise<void> {
  const subject = 'Your Growy account has been inactive for 75 days';

  const html = wrapHtmlLayout({
    preheader: 'Sign in within 15 days to keep your Growy account active.',
    badge: 'Inactivity Notice · 15 Days Left',
    badgeTone: 'amber',
    title: 'Keep your Growy account active',
    bodyHtml: `
      <p style="margin:0 0 12px;">We noticed you haven't signed in to Growy in <strong>75 days</strong>.</p>
      <p style="margin:0 0 12px;">Under our 90-day inactivity retention policy, inactive free accounts are permanently deleted after 90 days. If you'd like to keep your account and data, simply sign in within the next <strong>15 days</strong>.</p>
      <p style="margin:0;">Signing in resets your activity timer immediately.</p>
    `,
    ctaLabel: 'Sign In to Keep Account',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendAccountDeletedEmail(params: {
  to: string;
}): Promise<void> {
  const subject = 'Your inactive Growy account has been deleted';

  const html = wrapHtmlLayout({
    preheader: 'Your Growy account was permanently deleted after 90 days of inactivity.',
    badge: 'Account Deleted',
    badgeTone: 'coral',
    title: 'Account deleted due to 90 days of inactivity',
    bodyHtml: `
      <p style="margin:0 0 12px;">Following our 75-day notice and 90 days of inactivity, your Growy account and all associated financial data have been permanently deleted.</p>
      <p style="margin:0;">You are always welcome to create a fresh account anytime at Growy.</p>
    `,
    ctaLabel: 'Visit Growy',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

