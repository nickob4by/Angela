import { CLINIC_BRAND, formatPhp, formatPriceRange, formatTimeLabel } from '../config/clinic';
import type { BookingConfirmation } from '../types';

const FONT_SANS = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const FONT_DISPLAY = '"Cormorant Garamond", Georgia, serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

function formatReceiptDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  const [y, m, d] = parts;
  return new Intl.DateTimeFormat('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTopRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function renderReceiptCanvas(confirmation: BookingConfirmation): HTMLCanvasElement {
  const W = 720;
  const OUTER_PAD = 28;
  const CARD_X = OUTER_PAD;
  const CARD_Y = OUTER_PAD;
  const CARD_W = W - OUTER_PAD * 2;
  const INNER_PAD = 36;
  const CONTENT_X = CARD_X + INNER_PAD;
  const CONTENT_W = CARD_W - INNER_PAD * 2;

  const scale = 2;
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas is not supported in this browser.');

  // Pre-measure wrapped lines so card height never clips long addresses/names/lists
  mctx.font = `600 18px ${FONT_SANS}`;
  const patientLines = wrapText(mctx, confirmation.patientName, CONTENT_W);

  mctx.font = `600 18px ${FONT_SANS}`;
  const clinicNameLines = wrapText(mctx, confirmation.clinicName, CONTENT_W);

  mctx.font = `400 15px ${FONT_SANS}`;
  const addressLines = wrapText(mctx, confirmation.clinicAddress, CONTENT_W);

  const services =
    confirmation.services && confirmation.services.length > 0
      ? confirmation.services
      : null;

  const serviceRows = services
    ? services.map((s) => {
        const price = formatPriceRange(s.pricePhp, s.priceMaxPhp);
        mctx.font = `600 16px ${FONT_SANS}`;
        const priceW = mctx.measureText(price).width;
        mctx.font = `600 16px ${FONT_SANS}`;
        const label = `${s.serviceName}`;
        const lines = wrapText(mctx, label, Math.max(160, CONTENT_W - priceW - 24));
        const sub = `${s.durationMinutes} min${s.priceUnit ? ` · ${s.priceUnit}` : ''}`;
        return { lines, sub, price };
      })
    : [
        {
          lines: wrapText(mctx, confirmation.serviceName, CONTENT_W - 110),
          sub: confirmation.durationMinutes ? `${confirmation.durationMinutes} min est.` : '',
          price:
            confirmation.pricePhp && confirmation.pricePhp > 0
              ? formatPriceRange(confirmation.pricePhp, confirmation.priceMaxPhp)
              : '',
        },
      ];

  const hasEstimate = Boolean(
    (confirmation.pricePhp && confirmation.pricePhp > 0) ||
      (confirmation.priceMaxPhp && confirmation.priceMaxPhp > 0),
  );
  const estimateText = hasEstimate
    ? formatPriceRange(confirmation.pricePhp ?? 0, confirmation.priceMaxPhp)
    : '';

  const isConfirmed = confirmation.status === 'confirmed';
  const noteText = isConfirmed
    ? 'Please show this receipt and your reference code upon arrival at the clinic. See you at your visit!'
    : 'Please show this receipt and your reference code upon arrival. Your slot is locked as Pending while Dr. Gultiano verifies your proof of payment.';
  mctx.font = `400 14px ${FONT_SANS}`;
  const noteLines = wrapText(mctx, noteText, CONTENT_W);

  const HEADER_H = 128;
  const REF_BLOCK_H = 88;
  const STATUS_ROW_H = 44;
  const PATIENT_H = 22 + patientLines.length * 24;
  const DATETIME_H = 22 + 26 + (confirmation.durationMinutes ? 22 : 0);
  const CLINIC_H = 22 + clinicNameLines.length * 24 + addressLines.length * 21;
  const SERVICES_HEADER_H = 28;
  const SERVICES_H = serviceRows.reduce(
    (sum, r) => sum + r.lines.length * 22 + (r.sub ? 20 : 0) + 14,
    0,
  );
  const TOTALS_H = hasEstimate ? 96 : 60;
  const FOOTER_H = noteLines.length * 20 + 44;

  const CARD_H =
    HEADER_H +
    28 +
    STATUS_ROW_H +
    14 +
    REF_BLOCK_H +
    26 +
    PATIENT_H +
    18 +
    DATETIME_H +
    18 +
    CLINIC_H +
    28 + // perforation divider
    24 +
    SERVICES_HEADER_H +
    SERVICES_H +
    14 +
    TOTALS_H +
    22 +
    FOOTER_H +
    28;

  const H = CARD_H + OUTER_PAD * 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser.');
  ctx.scale(scale, scale);

  // Outer backdrop
  ctx.fillStyle = '#f4eefb';
  ctx.fillRect(0, 0, W, H);

  // Card shadow + white body
  ctx.save();
  ctx.shadowColor = 'rgba(78, 42, 121, 0.12)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 24);
  ctx.strokeStyle = '#e5dbf2';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Plum header banner
  const grad = ctx.createLinearGradient(CARD_X, CARD_Y, CARD_X + CARD_W, CARD_Y + HEADER_H);
  grad.addColorStop(0, '#6b3fa0');
  grad.addColorStop(1, '#4e2a79');
  drawTopRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, HEADER_H, 24);
  ctx.fillStyle = grad;
  ctx.fill();

  // Monogram circle
  ctx.beginPath();
  ctx.arc(CONTENT_X + 26, CARD_Y + HEADER_H / 2, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(CLINIC_BRAND.monogram, CONTENT_X + 26, CARD_Y + HEADER_H / 2 + 1);

  // Header title & subtitle
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText('APPOINTMENT BOOKING RECEIPT', CONTENT_X + 68, CARD_Y + 50);

  ctx.fillStyle = '#ffffff';
  ctx.font = `600 28px ${FONT_DISPLAY}`;
  ctx.fillText(CLINIC_BRAND.fullTitle, CONTENT_X + 68, CARD_Y + 84);

  let y = CARD_Y + HEADER_H + 28;

  // Status badge pill
  const badgeText = isConfirmed ? 'CONFIRMED' : 'PENDING VERIFICATION';
  ctx.font = `700 11px ${FONT_SANS}`;
  const badgeW = ctx.measureText(badgeText).width + 28;
  drawRoundedRect(ctx, CONTENT_X, y, badgeW, 30, 15);
  ctx.fillStyle = isConfirmed ? '#d1fae5' : '#fef3c7';
  ctx.fill();
  ctx.fillStyle = isConfirmed ? '#065f46' : '#92400e';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, CONTENT_X + 14, y + 15.5);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#7c728a';
  ctx.font = `500 12px ${FONT_SANS}`;
  ctx.fillText('Keep for clinic check-in', CONTENT_X + CONTENT_W, y + 15.5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  y += STATUS_ROW_H + 14;

  // Reference Code box
  drawRoundedRect(ctx, CONTENT_X, y, CONTENT_W, REF_BLOCK_H, 16);
  ctx.fillStyle = '#faf7fc';
  ctx.fill();
  ctx.strokeStyle = '#e2d7f0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#6b3fa0';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText('REFERENCE CODE', W / 2, y + 28);

  ctx.fillStyle = '#3b1f61';
  ctx.font = `700 32px ${FONT_MONO}`;
  ctx.fillText(confirmation.referenceCode, W / 2, y + 66);
  ctx.textAlign = 'left';

  y += REF_BLOCK_H + 26;

  // Patient
  ctx.fillStyle = '#7c728a';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText('PATIENT', CONTENT_X, y + 10);
  y += 22;
  ctx.fillStyle = '#1c1824';
  ctx.font = `600 18px ${FONT_SANS}`;
  for (const line of patientLines) {
    ctx.fillText(line, CONTENT_X, y + 16);
    y += 24;
  }

  y += 18;

  // Date & Time
  ctx.fillStyle = '#7c728a';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText('DATE & TIME', CONTENT_X, y + 10);
  y += 22;
  ctx.fillStyle = '#1c1824';
  ctx.font = `600 18px ${FONT_SANS}`;
  ctx.fillText(
    `${formatReceiptDate(confirmation.appointmentDate)} · ${formatTimeLabel(confirmation.startTime)}`,
    CONTENT_X,
    y + 16,
  );
  y += 26;
  if (confirmation.durationMinutes) {
    ctx.fillStyle = '#6b3fa0';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillText(`Estimated total duration: ${confirmation.durationMinutes} min`, CONTENT_X, y + 13);
    y += 22;
  }

  y += 18;

  // Clinic
  ctx.fillStyle = '#7c728a';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText('CLINIC LOCATION', CONTENT_X, y + 10);
  y += 22;
  ctx.fillStyle = '#1c1824';
  ctx.font = `600 18px ${FONT_SANS}`;
  for (const line of clinicNameLines) {
    ctx.fillText(line, CONTENT_X, y + 16);
    y += 24;
  }
  ctx.fillStyle = '#5b5267';
  ctx.font = `400 15px ${FONT_SANS}`;
  for (const line of addressLines) {
    ctx.fillText(line, CONTENT_X, y + 14);
    y += 21;
  }

  // Perforation ticket divider with side cutouts
  y += 14;
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(CARD_X + 20, y);
  ctx.lineTo(CARD_X + CARD_W - 20, y);
  ctx.strokeStyle = '#d8cce8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(CARD_X, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#f4eefb';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(CARD_X + CARD_W, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#f4eefb';
  ctx.fill();

  y += 38;

  // Booked Treatments
  ctx.fillStyle = '#6b3fa0';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText(
    services ? `BOOKED TREATMENTS (${services.length})` : 'BOOKED TREATMENT',
    CONTENT_X,
    y + 10,
  );
  y += SERVICES_HEADER_H;

  for (const row of serviceRows) {
    ctx.fillStyle = '#1c1824';
    ctx.font = `600 16px ${FONT_SANS}`;
    const firstY = y + 15;
    for (let i = 0; i < row.lines.length; i++) {
      ctx.fillText(row.lines[i], CONTENT_X, firstY + i * 22);
    }
    if (row.price) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#4e2a79';
      ctx.font = `700 15px ${FONT_SANS}`;
      ctx.fillText(row.price, CONTENT_X + CONTENT_W, firstY);
      ctx.textAlign = 'left';
    }
    y += row.lines.length * 22;
    if (row.sub) {
      ctx.fillStyle = '#7c728a';
      ctx.font = `400 13px ${FONT_SANS}`;
      ctx.fillText(row.sub, CONTENT_X, y + 12);
      y += 20;
    }
    y += 14;
  }

  y += 14;

  // Payment Summary Box
  drawRoundedRect(ctx, CONTENT_X, y, CONTENT_W, TOTALS_H, 16);
  ctx.fillStyle = '#faf7fc';
  ctx.fill();
  ctx.strokeStyle = '#e6def2';
  ctx.lineWidth = 1;
  ctx.stroke();

  let ty = y + 26;
  if (hasEstimate) {
    ctx.fillStyle = '#5b5267';
    ctx.font = `500 14px ${FONT_SANS}`;
    ctx.fillText('Estimated Treatment Total', CONTENT_X + 18, ty);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1c1824';
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.fillText(estimateText, CONTENT_X + CONTENT_W - 18, ty);
    ctx.textAlign = 'left';

    ctx.beginPath();
    ctx.moveTo(CONTENT_X + 18, ty + 14);
    ctx.lineTo(CONTENT_X + CONTENT_W - 18, ty + 14);
    ctx.strokeStyle = '#e6def2';
    ctx.lineWidth = 1;
    ctx.stroke();
    ty += 38;
  } else {
    ty += 8;
  }

  ctx.fillStyle = '#1c1824';
  ctx.font = `700 16px ${FONT_SANS}`;
  ctx.fillText('Reservation Deposit', CONTENT_X + 18, ty);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#6b3fa0';
  ctx.font = `800 20px ${FONT_SANS}`;
  ctx.fillText(formatPhp(confirmation.depositPhp), CONTENT_X + CONTENT_W - 18, ty + 1);
  ctx.textAlign = 'left';

  y += TOTALS_H + 22;

  // Footer note
  ctx.fillStyle = '#6c637a';
  ctx.font = `400 14px ${FONT_SANS}`;
  for (const line of noteLines) {
    ctx.fillText(line, CONTENT_X, y + 13);
    y += 20;
  }

  y += 14;
  const issued = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(new Date());
  ctx.fillStyle = '#9a90a8';
  ctx.font = `500 12px ${FONT_SANS}`;
  ctx.fillText(`Issued ${issued} (PHT) · ${CLINIC_BRAND.city}`, CONTENT_X, y + 12);

  return canvas;
}

export async function downloadBookingReceipt(confirmation: BookingConfirmation): Promise<void> {
  if ('fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback gracefully if fonts API rejects
    }
  }

  const canvas = renderReceiptCanvas(confirmation);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );

  const safeRef = confirmation.referenceCode.replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `receipt-${safeRef || 'appointment'}.png`;

  if (blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    return;
  }

  // Fallback for browsers where toBlob returns null
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
