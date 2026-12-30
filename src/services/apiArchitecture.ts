/**
 * VYRAAN Future Backend Integration Blueprint
 * -------------------------------------------
 * IMPORTANT: This static prototype stores demo state strictly inside browser
 * `localStorage` (`vyraan_store_v2`). None of the functions below call live
 * external servers, send SMS/OTP, charge real payments, or forward orders.
 *
 * When moving to production, replace each placeholder adapter with an
 * authenticated server-side API route (`/api/*`). Never expose API keys or
 * supplier credentials in frontend code.
 */

export interface BackendIntegrationStatus {
  service: 'auth' | 'payments' | 'suppliers' | 'tracking' | 'notifications';
  mode: 'demo-local';
  endpointPlaceholder: string;
  notes: string;
}

export const FUTURE_BACKEND_ENDPOINTS: BackendIntegrationStatus[] = [
  {
    service: 'auth',
    mode: 'demo-local',
    endpointPlaceholder: '/api/auth/otp/send & /api/auth/oauth/google',
    notes: 'Connect SMS OTP gateway (e.g. MSG91/Twilio) and Google OAuth 2.0 on backend.',
  },
  {
    service: 'payments',
    mode: 'demo-local',
    endpointPlaceholder: '/api/payments/razorpay/order, /verify, /qr & /webhook',
    notes: 'Verify Razorpay signatures, live payment capture status, and raw-body HMAC webhooks strictly server-side before marking paid.',
  },
  {
    service: 'suppliers',
    mode: 'demo-local',
    endpointPlaceholder: '/api/suppliers/sync-stock & /api/suppliers/forward-order',
    notes: 'Sync authorized dropshipping supplier catalogs, cost prices, and order dispatch webhooks.',
  },
  {
    service: 'tracking',
    mode: 'demo-local',
    endpointPlaceholder: '/api/shipping/awb-status',
    notes: 'Pull live courier AWB tracking updates from Shiprocket / Delhivery APIs.',
  },
  {
    service: 'notifications',
    mode: 'demo-local',
    endpointPlaceholder: '/api/notifications/dispatch',
    notes: 'Send transactional WhatsApp, SMS, and email order alerts server-side.',
  },
];

export interface SupplierForwardPayload {
  orderId: string;
  supplierProductId: string;
  quantity: number;
  shippingCity: string;
  shippingPincode: string;
}

export interface SupplierForwardResult {
  mode: 'demo';
  accepted: boolean;
  referenceId: string;
  message: string;
}

/**
 * Simulated dropshipping order forwarding preview.
 * Does NOT make any network request.
 */
export async function previewSupplierOrderForward(
  payload: SupplierForwardPayload
): Promise<SupplierForwardResult> {
  return {
    mode: 'demo',
    accepted: true,
    referenceId: `DEMO-FWD-${payload.orderId.replace(/\D/g, '').slice(-5) || '10001'}`,
    message: `Demo preview queued for SKU ${payload.supplierProductId} (qty ${payload.quantity}). No live supplier API is connected.`,
  };
}
