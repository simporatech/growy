import { initializePaddle, Paddle } from '@paddle/paddle-js';

let paddleInstancePromise: Promise<Paddle | null> | null = null;
let checkoutCompletedListener: (() => void) | null = null;

export function isPaddleConfigured(): boolean {
  return Boolean(import.meta.env.VITE_PADDLE_CLIENT_TOKEN?.trim());
}

export function setOnPaddleCheckoutCompleted(cb: (() => void) | null): void {
  checkoutCompletedListener = cb;
}

export async function getPaddleInstance(): Promise<Paddle | null> {
  if (typeof window === 'undefined') return null;
  const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN?.trim();
  if (!token) return null;

  if (!paddleInstancePromise) {
    const envRaw = (import.meta.env.VITE_PADDLE_ENV ?? 'sandbox').trim().toLowerCase();
    const environment = envRaw === 'production' ? 'production' : 'sandbox';

    paddleInstancePromise = initializePaddle({
      environment,
      token,
      eventCallback: (event) => {
        if (event.name === 'checkout.completed') {
          checkoutCompletedListener?.();
        }
      },
    }).then((instance) => instance ?? null);
  }

  return paddleInstancePromise;
}

export async function openPaddleCheckout(params: {
  priceId: string;
  userId: string;
  email: string;
  locale?: 'en' | 'es';
}): Promise<boolean> {
  const paddle = await getPaddleInstance();
  if (!paddle || !params.priceId) return false;

  paddle.Checkout.open({
    items: [{ priceId: params.priceId, quantity: 1 }],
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

