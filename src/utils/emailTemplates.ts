/**
 * Pure, XSS-safe email template builders for Work Workers notifications.
 * Compatible with Firebase Trigger Email extension (`/mail` collection) and
 * Apps Script `MailApp.sendEmail` delivery.
 */

export type AppEmailEventType =
  | 'job_application_received'
  | 'job_application_approved'
  | 'wallet_transaction';

export interface RenderedEmail {
  eventType: AppEmailEventType;
  subject: string;
  text: string;
  html: string;
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeEmailSubject(raw: string): string {
  return String(raw || 'Work Workers Notification')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 160);
}

export function isValidEmailAddress(email: unknown): boolean {
  const s = String(email || '').trim();
  if (s.length < 5 || s.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

function formatInrSafe(amount: number): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? Math.max(0, num) : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTimestampSafe(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16).replace('T', ' ');
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function wrapEmailLayout(opts: {
  badgeLabel: string;
  badgeColor: string;
  heading: string;
  intro: string;
  rows: Array<{ label: string; value: string }>;
  footerNote?: string;
}): string {
  const rowsHtml = opts.rows
    .filter((r) => r.value !== '')
    .map(
      (r) =>
        `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:40%;">${escapeHtml(r.label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:600;">${escapeHtml(r.value)}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#eef2ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbeafe;">
    <tr>
      <td style="padding:20px 24px;background:linear-gradient(135deg,#1d4ed8,#3b82f6);color:#ffffff;">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">Work Workers</div>
        <div style="margin-top:8px;display:inline-block;padding:4px 10px;border-radius:999px;background:${escapeHtml(opts.badgeColor)};color:#ffffff;font-size:11px;font-weight:700;">${escapeHtml(opts.badgeLabel)}</div>
        <h1 style="margin:10px 0 0;font-size:20px;line-height:1.3;font-weight:800;color:#ffffff;">${escapeHtml(opts.heading)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(opts.intro)}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#f8fafc;">
          ${rowsHtml}
        </table>
        <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#64748b;">
          ${escapeHtml(opts.footerNote || 'Open the Work Workers app to review details or reply immediately.')}
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f1f5f9;font-size:11px;color:#64748b;text-align:center;">
        This is an automated message from Work Workers. Please do not share your PIN or OTP with anyone.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildJobApplicationReceivedEmail(params: {
  employerName?: string;
  workerName: string;
  workerPhone?: string;
  jobTitle: string;
  shopName?: string;
  eta?: string;
  note?: string;
  appliedAt?: string;
}): RenderedEmail {
  const safeJob = String(params.jobTitle || 'Job Listing').trim();
  const safeWorker = String(params.workerName || 'A worker').trim();
  const subject = sanitizeEmailSubject(`New Job Request: ${safeWorker} applied for "${safeJob}"`);
  const greeting = params.employerName ? `Hi ${params.employerName},` : 'Hello,';
  const intro = `${greeting} ${safeWorker} just sent a request for your job "${safeJob}". Open My Work to review their profile and approve or decline.`;
  const rows = [
    { label: 'Applicant', value: safeWorker },
    { label: 'Job Title', value: safeJob },
    { label: 'Shop / Business', value: String(params.shopName || '') },
    { label: 'Estimated Arrival', value: String(params.eta || '30 mins') },
    { label: 'Applicant Note', value: String(params.note || 'Ready to start on time.') },
    { label: 'Contact Phone', value: String(params.workerPhone || 'Available in app') },
    { label: 'Received At', value: formatTimestampSafe(params.appliedAt) },
  ];
  const text = [
    subject,
    '',
    intro,
    '',
    ...rows.filter((r) => r.value !== '').map((r) => `${r.label}: ${r.value}`),
    '',
    'Open Work Workers -> My Work to review this request.',
  ].join('\n');

  return {
    eventType: 'job_application_received',
    subject,
    text,
    html: wrapEmailLayout({
      badgeLabel: 'New Job Request',
      badgeColor: '#0284c7',
      heading: `${safeWorker} applied for your job`,
      intro,
      rows,
      footerNote: 'Open Work Workers → My Work → Hiring to review and approve this applicant.',
    }),
  };
}

export function buildJobApplicationApprovedEmail(params: {
  workerName?: string;
  employerName?: string;
  shopName?: string;
  jobTitle: string;
  payAmount?: number;
  payUnit?: string;
  shiftTime?: string;
  city?: string;
  escrowStatus?: string;
  feeDeducted?: number;
  approvedAt?: string;
}): RenderedEmail {
  const safeJob = String(params.jobTitle || 'Job Shift').trim();
  const safeShop = String(params.shopName || params.employerName || 'Employer').trim();
  const subject = sanitizeEmailSubject(`Approved! You're hired for "${safeJob}" at ${safeShop}`);
  const greeting = params.workerName ? `Congratulations ${params.workerName},` : 'Congratulations,';
  const payText =
    typeof params.payAmount === 'number' && params.payAmount > 0
      ? `${formatInrSafe(params.payAmount)}${params.payUnit ? ` / ${params.payUnit}` : ''}`
      : 'As agreed';
  const intro = `${greeting} your job request for "${safeJob}" has been approved by ${safeShop}. Contact details and your Shift Check-In pass are now unlocked inside the app.`;
  const rows = [
    { label: 'Job Title', value: safeJob },
    { label: 'Shop / Employer', value: safeShop },
    { label: 'Pay Rate', value: payText },
    { label: 'Shift Time', value: String(params.shiftTime || 'Check in app') },
    { label: 'Location', value: String(params.city || 'See map in app') },
    { label: 'Escrow Status', value: params.escrowStatus === 'funded' ? 'Funded & Protected' : params.escrowStatus === 'waived' ? 'Direct Hire (Charges Off)' : 'Confirmed' },
    ...(typeof params.feeDeducted === 'number' && params.feeDeducted > 0
      ? [{ label: 'Job Acceptance Fee', value: formatInrSafe(params.feeDeducted) }]
      : []),
    { label: 'Approved At', value: formatTimestampSafe(params.approvedAt) },
  ];
  const text = [
    subject,
    '',
    intro,
    '',
    ...rows.filter((r) => r.value !== '').map((r) => `${r.label}: ${r.value}`),
    '',
    'Open Work Workers -> My Work -> Shifts to view your Check-In PIN/QR and employer phone number.',
  ].join('\n');

  return {
    eventType: 'job_application_approved',
    subject,
    text,
    html: wrapEmailLayout({
      badgeLabel: 'Job Approved',
      badgeColor: '#059669',
      heading: `You're hired for ${safeJob}!`,
      intro,
      rows,
      footerNote: 'Open Work Workers → My Work → Shifts to view contact details and your Check-In pass.',
    }),
  };
}

export interface WalletEmailMeta {
  direction: 'credit' | 'debit' | 'held' | 'info';
  badgeLabel: string;
  badgeColor: string;
  titlePrefix: string;
  summary: string;
}

export function describeWalletTransactionForEmail(params: {
  txType: string;
  amount: number;
  status?: string;
  isIncoming: boolean;
  label?: string;
}): WalletEmailMeta {
  const amt = formatInrSafe(params.amount);
  const status = String(params.status || 'completed').toLowerCase();

  switch (params.txType) {
    case 'deposit':
      return {
        direction: 'credit',
        badgeLabel: 'Wallet Credit',
        badgeColor: '#059669',
        titlePrefix: `Wallet Credited ${amt}`,
        summary: `${amt} has been added to your Work Workers wallet.`,
      };
    case 'withdrawal':
      return {
        direction: 'debit',
        badgeLabel: status === 'refunded' ? 'Withdrawal Refunded' : 'Withdrawal',
        badgeColor: status === 'refunded' ? '#059669' : '#d97706',
        titlePrefix: status === 'refunded' ? `Withdrawal Refunded ${amt}` : `Withdrawal Request ${amt}`,
        summary:
          status === 'refunded'
            ? `${amt} was released back to your Work Workers wallet.`
            : `${amt} withdrawal was recorded from your Work Workers wallet.`,
      };
    case 'escrow_lock':
      return {
        direction: params.isIncoming ? 'held' : 'debit',
        badgeLabel: 'Escrow Locked',
        badgeColor: '#2563eb',
        titlePrefix: `Escrow Protected ${amt}`,
        summary: params.isIncoming
          ? `${amt} has been safely locked in escrow for your assigned shift.`
          : `${amt} was reserved from your wallet into escrow for the assigned worker.`,
      };
    case 'escrow_release':
      return {
        direction: params.isIncoming ? 'credit' : 'debit',
        badgeLabel: params.isIncoming ? 'Payout Received' : 'Payout Released',
        badgeColor: '#059669',
        titlePrefix: params.isIncoming ? `Shift Payout Credited ${amt}` : `Escrow Payout Sent ${amt}`,
        summary: params.isIncoming
          ? `Your shift payout of ${amt} has been released to your Work Workers wallet.`
          : `You released the escrow payout of ${amt} for the completed shift.`,
      };
    case 'escrow_refund':
      return {
        direction: 'credit',
        badgeLabel: 'Escrow Refunded',
        badgeColor: '#059669',
        titlePrefix: `Escrow Refunded ${amt}`,
        summary: `${amt} from escrow has been refunded to your Work Workers wallet.`,
      };
    case 'referral_commission':
      return {
        direction: 'credit',
        badgeLabel: 'Referral Reward',
        badgeColor: '#7c3aed',
        titlePrefix: `Referral Bonus Credited ${amt}`,
        summary: `Congratulations! You earned ${amt} referral commission in your wallet.`,
      };
    case 'subscription_payment':
      return {
        direction: 'debit',
        badgeLabel: 'Plan Payment',
        badgeColor: '#1d4ed8',
        titlePrefix: `Subscription Paid ${amt}`,
        summary: `${amt} was paid for your Work Workers plan activation.`,
      };
    case 'platform_fee':
      return {
        direction: 'debit',
        badgeLabel: 'Job Acceptance Fee',
        badgeColor: '#d97706',
        titlePrefix: `Platform Fee ${amt}`,
        summary: `${amt} job acceptance fee was deducted from your wallet.`,
      };
    case 'admin_credit':
      return {
        direction: 'credit',
        badgeLabel: 'Admin Credit',
        badgeColor: '#059669',
        titlePrefix: `Wallet Credited ${amt}`,
        summary: `Admin credited ${amt} to your Work Workers wallet.`,
      };
    case 'admin_debit':
      return {
        direction: 'debit',
        badgeLabel: 'Admin Adjustment',
        badgeColor: '#dc2626',
        titlePrefix: `Wallet Debited ${amt}`,
        summary: `Admin adjusted (debited) ${amt} from your Work Workers wallet.`,
      };
    case 'admin_payout':
      return {
        direction: params.isIncoming ? 'credit' : 'debit',
        badgeLabel: 'UPI Payout',
        badgeColor: '#059669',
        titlePrefix: `UPI Payout ${amt}`,
        summary: `A payout of ${amt} has been processed via UPI.`,
      };
    default:
      return {
        direction: 'info',
        badgeLabel: 'Wallet Update',
        badgeColor: '#1d4ed8',
        titlePrefix: `Wallet Transaction ${amt}`,
        summary: params.label || `A wallet transaction of ${amt} was recorded on your account.`,
      };
  }
}

export function buildWalletTransactionEmail(params: {
  recipientName?: string;
  txId: string;
  txType: string;
  amount: number;
  method?: string;
  status?: string;
  reference?: string;
  label?: string;
  isIncoming: boolean;
  createdAt?: string;
}): RenderedEmail {
  const meta = describeWalletTransactionForEmail({
    txType: params.txType,
    amount: params.amount,
    status: params.status,
    isIncoming: params.isIncoming,
    label: params.label,
  });
  const subject = sanitizeEmailSubject(`Work Workers: ${meta.titlePrefix}`);
  const greeting = params.recipientName ? `Hi ${params.recipientName},` : 'Hello,';
  const intro = `${greeting} ${meta.summary}`;
  const amt = formatInrSafe(params.amount);
  const rows = [
    { label: 'Amount', value: amt },
    { label: 'Type', value: meta.badgeLabel },
    { label: 'Status', value: String(params.status || 'completed').toUpperCase() },
    { label: 'Method', value: String(params.method || 'wallet').toUpperCase() },
    { label: 'Description', value: String(params.label || meta.badgeLabel) },
    { label: 'Reference / UTR', value: String(params.reference || params.txId) },
    { label: 'Date & Time', value: formatTimestampSafe(params.createdAt) },
  ];
  const text = [
    subject,
    '',
    intro,
    '',
    ...rows.filter((r) => r.value !== '').map((r) => `${r.label}: ${r.value}`),
    '',
    'Open Work Workers -> Wallet to view your full transaction ledger.',
  ].join('\n');

  return {
    eventType: 'wallet_transaction',
    subject,
    text,
    html: wrapEmailLayout({
      badgeLabel: meta.badgeLabel,
      badgeColor: meta.badgeColor,
      heading: meta.titlePrefix,
      intro,
      rows,
      footerNote: 'Open Work Workers → Escrow Wallet to view your updated balance and full ledger.',
    }),
  };
}
