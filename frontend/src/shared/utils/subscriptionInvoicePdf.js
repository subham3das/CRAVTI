import { jsPDF } from 'jspdf';

/**
 * Shared A4 Subscription Tax Invoice PDF Generator (Craviti -> Restaurant).
 * Strictly for Craviti platform subscription invoices — NOT customer food receipts.
 */

const formatMoneyPdf = (value, currency = 'INR') => {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const prefix = String(currency || 'INR').toUpperCase() === 'INR' ? 'INR ' : `${String(currency).toUpperCase()} `;
  return `${prefix}${formatted}`;
};

const formatDateDisplay = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const humanizeEventType = (eventType = '') => {
  const map = {
    new_subscription: 'New Subscription',
    renewal: 'Subscription Renewal',
    upgrade: 'Plan Upgrade',
    downgrade: 'Plan Downgrade',
    manual_payment: 'Manual Payment',
  };
  return map[eventType] || 'Subscription';
};

const humanizeCycle = (cycle = 'monthly') => {
  const map = {
    monthly: 'Monthly',
    yearly: 'Yearly',
    custom: 'Custom',
  };
  return map[String(cycle).toLowerCase()] || 'Monthly';
};

const drawCravitiLogoMark = (doc, x, y, size = 12) => {
  // Emerald rounded square
  doc.setFillColor(22, 163, 74);
  doc.roundedRect(x, y, size, size, 2.6, 2.6, 'F');

  // Crisp white QR-inspired minimalist emblem
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.7);
  const pad = size * 0.22;
  const cell = size * 0.23;
  doc.rect(x + pad, y + pad, cell, cell);
  doc.rect(x + size - pad - cell, y + pad, cell, cell);
  doc.rect(x + pad, y + size - pad - cell, cell, cell);

  doc.setFillColor(255, 255, 255);
  doc.rect(x + size - pad - cell, y + size - pad - cell, cell * 0.55, cell * 0.55, 'F');
  doc.rect(x + size - pad - cell * 0.35, y + size - pad - cell * 0.35, cell * 0.35, cell * 0.35, 'F');
};

const getStatusColors = (status = 'paid') => {
  switch (String(status).toLowerCase()) {
    case 'paid':
      return { bg: [236, 253, 245], border: [167, 243, 208], text: [5, 122, 85], label: 'PAID' };
    case 'pending':
      return { bg: [255, 251, 235], border: [253, 230, 138], text: [180, 83, 9], label: 'PENDING' };
    case 'refunded':
      return { bg: [245, 243, 255], border: [221, 214, 254], text: [109, 40, 217], label: 'REFUNDED' };
    case 'failed':
      return { bg: [254, 242, 242], border: [254, 202, 202], text: [185, 28, 28], label: 'FAILED' };
    default:
      return { bg: [241, 245, 249], border: [203, 213, 225], text: [51, 65, 85], label: String(status).toUpperCase() };
  }
};

export const buildSubscriptionInvoicePdf = (invoice) => {
  if (!invoice) {
    throw new Error('Invoice data is required to generate PDF.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 182
  const rightEdge = pageWidth - marginX;

  const seller = invoice.seller || {};
  const billedTo = invoice.billedTo || {};
  const pricing = invoice.pricing || {};
  const currency = invoice.currency || pricing.currency || 'INR';
  const statusStyle = getStatusColors(invoice.status);

  // Subtle top brand accent bar
  doc.setFillColor(22, 163, 74);
  doc.rect(0, 0, pageWidth, 3.2, 'F');

  let y = 16;

  // =============================
  // HEADER: Logo & Seller Info (Left) + Invoice Title & Status (Right)
  // =============================
  drawCravitiLogoMark(doc, marginX, y, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(seller.legalName || 'Craviti Technologies Private Limited', marginX + 17, y + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  let sellerY = y + 9.5;
  if (seller.address) {
    const addrLines = doc.splitTextToSize(seller.address, 95);
    doc.text(addrLines, marginX + 17, sellerY);
    sellerY += addrLines.length * 3.7;
  }
  const contactLine = [
    seller.supportEmail ? `Email: ${seller.supportEmail}` : '',
    seller.supportPhone ? `Ph: ${seller.supportPhone}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (contactLine) {
    doc.text(contactLine, marginX + 17, sellerY);
    sellerY += 3.7;
  }
  if (seller.gstin) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`GSTIN: ${seller.gstin}`, marginX + 17, sellerY);
    sellerY += 3.7;
  }

  // Right side: Invoice Title + Number + Status pill
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('SUBSCRIPTION', rightEdge, y + 4.5, { align: 'right' });
  doc.text('TAX INVOICE', rightEdge, y + 10.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(22, 163, 74);
  doc.text(invoice.invoiceNumber || 'CRV-DRAFT', rightEdge, y + 16.5, { align: 'right' });

  // Status badge
  const badgeW = 24;
  const badgeH = 6;
  const badgeX = rightEdge - badgeW;
  const badgeY = y + 19.5;
  doc.setFillColor(...statusStyle.bg);
  doc.setDrawColor(...statusStyle.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(...statusStyle.text);
  doc.text(statusStyle.label, badgeX + badgeW / 2, badgeY + 4.1, { align: 'center' });

  y = Math.max(sellerY, badgeY + badgeH) + 8;

  // Header divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(marginX, y, rightEdge, y);
  y += 7;

  // =============================
  // INVOICE METADATA STRIP
  // =============================
  const metaBoxH = 22;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentWidth, metaBoxH, 2.5, 2.5, 'FD');

  const metaCols = [
    { label: 'INVOICE DATE', value: formatDateDisplay(invoice.invoiceDate || invoice.createdAt) },
    { label: 'PAYMENT DATE', value: formatDateDisplay(invoice.paidAt) },
    { label: 'DUE DATE', value: formatDateDisplay(invoice.dueDate) },
    { label: 'SUBSCRIPTION ID', value: String(invoice.subscriptionId || 'CRAVITI-PRO-DIRECT').slice(0, 22) },
    { label: 'TXN REFERENCE', value: String(invoice.referenceNumber || invoice.transactionId || '—').slice(0, 22) },
  ];

  const colW = contentWidth / metaCols.length;
  metaCols.forEach((col, i) => {
    const cx = marginX + i * colW + 4;
    if (i > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX + i * colW, y + 4, marginX + i * colW, y + metaBoxH - 4);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(col.label, cx, y + 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    const wrappedVal = doc.splitTextToSize(col.value, colW - 6);
    doc.text(wrappedVal[0] || '—', cx, y + 14.5);
  });

  y += metaBoxH + 8;

  // =============================
  // TWO-COLUMN: BILLED TO (Left) & PLAN DETAILS (Right)
  // =============================
  const halfW = (contentWidth - 8) / 2;
  const leftX = marginX;
  const rightX = marginX + halfW + 8;
  const sectionTopY = y;

  // Billed To
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('BILLED TO', leftX, y);
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(billedTo.restaurantName || 'Restaurant', leftX, y);
  y += 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(51, 65, 85);
  if (billedTo.ownerName) {
    doc.text(`Owner: ${billedTo.ownerName}`, leftX, y);
    y += 4.1;
  }
  if (billedTo.address) {
    const bAddrLines = doc.splitTextToSize(billedTo.address, halfW);
    doc.text(bAddrLines, leftX, y);
    y += bAddrLines.length * 3.9;
  }
  if (billedTo.phone) {
    doc.text(`Phone: ${billedTo.phone}`, leftX, y);
    y += 4.1;
  }
  if (billedTo.email) {
    doc.text(`Email: ${billedTo.email}`, leftX, y);
    y += 4.1;
  }
  if (billedTo.gstin) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`GSTIN: ${billedTo.gstin}`, leftX, y);
    y += 4.1;
  }
  const leftBottomY = y;

  // Plan Details
  let ry = sectionTopY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('PLAN DETAILS', rightX, ry);
  ry += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.planName || 'Craviti Pro', rightX, ry);
  ry += 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(51, 65, 85);
  doc.text(`Billing Cycle: ${humanizeCycle(invoice.billingCycle)}  •  ${humanizeEventType(invoice.eventType)}`, rightX, ry);
  ry += 4.1;
  doc.text(
    `Period: ${formatDateDisplay(invoice.billingPeriod?.start)} to ${formatDateDisplay(invoice.billingPeriod?.end)}`,
    rightX,
    ry
  );
  ry += 4.1;
  if (invoice.hsnSac) {
    doc.text(`HSN / SAC: ${invoice.hsnSac}`, rightX, ry);
    ry += 4.1;
  }
  if (invoice.description) {
    const descLines = doc.splitTextToSize(invoice.description, halfW);
    doc.text(descLines, rightX, ry);
    ry += descLines.length * 3.9;
  }

  y = Math.max(leftBottomY, ry) + 9;

  // =============================
  // LINE ITEM & AMOUNT BREAKDOWN TABLE
  // =============================
  const tableHeaderH = 9;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, y, contentWidth, tableHeaderH, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(255, 255, 255);
  doc.text('DESCRIPTION', marginX + 4, y + 6);
  doc.text('SAC', marginX + 104, y + 6);
  doc.text('CYCLE', marginX + 124, y + 6);
  doc.text('AMOUNT', rightEdge - 4, y + 6, { align: 'right' });

  y += tableHeaderH;

  const basePrice = pricing.basePrice ?? invoice.amount ?? 0;
  const discount = pricing.discount ?? invoice.discountAmount ?? 0;
  const taxableAmount = pricing.taxableAmount ?? invoice.taxableAmount ?? Math.max(0, basePrice - discount);
  const gstApplicable = Boolean(pricing.gstApplicable && pricing.gstRate > 0);
  const gstType = pricing.gstType || 'none';
  const grandTotal = pricing.grandTotal ?? invoice.totalAmount ?? taxableAmount;

  // Row: Subscription Plan
  const rowText = invoice.description || `${invoice.planName || 'Craviti Pro'} Subscription`;
  const rowSubText = `${formatDateDisplay(invoice.billingPeriod?.start)} – ${formatDateDisplay(invoice.billingPeriod?.end)}`;
  const rowLines = doc.splitTextToSize(rowText, 92);
  const rowH = Math.max(15, rowLines.length * 4.2 + 9);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.rect(marginX, y, contentWidth, rowH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(rowLines, marginX + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(rowSubText, marginX + 4, y + 6 + rowLines.length * 4.2);

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(String(invoice.hsnSac || '998314'), marginX + 104, y + 6);
  doc.text(humanizeCycle(invoice.billingCycle), marginX + 124, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(formatMoneyPdf(basePrice, currency), rightEdge - 4, y + 6, { align: 'right' });

  y += rowH + 6;

  // Totals Box (right aligned)
  const totalsW = 86;
  const totalsX = rightEdge - totalsW;

  const drawTotalRow = (label, value, { bold = false, color = [51, 65, 85], valueColor = [15, 23, 42], bg = null } = {}) => {
    if (bg) {
      doc.setFillColor(...bg);
      doc.roundedRect(totalsX, y - 4, totalsW, 8.8, 1.5, 1.5, 'F');
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.3);
    doc.setTextColor(...color);
    doc.text(label, totalsX + 3, y + 1.5);
    doc.setTextColor(...valueColor);
    doc.text(value, rightEdge - 3, y + 1.5, { align: 'right' });
    y += bg ? 10 : 6.2;
  };

  drawTotalRow('Subscription Price', formatMoneyPdf(basePrice, currency));
  if (discount > 0) {
    drawTotalRow('Discount', `- ${formatMoneyPdf(discount, currency)}`, {
      valueColor: [5, 122, 85],
    });
  }
  drawTotalRow('Taxable Amount', formatMoneyPdf(taxableAmount, currency), {
    bold: false,
    color: [15, 23, 42],
  });

  if (gstApplicable && gstType === 'inter_state') {
    drawTotalRow(
      `IGST (${pricing.igstRate || pricing.gstRate}%)`,
      formatMoneyPdf(pricing.igstAmount || pricing.taxAmount || 0, currency)
    );
  } else if (gstApplicable) {
    drawTotalRow(
      `CGST (${pricing.cgstRate}%)`,
      formatMoneyPdf(pricing.cgstAmount || 0, currency)
    );
    drawTotalRow(
      `SGST (${pricing.sgstRate}%)`,
      formatMoneyPdf(pricing.sgstAmount || 0, currency)
    );
  } else {
    drawTotalRow('GST (Not Applicable)', formatMoneyPdf(0, currency), {
      color: [100, 116, 139],
      valueColor: [100, 116, 139],
    });
  }

  y += 1.5;
  doc.setDrawColor(203, 213, 225);
  doc.line(totalsX, y - 3.5, rightEdge, y - 3.5);
  y += 2;

  drawTotalRow(`Grand Total (${currency})`, formatMoneyPdf(grandTotal, currency), {
    bold: true,
    color: [255, 255, 255],
    valueColor: [255, 255, 255],
    bg: [15, 23, 42],
  });

  // =============================
  // PAYMENT DETAILS BOX
  // =============================
  const payBoxY = Math.max(y + 8, 178);
  const payBoxH = 34;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, payBoxY, contentWidth, payBoxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('PAYMENT DETAILS', marginX + 5, payBoxY + 7);

  const payDetails = [
    { label: 'Payment Method', value: invoice.paymentMethod || 'Online / UPI' },
    { label: 'Transaction ID', value: invoice.transactionId || '—' },
    { label: 'Reference Number', value: invoice.referenceNumber || invoice.transactionId || '—' },
    { label: 'Payment Status', value: statusStyle.label },
    { label: 'Paid On', value: formatDateDisplay(invoice.paidAt) },
  ];

  let px = marginX + 5;
  const pColW = (contentWidth - 10) / 3;
  payDetails.forEach((item, idx) => {
    const row = Math.floor(idx / 3);
    const col = idx % 3;
    const x = px + col * pColW;
    const py = payBoxY + 14 + row * 11;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(item.label.toUpperCase(), x, py);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    const valText = doc.splitTextToSize(String(item.value || '—'), pColW - 4);
    doc.text(valText[0] || '—', x, py + 4.3);
  });

  if (invoice.notes) {
    const notesY = payBoxY + payBoxH + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('NOTES', marginX, notesY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(String(invoice.notes), contentWidth);
    doc.text(noteLines, marginX, notesY + 4.5);
  }

  // =============================
  // FOOTER (with Page Numbers)
  // =============================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    const footerY = pageHeight - 22;

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, footerY, rightEdge, footerY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Thank you for choosing Craviti.', marginX, footerY + 5.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text('This is a computer-generated invoice and does not require a physical signature.', marginX, footerY + 10.2);

    const footerContact = [seller.supportEmail, seller.supportPhone, seller.website]
      .filter(Boolean)
      .join('  •  ');
    if (footerContact) {
      doc.text(footerContact, marginX, footerY + 14.5);
    }

    doc.text(`Page ${p} of ${totalPages}`, rightEdge, footerY + 14.5, { align: 'right' });
  }

  return doc;
};

export const downloadSubscriptionInvoicePdf = (invoice) => {
  const doc = buildSubscriptionInvoicePdf(invoice);
  const safeNum = String(invoice.invoiceNumber || 'subscription-invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeNum}.pdf`);
};

export const printSubscriptionInvoicePdf = (invoice) => {
  const doc = buildSubscriptionInvoicePdf(invoice);
  doc.autoPrint();
  const blobUrl = doc.output('bloburl');
  const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
  if (!win) {
    // Fallback if popup blocked: trigger download
    downloadSubscriptionInvoicePdf(invoice);
  }
};
