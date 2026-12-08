import { formatBatchDisplay, formatINR } from '../data/seedData';
import type { BatchSummary, ContributionRecord, ExpenseRecord } from '../types';

function normalizeAmountToken(token: string): string {
  return token.replace(/[₹,\s]/g, '');
}

function normalizePhoneDigits(str: string): string {
  return str.replace(/[^0-9xX]/g, '').toLowerCase();
}

function normalizeBatchText(str: string): string {
  return str.replace(/[–—\s]/g, '-').toLowerCase();
}

export function matchesContributionQuery(
  c: ContributionRecord,
  rawQuery: string,
  includeCommitteeFields: boolean
): boolean {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return true;

  const amountStr = String(c.amount);
  const formattedAmount = formatINR(c.amount).toLowerCase();
  const displayBatch = formatBatchDisplay(c.batch).toLowerCase();
  const normBatch = normalizeBatchText(c.batch);
  const normDisplayBatch = normalizeBatchText(displayBatch);
  const maskedPhoneNorm = normalizePhoneDigits(c.maskedPhone || '');
  const fullPhoneNorm =
    includeCommitteeFields && c.fullPhone ? normalizePhoneDigits(c.fullPhone) : '';

  const searchableName =
    c.isAnonymous && !includeCommitteeFields ? 'anonymous well-wisher' : c.alumnusName;

  const textHaystack = [
    searchableName,
    c.batch,
    displayBatch,
    c.maskedPhone,
    includeCommitteeFields ? c.fullPhone || '' : '',
    includeCommitteeFields ? c.txnRef : '',
    includeCommitteeFields ? c.paymentMode : '',
    c.contributionType,
    c.dateLabel,
    formattedAmount,
    amountStr,
  ]
    .join(' ')
    .toLowerCase();

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return tokens.every((token) => {
    if (textHaystack.includes(token)) return true;

    const amtToken = normalizeAmountToken(token);
    if (amtToken && /^\d+$/.test(amtToken)) {
      if (amountStr.includes(amtToken)) return true;
      if (maskedPhoneNorm.includes(amtToken)) return true;
      if (fullPhoneNorm && fullPhoneNorm.includes(amtToken)) return true;
      if (normBatch.includes(amtToken) || normDisplayBatch.includes(amtToken)) return true;
    }

    const batchToken = normalizeBatchText(token);
    if (batchToken && (normBatch.includes(batchToken) || normDisplayBatch.includes(batchToken))) {
      return true;
    }

    return false;
  });
}

export function matchesBatchQuery(b: BatchSummary, rawQuery: string): boolean {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return true;

  const normBatch = normalizeBatchText(b.batch);
  const normDisplay = normalizeBatchText(b.displayLabel);
  const combinedStr = String(b.combinedTotal);
  const membersStr = String(b.membershipsTotal);
  const donationsStr = String(b.donationsTotal);

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return tokens.every((token) => {
    const batchTok = normalizeBatchText(token);
    if (normBatch.includes(batchTok) || normDisplay.includes(batchTok)) return true;
    if (b.batch.toLowerCase().includes(token) || b.displayLabel.toLowerCase().includes(token)) {
      return true;
    }
    const amtToken = normalizeAmountToken(token);
    if (amtToken && /^\d+$/.test(amtToken)) {
      if (
        combinedStr.includes(amtToken) ||
        membersStr.includes(amtToken) ||
        donationsStr.includes(amtToken)
      ) {
        return true;
      }
    }
    return false;
  });
}

export function matchesExpenseQuery(e: ExpenseRecord, rawQuery: string): boolean {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return true;

  const amountStr = String(e.amount);
  const formattedAmount = formatINR(e.amount).toLowerCase();
  const haystack = [
    e.title,
    e.vendor,
    e.paidBy,
    e.categoryLabel,
    e.category,
    e.invoiceNumber,
    e.dateLabel,
    formattedAmount,
    amountStr,
  ]
    .join(' ')
    .toLowerCase();

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return tokens.every((token) => {
    if (haystack.includes(token)) return true;
    const amtToken = normalizeAmountToken(token);
    if (amtToken && /^\d+$/.test(amtToken) && amountStr.includes(amtToken)) {
      return true;
    }
    return false;
  });
}
