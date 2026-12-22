import { initializePaddle, Paddle } from '@paddle/paddle-js';

let paddleInstancePromise: Promise<Paddle | null> | null = null;
let checkoutCompletedListener: (() => void) | null = null;

function cleanEnvValue(value: string | undefined): string {
  if (!value) return '';
  return value.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

function resolvePaddleEnvironment(token: string): 'production' | 'sandbox' {
  if (token.startsWith('live_')) return 'production';
  if (token.startsWith('test_')) return 'sandbox';
  const envRaw = cleanEnvValue(import.meta.env.VITE_PADDLE_ENV).toLowerCase();
  if (envRaw === 'production' || envRaw === 'live') return 'production';
  return 'sandbox';
}

export function isPaddleConfigured(): boolean {
  return Boolean(cleanEnvValue(import.meta.env.VITE_PADDLE_CLIENT_TOKEN));
}

export function setOnPaddleCheckoutCompleted(cb: (() => void) | null): void {
  checkoutCompletedListener = cb;
}

export async function getPaddleInstance(): Promise<Paddle | null> {
  if (typeof window === 'undefined') return null;
  const token = cleanEnvValue(import.meta.env.VITE_PADDLE_CLIENT_TOKEN);
  if (!token) {
    console.warn('[Paddle] Missing VITE_PADDLE_CLIENT_TOKEN.');
    return null;
  }

  if (!paddleInstancePromise) {
    const environment = resolvePaddleEnvironment(token);
    const configuredEnv = cleanEnvValue(import.meta.env.VITE_PADDLE_ENV) || '(unset)';
    console.info('[Paddle] Initializing:', {
      environment,
      configuredEnv,
      tokenPrefix: token.slice(0, 5),
    });

    paddleInstancePromise = initializePaddle({
      environment,
      token,
      eventCallback: (event) => {
        if (event.name === 'checkout.error' || event.name === 'checkout.failed') {
          console.error(`[Paddle Event] ${event.name}:`, event);
        } else {
          console.info(`[Paddle Event] ${event.name ?? 'unknown'}:`, event);
        }

        if (event.name === 'checkout.completed') {
          checkoutCompletedListener?.();
        }
      },
    })
      .then((instance) => {
        if (!instance) {
          console.error('[Paddle] initializePaddle returned undefined.');
          paddleInstancePromise = null;
        }
        return instance ?? null;
      })
      .catch((error) => {
        console.error('[Paddle] initializePaddle failed:', error);
        paddleInstancePromise = null;
        return null;
      });
  }

  return paddleInstancePromise;
}

export async function openPaddleCheckout(params: {
  priceId: string;
  userId: string;
  email: string;
  locale?: 'en' | 'es';
}): Promise<boolean> {
  const priceId = cleanEnvValue(params.priceId);
  const paddle = await getPaddleInstance();
  if (!paddle || !priceId) {
    console.error('[Paddle] Cannot open checkout:', {
      hasInstance: Boolean(paddle),
      hasPriceId: Boolean(priceId),
    });
    return false;
  }

  console.info('[Paddle] Opening checkout:', {
    priceId,
    locale: params.locale === 'es' ? 'es' : 'en',
  });

  paddle.Checkout.open({
    items: [{ priceId, quantity: 1 }],
    customer: params.email ? { email: params.email } : undefined,
    customData: { user_id: params.userId },
    settings: {
      displayMode: 'overlay',
      theme: 'dark',
      locale: params.locale === 'es' ? 'es' : 'en',
    },
  });

  return true;
}

