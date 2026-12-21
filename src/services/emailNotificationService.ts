import {
  buildJobApplicationApprovedEmail,
  buildJobApplicationReceivedEmail,
  buildWalletTransactionEmail,
  isValidEmailAddress,
  type AppEmailEventType,
  type RenderedEmail,
} from '../utils/emailTemplates';
import {
  enqueueFirestoreMailDoc,
  resolveFirestoreRecipientEmail,
} from './firebaseService';
import { sendAppsScriptEmailNotification } from './appsScriptBackend';
import type { Transaction } from '../types';

const SENT_EMAIL_EVENT_KEYS = new Set<string>();
const MAX_LOCAL_DEDUPE_KEYS = 250;

function rememberEventKey(eventKey?: string): boolean {
  if (!eventKey) return true;
  if (SENT_EMAIL_EVENT_KEYS.has(eventKey)) return false;
  if (SENT_EMAIL_EVENT_KEYS.size >= MAX_LOCAL_DEDUPE_KEYS) {
    const first = SENT_EMAIL_EVENT_KEYS.values().next().value;
    if (first) SENT_EMAIL_EVENT_KEYS.delete(first);
  }
  SENT_EMAIL_EVENT_KEYS.add(eventKey);
  return true;
}

function isRealMemberUid(uid: string): boolean {
  const clean = String(uid || '').trim();
  if (!clean) return false;
  const reserved = new Set([
    'upi_topup',
    'upi_payout',
    'platform_fee',
    'platform_admin',
    'platform_treasury',
    'system',
    'escrow',
  ]);
  return !reserved.has(clean.toLowerCase());
}

/**
 * Dual-delivery email dispatcher:
 * 1) Writes to Firestore `/mail/{mailId}` (compatible with Firebase Trigger Email extension).
 * 2) Sends immediately via Apps Script `MailApp.sendEmail` when connected (non-blocking).
 * Never throws so primary user workflows cannot be broken by email delivery issues.
 */
export async function dispatchAppEmailNotification(params: {
  recipientUid: string;
  recipientEmail?: string;
  rendered: RenderedEmail;
  eventKey?: string;
}): Promise<{ queuedFirestore: boolean; sentAppsScript: boolean }> {
  if (!isRealMemberUid(params.recipientUid)) {
    return { queuedFirestore: false, sentAppsScript: false };
  }
  if (!rememberEventKey(params.eventKey)) {
    return { queuedFirestore: false, sentAppsScript: false };
  }

  let resolvedEmail = '';
  if (params.recipientEmail && isValidEmailAddress(params.recipientEmail)) {
    resolvedEmail = params.recipientEmail.trim().toLowerCase();
  } else {
    resolvedEmail = await resolveFirestoreRecipientEmail(params.recipientUid).catch(() => '');
  }

  const [queuedFirestore, sentAppsScript] = await Promise.all([
    resolvedEmail
      ? enqueueFirestoreMailDoc({
          to: resolvedEmail,
          recipientUid: params.recipientUid,
          eventType: params.rendered.eventType as AppEmailEventType,
          eventKey: params.eventKey,
          subject: params.rendered.subject,
          text: params.rendered.text,
          html: params.rendered.html,
        }).catch(() => false)
      : Promise.resolve(false),
    sendAppsScriptEmailNotification({
      recipientUid: params.recipientUid,
      to: resolvedEmail || undefined,
      subject: params.rendered.subject,
      text: params.rendered.text,
      html: params.rendered.html,
      eventKey: params.eventKey,
    }).catch(() => false),
  ]);

  return { queuedFirestore, sentAppsScript };
}

export async function notifyJobApplicationReceivedEmail(params: {
  employerUid: string;
  employerEmail?: string;
  employerName?: string;
  workerName: string;
  workerPhone?: string;
  jobId: string;
  jobTitle: string;
  shopName?: string;
  eta?: string;
  note?: string;
  applicationId?: string;
}): Promise<void> {
  const rendered = buildJobApplicationReceivedEmail({
    employerName: params.employerName,
    workerName: params.workerName,
    workerPhone: params.workerPhone,
    jobTitle: params.jobTitle,
    shopName: params.shopName,
    eta: params.eta,
    note: params.note,
    appliedAt: new Date().toISOString(),
  });
  const key = params.applicationId
    ? `job_req_${params.applicationId}`
    : `job_req_${params.jobId}_${params.workerName.replace(/\W+/g, '_').slice(0, 24)}_${Math.floor(Date.now() / 60000)}`;
  await dispatchAppEmailNotification({
    recipientUid: params.employerUid,
    recipientEmail: params.employerEmail,
    rendered,
    eventKey: key,
  });
}

export async function notifyJobApplicationApprovedEmail(params: {
  workerUid: string;
  workerEmail?: string;
  workerName?: string;
  employerName?: string;
  shopName?: string;
  jobId: string;
  jobTitle: string;
  payAmount?: number;
  payUnit?: string;
  shiftTime?: string;
  city?: string;
  escrowStatus?: string;
  feeDeducted?: number;
  applicationId?: string;
}): Promise<void> {
  const rendered = buildJobApplicationApprovedEmail({
    workerName: params.workerName,
    employerName: params.employerName,
    shopName: params.shopName,
    jobTitle: params.jobTitle,
    payAmount: params.payAmount,
    payUnit: params.payUnit,
    shiftTime: params.shiftTime,
    city: params.city,
    escrowStatus: params.escrowStatus,
    feeDeducted: params.feeDeducted,
    approvedAt: new Date().toISOString(),
  });
  const key = params.applicationId
    ? `job_app_${params.applicationId}`
    : `job_app_${params.jobId}_${params.workerUid}`;
  await dispatchAppEmailNotification({
    recipientUid: params.workerUid,
    recipientEmail: params.workerEmail,
    rendered,
    eventKey: key,
  });
}

/**
 * Dispatches tailored wallet transaction emails to the affected member(s).
 * Sends incoming notification to `toUid` and outgoing notification to `fromUid`
 * when both are distinct real user UIDs (e.g. escrow lock/release).
 */
export async function notifyWalletTransactionEmail(params: {
  tx: Transaction;
  knownEmails?: Record<string, string | undefined>;
  knownNames?: Record<string, string | undefined>;
}): Promise<void> {
  const { tx } = params;
  if (!tx || !tx.id) return;

  const recipients: Array<{ uid: string; isIncoming: boolean }> = [];
  if (isRealMemberUid(tx.toUid)) {
    recipients.push({ uid: tx.toUid, isIncoming: true });
  }
  if (isRealMemberUid(tx.fromUid) && tx.fromUid !== tx.toUid) {
    recipients.push({ uid: tx.fromUid, isIncoming: false });
  }
  if (recipients.length === 0 && Array.isArray(tx.participantIds)) {
    for (const p of tx.participantIds) {
      if (isRealMemberUid(p) && !recipients.some((r) => r.uid === p)) {
        recipients.push({ uid: p, isIncoming: tx.type === 'deposit' || tx.type === 'referral_commission' || tx.type === 'admin_credit' || tx.type === 'escrow_refund' });
      }
    }
  }

  await Promise.allSettled(
    recipients.map((rec) => {
      const rendered = buildWalletTransactionEmail({
        recipientName: params.knownNames?.[rec.uid],
        txId: tx.id,
        txType: tx.type,
        amount: tx.amount,
        method: tx.method,
        status: tx.status,
        reference: tx.reference,
        label: tx.label,
        isIncoming: rec.isIncoming,
        createdAt: tx.createdAt,
      });
      return dispatchAppEmailNotification({
        recipientUid: rec.uid,
        recipientEmail: params.knownEmails?.[rec.uid],
        rendered,
        eventKey: `wtx_${tx.id}_${rec.uid}`,
      });
    })
  );
}
