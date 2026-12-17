import type { TravelReport } from './pay';
import type { Invoice, InvoiceLine, Practice, Provider, ProviderType } from './types';
import { escapeHtml as e, formatDate, formatMinutes, formatMoney } from './util';

// HTML documents turned into PDFs by files.exportPdf.

const style = `
  <style>
    .pdf, .pdf * { box-sizing: border-box; }
    body { margin: 0; }
    .pdf { background: #fff; font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 36px; font-size: 12px; }
    .pdf h1 { font-size: 22px; margin: 0 0 4px; }
    .pdf h2 { font-size: 14px; margin: 22px 0 8px; }
    .pdf .muted { color: #64748b; }
    .pdf .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f766e; padding-bottom: 14px; margin-bottom: 18px; }
    .pdf .parties { display: flex; gap: 40px; margin-bottom: 18px; }
    .pdf .parties div { flex: 1; }
    .pdf .label { font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: #64748b; margin-bottom: 4px; }
    .pdf table { width: 100%; border-collapse: collapse; }
    .pdf th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #64748b; border-bottom: 1px solid #cbd5e1; padding: 6px 4px; }
    .pdf td { border-bottom: 1px solid #e2e8f0; padding: 6px 4px; vertical-align: top; }
    .pdf .num { text-align: right; white-space: nowrap; }
    .pdf .total td { font-weight: 700; border-top: 2px solid #0f172a; border-bottom: 0; font-size: 13px; }
    .pdf .day td { background: #f8fafc; font-weight: 600; }
    .pdf .foot { margin-top: 28px; font-size: 10px; color: #64748b; }
    .pdf .sign { margin-top: 36px; display: flex; gap: 40px; }
    .pdf .sign div { flex: 1; border-top: 1px solid #94a3b8; padding-top: 4px; font-size: 10px; color: #64748b; }
  </style>`;

function doc(body: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title></title>${style}</head><body><div class="pdf">${body}</div></body></html>`;
}

function lineRows(lines: InvoiceLine[]): string {
  return lines
    .map(
      (l) => `<tr>
        <td>${e(formatDate(l.date, { weekday: true }))}</td>
        <td>${e(l.description)}</td>
        <td class="num">${l.quantity} ${e(l.unit)}</td>
        <td class="num">${formatMoney(l.rate)}</td>
        <td class="num">${formatMoney(l.amount)}</td>
      </tr>`,
    )
    .join('');
}

export function invoiceHtml(practice: Practice, provider: Provider, type: ProviderType | undefined, invoice: Invoice): string {
  return doc(`
    <div class="head">
      <div>
        <h1>Provider invoice</h1>
        <div class="muted">${e(invoice.number)} · Issued ${e(new Date(invoice.createdAt).toLocaleDateString('en-US'))}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:20px;font-weight:700">${formatMoney(invoice.total)}</div>
        <div class="muted">${invoice.status === 'paid' ? 'Paid' : 'Amount due'}</div>
      </div>
    </div>
    <div class="parties">
      <div><div class="label">From (provider)</div><b>${e(provider.name)}${provider.credentials ? `, ${e(provider.credentials)}` : ''}</b><br>${e(type?.name ?? '')}<br>${e(provider.email)}<br>${e(provider.phone)}</div>
      <div><div class="label">Bill to (practice)</div><b>${e(practice.name)}</b><br>${e(practice.location.address)}<br>${e(practice.email)}<br>${e(practice.phone)}</div>
      <div><div class="label">Service period</div>${e(formatDate(invoice.periodStart, { year: true }))} – ${e(formatDate(invoice.periodEnd, { year: true }))}<br><span class="muted">${type ? (type.payBasis === 'per_visit' ? 'Paid per visit' : 'Paid hourly') : ''}</span></div>
    </div>
    <table>
      <thead><tr><th>Date</th><th>Service</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
      <tbody>${lineRows(invoice.lines)}
        <tr class="total"><td colspan="4">Total</td><td class="num">${formatMoney(invoice.total)}</td></tr>
      </tbody>
    </table>
    <div class="foot">Patients are shown by initials only. Mileage and travel allowance are reimbursed separately on the travel reimbursement report.</div>
  `);
}

export function travelHtml(practice: Practice, provider: Provider, report: TravelReport, start: string, end: string): string {
  const rows = report.days
    .map(
      (d) => `
      <tr class="day"><td>${e(formatDate(d.date, { weekday: true, year: true }))}</td><td>${d.visits} visit${d.visits === 1 ? '' : 's'}</td><td class="num">${d.totalMiles} mi</td><td class="num"></td></tr>
      ${d.legs
        .map(
          (l) => `<tr><td></td><td>${e(l.description)}${l.estimated ? ' <span class="muted">(estimated)</span>' : ''}</td><td class="num">${l.miles} mi</td><td class="num muted">${formatMinutes(l.minutes)}</td></tr>`,
        )
        .join('')}
      <tr><td></td><td class="muted">Reimbursable miles ${d.reimbursableMiles} × ${formatMoney(report.mileageRate)}${d.allowanceAmount ? ` + allowance ${formatMoney(d.allowanceAmount)}` : ''}</td><td class="num"></td><td class="num"><b>${formatMoney(d.total)}</b></td></tr>`,
    )
    .join('');
  return doc(`
    <div class="head">
      <div>
        <h1>Travel reimbursement</h1>
        <div class="muted">${e(formatDate(start, { year: true }))} – ${e(formatDate(end, { year: true }))}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:20px;font-weight:700">${formatMoney(report.total)}</div>
        <div class="muted">Total to reimburse</div>
      </div>
    </div>
    <div class="parties">
      <div><div class="label">Employee / provider</div><b>${e(provider.name)}</b><br>${e(provider.email)}</div>
      <div><div class="label">Practice</div><b>${e(practice.name)}</b><br>${e(practice.location.address)}</div>
      <div><div class="label">Summary</div>
        ${report.totalMiles} mi driven, ${report.reimbursableMiles} reimbursable<br>
        Mileage: ${formatMoney(report.mileageAmount)} at ${formatMoney(report.mileageRate)}/mi<br>
        ${report.allowanceAmount ? `Visit allowance: ${formatMoney(report.allowanceAmount)}<br>` : ''}
        Drive time: ${formatMinutes(report.travelMinutes)}
      </div>
    </div>
    <table>
      <thead><tr><th>Date</th><th>Trip</th><th class="num">Miles</th><th class="num">Time / amount</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="muted">No completed visits in this period.</td></tr>'}
        <tr class="total"><td colspan="3">Total reimbursement</td><td class="num">${formatMoney(report.total)}</td></tr>
      </tbody>
    </table>
    <div class="foot">Distances are calculated from visit addresses by Home Visit Scheduler. Trips start and end at the provider's home base. Patients are shown by initials only.</div>
    <div class="sign"><div>Provider signature / date</div><div>Approved by / date</div></div>
  `);
}
