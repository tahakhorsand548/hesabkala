import React from 'react';
import { formatJalali, formatNumberFa, formatToman, toPersianDigits } from '../lib/jalali';
import type { InvoiceTemplateConfig, SalesInvoice } from '../types';
import { printWithPageCss } from './UiPrimitives';
import { BarcodeSvg } from './BarcodeSvg';

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'نقدی',
  card: 'کارت‌خوان',
  cheque: 'چک',
};

export function triggerInvoicePrint(config: InvoiceTemplateConfig) {
  const heightRule = config.paperHeightMm ? `${config.paperHeightMm}mm` : 'auto';
  printWithPageCss(`
    @page {
      size: ${config.paperWidthMm}mm ${heightRule};
      margin: 0mm;
    }
    @media print {
      body {
        width: ${config.paperWidthMm}mm;
      }
    }
  `);
}

export function InvoicePreview({
  invoice,
  config,
  forPrint = false,
}: {
  invoice: SalesInvoice;
  config: InvoiceTemplateConfig;
  forPrint?: boolean;
}) {
  const f = config.fields;
  const isThermal = config.paperWidthMm <= 90;
  const accent = config.accentColor || '#0F766E';
  const borderStyle = config.borderStyle ?? 'dashed';
  const headerStyle = config.headerStyle ?? 'centered';

  const dividerClass =
    borderStyle === 'solid'
      ? 'border-solid border-slate-300'
      : borderStyle === 'none'
      ? 'border-transparent'
      : 'border-dashed border-slate-400';

  return (
    <div
      dir="rtl"
      className={`bg-white text-slate-900 ${
        forPrint
          ? 'print-surface'
          : `${borderStyle === 'none' ? 'border border-slate-200' : 'border border-slate-300'} shadow-sm mx-auto`
      }`}
      style={{
        width: `${config.paperWidthMm}mm`,
        minHeight: config.paperHeightMm ? `${config.paperHeightMm}mm` : undefined,
        padding: `${config.paddingMm}mm`,
        fontSize: `${config.fontSizePx}px`,
        lineHeight: 1.5,
      }}
    >
      {/* Header */}
      {headerStyle === 'split' ? (
        <div
          className={`flex items-start justify-between gap-3 border-b-2 pb-2.5 mb-2.5`}
          style={{ borderColor: accent }}
        >
          <div>
            {config.showLogo && config.logoDataUrl && (
              <img src={config.logoDataUrl} alt="لوگوی فروشگاه" className="mb-1 max-h-11 object-contain" />
            )}
            <div className="font-bold" style={{ fontSize: `${config.fontSizePx + (isThermal ? 3 : 6)}px`, color: accent }}>
              {config.storeName || 'فروشگاه'}
            </div>
            {config.storeSlogan && <div className="text-[0.9em] text-slate-600">{config.storeSlogan}</div>}
          </div>
          <div className="text-left text-[0.9em] text-slate-700 space-y-0.5">
            {config.storeAddress && <div>{config.storeAddress}</div>}
            {config.storePhone && (
              <div className="tabular-nums">
                تلفن: <span dir="ltr" className="inline-block">{toPersianDigits(config.storePhone)}</span>
              </div>
            )}
          </div>
        </div>
      ) : headerStyle === 'boxed' ? (
        <div
          className="rounded-md p-2.5 mb-2.5 text-center border"
          style={{ borderColor: accent, backgroundColor: `${accent}10` }}
        >
          {config.showLogo && config.logoDataUrl && (
            <img src={config.logoDataUrl} alt="لوگوی فروشگاه" className="mx-auto mb-1 max-h-11 object-contain" />
          )}
          <div className="font-bold" style={{ fontSize: `${config.fontSizePx + (isThermal ? 3 : 6)}px`, color: accent }}>
            {config.storeName || 'فروشگاه'}
          </div>
          {config.storeSlogan && <div className="text-[0.9em] text-slate-600 mt-0.5">{config.storeSlogan}</div>}
          {config.storeAddress && <div className="text-slate-700 mt-0.5">{config.storeAddress}</div>}
          {config.storePhone && (
            <div className="text-slate-700 tabular-nums mt-0.5">
              تلفن: <span dir="ltr" className="inline-block">{toPersianDigits(config.storePhone)}</span>
            </div>
          )}
        </div>
      ) : (
        <div className={`text-center border-b ${dividerClass} pb-2 mb-2`}>
          {config.showLogo && config.logoDataUrl && (
            <img src={config.logoDataUrl} alt="لوگوی فروشگاه" className="mx-auto mb-1.5 max-h-12 object-contain" />
          )}
          <div className="font-bold" style={{ fontSize: `${config.fontSizePx + (isThermal ? 3 : 5)}px`, color: accent }}>
            {config.storeName || 'فروشگاه'}
          </div>
          {config.storeSlogan && <div className="text-[0.9em] text-slate-600 mt-0.5">{config.storeSlogan}</div>}
          {config.storeAddress && <div className="text-slate-700 mt-0.5">{config.storeAddress}</div>}
          {config.storePhone && (
            <div className="text-slate-700 tabular-nums mt-0.5">
              تلفن: <span dir="ltr" className="inline-block">{toPersianDigits(config.storePhone)}</span>
            </div>
          )}
        </div>
      )}

      {/* Meta info */}
      {(f.invoiceNumber || f.jalaliDate || f.customerInfo) && (
        <div className={`border-b ${dividerClass} pb-2 mb-2 space-y-0.5`}>
          {f.invoiceNumber && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">شماره فاکتور:</span>
              <span className="font-bold tabular-nums" dir="ltr">
                {invoice.invoice_number}
              </span>
            </div>
          )}
          {f.jalaliDate && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">تاریخ:</span>
              <span className="tabular-nums">{formatJalali(invoice.sale_date, 'numeric')}</span>
            </div>
          )}
          {f.customerInfo && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">مشتری:</span>
              <span className="font-medium truncate">
                {invoice.customer_display_name}
                {invoice.customer_shop_name ? ` (${invoice.customer_shop_name})` : ''}
              </span>
            </div>
          )}
          {invoice.status === 'voided' && (
            <div className="text-center font-bold border border-slate-900 py-0.5 mt-1">
              این فاکتور باطل شده است
            </div>
          )}
        </div>
      )}

      {/* Items table */}
      <table className="w-full border-collapse text-right mb-2">
        <thead>
          <tr
            className="border-b-2"
            style={{
              borderColor: accent,
              backgroundColor: borderStyle === 'solid' ? `${accent}12` : undefined,
            }}
          >
            {f.rowIndex && <th className="py-1 pl-1 font-bold w-6">#</th>}
            {f.productName && <th className="py-1 pl-1 font-bold">شرح کالا</th>}
            {f.qty && <th className="py-1 px-1 font-bold text-center">تعداد</th>}
            {f.unitPrice && <th className="py-1 px-1 font-bold text-left">فی</th>}
            {f.discount && !isThermal && <th className="py-1 px-1 font-bold text-left">تخفیف</th>}
            {f.lineTotal && <th className="py-1 pr-1 font-bold text-left">مبلغ</th>}
          </tr>
        </thead>
        <tbody>
          {(invoice.items ?? []).map((item, idx) => {
            const netQty = item.qty - item.returned_qty;
            return (
              <tr key={item.id} className={`border-b ${borderStyle === 'none' ? 'border-slate-100' : 'border-dotted border-slate-300'} align-top`}>
                {f.rowIndex && <td className="py-1 pl-1 tabular-nums">{toPersianDigits(idx + 1)}</td>}
                {f.productName && (
                  <td className="py-1 pl-1">
                    <div className="font-medium">{item.product_name}</div>
                    {f.batchCode && (
                      <div className="text-[0.85em] text-slate-600 tabular-nums">
                        سری {toPersianDigits(item.batch_number)} · {item.batch_barcode}
                      </div>
                    )}
                    {f.discount && isThermal && item.discount_amount > 0 && (
                      <div className="text-[0.85em] text-slate-600 tabular-nums">
                        تخفیف: {formatNumberFa(item.discount_amount)}
                      </div>
                    )}
                  </td>
                )}
                {f.qty && <td className="py-1 px-1 text-center tabular-nums">{formatNumberFa(netQty)}</td>}
                {f.unitPrice && <td className="py-1 px-1 text-left tabular-nums">{formatNumberFa(item.unit_price)}</td>}
                {f.discount && !isThermal && (
                  <td className="py-1 px-1 text-left tabular-nums">
                    {item.discount_amount > 0 ? formatNumberFa(item.discount_amount) : '—'}
                  </td>
                )}
                {f.lineTotal && <td className="py-1 pr-1 text-left font-medium tabular-nums">{formatNumberFa(item.line_total)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Summary */}
      {f.subtotalSummary && (
        <div className="border-t-2 pt-1.5 space-y-0.5 tabular-nums" style={{ borderColor: accent }}>
          {(invoice.item_discount_total > 0 || invoice.invoice_discount > 0) && (
            <>
              <div className="flex justify-between">
                <span>جمع قبل از تخفیف:</span>
                <span>{formatNumberFa(invoice.subtotal)}</span>
              </div>
              {invoice.item_discount_total > 0 && (
                <div className="flex justify-between">
                  <span>تخفیف ردیف‌ها:</span>
                  <span>{formatNumberFa(invoice.item_discount_total)}</span>
                </div>
              )}
              {invoice.invoice_discount > 0 && (
                <div className="flex justify-between">
                  <span>تخفیف کل فاکتور:</span>
                  <span>{formatNumberFa(invoice.invoice_discount)}</span>
                </div>
              )}
            </>
          )}
          <div
            className={`flex justify-between font-bold border-t ${dividerClass} pt-1`}
            style={{ fontSize: `${config.fontSizePx + 2}px`, color: accent }}
          >
            <span>مبلغ قابل پرداخت:</span>
            <span>{formatToman(invoice.total_amount)}</span>
          </div>
        </div>
      )}

      {/* Payments */}
      {f.paymentBreakdown && invoice.payments && invoice.payments.length > 0 && (
        <div className={`mt-2 pt-1.5 border-t ${dividerClass} space-y-0.5 tabular-nums`}>
          <div className="font-semibold text-slate-700">روش پرداخت:</div>
          {invoice.payments.map((p) => (
            <div key={p.id} className="flex justify-between">
              <span>{PAYMENT_LABELS[p.method] ?? p.method}</span>
              <span>{formatToman(p.amount)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Notes */}
      {f.notes && invoice.note && (
        <div className={`mt-2 pt-1.5 border-t ${dividerClass} text-slate-700`}>توضیحات: {invoice.note}</div>
      )}

      {/* Signature line */}
      {f.signatureLine && (
        <div className="mt-6 pt-2 flex justify-between gap-6 text-[0.9em] text-slate-600">
          <div className="flex-1 text-center border-t border-slate-400 pt-1">مهر و امضای فروشنده</div>
          <div className="flex-1 text-center border-t border-slate-400 pt-1">امضای خریدار</div>
        </div>
      )}

      {/* Barcode */}
      {f.invoiceBarcode && (
        <div className="mt-3 flex flex-col items-center">
          <BarcodeSvg value={invoice.invoice_number} height={isThermal ? 24 : 30} width={isThermal ? 1.1 : 1.3} displayValue fontSize={9} />
        </div>
      )}

      {/* Footer */}
      {(config.footerText || config.footerNote2) && (
        <div className={`mt-3 pt-2 border-t ${dividerClass} text-center text-slate-700 space-y-1`}>
          {config.footerText && <div>{config.footerText}</div>}
          {config.footerNote2 && <div className="text-[0.88em] text-slate-500">{config.footerNote2}</div>}
        </div>
      )}
    </div>
  );
}
