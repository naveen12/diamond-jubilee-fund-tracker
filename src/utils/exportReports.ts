import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type { BatchSummary, ContributionRecord, ExpenseRecord } from '../types';
import { formatBatchDisplay, formatINR } from '../data/seedData';

interface ExportPayload {
  membershipsTotal: number;
  membershipsCount: number;
  donationsTotal: number;
  donationsCount: number;
  expensesTotal: number;
  expensesCount: number;
  netBalance: number;
  batches: BatchSummary[];
  contributions: ContributionRecord[];
  expenses: ExpenseRecord[];
  appName?: string;
  schoolLocation?: string;
  includePaymentDetails?: boolean;
}

function makeFileSlug(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'Diamond_Jubilee_Fund'
  );
}

export function exportFundExcel(data: ExportPayload): void {
  const wb = XLSX.utils.book_new();
  const title = data.appName?.trim() || 'Diamond Jubilee Fund (1966–2026)';
  const location = data.schoolLocation?.trim() || 'Official Public Audit Ledger';

  const summaryRows = [
    { Metric: 'Application / Fund Name', Amount_INR: title, Count: location },
    { Metric: 'Memberships (₹1,000/ea)', Amount_INR: data.membershipsTotal, Count: `${data.membershipsCount} Alumni Paid` },
    { Metric: 'Event Donations', Amount_INR: data.donationsTotal, Count: `${data.donationsCount} Contributions` },
    { Metric: 'Total Expenses', Amount_INR: data.expensesTotal, Count: `${data.expensesCount} Bills Logged` },
    { Metric: 'Net Balance in Hand', Amount_INR: data.netBalance, Count: 'Verified Reserve' },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Fund Overview');

  const batchRows = data.batches.map((b, i) => ({
    Rank: i + 1,
    Batch: `${b.displayLabel} Batch`,
    Members: b.membersCount,
    Memberships_INR: b.membershipsTotal,
    Donations_INR: b.donationsTotal,
    Combined_INR: b.combinedTotal,
    Goal_INR: b.goalAmount,
  }));
  const batchSheet = XLSX.utils.json_to_sheet(batchRows);
  XLSX.utils.book_append_sheet(wb, batchSheet, 'Batch Leaderboard');

  const contribRows = data.contributions.map((c) => {
    const baseRow = {
      Date: c.dateLabel,
      Batch: formatBatchDisplay(c.batch),
      Alumnus: c.isAnonymous && !data.includePaymentDetails ? 'Anonymous Well-Wisher' : c.alumnusName,
      Contact: data.includePaymentDetails && c.fullPhone ? c.fullPhone : c.maskedPhone,
      Type: c.contributionType === 'membership' ? 'Membership' : 'Event Donation',
      Amount_INR: c.amount,
    };
    if (data.includePaymentDetails) {
      return {
        ...baseRow,
        Mode: c.paymentMode,
        Reference: c.txnRef || '-',
        Status: c.status === 'verified' ? 'Verified' : 'Pending Deletion',
      };
    }
    return {
      ...baseRow,
      Status: c.status === 'verified' ? 'Verified' : 'Pending Deletion',
    };
  });
  const contribSheet = XLSX.utils.json_to_sheet(contribRows);
  XLSX.utils.book_append_sheet(wb, contribSheet, 'Contributions');

  const expenseRows = data.expenses.map((e) => ({
    Date: e.dateLabel,
    Invoice: e.invoiceNumber,
    Category: e.categoryLabel,
    Title: e.title,
    Vendor: e.vendor,
    Paid_By: e.paidBy,
    Amount_INR: e.amount,
    Status: e.status === 'active' ? 'Logged' : 'Pending Deletion',
  }));
  const expenseSheet = XLSX.utils.json_to_sheet(expenseRows);
  XLSX.utils.book_append_sheet(wb, expenseSheet, 'Expenses');

  XLSX.writeFile(wb, `${makeFileSlug(title)}_Ledger.xlsx`);
}

export function exportFundPdf(data: ExportPayload): void {
  const title = data.appName?.trim() || 'Diamond Jubilee Fund (1966–2026)';
  const location = data.schoolLocation?.trim() || 'Transparent Financial Audit & Contribution Report';
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 44;

  // Royal Navy Header Band
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(2);
  doc.line(0, 88, pageWidth, 88);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title.slice(0, 56), 40, 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(location.slice(0, 62), 40, 62);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, pageWidth - 165, 62);

  y = 116;

  // KPI Grid Summary
  doc.setTextColor(11, 28, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('1. Fund Summary Metrics', 40, y);
  y += 16;

  const kpis = [
    { label: 'Memberships (Rs.1,000/ea)', value: formatINR(data.membershipsTotal).replace('₹', 'Rs. '), sub: `${data.membershipsCount} Alumni Paid` },
    { label: 'Event Donations', value: formatINR(data.donationsTotal).replace('₹', 'Rs. '), sub: `${data.donationsCount} Contributions` },
    { label: 'Total Expenses', value: formatINR(data.expensesTotal).replace('₹', 'Rs. '), sub: `${data.expensesCount} Bills Logged` },
    { label: 'Net Balance in Hand', value: formatINR(data.netBalance).replace('₹', 'Rs. '), sub: 'Verified Reserve', highlight: true },
  ];

  const cardW = (pageWidth - 96) / 2;
  kpis.forEach((kpi, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 40 + col * (cardW + 16);
    const cy = y + row * 68;

    if (kpi.highlight) {
      doc.setFillColor(30, 58, 138);
      doc.setDrawColor(217, 119, 6);
    } else {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
    }
    doc.roundedRect(x, cy, cardW, 58, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(kpi.highlight ? 220 : 56, kpi.highlight ? 225 : 72, kpi.highlight ? 255 : 93);
    doc.text(kpi.label, x + 12, cy + 18);

    doc.setFontSize(14);
    doc.setTextColor(kpi.highlight ? 255 : 11, kpi.highlight ? 255 : 28, kpi.highlight ? 255 : 48);
    doc.text(kpi.value, x + 12, cy + 38);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(kpi.highlight ? 220 : 0, kpi.highlight ? 225 : 81, kpi.highlight ? 255 : 55);
    doc.text(kpi.sub, x + 12, cy + 51);
  });

  y += 156;

  // Top Batches Horizontal Bar Chart
  doc.setTextColor(11, 28, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('2. Top Contributing 10th Batches', 40, y);
  y += 18;

  const topBatches = data.batches.slice(0, 5);
  const maxBatchVal = Math.max(...topBatches.map((b) => b.combinedTotal), 1);
  const barMaxWidth = pageWidth - 220;

  topBatches.forEach((b, idx) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(11, 28, 48);
    doc.text(`${b.displayLabel} Batch`, 40, y + 10);

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(145, y, barMaxWidth, 12, 4, 4, 'F');

    const fillW = Math.max(8, (b.combinedTotal / maxBatchVal) * barMaxWidth);
    if (idx < 2) doc.setFillColor(30, 58, 138);
    else if (idx < 4) doc.setFillColor(5, 150, 105);
    else doc.setFillColor(217, 119, 6);
    doc.roundedRect(145, y, fillW, 12, 4, 4, 'F');

    doc.setTextColor(30, 58, 138);
    doc.text(formatINR(b.combinedTotal).replace('₹', 'Rs. '), pageWidth - 40, y + 10, { align: 'right' });
    y += 24;
  });

  y += 18;

  // Logged Expenses Summary Table
  doc.setTextColor(11, 28, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('3. Logged Expense Bills', 40, y);
  y += 18;

  doc.setFillColor(241, 245, 249);
  doc.rect(40, y - 11, pageWidth - 80, 20, 'F');
  doc.setFontSize(9);
  doc.setTextColor(56, 72, 93);
  doc.text('Invoice', 46, y + 2);
  doc.text('Item & Vendor', 120, y + 2);
  doc.text('Category', 360, y + 2);
  doc.text('Amount', pageWidth - 46, y + 2, { align: 'right' });
  y += 22;

  data.expenses.slice(0, 10).forEach((exp) => {
    if (y > 760) {
      doc.addPage();
      y = 50;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(56, 72, 93);
    doc.text(exp.invoiceNumber, 46, y);
    doc.setTextColor(11, 28, 48);
    doc.setFont('helvetica', 'bold');
    const titleShort = exp.title.length > 38 ? `${exp.title.slice(0, 35)}...` : exp.title;
    doc.text(titleShort, 120, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(56, 72, 93);
    doc.text(exp.categoryLabel, 360, y);
    doc.setTextColor(186, 26, 26);
    doc.setFont('helvetica', 'bold');
    doc.text(formatINR(exp.amount).replace('₹', 'Rs. '), pageWidth - 46, y, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 6, pageWidth - 40, y + 6);
    y += 20;
  });

  doc.save(`${makeFileSlug(title)}_Audit_Report.pdf`);
}

export interface CustomFlowEntry {
  id: string;
  direction: 'inward' | 'outward';
  dateLabel: string;
  title: string;
  subLabel: string; // e.g. "2002-03 Batch • Membership" or "Stage & Sound"
  modeOrVendor: string; // e.g. "UPI" or vendor name
  reference: string; // UTR or Invoice #
  phoneOrPaidBy: string; // fullPhone or paidBy
  amount: number;
  statusLabel: string;
}

export interface CustomFlowReportPayload {
  appName?: string;
  schoolLocation?: string;
  flowLabel: string;
  filterSummary: string;
  entries: CustomFlowEntry[];
}

export function exportCustomFlowExcel(payload: CustomFlowReportPayload): void {
  const wb = XLSX.utils.book_new();
  const title = payload.appName?.trim() || 'Diamond Jubilee Fund (1966–2026)';
  const location = payload.schoolLocation?.trim() || 'Admin Inward & Outward Cash Flow Report';

  const inwardEntries = payload.entries.filter((e) => e.direction === 'inward');
  const outwardEntries = payload.entries.filter((e) => e.direction === 'outward');
  const totalInward = inwardEntries.reduce((sum, e) => sum + e.amount, 0);
  const totalOutward = outwardEntries.reduce((sum, e) => sum + e.amount, 0);
  const netFlow = totalInward - totalOutward;

  const summaryRows = [
    { Field: 'Fund / Application Name', Value: title, Notes: location },
    { Field: 'Report Scope', Value: payload.flowLabel, Notes: payload.filterSummary },
    { Field: 'Generated On', Value: new Date().toLocaleString('en-IN'), Notes: `${payload.entries.length} Selected Records` },
    { Field: 'Total Inward Flow (₹)', Value: totalInward, Notes: `${inwardEntries.length} Contributions` },
    { Field: 'Total Outward Flow (₹)', Value: totalOutward, Notes: `${outwardEntries.length} Expense Bills` },
    { Field: 'Net Cash Flow (₹)', Value: netFlow, Notes: netFlow >= 0 ? 'Net Surplus' : 'Net Outflow' },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Flow Summary');

  const combinedRows = payload.entries.map((e, idx) => ({
    S_No: idx + 1,
    Direction: e.direction === 'inward' ? 'INWARD' : 'OUTWARD',
    Date: e.dateLabel,
    Name_or_Title: e.title,
    Batch_or_Category: e.subLabel,
    Mode_or_Vendor: e.modeOrVendor,
    Phone_or_PaidBy: e.phoneOrPaidBy,
    UTR_or_Invoice: e.reference,
    Inward_INR: e.direction === 'inward' ? e.amount : 0,
    Outward_INR: e.direction === 'outward' ? e.amount : 0,
    Status: e.statusLabel,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(combinedRows), 'Cash Flow Ledger');

  if (inwardEntries.length > 0) {
    const inwardRows = inwardEntries.map((e, idx) => ({
      S_No: idx + 1,
      Date: e.dateLabel,
      Alumnus: e.title,
      Batch_and_Type: e.subLabel,
      Phone: e.phoneOrPaidBy,
      Payment_Mode: e.modeOrVendor,
      UTR_Ref: e.reference,
      Amount_INR: e.amount,
      Status: e.statusLabel,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(inwardRows), 'Inward Flow');
  }

  if (outwardEntries.length > 0) {
    const outwardRows = outwardEntries.map((e, idx) => ({
      S_No: idx + 1,
      Date: e.dateLabel,
      Expense_Title: e.title,
      Category: e.subLabel,
      Vendor: e.modeOrVendor,
      Paid_By: e.phoneOrPaidBy,
      Invoice_No: e.reference,
      Amount_INR: e.amount,
      Status: e.statusLabel,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outwardRows), 'Outward Flow');
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${makeFileSlug(title)}_CashFlow_${dateStamp}.xlsx`);
}

export function exportCustomFlowPdf(payload: CustomFlowReportPayload): void {
  const title = payload.appName?.trim() || 'Diamond Jubilee Fund (1966–2026)';
  const location = payload.schoolLocation?.trim() || 'Admin Inward & Outward Cash Flow Statement';
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const inwardEntries = payload.entries.filter((e) => e.direction === 'inward');
  const outwardEntries = payload.entries.filter((e) => e.direction === 'outward');
  const totalInward = inwardEntries.reduce((sum, e) => sum + e.amount, 0);
  const totalOutward = outwardEntries.reduce((sum, e) => sum + e.amount, 0);
  const netFlow = totalInward - totalOutward;

  const drawHeader = () => {
    doc.setFillColor(30, 58, 138);
    doc.rect(0, 0, pageWidth, 84, 'F');
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(2.5);
    doc.line(0, 84, pageWidth, 84);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(title.slice(0, 56), 36, 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`${location} • ${payload.flowLabel}`.slice(0, 84), 36, 54);
    doc.text(`Filters: ${payload.filterSummary}`.slice(0, 92), 36, 70);

    doc.text(
      `Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`,
      pageWidth - 36,
      34,
      { align: 'right' }
    );
  };

  drawHeader();
  let y = 104;

  // 3 Summary Cards (Inward, Outward, Net)
  const cardW = (pageWidth - 96) / 3;
  const summaryCards = [
    {
      label: 'Total Inward Flow',
      value: `+${formatINR(totalInward).replace('₹', 'Rs. ')}`,
      sub: `${inwardEntries.length} Contributions`,
      bg: [236, 253, 245] as [number, number, number],
      border: [167, 243, 208] as [number, number, number],
      valColor: [6, 95, 70] as [number, number, number],
    },
    {
      label: 'Total Outward Flow',
      value: `-${formatINR(totalOutward).replace('₹', 'Rs. ')}`,
      sub: `${outwardEntries.length} Expense Bills`,
      bg: [255, 241, 242] as [number, number, number],
      border: [254, 205, 211] as [number, number, number],
      valColor: [186, 26, 26] as [number, number, number],
    },
    {
      label: 'Net Cash Flow',
      value: `${netFlow < 0 ? '-' : ''}${formatINR(Math.abs(netFlow)).replace('₹', 'Rs. ')}`,
      sub: `${payload.entries.length} Selected Entries`,
      bg: [30, 58, 138] as [number, number, number],
      border: [217, 119, 6] as [number, number, number],
      valColor: [255, 255, 255] as [number, number, number],
      dark: true,
    },
  ];

  summaryCards.forEach((c, i) => {
    const x = 36 + i * (cardW + 12);
    doc.setFillColor(...c.bg);
    doc.setDrawColor(...c.border);
    doc.roundedRect(x, y, cardW, 56, 5, 5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(c.dark ? 219 : 71, c.dark ? 234 : 85, c.dark ? 254 : 105);
    doc.text(c.label, x + 10, y + 16);

    doc.setFontSize(12.5);
    doc.setTextColor(...c.valColor);
    doc.text(c.value, x + 10, y + 35);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(c.dark ? 219 : 100, c.dark ? 234 : 116, c.dark ? 254 : 139);
    doc.text(c.sub, x + 10, y + 48);
  });

  y += 76;

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(36, y - 12, pageWidth - 72, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Flow', 42, y + 1);
    doc.text('Date', 86, y + 1);
    doc.text('Name / Expense Title', 142, y + 1);
    doc.text('Mode / Vendor & Ref', 324, y + 1);
    doc.text('Amount', pageWidth - 42, y + 1, { align: 'right' });
    y += 20;
  };

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(`Selected Transactions (${payload.entries.length})`, 36, y);
  y += 18;
  drawTableHeader();

  payload.entries.forEach((entry) => {
    if (y > pageHeight - 54) {
      doc.addPage();
      y = 48;
      drawTableHeader();
    }

    const isIn = entry.direction === 'inward';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(isIn ? 5 : 186, isIn ? 150 : 26, isIn ? 105 : 26);
    doc.text(isIn ? 'INWARD' : 'OUTWARD', 42, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(entry.dateLabel.slice(0, 12), 86, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(entry.title.slice(0, 30), 142, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(entry.subLabel.slice(0, 36), 142, y + 10);

    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(entry.modeOrVendor.slice(0, 26), 324, y);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(entry.reference.slice(0, 28), 324, y + 10);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(isIn ? 6 : 186, isIn ? 95 : 26, isIn ? 70 : 26);
    const amtStr = `${isIn ? '+' : '-'}${formatINR(entry.amount).replace('₹', 'Rs. ')}`;
    doc.text(amtStr, pageWidth - 42, y + 4, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.6);
    doc.line(36, y + 15, pageWidth - 36, y + 15);
    y += 26;
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`${makeFileSlug(title)}_CashFlow_${dateStamp}.pdf`);
}
