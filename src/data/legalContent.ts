import { Locale } from '../i18n/LanguageContext';
import { LegalDocKey } from '../utils/legalRoute';

export interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  badge: string;
  effectiveDateLabel: string;
  effectiveDateValue: string;
  intro: string;
  sections: LegalSection[];
  contactHeading: string;
  contactBody: string;
}

export const LEGAL_DOCUMENTS: Record<Locale, Record<LegalDocKey, LegalDocument>> = {
  en: {
    terms: {
      title: 'Terms of Service',
      badge: 'SIMPORA Tech · Legal',
      effectiveDateLabel: 'Effective Date',
      effectiveDateValue: 'December 2026',
      intro:
        'These Terms of Service ("Terms") govern your access to and use of Growy (https://growy.simpora.dev), a personal finance intelligence platform operated by SIMPORA Tech ("SIMPORA", "we", "our"). By creating an account or using Growy, you agree to these Terms.',
      sections: [
        {
          heading: '1. Merchant of Record & Billing (Paddle.com)',
          paragraphs: [
            'All paid orders, subscriptions, invoicing, sales tax/VAT collection, and payment processing for Growy are conducted by Paddle.com ("Paddle"), our authorized Merchant of Record.',
            'By purchasing a Growy subscription, you agree to Paddle’s checkout terms and authorize Paddle to charge your selected payment method on a recurring basis according to your chosen billing cycle (monthly or yearly).',
          ],
        },
        {
          heading: '2. Subscription Tiers & 30-Day Free Trial',
          paragraphs: [
            'Growy offers three tiers: Free, Growy Plus, and Growy Pro. New eligible users may start a 30-day free trial on Growy Pro before any charge occurs.',
          ],
          bullets: [
            'Auto-Renewal: Paid subscriptions automatically renew at the end of each billing cycle unless you cancel prior to the renewal date inside Growy Settings.',
            '7-Day Grace Period: If a renewal payment fails, your paid access remains active during a 7-day grace period while you update your payment method. If payment is not resolved within 7 days, the account safely transitions to the Free tier.',
            'Over-Quota Downgrade Protection: Downgrading or returning to the Free tier never deletes your existing financial records. Items exceeding Free plan caps simply become read-only (and excess recurring rules pause) until you upgrade again or remove excess items.',
          ],
        },
        {
          heading: '3. 90-Day Account Inactivity Policy',
          paragraphs: [
            'To protect user privacy and keep our infrastructure lean, Free accounts with no sign-in activity for 90 consecutive days are subject to permanent automated deletion.',
            'We will send a reminder email at 83 days of inactivity (7 days before deletion) so you can sign in and immediately reset your activity timer. Paid active (Plus/Pro) and Lifetime VIP accounts are exempt from inactivity deletion.',
          ],
        },
        {
          heading: '4. Acceptable Use & Account Security',
          paragraphs: [
            'You are responsible for safeguarding your login credentials and maintaining accurate account information. Growy supports up to 5 active device sessions per account.',
            'Automated scraping, reverse engineering, unauthorized resale, or abusive API/AI usage is prohibited and may result in suspension or termination.',
          ],
        },
        {
          heading: '5. Informational Disclaimer (No Financial Advice)',
          paragraphs: [
            'Growy, including Growy Intelligence AI insights and financial projections, is provided strictly for personal organization and informational purposes. SIMPORA Tech is not a licensed financial advisor, tax consultant, accountant, or law firm. Always consult qualified professionals before making major financial, tax, or legal decisions.',
            'To the maximum extent permitted by applicable law, Growy is provided "as is" without warranties of any kind, and SIMPORA Tech’s liability is limited to the fees paid by you for the service during the preceding 12 months.',
          ],
        },
      ],
      contactHeading: 'Company & Legal Contact',
      contactBody:
        'Operated by SIMPORA Tech · Copán Ruinas, Honduras · Email: jdubon@simpora.dev · Web: https://growy.simpora.dev',
    },

    privacy: {
      title: 'Privacy Policy',
      badge: 'Local-First & Zero-Knowledge',
      effectiveDateLabel: 'Effective Date',
      effectiveDateValue: 'December 2026',
      intro:
        'At SIMPORA Tech, your financial privacy is foundational. This Privacy Policy explains how Growy (https://growy.simpora.dev) collects, stores, processes, and protects your information.',
      sections: [
        {
          heading: '1. Local-First & Zero-Knowledge Architecture',
          paragraphs: [
            'Growy is designed with a Local-First privacy architecture. Your accounts, transactions, budgets, goals, and loans are stored locally in your browser and, when you sign in for Cloud Sync, transmitted over encrypted HTTPS/TLS channels and strictly isolated per user in PostgreSQL via Row Level Security (RLS).',
            'We never sell, rent, or trade your personal or financial data with advertisers, data brokers, or third parties.',
          ],
        },
        {
          heading: '2. Growy Intelligence (AI) Data Handling',
          paragraphs: [
            'When you use Growy Intelligence, only the minimal financial context required to answer your prompt is processed to generate your personalized insights.',
            'Your personal financial records are never used to train public or third-party foundation AI models.',
          ],
        },
        {
          heading: '3. Core Infrastructure Sub-Processors',
          paragraphs: [
            'Growy relies on a minimal set of vetted infrastructure providers to operate reliably:',
          ],
          bullets: [
            'Supabase: Authentication, encrypted database storage, Row Level Security isolation, and Edge Functions.',
            'Vercel: Global web application hosting and edge delivery.',
            'Paddle (Paddle.com): Merchant of Record, payment processing, invoicing, and global tax compliance. Growy never receives or stores your raw credit card numbers.',
            'Resend: Transactional and subscription lifecycle emails sent from noreply@simpora.dev.',
          ],
        },
        {
          heading: '4. Your Data Rights (Export & Permanent Deletion)',
          paragraphs: [
            'You retain 100% ownership of your financial data at all times:',
          ],
          bullets: [
            'Export Anytime: Export your financial records cleanly (Excel/PDF) directly from Growy.',
            'Permanent Account Deletion: Delete your account at any time inside Settings. This permanently wipes your authentication record, Cloud Sync vault, active device sessions, subscription metadata, and local browser data.',
          ],
        },
      ],
      contactHeading: 'Privacy & Data Protection Contact',
      contactBody:
        'SIMPORA Tech · Copán Ruinas, Honduras · Email: jdubon@simpora.dev · Web: https://growy.simpora.dev',
    },

    refund: {
      title: 'Refund Policy',
      badge: 'SIMPORA Tech · Billing Policy',
      effectiveDateLabel: 'Effective Date',
      effectiveDateValue: 'December 2026',
      intro:
        'All payments for Growy Plus and Growy Pro are processed by Paddle.com as our Merchant of Record. Please review this Refund Policy carefully before starting a paid subscription.',
      sections: [
        {
          heading: '1. 30-Day Free Trial Before Any Charge',
          paragraphs: [
            'To ensure you can evaluate Growy thoroughly without risk, Growy Pro includes a 30-day free trial before any payment is collected.',
            'You may cancel auto-renewal at any time during the trial or any active billing period directly inside Growy Settings to prevent future charges.',
          ],
        },
        {
          heading: '2. Strict No-Refund Policy',
          paragraphs: [
            'All subscription payments are final and non-refundable. Once a billing cycle is charged, we do not issue refunds or credits for:',
          ],
          bullets: [
            'Unused subscription time or partial billing periods.',
            'Forgotten cancellations prior to a scheduled renewal date.',
            'Accidental renewals or plan downgrades mid-cycle.',
          ],
        },
        {
          heading: '3. Exceptional & Emergency Clause',
          paragraphs: [
            'Exceptions are evaluated strictly on a case-by-case basis only in the event of a verified critical billing or technical failure caused by Growy, or where a refund is strictly mandated by applicable consumer protection law (handled through Paddle as Merchant of Record).',
            'If you believe you experienced a verified billing or technical error, contact jdubon@simpora.dev within 7 days of the charge with your account email, Paddle transaction/order ID, and a description of the issue for emergency review.',
          ],
        },
      ],
      contactHeading: 'Billing & Emergency Review Contact',
      contactBody:
        'SIMPORA Tech · Copán Ruinas, Honduras · Email: jdubon@simpora.dev · Web: https://growy.simpora.dev',
    },
  },

  es: {
    terms: {
      title: 'Términos de Servicio',
      badge: 'SIMPORA Tech · Legal',
      effectiveDateLabel: 'Fecha de vigencia',
      effectiveDateValue: 'Diciembre de 2026',
      intro:
        'Estos Términos de Servicio ("Términos") rigen tu acceso y uso de Growy (https://growy.simpora.dev), una plataforma de inteligencia financiera personal operada por SIMPORA Tech ("SIMPORA", "nosotros"). Al crear una cuenta o usar Growy, aceptas estos Términos.',
      sections: [
        {
          heading: '1. Comerciante Registrado y Facturación (Paddle.com)',
          paragraphs: [
            'Todos los pedidos pagos, suscripciones, facturación, recaudación de impuestos/IVA y procesamiento de pagos de Growy son gestionados por Paddle.com ("Paddle"), nuestro Merchant of Record (Comerciante Registrado) autorizado.',
            'Al adquirir una suscripción de Growy, aceptas los términos de pago de Paddle y autorizas a Paddle a realizar cargos recurrentes a tu método de pago según el ciclo elegido (mensual o anual).',
          ],
        },
        {
          heading: '2. Planes de Suscripción y Prueba Gratis de 30 Días',
          paragraphs: [
            'Growy ofrece tres planes: Gratis, Growy Plus y Growy Pro. Los usuarios elegibles pueden iniciar una prueba gratuita de 30 días en Growy Pro antes de que se realice cualquier cobro.',
          ],
          bullets: [
            'Renovación automática: Las suscripciones pagas se renuevan automáticamente al final de cada período salvo que canceles antes de la fecha de renovación desde Configuración en Growy.',
            'Período de gracia de 7 días: Si falla un cobro de renovación, tu acceso pago permanece activo durante 7 días mientras actualizas tu método de pago. Si no se resuelve en 7 días, la cuenta pasa de forma segura al plan Gratis.',
            'Protección de datos al bajar de plan: Bajar de plan o volver al plan Gratis nunca elimina tus registros financieros. Los elementos por encima del límite pasan a solo lectura (y las reglas recurrentes excedentes se pausan) hasta que vuelvas a subir de plan o liberes espacio.',
          ],
        },
        {
          heading: '3. Política de Inactividad de 90 Días',
          paragraphs: [
            'Para proteger la privacidad y mantener nuestra infraestructura eficiente, las cuentas gratuitas sin actividad de inicio de sesión durante 90 días consecutivos están sujetas a eliminación automática permanente.',
            'Enviaremos un aviso por correo electrónico a los 83 días de inactividad (7 días antes de la eliminación) para que puedas iniciar sesión y reiniciar el contador de inmediato. Las cuentas pagas activas (Plus/Pro) y VIP Vitalicio están exentas.',
          ],
        },
        {
          heading: '4. Uso Aceptable y Seguridad de la Cuenta',
          paragraphs: [
            'Eres responsable de resguardar tus credenciales de acceso. Growy permite hasta 5 sesiones de dispositivos activos por cuenta.',
            'Se prohíbe el scraping automatizado, la ingeniería inversa, la reventa no autorizada o el abuso de API/IA, lo cual puede derivar en la suspensión de la cuenta.',
          ],
        },
        {
          heading: '5. Aviso Informativo (No es Asesoría Financiera)',
          paragraphs: [
            'Growy, incluyendo los análisis de Growy Intelligence y proyecciones, se ofrece estrictamente con fines informativos y de organización personal. SIMPORA Tech no es asesor financiero, fiscal, contable ni firma legal. Consulta a profesionales calificados antes de tomar decisiones financieras o fiscales importantes.',
            'En la máxima medida permitida por la ley, Growy se proporciona "tal cual" y la responsabilidad de SIMPORA Tech se limita a los montos pagados por el servicio durante los 12 meses previos.',
          ],
        },
      ],
      contactHeading: 'Contacto Legal y Corporativo',
      contactBody:
        'Operado por SIMPORA Tech · Copán Ruinas, Honduras · Correo: jdubon@simpora.dev · Web: https://growy.simpora.dev',
    },

    privacy: {
      title: 'Política de Privacidad',
      badge: 'Arquitectura Local-First y Zero-Knowledge',
      effectiveDateLabel: 'Fecha de vigencia',
      effectiveDateValue: 'Diciembre de 2026',
      intro:
        'En SIMPORA Tech, tu privacidad financiera es fundamental. Esta Política de Privacidad explica cómo Growy (https://growy.simpora.dev) recopila, almacena, procesa y protege tu información.',
      sections: [
        {
          heading: '1. Arquitectura Local-First y Zero-Knowledge',
          paragraphs: [
            'Growy está diseñado con una arquitectura Local-First. Tus cuentas, transacciones, presupuestos, metas y préstamos se almacenan localmente en tu navegador y, al activar Cloud Sync, viajan cifrados mediante HTTPS/TLS y quedan aislados estrictamente por usuario en PostgreSQL mediante Row Level Security (RLS).',
            'Nunca vendemos, alquilamos ni compartimos tu información personal o financiera con anunciantes, corredores de datos o terceros.',
          ],
        },
        {
          heading: '2. Manejo de Datos en Growy Intelligence (IA)',
          paragraphs: [
            'Cuando utilizas Growy Intelligence, solo se procesa el contexto financiero mínimo necesario para responder tu consulta y generar tus análisis.',
            'Tus registros financieros personales nunca se utilizan para entrenar modelos públicos o de terceros.',
          ],
        },
        {
          heading: '3. Subprocesadores de Infraestructura',
          paragraphs: [
            'Growy utiliza un conjunto mínimo de proveedores confiables para operar el servicio:',
          ],
          bullets: [
            'Supabase: Autenticación, base de datos cifrada, aislamiento por Row Level Security y Edge Functions.',
            'Vercel: Alojamiento web global y distribución en el borde.',
            'Paddle (Paddle.com): Comerciante Registrado, procesamiento de pagos, facturación y cumplimiento fiscal. Growy nunca recibe ni almacena los números completos de tu tarjeta.',
            'Resend: Correos transaccionales y de ciclo de vida enviados desde noreply@simpora.dev.',
          ],
        },
        {
          heading: '4. Tus Derechos (Exportación y Eliminación Permanente)',
          paragraphs: [
            'Conservas el 100% de la propiedad de tus datos financieros en todo momento:',
          ],
          bullets: [
            'Exportación en cualquier momento: Exporta tus registros (Excel/PDF) directamente desde Growy.',
            'Eliminación permanente de cuenta: Puedes eliminar tu cuenta en cualquier momento desde Configuración. Esto borra de forma permanente tu registro de autenticación, bóveda Cloud Sync, sesiones de dispositivos, metadatos de suscripción y datos locales.',
          ],
        },
      ],
      contactHeading: 'Contacto de Privacidad y Protección de Datos',
      contactBody:
        'SIMPORA Tech · Copán Ruinas, Honduras · Correo: jdubon@simpora.dev · Web: https://growy.simpora.dev',
    },

    refund: {
      title: 'Política de Reembolsos',
      badge: 'SIMPORA Tech · Política de Facturación',
      effectiveDateLabel: 'Fecha de vigencia',
      effectiveDateValue: 'Diciembre de 2026',
      intro:
        'Todos los pagos de Growy Plus y Growy Pro son procesados por Paddle.com como nuestro Merchant of Record. Lee cuidadosamente esta Política de Reembolsos antes de iniciar una suscripción paga.',
      sections: [
        {
          heading: '1. Prueba Gratuita de 30 Días Antes de Cualquier Cobro',
          paragraphs: [
            'Para que puedas evaluar Growy sin riesgo, Growy Pro incluye una prueba gratuita de 30 días antes de realizarse cualquier cobro.',
            'Puedes cancelar la renovación automática en cualquier momento durante la prueba o cualquier período activo directamente desde Configuración en Growy para evitar cargos futuros.',
          ],
        },
        {
          heading: '2. Política Estricta de No Reembolso',
          paragraphs: [
            'Todos los pagos de suscripción son finales y no reembolsables. Una vez procesado un cobro, no emitimos reembolsos ni créditos por:',
          ],
          bullets: [
            'Tiempo no utilizado o períodos parciales de facturación.',
            'Olvido de cancelar antes de la fecha programada de renovación.',
            'Renovaciones accidentales o cambios de plan a mitad de ciclo.',
          ],
        },
        {
          heading: '3. Cláusula de Excepción y Emergencia',
          paragraphs: [
            'Solo se evaluarán excepciones caso por caso ante una falla técnica o de facturación crítica y verificada causada por Growy, o cuando sea estrictamente obligatorio por leyes imperativas de protección al consumidor (gestionado a través de Paddle como Merchant of Record).',
            'Si consideras que ocurrió un error técnico o de cobro verificado, escribe a jdubon@simpora.dev dentro de los 7 días posteriores al cargo incluyendo el correo de tu cuenta, el ID de transacción/orden de Paddle y el detalle del incidente para revisión de emergencia.',
          ],
        },
      ],
      contactHeading: 'Contacto de Facturación y Revisión de Emergencia',
      contactBody:
        'SIMPORA Tech · Copán Ruinas, Honduras · Correo: jdubon@simpora.dev · Web: https://growy.simpora.dev',
    },
  },
};

