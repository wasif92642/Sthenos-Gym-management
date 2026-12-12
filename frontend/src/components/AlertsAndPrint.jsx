import { useRef } from 'react';
import { formatMoney } from '../utils/format';
import { playNotificationSound as playSound } from '../utils/alertSound';

export {
  unlockAudio,
  playNotificationSound,
  ALERT_SOUND_OPTIONS,
  DEFAULT_ALERT_SOUND,
  parseAlertSoundSettings,
} from '../utils/alertSound';

export function useAlertSound(enabled = true) {
  return () => {
    if (enabled) playSound();
  };
}

export function ThermalPrintReceipt({ fee, customer, size = '4inch', gymName = 'STHENOS GYM' }) {
  const printRef = useRef(null);

  const handlePrint = () => {
    const printContent = printRef.current;
    const printWindow = window.open('', '_blank', 'width=400,height=600');
    if (!printWindow) return;

    const width = size === '2inch' ? '2in' : '4in';
    const fontSize = size === '2inch' ? '8pt' : '10pt';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Receipt - ${customer?.name}</title>
        <style>
          @page { margin: 0; size: ${width} auto; }
          body {
            font-family: 'Courier New', monospace;
            font-size: ${fontSize};
            margin: 0;
            padding: 8px;
            width: ${width};
          }
          .center { text-align: center; }
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          .bold { font-weight: bold; }
        </style>
      </head>
      <body>
        ${printContent.innerHTML}
        <script>
          window.onload = function() {
            window.print();
            window.onafterprint = function() { window.close(); };
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const receiptData = fee || {};

  return (
    <>
      <div ref={printRef} className={`print-area print-area-${size}`} style={{ display: 'none' }}>
        <div className="center bold" style={{ fontSize: '1.2em' }}>{gymName}</div>
        <div className="center">Fee Receipt</div>
        <div className="divider" />
        <div>Receipt #: INV-{String(receiptData.id).padStart(6, '0')}</div>
        <div>Date: {receiptData.paid_date ? new Date(receiptData.paid_date).toLocaleDateString() : new Date().toLocaleDateString()}</div>
        <div className="divider" />
        <div>Customer: {customer?.name}</div>
        <div>Code: {customer?.customer_code}</div>
        <div>CNIC: {customer?.cnic}</div>
        <div>Phone: {customer?.phone}</div>
        <div className="divider" />
        <div>Fee Month: {receiptData.fee_month ? new Date(receiptData.fee_month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : ''}</div>
        <div className="bold">Amount: {formatMoney(receiptData.paid_amount || receiptData.amount)}</div>
        <div>Method: {(receiptData.payment_method || 'cash').toUpperCase()}</div>
        <div>Status: PAID</div>
        <div className="divider" />
        <div className="center">Thank you!</div>
        <div className="center">{new Date().toLocaleString()}</div>
      </div>
      <button type="button" className="btn btn-secondary btn-sm" onClick={handlePrint}>
        Print {size === '2inch' ? '2"' : '4"'}
      </button>
    </>
  );
}

export function PaidReceiptActions({ fee, customer, gymName }) {
  if (!fee || fee.status !== 'paid') return null;
  const customerData = customer || {
    name: fee.name,
    customer_code: fee.customer_code,
    cnic: fee.cnic,
    phone: fee.phone,
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
      {fee.invoice_path && (
        <a href={`/uploads/${fee.invoice_path}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
          PDF
        </a>
      )}
      <ThermalPrintReceipt fee={fee} customer={customerData} size="4inch" gymName={gymName} />
      <ThermalPrintReceipt fee={fee} customer={customerData} size="2inch" gymName={gymName} />
    </div>
  );
}
