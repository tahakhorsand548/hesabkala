import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

export type PrintPaperPreset = 'thermal80' | 'thermal58' | 'a5' | 'a4' | 'custom';

export const PAPER_DIMENSIONS: Record<Exclude<PrintPaperPreset, 'custom'>, { label: string; w: number; h: number | null }> = {
  thermal80: { label: 'رول حرارتی ۸۰mm (فیش‌پرینتر)', w: 80, h: null },
  thermal58: { label: 'رول حرارتی ۵۸mm (جیبی)', w: 58, h: null },
  a5: { label: 'کاغذ رسمی A5 (۱۴۸×۲۱۰mm)', w: 148, h: 210 },
  a4: { label: 'کاغذ رسمی A4 (۲۱۰×۲۹۷mm)', w: 210, h: 297 },
};

/**
 * Print an isolated DOM element via a hidden same-origin iframe so the OS printer picker
 * opens cleanly with exact @page dimensions and zero application chrome.
 * Safe inside sandboxed iframes where window.open() is blocked.
 */
export function printElementIsolated(
  el: HTMLElement,
  options: {
    title?: string;
    paperWidthMm?: number;
    paperHeightMm?: number | null;
    landscape?: boolean;
    marginMm?: number;
    copies?: number;
  } = {},
): Promise<void> {
  return new Promise((resolve) => {
    const {
      title = 'چاپ — حساب کالا',
      paperWidthMm = 210,
      paperHeightMm = null,
      landscape = false,
      marginMm = 4,
      copies = 1,
    } = options;

    const headStyles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((node) => node.outerHTML)
      .join('\n');

    const sizeRule = paperHeightMm
      ? landscape
        ? `${paperHeightMm}mm ${paperWidthMm}mm`
        : `${paperWidthMm}mm ${paperHeightMm}mm`
      : `${paperWidthMm}mm auto`;

    const safeCopies = Math.max(1, Math.min(20, Math.round(copies)));
    const cloneHtml = el.outerHTML;
    const repeatedBody = Array.from({ length: safeCopies })
      .map(
        (_, i) =>
          `<div style="${i < safeCopies - 1 ? 'page-break-after: always; break-after: page;' : ''}">${cloneHtml}</div>`,
      )
      .join('\n');

    const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${title.replace(/</g, '&lt;')}</title>
  ${headStyles}
  <style>
    @page {
      size: ${sizeRule};
      margin: ${marginMm}mm;
    }
    html, body {
      background: #FFFFFF !important;
      color: #0F172A !important;
      margin: 0 !important;
      padding: 0 !important;
      direction: rtl;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print-frame-root {
      width: 100%;
      background: #FFFFFF !important;
      color: #0F172A !important;
    }
    .no-print {
      display: none !important;
    }
  </style>
</head>
<body>
  <div class="print-frame-root">${repeatedBody}</div>
</body>
</html>`;

    const existing = document.getElementById('hesabkala-print-iframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'hesabkala-print-iframe';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '-9999px';
    iframe.style.bottom = '0';
    iframe.style.width = `${Math.max(paperWidthMm, 120)}mm`;
    iframe.style.height = '1px';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    document.body.appendChild(iframe);

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
        setTimeout(() => resolve(), 300);
      }, 250);
    };

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      resolve();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
  });
}

/**
 * Export any Persian RTL DOM node (invoice, report, barcodes) as a crisp real PDF file.
 * Uses html-to-image + jsPDF so Vazirmatn shaping, ligatures, and SVG barcodes are exact.
 */
export async function downloadElementAsPdf(
  el: HTMLElement,
  options: {
    filename: string;
    paperWidthMm?: number;
    paperHeightMm?: number | null;
    landscape?: boolean;
    marginMm?: number;
  },
): Promise<void> {
  const { filename, paperWidthMm = 210, paperHeightMm = null, landscape = false, marginMm = 4 } = options;

  const dataUrl = await toPng(el, {
    pixelRatio: 2.5,
    backgroundColor: '#FFFFFF',
    cacheBust: true,
  });

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });

  const targetW = landscape && paperHeightMm ? paperHeightMm : paperWidthMm;
  const usableW = Math.max(20, targetW - marginMm * 2);
  const renderedH = (img.height * usableW) / img.width;

  const pageH = paperHeightMm
    ? landscape
      ? paperWidthMm
      : paperHeightMm
    : Math.max(80, renderedH + marginMm * 2);

  const orientation: 'p' | 'l' = targetW > pageH ? 'l' : 'p';

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [targetW, pageH],
    compress: true,
  });

  if (!paperHeightMm || renderedH <= pageH - marginMm * 2) {
    pdf.addImage(dataUrl, 'PNG', marginMm, marginMm, usableW, renderedH, undefined, 'FAST');
  } else {
    // Multi-page slice for long A4/A5 invoices or reports
    const printableH = pageH - marginMm * 2;
    let remainingH = renderedH;
    let positionY = marginMm;
    while (remainingH > 0) {
      pdf.addImage(dataUrl, 'PNG', marginMm, positionY, usableW, renderedH, undefined, 'FAST');
      remainingH -= printableH;
      if (remainingH > 0) {
        pdf.addPage([targetW, pageH], orientation);
        positionY -= printableH;
      }
    }
  }

  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  pdf.save(safeName);
}
