import { formatBatchDisplay, formatINR } from '../data/seedData';
import type { AppBranding, BatchSummary, ContributionRecord } from '../types';

function makeReceiptNumber(contribution: ContributionRecord): string {
  const cleanId = contribution.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `DJF-${cleanId.slice(-6).padStart(6, '0')}`;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateReceiptPngDataUrl(
  contribution: ContributionRecord,
  branding: AppBranding,
  includePaymentDetails = true
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas is unavailable in this browser.');
  }

  // Outer card background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Main white receipt card with subtle border
  drawRoundedRect(ctx, 28, 28, 904, 624, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Royal Navy Header Banner
  ctx.save();
  drawRoundedRect(ctx, 28, 28, 904, 152, 18);
  ctx.clip();
  ctx.fillStyle = '#1E3A8A';
  ctx.fillRect(28, 28, 904, 152);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(28, 174, 904, 6);
  ctx.restore();

  // School Logo or Crest Badge
  const logoX = 64;
  const logoY = 58;
  const logoSize = 86;
  drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 3;
  ctx.stroke();

  let logoDrawn = false;
  if (branding.logoUrl) {
    const img = await loadImageSafe(branding.logoUrl);
    if (img) {
      ctx.save();
      drawRoundedRect(ctx, logoX + 4, logoY + 4, logoSize - 8, logoSize - 8, 10);
      ctx.clip();
      ctx.drawImage(img, logoX + 4, logoY + 4, logoSize - 8, logoSize - 8);
      ctx.restore();
      logoDrawn = true;
    }
  }
  if (!logoDrawn) {
    ctx.fillStyle = '#1E3A8A';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DJ', logoX + logoSize / 2, logoY + 54);
    ctx.textAlign = 'left';
  }

  // School Name & Location
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(branding.appName.slice(0, 44), 174, 96);

  ctx.fillStyle = '#DBEAFE';
  ctx.font = '18px sans-serif';
  ctx.fillText((branding.schoolLocation || 'Alumni Association • 1966–2026').slice(0, 62), 174, 128);

  ctx.fillStyle = '#FCD34D';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('OFFICIAL CONTRIBUTION RECEIPT', 174, 158);

  // Receipt Number & Verified Pill on top right
  const receiptNo = makeReceiptNumber(contribution);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FCD34D';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`Receipt #${receiptNo}`, 896, 92);
  ctx.fillStyle = '#DBEAFE';
  ctx.font = '16px sans-serif';
  ctx.fillText(contribution.dateLabel, 896, 122);
  ctx.textAlign = 'left';

  // Amount Highlight Strip
  drawRoundedRect(ctx, 64, 210, 832, 98, 12);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.strokeStyle = '#A7F3D0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#065F46';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(
    contribution.contributionType === 'membership'
      ? 'BATCH MEMBERSHIP (FIXED ₹1,000)'
      : 'DIAMOND JUBILEE EVENT DONATION',
    92,
    246
  );
  ctx.fillStyle = '#047857';
  ctx.font = '16px sans-serif';
  ctx.fillText('Verified Ledger Contribution • Thank you for supporting our alma mater!', 92, 280);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#065F46';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(formatINR(contribution.amount), 868, 274);
  ctx.textAlign = 'left';

  const receiptDonorName =
    contribution.isAnonymous && !includePaymentDetails
      ? 'Anonymous Well-Wisher'
      : contribution.alumnusName;

  // Details 2-column grid
  const rows: [string, string, string, string][] = includePaymentDetails
    ? [
        [
          'Alumnus Name',
          receiptDonorName,
          '10th Standard Batch',
          `${formatBatchDisplay(contribution.batch)} Batch`,
        ],
        [
          'Payment Mode',
          contribution.paymentMode,
          'UTR / Reference ID',
          contribution.txnRef || 'Verified',
        ],
        [
          'Registered Contact',
          contribution.maskedPhone,
          'Recorded By',
          contribution.createdByName || 'Jubilee Committee',
        ],
      ]
    : [
        [
          'Alumnus Name',
          receiptDonorName,
          '10th Standard Batch',
          `${formatBatchDisplay(contribution.batch)} Batch`,
        ],
        [
          'Contribution Status',
          'Verified Ledger Entry',
          'Contribution Date',
          contribution.dateLabel,
        ],
        [
          'Registered Contact',
          contribution.maskedPhone,
          'Recorded By',
          contribution.createdByName || 'Jubilee Committee',
        ],
      ];

  let yPos = 356;
  for (const [l1, v1, l2, v2] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '15px sans-serif';
    ctx.fillText(l1, 68, yPos);
    ctx.fillText(l2, 500, yPos);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(v1.slice(0, 30), 68, yPos + 30);
    ctx.fillText(v2.slice(0, 32), 500, yPos + 30);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, yPos + 46);
    ctx.lineTo(896, yPos + 46);
    ctx.stroke();

    yPos += 76;
  }

  // Footer
  ctx.fillStyle = '#475569';
  ctx.font = '14px sans-serif';
  ctx.fillText(
    'This is a computer-generated verified ledger receipt. View live fund transparency anytime on the portal.',
    68,
    616
  );
  if (branding.helplineContact) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1E3A8A';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`Helpline: ${branding.helplineContact}`, 892, 616);
    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/png');
}

export async function downloadReceiptPng(
  contribution: ContributionRecord,
  branding: AppBranding,
  includePaymentDetails = true
): Promise<void> {
  const dataUrl = await generateReceiptPngDataUrl(contribution, branding, includePaymentDetails);
  const displayName =
    contribution.isAnonymous && !includePaymentDetails
      ? 'Anonymous_Donor'
      : contribution.alumnusName;
  const safeName = displayName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 30) || 'Alumnus';
  const receiptNo = makeReceiptNumber(contribution);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `Receipt_${safeName}_${receiptNo}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function buildReceiptShareText(
  contribution: ContributionRecord,
  branding: AppBranding,
  includePaymentDetails = true
): string {
  const receiptNo = makeReceiptNumber(contribution);
  const displayName =
    contribution.isAnonymous && !includePaymentDetails
      ? 'Anonymous Well-Wisher'
      : contribution.alumnusName;
  const typeLabel =
    contribution.contributionType === 'membership' ? 'Batch Membership' : 'Event Donation';
  const lines = [
    `*${branding.appName}*`,
    branding.schoolLocation ? branding.schoolLocation : null,
    '',
    `Official Contribution Receipt (#${receiptNo})`,
    `Donor: *${displayName}* (${formatBatchDisplay(contribution.batch)} Batch)`,
    `Type: ${typeLabel}`,
    `Amount: *${formatINR(contribution.amount)}*`,
    includePaymentDetails ? `Payment Mode: ${contribution.paymentMode}` : null,
    includePaymentDetails ? `UTR / Ref: ${contribution.txnRef || 'Verified'}` : null,
    `Date: ${contribution.dateLabel}`,
    '',
    'Thank you for your generous support toward our Diamond Jubilee celebration!',
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

export function buildWhatsAppReceiptUrl(
  contribution: ContributionRecord,
  branding: AppBranding,
  includePaymentDetails = true
): string {
  const text = buildReceiptShareText(contribution, branding, includePaymentDetails);
  const rawDigits = includePaymentDetails ? (contribution.fullPhone || '').replace(/\D/g, '') : '';
  let targetPhone = '';
  if (rawDigits.length === 10) {
    targetPhone = `91${rawDigits}`;
  } else if (rawDigits.length === 12 && rawDigits.startsWith('91')) {
    targetPhone = rawDigits;
  }
  const base = targetPhone ? `https://wa.me/${targetPhone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function buildBatchShareText(
  batchSummary: BatchSummary,
  rank: number | null,
  branding: AppBranding
): string {
  const progressPct = Math.min(
    100,
    Math.round((batchSummary.combinedTotal / Math.max(batchSummary.goalAmount, 1)) * 100)
  );
  const rankStr = rank ? `Rank #${rank} on the Leaderboard` : 'Diamond Jubilee Batch Update';
  const lines = [
    `*${branding.appName}*`,
    branding.schoolLocation ? branding.schoolLocation : null,
    '',
    `*${batchSummary.displayLabel} Batch* — ${rankStr}`,
    `Total Collected: *${formatINR(batchSummary.combinedTotal)}* (${progressPct}% of ${formatINR(batchSummary.goalAmount)} goal)`,
    `Memberships: ${batchSummary.membersCount} Alumni (${formatINR(batchSummary.membershipsTotal)})`,
    `Event Donations: ${formatINR(batchSummary.donationsTotal)}`,
    '',
    branding.upiId ? `Official Fund UPI ID: ${branding.upiId}` : null,
    `Let's reach 100% together! View live ledger: ${window.location.origin}`,
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

export function buildWhatsAppBatchShareUrl(
  batchSummary: BatchSummary,
  rank: number | null,
  branding: AppBranding
): string {
  return `https://wa.me/?text=${encodeURIComponent(buildBatchShareText(batchSummary, rank, branding))}`;
}
