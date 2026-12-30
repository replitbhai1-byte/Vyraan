import crypto from 'node:crypto';
import express, { type Response } from 'express';
import QRCode from 'qrcode';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  notifications,
  orderItems,
  orders,
  siteSettings,
  users,
} from '../db/schema.ts';
import {
  isSuperAdminUser,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';

export const DIRECT_UPI_SETTINGS_KEY = 'direct_upi_settings';

export type UpiPaymentStatus =
  | 'AWAITING_PAYMENT'
  | 'PENDING_VERIFICATION'
  | 'PAID'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_REJECTED';

export type UpiVerificationMethod = 'NONE' | 'MANUAL_ADMIN' | 'PROVIDER_API';

export interface DirectUpiSettings {
  upiId: string;
  merchantName: string;
  displayName: string;
  description: string;
  enabled: boolean;
  instructions: string;
  updatedByUid?: string;
  updatedAt?: string;
}

export const DEFAULT_DIRECT_UPI_SETTINGS: DirectUpiSettings = {
  upiId: '',
  merchantName: 'VYRAAN',
  displayName: 'VYRAAN',
  description: 'VYRAAN Order Payment',
  enabled: false,
  instructions:
    'Scan the QR code with Google Pay, PhonePe, Paytm, BHIM, or any UPI app. Pay the exact amount shown, then submit your 12-digit UTR / UPI Reference Number below for verification. Your order is confirmed only after VYRAAN verifies receipt of funds.',
};

// Standard UPI VPA format validation: localpart@psp
export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const UTR_REGEX = /^[A-Za-z0-9-]{6,32}$/;

export function isValidUpiId(value: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed || trimmed.length > 320 || trimmed.includes('..')) return false;
  return UPI_ID_REGEX.test(trimmed);
}

export function normalizeUtr(value: string): string {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isAuthorizedProviderConfigured(): boolean {
  // Currently no authorized bank/UPI auto-verification webhook secret is configured.
  // Keeping this explicit ensures honest manual verification until connected.
  return Boolean(
    process.env['UPI_PROVIDER_WEBHOOK_SECRET'] && process.env['UPI_PROVIDER_API_KEY']
  );
}

export function getVerificationMode(): 'manual_admin_verification' | 'provider_api' {
  return isAuthorizedProviderConfigured() ? 'provider_api' : 'manual_admin_verification';
}

export function buildUpiUri(params: {
  upiId: string;
  merchantName: string;
  amount: number;
  txRef: string;
  description?: string;
}): string {
  const pa = params.upiId.trim();
  const pn = (params.merchantName || 'VYRAAN').trim().slice(0, 60);
  const am = Number(params.amount).toFixed(2);
  const tr = params.txRef.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 35);
  const tn = (params.description || `VYRAAN Order ${tr}`)
    .trim()
    .replace(/[^\w\s.,#/-]/g, '')
    .slice(0, 50);

  // Use encodeURIComponent (%20) rather than URLSearchParams (+) for broad Indian UPI app compatibility
  const parts = [
    `pa=${encodeURIComponent(pa)}`,
    `pn=${encodeURIComponent(pn)}`,
    `am=${encodeURIComponent(am)}`,
    `cu=INR`,
    `tr=${encodeURIComponent(tr)}`,
    `tn=${encodeURIComponent(tn)}`,
  ];
  return `upi://pay?${parts.join('&')}`;
}

export async function generateQrDataUrl(upiUri: string): Promise<string> {
  return QRCode.toDataURL(upiUri, {
    width: 340,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
}

let tablesReadyPromise: Promise<void> | null = null;

export async function ensureDirectUpiTables(): Promise<void> {
  if (!tablesReadyPromise) {
    tablesReadyPromise = (async () => {
      // Schema is managed via Cloud SQL Drizzle push (src/db/schema.ts); verify tables are reachable.
      await db.execute(sql`SELECT 1 FROM upi_transactions LIMIT 1`);
      await db.execute(sql`SELECT 1 FROM payment_audit_logs LIMIT 1`);
    })().catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  return tablesReadyPromise;
}

export async function getDirectUpiSettings(): Promise<DirectUpiSettings> {
  const rows = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, DIRECT_UPI_SETTINGS_KEY))
    .limit(1);
  if (!rows[0]) return { ...DEFAULT_DIRECT_UPI_SETTINGS };
  const val = rows[0].value as Partial<DirectUpiSettings>;
  return {
    ...DEFAULT_DIRECT_UPI_SETTINGS,
    ...val,
    upiId: typeof val.upiId === 'string' ? val.upiId.trim() : '',
    merchantName:
      typeof val.merchantName === 'string' && val.merchantName.trim()
        ? val.merchantName.trim()
        : 'VYRAAN',
    displayName:
      typeof val.displayName === 'string' && val.displayName.trim()
        ? val.displayName.trim()
        : 'VYRAAN',
    description:
      typeof val.description === 'string' && val.description.trim()
        ? val.description.trim()
        : 'VYRAAN Order Payment',
    enabled: Boolean(val.enabled),
    instructions:
      typeof val.instructions === 'string' && val.instructions.trim()
        ? val.instructions.trim()
        : DEFAULT_DIRECT_UPI_SETTINGS.instructions,
  };
}

export async function getPublicUpiConfig() {
  const settings = await getDirectUpiSettings();
  const configured = isValidUpiId(settings.upiId);
  return {
    enabled: Boolean(settings.enabled && configured),
    configured,
    displayName: settings.displayName || 'VYRAAN',
    merchantName: settings.merchantName || 'VYRAAN',
    description: settings.description || 'VYRAAN Order Payment',
    instructions: settings.instructions,
    verificationMode: getVerificationMode(),
  };
}

export async function recordPaymentAudit(params: {
  orderId: string;
  txId?: string | null;
  actorUid: string;
  actorRole: 'customer' | 'super_admin' | 'system';
  event: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    await ensureDirectUpiTables();
    const detailsJson = JSON.stringify(params.details || {});
    await db.execute(sql`
      INSERT INTO payment_audit_logs (order_id, tx_id, actor_uid, actor_role, event, previous_status, new_status, details)
      VALUES (
        ${params.orderId},
        ${params.txId || null},
        ${params.actorUid},
        ${params.actorRole},
        ${params.event},
        ${params.previousStatus || null},
        ${params.newStatus || null},
        ${detailsJson}::jsonb
      )
    `);
  } catch (err) {
    console.warn('Payment audit insert warning:', err instanceof Error ? err.message : err);
  }
}

async function recordAdminAudit(
  adminUid: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown> = {}
) {
  try {
    await db.insert(auditLogs).values({
      adminUid,
      action,
      entityType,
      entityId,
      details,
    });
  } catch {
    // non-fatal
  }
}

function sendSafeError(res: Response, status: number, message: string, err?: unknown) {
  if (err) {
    console.error(`[DirectUPI] ${message}`, err instanceof Error ? err.message : err);
  }
  res.status(status).json({ error: message });
}

interface RawUpiTxRow {
  id: string;
  order_id: string;
  user_id: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  upi_id: string;
  merchant_name: string;
  display_name: string;
  amount: number;
  currency: string;
  tx_ref: string;
  description: string;
  upi_uri: string;
  utr_number: string | null;
  payment_status: UpiPaymentStatus;
  verification_method: UpiVerificationMethod;
  verified_by_uid: string | null;
  verified_by_email: string | null;
  verified_at: string | Date | null;
  rejection_reason: string | null;
  admin_notes: string;
  customer_note: string;
  submitted_at: string | Date | null;
  is_active: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

function toIso(v: string | Date | null | undefined): string | null {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

function mapTxRow(row: RawUpiTxRow) {
  return {
    id: row.id,
    orderId: row.order_id,
    userId: Number(row.user_id),
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    upiId: row.upi_id,
    merchantName: row.merchant_name,
    displayName: row.display_name || 'VYRAAN',
    amount: Number(row.amount),
    currency: row.currency || 'INR',
    txRef: row.tx_ref,
    description: row.description,
    upiUri: row.upi_uri,
    utrNumber: row.utr_number || null,
    paymentStatus: row.payment_status,
    verificationMethod: row.verification_method,
    verifiedByUid: row.verified_by_uid || null,
    verifiedByEmail: row.verified_by_email || null,
    verifiedAt: toIso(row.verified_at),
    rejectionReason: row.rejection_reason || null,
    adminNotes: row.admin_notes || '',
    customerNote: row.customer_note || '',
    submittedAt: toIso(row.submitted_at),
    isActive: Boolean(row.is_active),
    createdAt: toIso(row.created_at) || new Date().toISOString(),
    updatedAt: toIso(row.updated_at) || new Date().toISOString(),
  };
}

function generateTxRef(orderId: string): string {
  const cleanOrder = orderId.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 14);
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${cleanOrder}-${suffix}`;
}

export async function createUpiTransactionForOrder(params: {
  orderId: string;
  userId: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  amount: number;
  actorUid: string;
  actorRole?: 'customer' | 'system';
  settings?: DirectUpiSettings;
}): Promise<ReturnType<typeof mapTxRow>> {
  await ensureDirectUpiTables();
  const settings = params.settings || (await getDirectUpiSettings());
  if (!settings.enabled || !isValidUpiId(settings.upiId)) {
    throw new Error('UPI_NOT_CONFIGURED');
  }
  const exactAmount = Math.round(Number(params.amount));
  if (!Number.isFinite(exactAmount) || exactAmount < 1) {
    throw new Error('INVALID_AMOUNT');
  }

  const txId = `UPITX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const txRef = generateTxRef(params.orderId);
  const description = `${settings.description || 'VYRAAN Order'} ${params.orderId}`.slice(0, 50);
  const upiUri = buildUpiUri({
    upiId: settings.upiId,
    merchantName: settings.displayName || settings.merchantName || 'VYRAAN',
    amount: exactAmount,
    txRef,
    description,
  });

  // Deactivate any prior active attempts for this order while preserving their rows for history
  await db.execute(sql`
    UPDATE upi_transactions
    SET is_active = FALSE, updated_at = NOW()
    WHERE order_id = ${params.orderId} AND is_active = TRUE
  `);

  const inserted = await db.execute(sql`
    INSERT INTO upi_transactions (
      id, order_id, user_id, customer_name, customer_email, customer_phone,
      upi_id, merchant_name, display_name, amount, currency, tx_ref, description,
      upi_uri, payment_status, verification_method, is_active
    ) VALUES (
      ${txId},
      ${params.orderId},
      ${params.userId},
      ${params.customerName},
      ${params.customerEmail},
      ${params.customerPhone},
      ${settings.upiId.trim()},
      ${settings.merchantName.trim()},
      ${settings.displayName.trim() || 'VYRAAN'},
      ${exactAmount},
      'INR',
      ${txRef},
      ${description},
      ${upiUri},
      'AWAITING_PAYMENT',
      'NONE',
      TRUE
    )
    RETURNING *
  `);

  const row = inserted.rows[0] as unknown as RawUpiTxRow;
  await recordPaymentAudit({
    orderId: params.orderId,
    txId,
    actorUid: params.actorUid,
    actorRole: params.actorRole || 'customer',
    event: 'QR_GENERATED',
    previousStatus: null,
    newStatus: 'AWAITING_PAYMENT',
    details: {
      txRef,
      amount: exactAmount,
      upiId: settings.upiId.trim(),
      merchantName: settings.displayName || settings.merchantName,
    },
  });

  return mapTxRow(row);
}

async function notifySuperAdmins(title: string, message: string) {
  try {
    const admins = await db.select().from(users).where(eq(users.role, 'super_admin'));
    for (const admin of admins) {
      await db.insert(notifications).values({
        userId: admin.id,
        title,
        message,
        category: 'admin_alert',
      });
    }
  } catch {
    // non-fatal
  }
}

// =========================================================================
// PUBLIC & CUSTOMER ROUTER — Mounted at /api/payments/upi
// =========================================================================
export const directUpiPublicRouter = express.Router();

directUpiPublicRouter.get('/config', async (_req, res) => {
  try {
    await ensureDirectUpiTables();
    const cfg = await getPublicUpiConfig();
    res.json(cfg);
  } catch (err) {
    sendSafeError(res, 500, 'Could not load Direct UPI payment configuration.', err);
  }
});

// Get active UPI transaction & dynamic QR code for an order owned by the authenticated customer
directUpiPublicRouter.get('/order/:orderId', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const orderId = String(req.params['orderId'] || '').trim();
    if (!orderId) {
      res.status(400).json({ error: 'Order ID is required.' });
      return;
    }

    const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const isAdmin = isSuperAdminUser(req.dbUser);
    if (ord.userId !== req.dbUser!.id && !isAdmin) {
      res.status(403).json({ error: 'You are not authorized to access this order payment.' });
      return;
    }

    if (ord.paymentMethod !== 'UPI') {
      res.status(400).json({ error: 'This order does not use Direct UPI QR payment.' });
      return;
    }

    const settings = await getDirectUpiSettings();
    const existingRes = await db.execute(sql`
      SELECT * FROM upi_transactions
      WHERE order_id = ${ord.id}
      ORDER BY is_active DESC, created_at DESC
      LIMIT 1
    `);

    let tx: ReturnType<typeof mapTxRow>;
    if (existingRes.rows[0]) {
      tx = mapTxRow(existingRes.rows[0] as unknown as RawUpiTxRow);
      // If awaiting payment and admin updated UPI ID/merchant name, refresh URI only when not submitted/paid
      if (
        tx.paymentStatus === 'AWAITING_PAYMENT' &&
        settings.enabled &&
        isValidUpiId(settings.upiId) &&
        (tx.upiId !== settings.upiId.trim() || tx.amount !== ord.total)
      ) {
        const refreshedUri = buildUpiUri({
          upiId: settings.upiId.trim(),
          merchantName: settings.displayName || settings.merchantName || 'VYRAAN',
          amount: ord.total,
          txRef: tx.txRef,
          description: tx.description,
        });
        const upd = await db.execute(sql`
          UPDATE upi_transactions
          SET upi_id = ${settings.upiId.trim()},
              merchant_name = ${settings.merchantName.trim()},
              display_name = ${settings.displayName.trim() || 'VYRAAN'},
              amount = ${ord.total},
              upi_uri = ${refreshedUri},
              updated_at = NOW()
          WHERE id = ${tx.id}
          RETURNING *
        `);
        tx = mapTxRow(upd.rows[0] as unknown as RawUpiTxRow);
      }
    } else {
      if (!settings.enabled || !isValidUpiId(settings.upiId)) {
        res.status(503).json({
          error:
            'Direct UPI payments are currently unavailable because the merchant UPI ID has not been configured yet.',
        });
        return;
      }
      tx = await createUpiTransactionForOrder({
        orderId: ord.id,
        userId: ord.userId,
        customerName: ord.customerName,
        customerEmail: ord.email,
        customerPhone: ord.mobile,
        amount: ord.total,
        actorUid: req.dbUser!.uid,
        actorRole: 'customer',
        settings,
      });
    }

    const qrDataUrl = await generateQrDataUrl(tx.upiUri);

    const historyRes = await db.execute(sql`
      SELECT id, event, previous_status, new_status, actor_role, created_at
      FROM payment_audit_logs
      WHERE order_id = ${ord.id}
      ORDER BY created_at DESC
      LIMIT 20
    `);

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));

    res.json({
      order: {
        id: ord.id,
        total: ord.total,
        status: ord.status,
        paymentStatus: ord.paymentStatus,
        paymentMethod: ord.paymentMethod,
        customerName: ord.customerName,
        createdAt: ord.createdAt,
        items: items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          price: i.price,
          variant: i.variant || '',
        })),
      },
      transaction: {
        id: tx.id,
        txRef: tx.txRef,
        upiId: tx.upiId,
        merchantName: tx.merchantName,
        displayName: tx.displayName,
        amount: tx.amount,
        currency: tx.currency,
        description: tx.description,
        upiUri: tx.upiUri,
        utrNumber: tx.utrNumber,
        paymentStatus: tx.paymentStatus,
        verificationMethod: tx.verificationMethod,
        rejectionReason: tx.rejectionReason,
        customerNote: tx.customerNote,
        submittedAt: tx.submittedAt,
        verifiedAt: tx.verifiedAt,
        createdAt: tx.createdAt,
        updatedAt: tx.updatedAt,
      },
      qrDataUrl,
      instructions: settings.instructions,
      verificationMode: getVerificationMode(),
      history: historyRes.rows.map((r) => ({
        id: Number(r['id']),
        event: String(r['event']),
        previousStatus: r['previous_status'] ? String(r['previous_status']) : null,
        newStatus: r['new_status'] ? String(r['new_status']) : null,
        actorRole: String(r['actor_role']),
        createdAt: toIso(r['created_at'] as string | Date),
      })),
    });
  } catch (err) {
    sendSafeError(res, 500, 'Could not load UPI payment details.', err);
  }
});

// Submit UTR / UPI transaction reference for verification (NEVER marks PAID!)
const submitUtrSchema = z.object({
  utrNumber: z.string().min(6, 'Enter a valid UPI Transaction Reference / UTR number.').max(40),
  customerNote: z.string().max(300).optional().default(''),
});

directUpiPublicRouter.post('/order/:orderId/submit-utr', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const orderId = String(req.params['orderId'] || '').trim();
    const parsed = submitUtrSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid UTR reference.' });
      return;
    }

    const utr = normalizeUtr(parsed.data.utrNumber);
    if (!UTR_REGEX.test(utr)) {
      res.status(400).json({
        error: 'UTR / Reference number must be 6–32 letters or digits (no spaces or special symbols).',
      });
      return;
    }

    const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (ord.userId !== req.dbUser!.id && !isSuperAdminUser(req.dbUser)) {
      res.status(403).json({ error: 'You are not authorized to update this order payment.' });
      return;
    }
    if (ord.paymentMethod !== 'UPI') {
      res.status(400).json({ error: 'This order does not use Direct UPI payment.' });
      return;
    }
    if (ord.status === 'Cancelled' || ord.status === 'CANCELLED') {
      res.status(400).json({ error: 'This order has been cancelled and cannot accept payment.' });
      return;
    }

    const activeRes = await db.execute(sql`
      SELECT * FROM upi_transactions
      WHERE order_id = ${ord.id}
      ORDER BY is_active DESC, created_at DESC
      LIMIT 1
    `);
    if (!activeRes.rows[0]) {
      res.status(404).json({ error: 'Active UPI transaction not found. Please reload the payment QR.' });
      return;
    }
    const tx = mapTxRow(activeRes.rows[0] as unknown as RawUpiTxRow);

    if (tx.paymentStatus === 'PAID') {
      res.status(409).json({ error: 'Payment for this order has already been verified.' });
      return;
    }

    // Global duplicate UTR detection across ALL other orders (even previously rejected ones)
    const dupRes = await db.execute(sql`
      SELECT id, order_id, payment_status FROM upi_transactions
      WHERE UPPER(TRIM(utr_number)) = ${utr}
        AND order_id <> ${ord.id}
      LIMIT 1
    `);
    if (dupRes.rows[0]) {
      await recordPaymentAudit({
        orderId: ord.id,
        txId: tx.id,
        actorUid: req.dbUser!.uid,
        actorRole: 'customer',
        event: 'DUPLICATE_UTR_BLOCKED',
        previousStatus: tx.paymentStatus,
        newStatus: tx.paymentStatus,
        details: { attemptedUtr: utr, matchedOrderId: String(dupRes.rows[0]['order_id']) },
      });
      res.status(409).json({
        error:
          'This UTR / transaction reference number has already been used for another order. Please check your UPI app receipt and enter the unique UTR for this order.',
      });
      return;
    }

    // Update transaction to PENDING_VERIFICATION (NEVER PAID!)
    const prevStatus = tx.paymentStatus;
    const updRes = await db.execute(sql`
      UPDATE upi_transactions
      SET utr_number = ${utr},
          customer_note = ${parsed.data.customerNote.trim()},
          payment_status = 'PENDING_VERIFICATION',
          rejection_reason = NULL,
          submitted_at = NOW(),
          updated_at = NOW()
      WHERE id = ${tx.id}
      RETURNING *
    `);

    await db
      .update(orders)
      .set({
        paymentStatus: 'PENDING_VERIFICATION',
        status: 'PAYMENT_REVIEW',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, ord.id));

    await recordPaymentAudit({
      orderId: ord.id,
      txId: tx.id,
      actorUid: req.dbUser!.uid,
      actorRole: 'customer',
      event: 'UTR_SUBMITTED',
      previousStatus: prevStatus,
      newStatus: 'PENDING_VERIFICATION',
      details: { utrNumber: utr, customerNote: parsed.data.customerNote.trim() },
    });

    await notifySuperAdmins(
      `UPI Verification Pending · ${ord.id}`,
      `Customer ${ord.customerName} submitted UTR ${utr} for ₹${ord.total}. Verify real bank credit before confirming.`
    );

    const updated = mapTxRow(updRes.rows[0] as unknown as RawUpiTxRow);
    res.json({
      ok: true,
      transaction: {
        id: updated.id,
        txRef: updated.txRef,
        utrNumber: updated.utrNumber,
        paymentStatus: updated.paymentStatus,
        submittedAt: updated.submittedAt,
      },
      orderStatus: 'PAYMENT_REVIEW',
      message:
        'Your payment reference (UTR) has been submitted for verification. Your order is in PAYMENT REVIEW and will be confirmed only after VYRAAN verifies the credited amount in the merchant bank account.',
    });
  } catch (err: unknown) {
    const pgCode =
      (err as { code?: string; cause?: { code?: string } })?.code ||
      (err as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({
        error:
          'This UTR / transaction reference number is already linked to another payment. Please double-check your UPI receipt.',
      });
      return;
    }
    sendSafeError(res, 500, 'Could not submit payment reference.', err);
  }
});

// Retry payment — issues a fresh unique txRef & QR while preserving prior history
directUpiPublicRouter.post('/order/:orderId/retry', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const orderId = String(req.params['orderId'] || '').trim();
    const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (ord.userId !== req.dbUser!.id && !isSuperAdminUser(req.dbUser)) {
      res.status(403).json({ error: 'Not authorized to retry this order payment.' });
      return;
    }
    if (ord.paymentMethod !== 'UPI') {
      res.status(400).json({ error: 'This order does not use Direct UPI payment.' });
      return;
    }
    if (ord.status === 'Cancelled' || ord.status === 'CANCELLED') {
      res.status(400).json({ error: 'Cancelled orders cannot be paid again.' });
      return;
    }

    const latestRes = await db.execute(sql`
      SELECT * FROM upi_transactions
      WHERE order_id = ${ord.id}
      ORDER BY is_active DESC, created_at DESC
      LIMIT 1
    `);
    const latest = latestRes.rows[0]
      ? mapTxRow(latestRes.rows[0] as unknown as RawUpiTxRow)
      : null;

    if (latest?.paymentStatus === 'PAID') {
      res.status(409).json({ error: 'This order is already paid and confirmed.' });
      return;
    }
    if (latest?.paymentStatus === 'PENDING_VERIFICATION') {
      res.status(409).json({
        error:
          'A payment reference is already under verification for this order. Please wait for VYRAAN to review it before retrying.',
      });
      return;
    }

    const settings = await getDirectUpiSettings();
    if (!settings.enabled || !isValidUpiId(settings.upiId)) {
      res.status(503).json({ error: 'Direct UPI payments are currently disabled.' });
      return;
    }

    const freshTx = await createUpiTransactionForOrder({
      orderId: ord.id,
      userId: ord.userId,
      customerName: ord.customerName,
      customerEmail: ord.email,
      customerPhone: ord.mobile,
      amount: ord.total,
      actorUid: req.dbUser!.uid,
      actorRole: 'customer',
      settings,
    });

    await db
      .update(orders)
      .set({
        paymentStatus: 'AWAITING_PAYMENT',
        status: 'PAYMENT_PENDING',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, ord.id));

    await recordPaymentAudit({
      orderId: ord.id,
      txId: freshTx.id,
      actorUid: req.dbUser!.uid,
      actorRole: 'customer',
      event: 'PAYMENT_RETRY_INITIATED',
      previousStatus: latest?.paymentStatus || null,
      newStatus: 'AWAITING_PAYMENT',
      details: { previousTxId: latest?.id || null, newTxRef: freshTx.txRef },
    });

    const qrDataUrl = await generateQrDataUrl(freshTx.upiUri);
    res.json({
      ok: true,
      transaction: {
        id: freshTx.id,
        txRef: freshTx.txRef,
        upiId: freshTx.upiId,
        merchantName: freshTx.merchantName,
        displayName: freshTx.displayName,
        amount: freshTx.amount,
        currency: freshTx.currency,
        description: freshTx.description,
        upiUri: freshTx.upiUri,
        paymentStatus: freshTx.paymentStatus,
        verificationMethod: freshTx.verificationMethod,
        createdAt: freshTx.createdAt,
      },
      qrDataUrl,
    });
  } catch (err) {
    sendSafeError(res, 500, 'Could not generate a fresh payment QR.', err);
  }
});

// =========================================================================
// PROTECTED SUPER ADMIN ROUTER — Mounted at /api/admin/upi
// =========================================================================
export const directUpiAdminRouter = express.Router();

directUpiAdminRouter.use(requireAdmin);

const upiSettingsSchema = z.object({
  upiId: z.string().trim().max(320),
  merchantName: z.string().trim().min(2, 'Merchant name is required.').max(100),
  displayName: z.string().trim().min(2, 'Display name is required.').max(60),
  description: z.string().trim().min(2).max(50),
  enabled: z.boolean(),
  instructions: z.string().trim().max(800).optional(),
});

directUpiAdminRouter.get('/settings', async (_req, res) => {
  try {
    await ensureDirectUpiTables();
    const settings = await getDirectUpiSettings();
    res.json({
      settings,
      configured: isValidUpiId(settings.upiId),
      verificationMode: getVerificationMode(),
      providerConfigured: isAuthorizedProviderConfigured(),
    });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to load UPI settings.', err);
  }
});

directUpiAdminRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const parsed = upiSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid UPI settings.' });
      return;
    }

    const input = parsed.data;
    const trimmedUpi = input.upiId.trim();

    if (trimmedUpi && !isValidUpiId(trimmedUpi)) {
      res.status(400).json({
        error: 'Invalid UPI ID format. Use a valid VPA like merchant@okaxis or name@ybl.',
      });
      return;
    }
    if (input.enabled && !isValidUpiId(trimmedUpi)) {
      res.status(400).json({
        error: 'Enter a valid Merchant UPI ID before enabling Direct UPI QR payments.',
      });
      return;
    }

    const prev = await getDirectUpiSettings();
    const nextValue: DirectUpiSettings = {
      upiId: trimmedUpi,
      merchantName: input.merchantName,
      displayName: input.displayName,
      description: input.description,
      enabled: Boolean(input.enabled && isValidUpiId(trimmedUpi)),
      instructions: input.instructions || DEFAULT_DIRECT_UPI_SETTINGS.instructions,
      updatedByUid: req.dbUser!.uid,
      updatedAt: new Date().toISOString(),
    };

    await db
      .insert(siteSettings)
      .values({
        key: DIRECT_UPI_SETTINGS_KEY,
        value: nextValue as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: {
          value: nextValue as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        },
      });

    await recordAdminAudit(req.dbUser!.uid, 'UPDATE_DIRECT_UPI_SETTINGS', 'site_settings', DIRECT_UPI_SETTINGS_KEY, {
      previousUpiId: prev.upiId,
      newUpiId: nextValue.upiId,
      enabled: nextValue.enabled,
      displayName: nextValue.displayName,
    });

    await recordPaymentAudit({
      orderId: 'SETTINGS',
      txId: null,
      actorUid: req.dbUser!.uid,
      actorRole: 'super_admin',
      event: prev.upiId !== nextValue.upiId ? 'UPI_ID_UPDATED' : 'UPI_SETTINGS_UPDATED',
      previousStatus: prev.enabled ? 'ENABLED' : 'DISABLED',
      newStatus: nextValue.enabled ? 'ENABLED' : 'DISABLED',
      details: {
        previousUpiId: prev.upiId,
        newUpiId: nextValue.upiId,
        displayName: nextValue.displayName,
      },
    });

    res.json({
      ok: true,
      settings: nextValue,
      configured: isValidUpiId(nextValue.upiId),
      verificationMode: getVerificationMode(),
    });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to save UPI settings.', err);
  }
});

// Preview & Test QR without touching real orders
const previewSchema = z.object({
  upiId: z.string().trim().min(3).max(320),
  merchantName: z.string().trim().min(1).max(100).optional().default('VYRAAN'),
  amount: z.number().min(1).max(100000).optional().default(1),
  description: z.string().trim().max(50).optional().default('VYRAAN QR Test'),
});

directUpiAdminRouter.post('/preview-qr', async (req: AuthRequest, res) => {
  try {
    const parsed = previewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid QR preview input.' });
      return;
    }
    const { upiId, merchantName, amount, description } = parsed.data;
    if (!isValidUpiId(upiId)) {
      res.status(400).json({
        error: 'Invalid UPI ID format. Example: merchantname@okhdfcbank or business@ybl.',
      });
      return;
    }
    const txRef = `VYRTEST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const upiUri = buildUpiUri({ upiId, merchantName, amount, txRef, description });
    const qrDataUrl = await generateQrDataUrl(upiUri);
    res.json({
      ok: true,
      upiId,
      merchantName,
      amount: Number(amount.toFixed(2)),
      txRef,
      upiUri,
      qrDataUrl,
    });
  } catch (err) {
    sendSafeError(res, 500, 'Could not generate preview QR.', err);
  }
});

// List Direct UPI transactions with order items, filters & search
directUpiAdminRouter.get('/transactions', async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const statusFilter = String(req.query['status'] || 'ALL').trim().toUpperCase();
    const search = String(req.query['search'] || '').trim().toLowerCase();

    const rowsRes = await db.execute(sql`
      SELECT * FROM upi_transactions
      ORDER BY created_at DESC
      LIMIT 300
    `);

    const rawRows = rowsRes.rows as unknown as RawUpiTxRow[];
    let mapped = rawRows.map(mapTxRow);

    if (statusFilter && statusFilter !== 'ALL') {
      mapped = mapped.filter((t) => t.paymentStatus === statusFilter);
    }

    if (search) {
      mapped = mapped.filter(
        (t) =>
          t.orderId.toLowerCase().includes(search) ||
          t.customerName.toLowerCase().includes(search) ||
          t.customerEmail.toLowerCase().includes(search) ||
          t.customerPhone.toLowerCase().includes(search) ||
          (t.utrNumber || '').toLowerCase().includes(search) ||
          t.txRef.toLowerCase().includes(search)
      );
    }

    // Batch-fetch order items & live order statuses
    const orderIds = Array.from(new Set(mapped.map((m) => m.orderId)));
    const orderMap = new Map<string, { status: string; paymentStatus: string; total: number }>();
    const itemsMap = new Map<string, { name: string; quantity: number; price: number; variant: string }[]>();

    if (orderIds.length > 0) {
      const [ordRows, itemRows] = await Promise.all([
        db
          .select({ id: orders.id, status: orders.status, paymentStatus: orders.paymentStatus, total: orders.total })
          .from(orders)
          .where(inArray(orders.id, orderIds)),
        db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
      ]);
      for (const o of ordRows) {
        orderMap.set(o.id, { status: o.status, paymentStatus: o.paymentStatus, total: o.total });
      }
      for (const i of itemRows) {
        const list = itemsMap.get(i.orderId) || [];
        list.push({ name: i.name, quantity: i.quantity, price: i.price, variant: i.variant || '' });
        itemsMap.set(i.orderId, list);
      }
    }

    // Counts for quick summary pills
    const allMapped = rawRows.map(mapTxRow);
    const counts = {
      all: allMapped.length,
      awaitingPayment: allMapped.filter((t) => t.paymentStatus === 'AWAITING_PAYMENT').length,
      pendingVerification: allMapped.filter((t) => t.paymentStatus === 'PENDING_VERIFICATION').length,
      paid: allMapped.filter((t) => t.paymentStatus === 'PAID').length,
      rejected: allMapped.filter((t) => t.paymentStatus === 'PAYMENT_REJECTED').length,
      failed: allMapped.filter((t) => t.paymentStatus === 'PAYMENT_FAILED').length,
      verifiedTotal: allMapped
        .filter((t) => t.paymentStatus === 'PAID')
        .reduce((sum, t) => sum + t.amount, 0),
    };

    res.json({
      transactions: mapped.map((t) => ({
        ...t,
        orderStatus: orderMap.get(t.orderId)?.status || 'PAYMENT_PENDING',
        orderPaymentStatus: orderMap.get(t.orderId)?.paymentStatus || t.paymentStatus,
        orderTotal: orderMap.get(t.orderId)?.total ?? t.amount,
        items: itemsMap.get(t.orderId) || [],
      })),
      counts,
      verificationMode: getVerificationMode(),
    });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to load Direct UPI transactions.', err);
  }
});

// Immutable payment audit history for a transaction / order
directUpiAdminRouter.get('/transactions/:id/history', async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const txId = String(req.params['id'] || '').trim();
    const txRes = await db.execute(sql`
      SELECT id, order_id FROM upi_transactions WHERE id = ${txId} LIMIT 1
    `);
    if (!txRes.rows[0]) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const orderId = String(txRes.rows[0]['order_id']);
    const logsRes = await db.execute(sql`
      SELECT * FROM payment_audit_logs
      WHERE order_id = ${orderId}
      ORDER BY created_at DESC
      LIMIT 100
    `);
    res.json({
      orderId,
      history: logsRes.rows.map((r) => ({
        id: Number(r['id']),
        txId: r['tx_id'] ? String(r['tx_id']) : null,
        actorUid: String(r['actor_uid']),
        actorRole: String(r['actor_role']),
        event: String(r['event']),
        previousStatus: r['previous_status'] ? String(r['previous_status']) : null,
        newStatus: r['new_status'] ? String(r['new_status']) : null,
        details: (r['details'] as Record<string, unknown>) || {},
        createdAt: toIso(r['created_at'] as string | Date),
      })),
    });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to load payment audit history.', err);
  }
});

// Save internal admin notes on a transaction
directUpiAdminRouter.patch('/transactions/:id/notes', async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const txId = String(req.params['id'] || '').trim();
    const notes = String(req.body?.adminNotes || '').trim().slice(0, 1000);
    const updRes = await db.execute(sql`
      UPDATE upi_transactions
      SET admin_notes = ${notes}, updated_at = NOW()
      WHERE id = ${txId}
      RETURNING *
    `);
    if (!updRes.rows[0]) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const tx = mapTxRow(updRes.rows[0] as unknown as RawUpiTxRow);
    await recordPaymentAudit({
      orderId: tx.orderId,
      txId: tx.id,
      actorUid: req.dbUser!.uid,
      actorRole: 'super_admin',
      event: 'ADMIN_NOTE_UPDATED',
      previousStatus: tx.paymentStatus,
      newStatus: tx.paymentStatus,
      details: { notes },
    });
    res.json({ ok: true, transaction: tx });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to save internal note.', err);
  }
});

// EXPLICIT MANUAL BANK VERIFICATION — ONLY path that marks PAID + CONFIRMED
const verifySchema = z.object({
  bankCreditConfirmed: z.literal(true, {
    message: 'You must explicitly confirm that real bank credit was received before approving.',
  }),
  creditedAmount: z.number().positive().optional(),
  utrNumber: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(800).optional().default(''),
});

directUpiAdminRouter.post('/transactions/:id/verify', async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const txId = String(req.params['id'] || '').trim();
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Explicit confirmation required.' });
      return;
    }

    const txRes = await db.execute(sql`
      SELECT * FROM upi_transactions WHERE id = ${txId} LIMIT 1
    `);
    if (!txRes.rows[0]) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const tx = mapTxRow(txRes.rows[0] as unknown as RawUpiTxRow);

    if (tx.paymentStatus === 'PAID') {
      res.status(409).json({ error: 'Transaction is already verified and marked PAID.' });
      return;
    }

    const [ord] = await db.select().from(orders).where(eq(orders.id, tx.orderId)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Associated order not found.' });
      return;
    }

    if (
      parsed.data.creditedAmount !== undefined &&
      Math.round(parsed.data.creditedAmount) !== ord.total
    ) {
      res.status(400).json({
        error: `Credited amount (₹${parsed.data.creditedAmount}) does not match exact order amount (₹${ord.total}). Do not confirm a partial or mismatched payment.`,
      });
      return;
    }

    const finalUtr = parsed.data.utrNumber ? normalizeUtr(parsed.data.utrNumber) : tx.utrNumber;
    if (finalUtr && !UTR_REGEX.test(finalUtr)) {
      res.status(400).json({ error: 'Invalid UTR format.' });
      return;
    }
    if (!finalUtr) {
      res.status(400).json({
        error: 'A verified UTR / bank transaction reference number is required before marking PAID.',
      });
      return;
    }

    // Prevent reusing the same UTR across any other order
    const dupRes = await db.execute(sql`
      SELECT id, order_id FROM upi_transactions
      WHERE UPPER(TRIM(utr_number)) = ${finalUtr}
        AND order_id <> ${ord.id}
        AND payment_status = 'PAID'
      LIMIT 1
    `);
    if (dupRes.rows[0]) {
      res.status(409).json({
        error: `UTR ${finalUtr} is already verified against order ${String(dupRes.rows[0]['order_id'])}.`,
      });
      return;
    }

    const prevStatus = tx.paymentStatus;
    const verificationMethod: UpiVerificationMethod = 'MANUAL_ADMIN';
    const mergedNotes = parsed.data.notes || tx.adminNotes || '';

    const updRes = await db.execute(sql`
      UPDATE upi_transactions
      SET payment_status = 'PAID',
          verification_method = ${verificationMethod},
          utr_number = ${finalUtr},
          verified_by_uid = ${req.dbUser!.uid},
          verified_by_email = ${req.dbUser!.email},
          verified_at = NOW(),
          rejection_reason = NULL,
          admin_notes = ${mergedNotes},
          updated_at = NOW()
      WHERE id = ${tx.id}
      RETURNING *
    `);

    await db
      .update(orders)
      .set({
        paymentStatus: 'PAID',
        status: 'CONFIRMED',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, ord.id));

    await db.insert(notifications).values({
      userId: ord.userId,
      title: `Payment Received · ${ord.id}`,
      message:
        'Payment Successfully Received! Your payment has been verified by VYRAAN. Your order is now confirmed.',
      category: 'order',
    });

    await recordPaymentAudit({
      orderId: ord.id,
      txId: tx.id,
      actorUid: req.dbUser!.uid,
      actorRole: 'super_admin',
      event: 'PAYMENT_VERIFIED_PAID',
      previousStatus: prevStatus,
      newStatus: 'PAID',
      details: {
        verificationMethod,
        verifiedByEmail: req.dbUser!.email,
        utrNumber: finalUtr,
        amount: ord.total,
        notes: mergedNotes,
      },
    });

    await recordAdminAudit(req.dbUser!.uid, 'VERIFY_DIRECT_UPI_PAYMENT', 'upi_transaction', tx.id, {
      orderId: ord.id,
      utrNumber: finalUtr,
      amount: ord.total,
      verificationMethod,
    });

    res.json({
      ok: true,
      transaction: mapTxRow(updRes.rows[0] as unknown as RawUpiTxRow),
      orderStatus: 'CONFIRMED',
      paymentStatus: 'PAID',
    });
  } catch (err: unknown) {
    const pgCode =
      (err as { code?: string; cause?: { code?: string } })?.code ||
      (err as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({
        error: 'This UTR is already attached to another active or paid transaction.',
      });
      return;
    }
    sendSafeError(res, 500, 'Could not verify payment.', err);
  }
});

// REJECT or MARK FAILED — keeps order NOT confirmed & notifies customer honestly
const rejectSchema = z.object({
  reason: z.string().trim().min(3, 'Provide a clear reason for rejection.').max(400),
  status: z.enum(['PAYMENT_REJECTED', 'PAYMENT_FAILED']).optional().default('PAYMENT_REJECTED'),
  notes: z.string().trim().max(800).optional().default(''),
});

directUpiAdminRouter.post('/transactions/:id/reject', async (req: AuthRequest, res) => {
  try {
    await ensureDirectUpiTables();
    const txId = String(req.params['id'] || '').trim();
    const parsed = rejectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Rejection reason is required.' });
      return;
    }

    const txRes = await db.execute(sql`
      SELECT * FROM upi_transactions WHERE id = ${txId} LIMIT 1
    `);
    if (!txRes.rows[0]) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const tx = mapTxRow(txRes.rows[0] as unknown as RawUpiTxRow);

    if (tx.paymentStatus === 'PAID') {
      res.status(409).json({
        error: 'Cannot reject an already verified & PAID transaction.',
      });
      return;
    }

    const [ord] = await db.select().from(orders).where(eq(orders.id, tx.orderId)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Associated order not found.' });
      return;
    }

    const prevStatus = tx.paymentStatus;
    const targetStatus = parsed.data.status;
    const mergedNotes = parsed.data.notes || tx.adminNotes || '';

    const updRes = await db.execute(sql`
      UPDATE upi_transactions
      SET payment_status = ${targetStatus},
          verification_method = 'MANUAL_ADMIN',
          rejection_reason = ${parsed.data.reason},
          admin_notes = ${mergedNotes},
          verified_by_uid = ${req.dbUser!.uid},
          verified_by_email = ${req.dbUser!.email},
          verified_at = NOW(),
          updated_at = NOW()
      WHERE id = ${tx.id}
      RETURNING *
    `);

    await db
      .update(orders)
      .set({
        paymentStatus: targetStatus,
        status: 'PAYMENT_PENDING',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, ord.id));

    await db.insert(notifications).values({
      userId: ord.userId,
      title: `Payment Not Verified · ${ord.id}`,
      message:
        'Payment could not be verified. Please check your transaction details or contact VYRAAN support.',
      category: 'order',
    });

    await recordPaymentAudit({
      orderId: ord.id,
      txId: tx.id,
      actorUid: req.dbUser!.uid,
      actorRole: 'super_admin',
      event: targetStatus === 'PAYMENT_FAILED' ? 'PAYMENT_MARKED_FAILED' : 'PAYMENT_REJECTED',
      previousStatus: prevStatus,
      newStatus: targetStatus,
      details: {
        reason: parsed.data.reason,
        rejectedByEmail: req.dbUser!.email,
        notes: mergedNotes,
      },
    });

    await recordAdminAudit(req.dbUser!.uid, 'REJECT_DIRECT_UPI_PAYMENT', 'upi_transaction', tx.id, {
      orderId: ord.id,
      reason: parsed.data.reason,
      status: targetStatus,
    });

    res.json({
      ok: true,
      transaction: mapTxRow(updRes.rows[0] as unknown as RawUpiTxRow),
      orderStatus: 'PAYMENT_PENDING',
      paymentStatus: targetStatus,
    });
  } catch (err) {
    sendSafeError(res, 500, 'Could not update transaction status.', err);
  }
});

// Keep unused imports clean (desc used for future extensions)
void desc;
