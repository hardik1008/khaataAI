import { jsPDF } from 'jspdf';
import type { CalculationSummary, ExpenseSession, TestSlotResult } from '../types/expense';
import { formatCurrency, formatCurrencyPlain } from './calculations';
import { getEntryTrustState, getTrustCopy } from './validation';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(value: string): string {
  return (value || 'khaata-expenses')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSummaryPdf(session: ExpenseSession, summary: CalculationSummary): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  let y = 52;

  // Brand header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(23, 75, 58);
  doc.text('Khaata AI', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(87, 93, 82);
  doc.text('Your handwritten expenses. Finally, in order.', margin, y + 16);

  const dateLabel = session.sheetDate || new Date(session.updatedAt).toLocaleDateString('en-IN');
  doc.text(`Date: ${dateLabel}`, pageWidth - margin, y, { align: 'right' });
  doc.text(
    session.meta?.isManualSession
      ? 'Source: Manual entry'
      : `Source: Photo scan (${session.meta?.runtimeModel ?? 'unknown model'})`,
    pageWidth - margin,
    y + 16,
    { align: 'right' }
  );

  y += 38;
  doc.setDrawColor(228, 223, 211);
  doc.line(margin, y, pageWidth - margin, y);
  y += 24;

  // Title & totals block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(36, 40, 32);
  doc.text(session.title || 'Daily Expense Sheet', margin, y);
  y += 20;

  doc.setFillColor(230, 242, 232);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 68, 8, 8, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(23, 75, 58);
  const totalHeading =
    summary.unresolvedCount === 0 ? 'CONFIRMED TOTAL EXPENSES' : 'CONFIRMED TOTAL (PROVISIONAL ITEMS PENDING)';
  doc.text(totalHeading, margin + 18, y + 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(formatCurrencyPlain(summary.confirmedTotal, session.currency), margin + 18, y + 50);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(36, 40, 32);
  const rightStats = `${summary.confirmedCount} confirmed  |  ${summary.unresolvedCount} need review  |  ${summary.excludedEntries.length} excluded`;
  doc.text(rightStats, pageWidth - margin - 18, y + 32, { align: 'right' });

  if (summary.unresolvedCount > 0) {
    doc.setTextColor(143, 79, 18);
    doc.text(
      `Provisional total: ${formatCurrencyPlain(summary.provisionalTotal, session.currency)}`,
      pageWidth - margin - 18,
      y + 50,
      { align: 'right' }
    );
  } else if (summary.writtenTotal !== null) {
    doc.setTextColor(87, 93, 82);
    doc.text(
      `Written total on sheet: ${formatCurrencyPlain(summary.writtenTotal, session.currency)}`,
      pageWidth - margin - 18,
      y + 50,
      { align: 'right' }
    );
  }

  y += 94;

  // Table header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 93, 82);
  doc.text('#', margin, y);
  doc.text('EXPENSE', margin + 26, y);
  doc.text('CATEGORY', margin + 240, y);
  doc.text('STATUS', margin + 335, y);
  doc.text('AMOUNT', pageWidth - margin, y, { align: 'right' });
  y += 8;
  doc.setDrawColor(23, 75, 58);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  session.entries.forEach((entry, index) => {
    if (y > pageHeight - 64) {
      doc.addPage();
      y = 52;
    }

    const trust = getEntryTrustState(entry);
    const statusText = entry.excluded
      ? 'Excluded'
      : entry.userVerified
        ? 'Confirmed'
        : getTrustCopy(trust).label;

    doc.setTextColor(entry.excluded ? 130 : 36, entry.excluded ? 130 : 40, entry.excluded ? 120 : 32);
    doc.text(String(index + 1), margin, y);

    const descLines = doc.splitTextToSize(entry.description || 'Untitled expense', 200);
    doc.text(descLines[0] || '', margin + 26, y);
    doc.setTextColor(87, 93, 82);
    doc.text((entry.category || 'Other').slice(0, 16), margin + 240, y);
    doc.text(statusText, margin + 335, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(entry.excluded ? 130 : 36, entry.excluded ? 130 : 40, entry.excluded ? 120 : 32);
    doc.text(formatCurrencyPlain(entry.amount, session.currency), pageWidth - margin, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    y += 10;
    doc.setDrawColor(236, 232, 222);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
  });

  // Calculation proof note
  if (y > pageHeight - 90) {
    doc.addPage();
    y = 52;
  }
  y += 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 75, 58);
  doc.text('How this total was calculated', margin, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(87, 93, 82);

  const equation =
    summary.formulaParts.length > 0
      ? summary.formulaParts.map((p) => formatCurrencyPlain(p.amount, session.currency)).join(' + ') +
        ` = ${formatCurrencyPlain(summary.confirmedTotal, session.currency)}`
      : 'No confirmed entries included yet.';
  const wrappedEq = doc.splitTextToSize(equation, pageWidth - margin * 2);
  doc.text(wrappedEq, margin, y);

  const footerY = pageHeight - 30;
  doc.setFontSize(8.5);
  doc.setTextColor(120, 124, 114);
  doc.text(
    'Generated by Khaata AI. All arithmetic is computed deterministically from your reviewed entries.',
    margin,
    footerY
  );

  doc.save(`${safeSlug(session.title)}-${dateLabel.replace(/\s+/g, '-')}.pdf`);
}

export function exportSummaryCsv(session: ExpenseSession, summary: CalculationSummary): void {
  const header = ['Row', 'Expense', 'Original Text', 'Category', 'Amount', 'Currency', 'Status', 'Note'];
  const rows = session.entries.map((entry, idx) => {
    const trust = getEntryTrustState(entry);
    const status = entry.excluded
      ? 'Excluded'
      : entry.userVerified
        ? 'Confirmed'
        : getTrustCopy(trust).label;
    return [
      idx + 1,
      entry.description,
      entry.originalText,
      entry.category || 'Other',
      entry.amount ?? '',
      session.currency,
      status,
      entry.note ?? '',
    ]
      .map(csvCell)
      .join(',');
  });

  rows.push('');
  rows.push(['Confirmed Total', '', '', '', summary.confirmedTotal, session.currency, '', ''].map(csvCell).join(','));
  if (summary.unresolvedCount > 0) {
    rows.push(['Provisional Total', '', '', '', summary.provisionalTotal, session.currency, `${summary.unresolvedCount} pending`, ''].map(csvCell).join(','));
  }
  if (summary.writtenTotal !== null) {
    rows.push(['Sheet Written Total', '', '', '', summary.writtenTotal, session.currency, '', ''].map(csvCell).join(','));
  }

  const csv = [header.join(','), ...rows].join('\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${safeSlug(session.title)}.csv`);
}

export function buildShareText(session: ExpenseSession, summary: CalculationSummary): string {
  const lines: string[] = [
    `Khaata AI — ${session.title || 'Expense Summary'}`,
    session.sheetDate ? `Date: ${session.sheetDate}` : '',
    '',
  ].filter(Boolean);

  for (const entry of session.entries) {
    if (entry.excluded) continue;
    const tag = entry.userVerified || getEntryTrustState(entry) === 'high' ? '' : ' (needs review)';
    lines.push(`- ${entry.description}: ${formatCurrency(entry.amount, session.currency)}${tag}`);
  }

  lines.push('');
  lines.push(`Confirmed Total: ${formatCurrency(summary.confirmedTotal, session.currency)}`);
  if (summary.unresolvedCount > 0) {
    lines.push(
      `Provisional Total: ${formatCurrency(summary.provisionalTotal, session.currency)} (${summary.unresolvedCount} still need confirmation)`
    );
  }
  if (summary.writtenTotal !== null) {
    lines.push(`Written Total on Sheet: ${formatCurrency(summary.writtenTotal, session.currency)}`);
  }

  return lines.join('\n');
}

export function exportTestResultsCsv(slots: TestSlotResult[]): void {
  const header = [
    'Test',
    'Image',
    'Status',
    'Runtime Model',
    'Provider',
    'Duration (ms)',
    'First AI Entry Count',
    'First AI Calculated Total',
    'Review Needed Count',
    'User Corrected Total',
    'Had To Correct',
    'Tested At',
    'Tester Notes',
    'First AI Raw Response',
  ];

  const rows = slots.map((slot) =>
    [
      slot.label,
      slot.imageName ?? '',
      slot.status,
      slot.runtimeModel,
      slot.provider,
      slot.durationMs ?? '',
      slot.firstAiStructured?.entries.length ?? '',
      slot.firstAiCalculatedTotal ?? '',
      slot.firstAiReviewNeededCount,
      slot.userCorrectedTotal ?? '',
      slot.hadToCorrect === null ? '' : slot.hadToCorrect ? 'Yes' : 'No',
      slot.testedAt ?? '',
      slot.testerNotes,
      slot.rawFirstAiResponse ?? slot.errorMessage ?? '',
    ]
      .map(csvCell)
      .join(',')
  );

  const csv = [header.join(','), ...rows].join('\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'khaata-ai-test-results.csv');
}

export function exportTestResultsJson(slots: TestSlotResult[]): void {
  const exportData = {
    exportedAt: new Date().toISOString(),
    app: 'Khaata AI',
    note: 'First AI responses are preserved separately from user-corrected results for honest evaluation.',
    results: slots.map(({ imageDataUrl: _omit, ...rest }) => rest),
  };
  triggerDownload(
    new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json;charset=utf-8' }),
    'khaata-ai-test-results.json'
  );
}
