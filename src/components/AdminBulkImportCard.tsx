import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { useFund, type NewContributionInput } from '../context/FundContext';
import { AVAILABLE_BATCHES, formatBatchDisplay, formatINR } from '../data/seedData';
import type { ContributionType, PaymentMode } from '../types';

interface ParsedRow extends NewContributionInput {
  rowNum: number;
  warning?: string;
}

function normalizeBatchCell(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (AVAILABLE_BATCHES.includes(str)) return str;
  // Support shorthand like "2002-03" or "2002"
  const shortMatch = str.match(/^(\d{4})[-/](\d{2})$/);
  if (shortMatch) {
    const start = Number(shortMatch[1]);
    const full = `${start}-${start + 1}`;
    if (AVAILABLE_BATCHES.includes(full)) return full;
  }
  const yearMatch = str.match(/^(\d{4})$/);
  if (yearMatch) {
    const start = Number(yearMatch[1]);
    const full = `${start}-${start + 1}`;
    if (AVAILABLE_BATCHES.includes(full)) return full;
  }
  return '2002-2003';
}

function normalizePaymentMode(raw: unknown): PaymentMode {
  const lower = String(raw ?? '').trim().toLowerCase();
  if (lower.includes('cash')) return 'Cash';
  if (lower.includes('bank') || lower.includes('neft') || lower.includes('imps') || lower.includes('rtgs')) {
    return 'Bank Transfer';
  }
  return 'UPI';
}

function normalizeType(raw: unknown, amount: number): ContributionType {
  const lower = String(raw ?? '').trim().toLowerCase();
  if (lower.includes('don')) return 'donation';
  if (lower.includes('mem')) return 'membership';
  return amount === 1000 ? 'membership' : 'donation';
}

export function AdminBulkImportCard() {
  const { isAdmin, bulkAddContributions, findDuplicateMembership, findDuplicateUtr, showToast } = useFund();
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);

  const handleDownloadTemplate = () => {
    const sample = [
      {
        Batch: '2002-2003',
        'Alumnus Name': 'Amit Kulkarni',
        Phone: '9820412345',
        Type: 'Membership',
        Amount: 1000,
        'Payment Mode': 'UPI',
        'UTR / Txn Ref': '432981762341',
      },
      {
        Batch: '1998-1999',
        'Alumnus Name': 'Sunita Deshmukh',
        Phone: '9890154321',
        Type: 'Donation',
        Amount: 15000,
        'Payment Mode': 'Bank Transfer',
        'UTR / Txn Ref': 'NEFT-99012345',
      },
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sample);
    XLSX.utils.book_append_sheet(wb, ws, 'Contributions_Template');
    XLSX.writeFile(wb, 'Diamond_Jubilee_Bulk_Import_Template.xlsx');
    showToast('Excel import template downloaded');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

      if (rawJson.length === 0) {
        showToast('No rows found in uploaded spreadsheet');
        return;
      }

      const nextRows: ParsedRow[] = [];
      rawJson.slice(0, 500).forEach((row, idx) => {
        // Flexible case-insensitive header lookup
        const getVal = (...keys: string[]) => {
          for (const k of Object.keys(row)) {
            const lk = k.trim().toLowerCase();
            if (keys.some((target) => lk.includes(target))) {
              return row[k];
            }
          }
          return '';
        };

        const alumnusName = String(getVal('name', 'alumnus', 'donor')).trim();
        const rawPhone = String(getVal('phone', 'mobile', 'whatsapp', 'contact')).trim();
        const rawAmt = Number(String(getVal('amount', 'inr', 'rs')).replace(/[^0-9.]/g, ''));
        const contributionType = normalizeType(getVal('type', 'category'), rawAmt);
        const amount = contributionType === 'membership' ? 1000 : Math.max(1, Math.round(rawAmt || 0));
        const batch = normalizeBatchCell(getVal('batch', 'year', '10th'));
        const paymentMode = normalizePaymentMode(getVal('mode', 'payment'));
        const txnRef = String(getVal('utr', 'ref', 'txn', 'transaction')).trim();

        if (!alumnusName) return;

        let warning: string | undefined;
        if (txnRef && findDuplicateUtr(txnRef)) {
          warning = `Duplicate UTR (${txnRef})`;
        } else if (contributionType === 'membership' && rawPhone && findDuplicateMembership(rawPhone)) {
          warning = 'Duplicate Membership phone';
        }

        nextRows.push({
          rowNum: idx + 2,
          batch,
          alumnusName,
          rawPhone: rawPhone || '9800000000',
          contributionType,
          amount,
          paymentMode,
          txnRef,
          warning,
        });
      });

      setParsedRows(nextRows);
      setFileName(file.name);
      showToast(`Parsed ${nextRows.length} rows from ${file.name}`);
    } catch {
      showToast('Unable to read spreadsheet. Please use the Excel/CSV template.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!isAdmin || parsedRows.length === 0) return;
    setImporting(true);
    try {
      await bulkAddContributions(parsedRows);
      setParsedRows([]);
      setFileName('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk import failed');
    } finally {
      setImporting(false);
    }
  };

  const duplicateCount = parsedRows.filter((r) => Boolean(r.warning)).length;
  const readyCount = parsedRows.length - duplicateCount;

  return (
    <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span className="material-symbols-outlined text-title-lg text-emerald-incoming shrink-0" aria-hidden="true">
            upload_file
          </span>
          <div className="min-w-0">
            <h2 className="font-headline text-title-md text-light-on-surface truncate">
              Bulk Excel / CSV Import
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Upload existing alumni spreadsheets with automatic duplicate UTR &amp; phone protection.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container shrink-0">
          <span className="font-label text-label-sm">Admin Only</span>
        </span>
      </header>

      <div className="flex items-center gap-gutter-sm flex-wrap">
        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-light-primary transition-colors"
        >
          <span className="material-symbols-outlined text-title-sm text-emerald-incoming" aria-hidden="true">
            download
          </span>
          <span className="font-label text-label-md">Download Template (.xlsx)</span>
        </button>

        <label
          htmlFor="bulk-excel-upload"
          className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md border border-light-primary bg-light-primary-container/25 text-light-primary transition-colors ${
            isAdmin ? 'hover:bg-light-primary hover:text-light-on-primary cursor-pointer' : 'opacity-50 cursor-not-allowed'
          }`}
        >
          <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
            table_view
          </span>
          <span className="font-label text-label-md">
            {fileName ? 'Choose Another File' : 'Upload Excel / CSV'}
          </span>
          <input
            id="bulk-excel-upload"
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={!isAdmin || importing}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      {parsedRows.length > 0 && (
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface truncate">
              {fileName} • {readyCount} ready{duplicateCount > 0 ? `, ${duplicateCount} duplicate(s) will skip` : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                setParsedRows([]);
                setFileName('');
              }}
              className="font-label text-label-sm text-expense-rose hover:underline shrink-0"
            >
              Clear
            </button>
          </div>

          <div className="max-h-48 overflow-y-auto rounded-md border border-light-outline-variant divide-y divide-light-outline-variant">
            {parsedRows.slice(0, 25).map((r) => (
              <div
                key={`${r.rowNum}-${r.alumnusName}`}
                className="px-gutter-sm py-gutter-xs flex items-center justify-between gap-gutter-sm text-body-sm"
              >
                <div className="min-w-0">
                  <p className="font-label text-label-sm text-light-on-surface truncate">
                    {r.alumnusName} ({formatBatchDisplay(r.batch)})
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                    {r.contributionType === 'membership' ? 'Membership' : 'Donation'} • {r.paymentMode}{' '}
                    {r.txnRef ? `• ${r.txnRef}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-label text-label-sm text-emerald-ink tabular-nums">
                    {formatINR(r.amount)}
                  </p>
                  {r.warning && (
                    <span className="font-label text-label-sm text-warm-gold">{r.warning}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={!isAdmin || importing || readyCount === 0}
            onClick={handleConfirmImport}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-50 transition-colors"
          >
            <span className="material-symbols-outlined text-title-sm text-warm-gold" aria-hidden="true">
              cloud_upload
            </span>
            <span className="font-label text-label-md">
              {importing ? 'Importing Entries...' : `Import ${readyCount} Valid Contributions`}
            </span>
          </button>
        </div>
      )}
    </article>
  );
}
