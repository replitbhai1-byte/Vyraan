import { api, type RazorpayErrorDetail, type RazorpayVerifyResponse } from '../services/api';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      close?: () => void;
      on: (event: string, handler: (response: Record<string, unknown>) => void) => void;
    };
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export interface LaunchRazorpayParams {
  orderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  onSuccess: (result: RazorpayVerifyResponse) => void;
  onFailure: (message: string, details?: RazorpayErrorDetail) => void;
  onDismiss?: () => void;
  onAlreadyPaid?: () => void;
}

function extractErrorDetails(
  raw: Record<string, unknown>,
  fallbackOrderId?: string,
  fallbackAmount?: number
): RazorpayErrorDetail {
  const err = (raw['error'] && typeof raw['error'] === 'object'
    ? raw['error']
    : raw) as Record<string, unknown>;
  const metadata = (err['metadata'] && typeof err['metadata'] === 'object'
    ? err['metadata']
    : {}) as Record<string, unknown>;

  return {
    code: String(err['code'] || '') || undefined,
    description: String(err['description'] || 'Payment was not completed.'),
    source: String(err['source'] || '') || undefined,
    step: String(err['step'] || '') || undefined,
    reason: String(err['reason'] || '') || undefined,
    paymentId: String(metadata['payment_id'] || err['payment_id'] || '') || undefined,
    orderId: String(metadata['order_id'] || err['order_id'] || fallbackOrderId || '') || undefined,
    method: String(err['method'] || '') || undefined,
    amount: fallbackAmount,
    status: 'failed',
  };
}

export async function launchRazorpayCheckout(params: LaunchRazorpayParams): Promise<void> {
  // Always check real server payment status BEFORE creating a fresh payment attempt
  try {
    const preStatus = await api.razorpayStatus(params.orderId);
    if (preStatus.paymentStatus === 'Paid') {
      params.onAlreadyPaid?.();
      return;
    }
  } catch {
    // Proceed to order creation which also guards Paid orders server-side
  }

  let orderRes: Awaited<ReturnType<typeof api.razorpayCreateOrder>>;
  try {
    orderRes = await api.razorpayCreateOrder(params.orderId);
  } catch (err) {
    params.onFailure(
      err instanceof Error ? err.message : 'Unable to initialize Razorpay order. Please retry.'
    );
    return;
  }

  if (orderRes.alreadyPaid) {
    params.onAlreadyPaid?.();
    return;
  }

  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    params.onFailure(
      'Unable to load Razorpay Checkout script. Please check your connection or ad blocker and retry.'
    );
    return;
  }

  let finished = false;
  let failureRecorded = false;

  const rzp = new window.Razorpay({
    key: orderRes.keyId,
    amount: orderRes.amountPaise,
    currency: orderRes.currency || 'INR',
    name: 'VYRAAN',
    description: `Order ${params.orderId}`,
    order_id: orderRes.razorpayOrderId,
    prefill: {
      name: params.customerName || orderRes.customerName || '',
      email: params.customerEmail || orderRes.customerEmail || '',
      contact: params.customerPhone || orderRes.customerPhone || '',
    },
    notes: {
      vyraanOrderId: params.orderId,
      mode: orderRes.mode,
    },
    theme: {
      color: '#2563FF',
    },
    retry: {
      enabled: true,
      max_count: 3,
    },
    config: {
      display: {
        preferences: {
          show_default_blocks: true,
        },
      },
    },
    modal: {
      confirm_close: true,
      ondismiss: () => {
        if (!finished && !failureRecorded) {
          params.onDismiss?.();
        }
      },
    },
    handler: async (response: Record<string, unknown>) => {
      finished = true;
      const razorpay_order_id = String(response['razorpay_order_id'] || orderRes.razorpayOrderId);
      const razorpay_payment_id = String(response['razorpay_payment_id'] || '');
      const razorpay_signature = String(response['razorpay_signature'] || '');

      try {
        const verified = await api.razorpayVerifyPayment({
          orderId: params.orderId,
          razorpay_order_id,
          razorpay_payment_id,
          razorpay_signature,
        });
        params.onSuccess(verified);
      } catch (err) {
        // Fallback: re-check authoritative server status before declaring failure
        try {
          const check = await api.razorpayStatus(params.orderId);
          if (check.paymentStatus === 'Paid') {
            params.onSuccess({
              ok: true,
              verified: true,
              paymentStatus: 'Paid',
              paymentId: check.razorpayPaymentId || razorpay_payment_id,
              orderId: params.orderId,
              mode: check.mode,
            });
            return;
          }
        } catch {
          // fall through to error callback
        }
        params.onFailure(
          err instanceof Error
            ? err.message
            : 'Payment signature could not be verified. Please check payment status before retrying.',
          {
            paymentId: razorpay_payment_id || undefined,
            orderId: razorpay_order_id || undefined,
            amount: orderRes.amountPaise,
            description: err instanceof Error ? err.message : 'Verification failed',
            status: 'verification_failed',
          }
        );
      }
    },
  });

  rzp.on('payment.failed', (response: Record<string, unknown>) => {
    failureRecorded = true;
    const details = extractErrorDetails(response, orderRes.razorpayOrderId, orderRes.amountPaise);
    void api
      .razorpayMarkFailed({
        orderId: params.orderId,
        razorpayOrderId: details.orderId,
        paymentId: details.paymentId,
        error: {
          code: details.code,
          description: details.description,
          source: details.source,
          step: details.step,
          reason: details.reason,
          method: details.method,
          amount: details.amount,
          status: details.status,
        },
      })
      .then((res) => {
        params.onFailure(res.userMessage || details.description || 'Payment failed.', {
          ...details,
          category: res.category,
        });
      })
      .catch(() => {
        params.onFailure(details.description || 'Payment failed. Please retry or use another method.', details);
      });
  });

  rzp.open();
}
