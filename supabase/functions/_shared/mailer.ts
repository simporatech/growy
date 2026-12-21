// Branded Bilingual HTML Email Utility for Growy via Resend REST API

export type EmailLocale = 'en' | 'es';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const FROM_ADDRESS = 'Growy by SIMPORA <noreply@simpora.dev>';
const APP_URL = Deno.env.get('APP_URL') ?? 'https://growy.simpora.dev';

export function resolveEmailLocale(
  subLocale?: string | null,
  metaLocale?: unknown
): EmailLocale {
  if (subLocale === 'es' || metaLocale === 'es') return 'es';
  return 'en';
}

function formatFriendlyDate(
  iso: string | null | undefined,
  locale: EmailLocale = 'en'
): string {
  if (!iso) {
    return locale === 'es'
      ? 'el final de tu período de facturación'
      : 'the end of your billing period';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale === 'es' ? 'es-ES' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function wrapHtmlLayout(params: {
  locale: EmailLocale;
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

  const footerText =
    params.locale === 'es'
      ? `Inteligencia Financiera Personal<br />¿Tienes dudas? Responde o escribe a <a href="mailto:support@simpora.dev" style="color:#97f2cc;text-decoration:none;">support@simpora.dev</a>.`
      : `Growy Personal Finance Intelligence<br />Questions? Reply or contact <a href="mailto:support@simpora.dev" style="color:#97f2cc;text-decoration:none;">support@simpora.dev</a>.`;

  return `<!doctype html>
<html lang="${params.locale}">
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
                <span style="font-weight:700;letter-spacing:0.12em;color:#FFFFFF;">SIMP<span style="color:#97f2cc;">O</span>RA</span> · ${footerText}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendResendEmailWithResult(
  to: string,
  subject: string,
  html: string
): Promise<{ ok: boolean; error?: string }> {
  const apiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  if (!apiKey || !to) {
    const msg = !apiKey ? 'Missing RESEND_API_KEY' : 'Missing recipient email';
    console.warn('Skipping email send:', msg, subject);
    return { ok: false, error: msg };
  }

  try {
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
      return { ok: false, error: `Resend API error (${res.status}): ${errText || 'Send failed'}` };
    }

    console.log('Resend email sent:', subject, 'to', to);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error sending email';
    console.error('Resend fetch error:', msg);
    return { ok: false, error: msg };
  }
}

async function sendResendEmail(to: string, subject: string, html: string): Promise<void> {
  await sendResendEmailWithResult(to, subject, html);
}

export async function sendSubscriptionConfirmedEmail(params: {
  to: string;
  planName: string;
  billingCycle: string;
  isTrial: boolean;
  nextBillingDate?: string | null;
  locale?: EmailLocale;
}): Promise<void> {
  const locale: EmailLocale = params.locale === 'es' ? 'es' : 'en';
  const dateLabel = formatFriendlyDate(params.nextBillingDate, locale);
  const cycleLabel =
    locale === 'es'
      ? params.billingCycle === 'yearly'
        ? 'anual'
        : 'mensual'
      : params.billingCycle;

  const subject =
    locale === 'es'
      ? params.isTrial
        ? `Tu prueba gratis de 30 días de ${params.planName} está activa`
        : `Bienvenido a ${params.planName}`
      : params.isTrial
        ? `Your 30-day ${params.planName} trial is active`
        : `Welcome to ${params.planName}`;

  const html = wrapHtmlLayout({
    locale,
    preheader: subject,
    badge:
      locale === 'es'
        ? params.isTrial
          ? 'Prueba Gratis de 30 Días Activa'
          : 'Suscripción Confirmada'
        : params.isTrial
          ? '30-Day Free Trial Active'
          : 'Subscription Confirmed',
    badgeTone: 'mint',
    title: subject,
    bodyHtml:
      locale === 'es'
        ? `
      <p style="margin:0 0 12px;">Tu plan <strong>${params.planName}</strong> (${cycleLabel}) ya está activo.</p>
      <p style="margin:0 0 12px;">${
        params.isTrial
          ? `Tu prueba gratuita termina el <strong>${dateLabel}</strong>. No se te cobrará hasta esa fecha y puedes cancelar en cualquier momento.`
          : `Tu próxima fecha de cobro es el <strong>${dateLabel}</strong>.`
      }</p>
      <p style="margin:0;">Ahora cuentas con límites ampliados o ilimitados en cuentas, transacciones, presupuestos, reglas recurrentes, préstamos, Growy Intelligence y sincronización multidispositivo.</p>
    `
        : `
      <p style="margin:0 0 12px;">Your <strong>${params.planName}</strong> (${cycleLabel}) plan is now active.</p>
      <p style="margin:0 0 12px;">${
        params.isTrial
          ? `Your free trial runs until <strong>${dateLabel}</strong>. You won't be charged until then, and you can cancel anytime.`
          : `Your next billing date is <strong>${dateLabel}</strong>.`
      }</p>
      <p style="margin:0;">Unlocked benefits include expanded or unlimited accounts, transactions, budgets, recurring rules, loans, Growy Intelligence insights, and multi-device sync.</p>
    `,
    ctaLabel: locale === 'es' ? 'Abrir Growy' : 'Open Growy',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendCancellationScheduledEmail(params: {
  to: string;
  planName: string;
  accessEndsAt?: string | null;
  locale?: EmailLocale;
}): Promise<void> {
  const locale: EmailLocale = params.locale === 'es' ? 'es' : 'en';
  const dateLabel = formatFriendlyDate(params.accessEndsAt, locale);
  const subject =
    locale === 'es'
      ? `La cancelación de tu plan ${params.planName} está programada`
      : `Your ${params.planName} cancellation is scheduled`;

  const html = wrapHtmlLayout({
    locale,
    preheader:
      locale === 'es'
        ? `Renovación automática desactivada. Mantienes acceso ${params.planName} hasta el ${dateLabel}.`
        : `Auto-renewal is off. You keep ${params.planName} access until ${dateLabel}.`,
    badge: locale === 'es' ? 'Cancelación Programada' : 'Cancellation Scheduled',
    badgeTone: 'amber',
    title:
      locale === 'es'
        ? 'La renovación automática ha sido desactivada'
        : 'Auto-renewal has been turned off',
    bodyHtml:
      locale === 'es'
        ? `
      <p style="margin:0 0 12px;">Hemos programado la cancelación de tu suscripción <strong>${params.planName}</strong>.</p>
      <p style="margin:0 0 12px;">Seguirás disfrutando de acceso completo a <strong>${params.planName}</strong> hasta el <strong>${dateLabel}</strong>.</p>
      <p style="margin:0;">Después de esa fecha, tu cuenta volverá de forma segura al plan Gratis. No se eliminará ningún dato: los elementos por encima del límite quedarán en solo lectura hasta que vuelvas a mejorar tu plan.</p>
    `
        : `
      <p style="margin:0 0 12px;">We've scheduled the cancellation of your <strong>${params.planName}</strong> subscription.</p>
      <p style="margin:0 0 12px;">You will continue to enjoy full <strong>${params.planName}</strong> access until <strong>${dateLabel}</strong>.</p>
      <p style="margin:0;">After that date, your account will safely return to the Free plan. Zero data will be deleted — any items above Free limits simply become read-only until you upgrade again.</p>
    `,
    ctaLabel: locale === 'es' ? 'Gestionar Suscripción' : 'Manage Subscription',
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
  locale?: EmailLocale;
}): Promise<void> {
  const locale: EmailLocale = params.locale === 'es' ? 'es' : 'en';
  const dateLabel = formatFriendlyDate(params.renewalDate, locale);
  const subject =
    locale === 'es'
      ? params.isTrial
        ? `Recordatorio: Tu prueba de ${params.planName} termina en 3 días`
        : `Próxima renovación de ${params.planName} el ${dateLabel}`
      : params.isTrial
        ? `Reminder: Your ${params.planName} trial ends in 3 days`
        : `Upcoming ${params.planName} renewal on ${dateLabel}`;

  const html = wrapHtmlLayout({
    locale,
    preheader:
      locale === 'es'
        ? `${params.planName} se renueva el ${dateLabel} por ${params.amountLabel}.`
        : `${params.planName} renews on ${dateLabel} for ${params.amountLabel}.`,
    badge: locale === 'es' ? 'Próxima Renovación · 3 Días' : 'Upcoming Renewal · 3 Days',
    badgeTone: 'mint',
    title: subject,
    bodyHtml:
      locale === 'es'
        ? `
      <p style="margin:0 0 12px;">Este es un recordatorio amigable de que tu plan <strong>${params.planName}</strong> se renovará el <strong>${dateLabel}</strong> por <strong>${params.amountLabel}</strong>.</p>
      <p style="margin:0;">Si deseas cambiar de plan, actualizar tu método de pago o cancelar antes de la renovación, puedes gestionarlo directamente desde Configuración en Growy.</p>
    `
        : `
      <p style="margin:0 0 12px;">This is a friendly reminder that your <strong>${params.planName}</strong> plan is scheduled to renew on <strong>${dateLabel}</strong> for <strong>${params.amountLabel}</strong>.</p>
      <p style="margin:0;">If you'd like to switch plans, update your payment method, or cancel before renewal, you can manage your billing directly inside Growy Settings.</p>
    `,
    ctaLabel: locale === 'es' ? 'Gestionar Facturación en Growy' : 'Manage Billing in Growy',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendPaymentFailedGraceEmail(params: {
  to: string;
  planName: string;
  graceEndsAt?: string | null;
  portalUrl?: string;
  locale?: EmailLocale;
}): Promise<void> {
  const locale: EmailLocale = params.locale === 'es' ? 'es' : 'en';
  const dateLabel = formatFriendlyDate(params.graceEndsAt, locale);
  const subject =
    locale === 'es'
      ? `Acción requerida: Falló el pago de ${params.planName}`
      : `Action required: Payment failed for ${params.planName}`;

  const html = wrapHtmlLayout({
    locale,
    preheader:
      locale === 'es'
        ? `Actualiza tu método de pago antes del ${dateLabel} para conservar ${params.planName}.`
        : `Update your payment method before ${dateLabel} to keep ${params.planName}.`,
    badge: locale === 'es' ? 'Período de Gracia · 7 Días' : '7-Day Grace Period',
    badgeTone: 'coral',
    title:
      locale === 'es'
        ? 'Tu pago reciente no pudo procesarse'
        : 'Your recent payment did not go through',
    bodyHtml:
      locale === 'es'
        ? `
      <p style="margin:0 0 12px;">No pudimos procesar el último pago de renovación de tu suscripción <strong>${params.planName}</strong>.</p>
      <p style="margin:0 0 12px;">Tu acceso continúa activo durante un <strong>período de gracia de 7 días</strong> hasta el <strong>${dateLabel}</strong>. Actualiza tu método de pago antes de esa fecha límite para evitar pasar al plan Gratis.</p>
      <p style="margin:0;">Incluso si bajas de plan, el 100% de tus datos financieros se conserva intacto.</p>
    `
        : `
      <p style="margin:0 0 12px;">We couldn't process the latest renewal payment for your <strong>${params.planName}</strong> subscription.</p>
      <p style="margin:0 0 12px;">Your access remains active during a <strong>7-day grace period</strong> ending on <strong>${dateLabel}</strong>. Please update your payment method before that deadline to avoid downgrading to Free.</p>
      <p style="margin:0;">Even if downgraded, 100% of your financial data stays preserved.</p>
    `,
    ctaLabel: locale === 'es' ? 'Actualizar Método de Pago' : 'Update Payment Method',
    ctaUrl: params.portalUrl || APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendInactivityWarningEmail(params: {
  to: string;
  locale?: EmailLocale;
}): Promise<void> {
  const locale: EmailLocale = params.locale === 'es' ? 'es' : 'en';
  const subject =
    locale === 'es'
      ? 'Tu cuenta de Growy será eliminada en 7 días'
      : 'Your Growy account will be deleted in 7 days';

  const html = wrapHtmlLayout({
    locale,
    preheader:
      locale === 'es'
        ? 'Inicia sesión en los próximos 7 días para cancelar la eliminación de tu cuenta.'
        : 'Sign in within 7 days to cancel deletion and keep your Growy data safe.',
    badge: locale === 'es' ? 'Aviso de Inactividad · 7 Días' : 'Inactivity Notice · 7 Days Left',
    badgeTone: 'amber',
    title:
      locale === 'es' ? 'Tu cuenta será eliminada en 7 días' : 'Your account will be deleted in 7 days',
    bodyHtml:
      locale === 'es'
        ? `
      <p style="margin:0 0 12px;">Notamos que tu cuenta gratuita de Growy lleva <strong>83 días</strong> sin actividad.</p>
      <p style="margin:0 0 12px;">Según nuestra política de retención de 90 días por inactividad, tu cuenta y todos tus datos financieros se eliminarán permanentemente en <strong>7 días</strong>. Si deseas cancelar la eliminación y mantener tus registros seguros, simplemente inicia sesión en <strong>growy.simpora.dev</strong>.</p>
      <p style="margin:0;">Al iniciar sesión se cancela la eliminación y se reinicia tu contador de actividad de inmediato.</p>
    `
        : `
      <p style="margin:0 0 12px;">We noticed your Free Growy account has been inactive for <strong>83 days</strong>.</p>
      <p style="margin:0 0 12px;">Under our 90-day inactivity policy, your account and all financial data will be permanently deleted in <strong>7 days</strong>. Simply sign in at <strong>growy.simpora.dev</strong> to cancel deletion immediately and keep your data safe.</p>
      <p style="margin:0;">Signing in resets your 90-day activity timer right away.</p>
    `,
    ctaLabel: locale === 'es' ? 'Iniciar Sesión para Cancelar Eliminación' : 'Sign In to Keep Account',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendAccountDeletedEmail(params: {
  to: string;
  locale?: EmailLocale;
}): Promise<void> {
  const locale: EmailLocale = params.locale === 'es' ? 'es' : 'en';
  const subject =
    locale === 'es'
      ? 'Tu cuenta inactiva de Growy ha sido eliminada'
      : 'Your inactive Growy account has been deleted';

  const html = wrapHtmlLayout({
    locale,
    preheader:
      locale === 'es'
        ? 'Tu cuenta de Growy fue eliminada permanentemente tras 90 días de inactividad.'
        : 'Your Growy account was permanently deleted after 90 days of inactivity.',
    badge: locale === 'es' ? 'Cuenta Eliminada' : 'Account Deleted',
    badgeTone: 'coral',
    title:
      locale === 'es'
        ? 'Cuenta eliminada por 90 días de inactividad'
        : 'Account deleted due to 90 days of inactivity',
    bodyHtml:
      locale === 'es'
        ? `
      <p style="margin:0 0 12px;">Tras nuestro aviso previo con 7 días de anticipación (a los 83 días) y haber completado 90 días de inactividad, tu cuenta de Growy y todos los datos financieros asociados han sido eliminados permanentemente.</p>
      <p style="margin:0;">Siempre serás bienvenido a crear una nueva cuenta cuando lo desees en Growy.</p>
    `
        : `
      <p style="margin:0 0 12px;">Following our 7-day advance notice (at 83 days) and 90 consecutive days of inactivity, your Growy account and all associated financial data have been permanently deleted.</p>
      <p style="margin:0;">You are always welcome to create a fresh account anytime at Growy.</p>
    `,
    ctaLabel: locale === 'es' ? 'Visitar Growy' : 'Visit Growy',
    ctaUrl: APP_URL,
  });

  await sendResendEmail(params.to, subject, html);
}

export async function sendAdminAccessConfirmationEmail(params: {
  to: string;
  locale?: EmailLocale | null;
  isNewUser?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const isBilingual = params.locale !== 'en' && params.locale !== 'es';
  const layoutLocale: EmailLocale = params.locale === 'es' ? 'es' : 'en';

  const subject = isBilingual
    ? params.isNewUser
      ? 'Tu cuenta de Growy está lista · Your Growy account is ready'
      : 'Confirmación de acceso a Growy · Growy access confirmation'
    : layoutLocale === 'es'
      ? params.isNewUser
        ? 'Tu cuenta de Growy está lista'
        : 'Confirmación de acceso a Growy'
      : params.isNewUser
        ? 'Your Growy account is ready'
        : 'Your Growy access confirmation';

  const badge = isBilingual
    ? 'Acceso Confirmado · Access Confirmed'
    : layoutLocale === 'es'
      ? 'Acceso Confirmado'
      : 'Access Confirmed';

  const title = isBilingual
    ? params.isNewUser
      ? 'Bienvenido a Growy / Welcome to Growy'
      : 'Tu acceso a Growy / Your Growy access'
    : layoutLocale === 'es'
      ? params.isNewUser
        ? 'Bienvenido a Growy'
        : 'Confirma tu acceso a Growy'
      : params.isNewUser
        ? 'Welcome to Growy'
        : 'Your Growy access is confirmed';

  const bodyHtml = isBilingual
    ? `
      <p style="margin:0 0 10px;"><strong>ES:</strong> Tu cuenta de Growy ha sido ${params.isNewUser ? 'creada y confirmada' : 'confirmada'}. Ya puedes ingresar con tu correo <strong>${params.to}</strong> y elegir tu idioma al iniciar el tour guiado.</p>
      <p style="margin:0 0 16px;"><strong>EN:</strong> Your Growy account has been ${params.isNewUser ? 'created and confirmed' : 'confirmed'}. You can sign in using <strong>${params.to}</strong> and choose your preferred language during the guided tour.</p>
      <div style="background-color:rgba(0,0,0,0.28);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:14px 16px;margin-bottom:14px;font-size:13px;line-height:1.6;">
        <div><span style="color:#A1A1AA;">Email / Correo:</span> <strong style="color:#FFFFFF;">${params.to}</strong></div>
        <div><span style="color:#A1A1AA;">App URL:</span> <a href="${APP_URL}" style="color:#97f2cc;text-decoration:none;font-weight:600;">${APP_URL}</a></div>
      </div>
    `
    : layoutLocale === 'es'
      ? `
      <p style="margin:0 0 14px;">Tu cuenta de Growy ha sido ${params.isNewUser ? 'creada y confirmada' : 'confirmada'}. Ya puedes iniciar sesión con tu correo electrónico y acceder directamente a la aplicación.</p>
      <div style="background-color:rgba(0,0,0,0.28);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:14px 16px;margin-bottom:14px;font-size:13px;line-height:1.6;">
        <div><span style="color:#A1A1AA;">Correo:</span> <strong style="color:#FFFFFF;">${params.to}</strong></div>
        <div><span style="color:#A1A1AA;">Acceso directo:</span> <a href="${APP_URL}" style="color:#97f2cc;text-decoration:none;font-weight:600;">${APP_URL}</a></div>
      </div>
    `
      : `
      <p style="margin:0 0 14px;">Your Growy account has been ${params.isNewUser ? 'created and confirmed' : 'confirmed'}. You can sign in with your email and access Growy right away.</p>
      <div style="background-color:rgba(0,0,0,0.28);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:14px 16px;margin-bottom:14px;font-size:13px;line-height:1.6;">
        <div><span style="color:#A1A1AA;">Email:</span> <strong style="color:#FFFFFF;">${params.to}</strong></div>
        <div><span style="color:#A1A1AA;">Direct link:</span> <a href="${APP_URL}" style="color:#97f2cc;text-decoration:none;font-weight:600;">${APP_URL}</a></div>
      </div>
    `;

  const ctaLabel = isBilingual
    ? 'Abrir Growy · Open Growy'
    : layoutLocale === 'es'
      ? 'Abrir Growy'
      : 'Open Growy';

  const html = wrapHtmlLayout({
    locale: layoutLocale,
    preheader: subject,
    badge,
    badgeTone: 'mint',
    title,
    bodyHtml,
    ctaLabel,
    ctaUrl: APP_URL,
  });

  return await sendResendEmailWithResult(params.to, subject, html);
}
