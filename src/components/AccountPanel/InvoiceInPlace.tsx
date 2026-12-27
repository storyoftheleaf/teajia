import React from 'react';
import { Button } from '../shared/Button';
import { sentInvoicePath } from '../../lib/sentPaths';
import { OrderPayLink } from '../../admin/components/OrderPayLink';
import { OrderPaymentsPanel } from '../../admin/components/OrderPayments';
import { SendRecordPanel } from '../../admin/components/SendRecordPanel';
import { InvoiceStockPlaces } from '../../admin/components/inventory/InvoiceStockPlaces';
import { ToastProvider } from '../../admin/components/Toast';
import { editInvoicePath, waitingInvoicePath, type WaitingInvoice } from './invoicesWaiting';

/**
 * One waiting invoice, opened where it sits in Your Table. Nothing here is its
 * own: the pay link, what happened to the send and the payments are the same
 * three parts Sales shows on the order, so a payment recorded or confirmed
 * here is the same write. Loaded only when a row is opened.
 */
const InvoiceInPlace: React.FC<{
  invoice: WaitingInvoice;
  onChanged: () => void;
  onClose: () => void;
  onGo: (path: string) => void;
  /** Where the edit form opens over the page itself (Today); else it goes to Sales. */
  onEdit?: () => void;
}> = ({ invoice, onChanged, onClose, onGo, onEdit }) => invoice.bali || invoice.payment.bali ? (
  <Button onClick={() => onGo(sentInvoicePath(invoice.id))}>Open in Sales</Button>
) : (
  <ToastProvider>
    <div className="space-y-3 pb-5 pt-1" data-testid="table-invoice-open">
      {!invoice.draft && (
        <OrderPayLink
          payment={invoice.payment}
          invoiceNumber={invoice.invoice_number}
          customerWhatsapp={invoice.customer_whatsapp}
          layout="block"
        />
      )}
      <SendRecordPanel kind="invoice" id={invoice.id} />
      <InvoiceStockPlaces invoiceId={invoice.id} />
      <OrderPaymentsPanel
        readOnly={invoice.draft}
        invoiceId={invoice.id}
        invoiceNumber={invoice.invoice_number}
        payment={invoice.payment}
        onChanged={onChanged}
        className="rounded-md"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="quiet" onClick={onClose}>Close</Button>
        <span className="flex flex-wrap items-center gap-2">
          <Button variant="quiet" onClick={() => onGo(waitingInvoicePath(invoice.id))}>Whole order</Button>
          <Button variant="secondary" onClick={() => (onEdit ? onEdit() : onGo(editInvoicePath(invoice.id)))}>Edit invoice</Button>
        </span>
      </div>
    </div>
  </ToastProvider>
);

export default InvoiceInPlace;
