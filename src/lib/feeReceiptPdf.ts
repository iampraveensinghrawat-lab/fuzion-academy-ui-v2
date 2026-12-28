'use client';

export interface PdfReceiptInput {
  receiptNumber: string;
  title: string;
  amountDisplay: string;
  amountWords?: string | null;
  date: string;
  method?: string;
  utrReference?: string | null;
  status: string;
  studentName: string;
  studentCode?: string;
  batch?: string;
  studentEmail?: string;
  studentMobile?: string;
  academyName: string;
  academyTagline?: string;
  academyLocation?: string;
  academyHelpline?: string;
  founderName?: string;
  primaryHex?: string;
  logoUrl?: string | null;
}

function hexToRgb(hex?: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [15, 81, 50];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

async function fetchImageDataUrl(url: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const mime = blob.type.toLowerCase();
    const format: 'PNG' | 'JPEG' = mime.includes('png') ? 'PNG' : 'JPEG';
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve({ dataUrl: reader.result, format });
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function sanitizePdfText(text?: string | null): string {
  if (!text) return '—';
  // jsPDF Helvetica uses WinAnsi encoding; replace ₹ with Rs. so it never garbles
  return text.replace(/₹/g, 'Rs. ').replace(/•/g, '|').trim() || '—';
}

export async function downloadFeeReceiptPdf(input: PdfReceiptInput): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const [r, g, b] = hexToRgb(input.primaryHex);

  // Header Banner
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, pageWidth, 40, 'F');

  let textStartX = 16;
  if (input.logoUrl) {
    const img = await fetchImageDataUrl(input.logoUrl);
    if (img) {
      try {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(14, 9, 22, 22, 3, 3, 'F');
        doc.addImage(img.dataUrl, img.format, 15.5, 10.5, 19, 19);
        textStartX = 42;
      } catch {
        textStartX = 16;
      }
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(sanitizePdfText(input.academyName), textStartX, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const subline = [input.academyLocation, input.academyHelpline ? `Tel: ${input.academyHelpline}` : '']
    .filter(Boolean)
    .join('  |  ');
  if (subline) {
    doc.text(sanitizePdfText(subline), textStartX, 25);
  }
  if (input.academyTagline) {
    doc.setFontSize(8.5);
    doc.text(sanitizePdfText(input.academyTagline), textStartX, 31);
  }

  // Right-side Title & Receipt No
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FEE RECEIPT', pageWidth - 16, 17, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(sanitizePdfText(input.receiptNumber), pageWidth - 16, 24, { align: 'right' });
  doc.text(`Date: ${sanitizePdfText(input.date)}`, pageWidth - 16, 30, { align: 'right' });

  // Status Pill
  const isPaid = input.status.toLowerCase() === 'paid' || input.status.toLowerCase() === 'verified';
  const pillY = 48;
  doc.setFillColor(isPaid ? 220 : 254, isPaid ? 252 : 243, isPaid ? 231 : 199);
  doc.roundedRect(16, pillY, 44, 8, 2, 2, 'F');
  doc.setTextColor(isPaid ? 21 : 180, isPaid ? 128 : 83, isPaid ? 61 : 9);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(isPaid ? 'STATUS: PAID' : `STATUS: ${input.status.toUpperCase()}`, 19, pillY + 5.4);

  // Student Details Box
  const infoY = 62;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(16, infoY, pageWidth - 32, 34, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('STUDENT DETAILS', 22, infoY + 7);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(sanitizePdfText(input.studentName), 22, infoY + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Student ID: ${sanitizePdfText(input.studentCode || '—')}`, 22, infoY + 21);
  doc.text(`Batch: ${sanitizePdfText(input.batch || 'General')}`, 22, infoY + 27.5);

  doc.text(`Email: ${sanitizePdfText(input.studentEmail || '—')}`, pageWidth / 2 + 4, infoY + 21);
  doc.text(`Mobile: ${sanitizePdfText(input.studentMobile || '—')}`, pageWidth / 2 + 4, infoY + 27.5);

  // Fee Breakdown Table
  const tableY = 104;
  doc.setFillColor(r, g, b);
  doc.rect(16, tableY, pageWidth - 32, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('DESCRIPTION', 22, tableY + 6.5);
  doc.text('PAYMENT MODE', 114, tableY + 6.5);
  doc.text('AMOUNT', pageWidth - 22, tableY + 6.5, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.rect(16, tableY + 10, pageWidth - 32, 16, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(sanitizePdfText(input.title), 22, tableY + 19.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(sanitizePdfText(input.method || 'UPI'), 114, tableY + 19.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(sanitizePdfText(input.amountDisplay), pageWidth - 22, tableY + 19.5, { align: 'right' });

  let cursorY = tableY + 34;

  if (input.utrReference) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`UTR / Transaction Ref: ${sanitizePdfText(input.utrReference)}`, 16, cursorY);
    cursorY += 7;
  }

  if (input.amountWords) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Amount in Words: ${sanitizePdfText(input.amountWords)}`, 16, cursorY);
    cursorY += 10;
  }

  // Total Box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(pageWidth - 86, cursorY, 70, 14, 2, 2, 'F');
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('TOTAL RECEIVED', pageWidth - 82, cursorY + 8.8);
  doc.setTextColor(r, g, b);
  doc.setFontSize(12);
  doc.text(sanitizePdfText(input.amountDisplay), pageWidth - 20, cursorY + 9, { align: 'right' });

  // Footer & Signatory
  const footerY = 240;
  doc.setDrawColor(226, 232, 240);
  doc.line(16, footerY - 8, pageWidth - 16, footerY - 8);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `This is a computer-generated receipt issued by ${sanitizePdfText(input.academyName)}.`,
    16,
    footerY
  );
  if (input.academyHelpline) {
    doc.text(`Support Helpline: ${sanitizePdfText(input.academyHelpline)}`, 16, footerY + 5);
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(sanitizePdfText(input.founderName || input.academyName), pageWidth - 16, footerY, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorized Signatory', pageWidth - 16, footerY + 5, { align: 'right' });

  const safeFile = `${input.receiptNumber}-${input.studentName}`
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
  doc.save(`${safeFile}.pdf`);
}
