const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { UPLOAD_DIR } = require('../config/uploads');
const {
  getGymSettings,
  getActiveTemplate,
  renderTemplateToPDF,
} = require('./templateRenderer');
const { DEFAULT_REGISTRATION_LAYOUT, DEFAULT_INVOICE_LAYOUT } = require('./templateFields');
const { buildPrefixedFilename } = require('./fileHelper');

function generateRegistrationPDF(customer, customFieldsMeta = []) {
  return new Promise(async (resolve, reject) => {
    try {
      const gymSettings = await getGymSettings();
      const template = await getActiveTemplate('registration');

      const filename = buildPrefixedFilename(customer.name, customer.customer_code, 'registration', 'pdf');
      const filepath = path.join(UPLOAD_DIR, 'pdfs', filename);

      if (template) {
        await renderTemplateToPDF(template, customer, filepath, gymSettings);
        return resolve({ filename, filepath: `pdfs/${filename}` });
      }

      // Fallback: default hardcoded layout
      const fallbackTemplate = {
        page_size: 'A4',
        layout: DEFAULT_REGISTRATION_LAYOUT,
        logo_path: null,
      };
      await renderTemplateToPDF(fallbackTemplate, customer, filepath, gymSettings);

      // Append custom fields below template if any
      if (customer.custom_fields) {
        const customData = typeof customer.custom_fields === 'string'
          ? JSON.parse(customer.custom_fields)
          : customer.custom_fields;
        if (Object.keys(customData).length) {
          // Regenerate with extra elements appended to layout copy
          const layoutCopy = JSON.parse(JSON.stringify(DEFAULT_REGISTRATION_LAYOUT));
          let y = 280;
          Object.entries(customData).forEach(([key, value]) => {
            const meta = customFieldsMeta.find((f) => f.field_name === key);
            layoutCopy.elements.push({
              id: `custom_${key}`,
              type: 'field',
              x: 50,
              y,
              width: 495,
              fontSize: 10,
              fieldKey: `custom_${key}`,
              label: meta?.field_label || key,
              showLabel: true,
            });
            customer[`custom_${key}`] = value;
            y += 20;
          });
          await renderTemplateToPDF({ ...fallbackTemplate, layout: layoutCopy }, customer, filepath, gymSettings);
        }
      }

      resolve({ filename, filepath: `pdfs/${filename}` });
    } catch (error) {
      reject(error);
    }
  });
}

function generateInvoicePDF(feeRecord, customer, size = '4inch') {
  return new Promise(async (resolve, reject) => {
    try {
      const gymSettings = await getGymSettings();
      const template = await getActiveTemplate('invoice');

      const filename = buildPrefixedFilename(
        customer.name,
        customer.customer_code,
        `receipt_${feeRecord.id}`,
        'pdf'
      );
      const filepath = path.join(UPLOAD_DIR, 'invoices', filename);

      const data = {
        ...customer,
        ...feeRecord,
        receipt_number: `INV-${String(feeRecord.id).padStart(6, '0')}`,
        status: 'PAID',
      };

      const pageSize = size === '2inch' ? '2inch' : '4inch';

      if (template) {
        const scaledTemplate = {
          ...template,
          page_size: pageSize,
          layout: typeof template.layout === 'string' ? JSON.parse(template.layout) : template.layout,
        };
        if (pageSize === '2inch') {
          scaledTemplate.layout = scaleLayout(scaledTemplate.layout, 0.5);
        }
        await renderTemplateToPDF(scaledTemplate, data, filepath, gymSettings);
        return resolve({ filename, filepath: `invoices/${filename}` });
      }

      const fallbackLayout = pageSize === '2inch'
        ? scaleLayout(DEFAULT_INVOICE_LAYOUT, 0.5)
        : DEFAULT_INVOICE_LAYOUT;

      await renderTemplateToPDF(
        { page_size: pageSize, layout: fallbackLayout, logo_path: null },
        data,
        filepath,
        gymSettings
      );

      resolve({ filename, filepath: `invoices/${filename}` });
    } catch (error) {
      reject(error);
    }
  });
}

function scaleLayout(layout, factor) {
  const scaled = JSON.parse(JSON.stringify(layout));
  scaled.pageWidth = Math.round((layout.pageWidth || 288) * factor);
  scaled.pageHeight = Math.round((layout.pageHeight || 400) * factor);
  scaled.elements = (layout.elements || []).map((el) => ({
    ...el,
    x: Math.round(el.x * factor),
    y: Math.round(el.y * factor),
    width: el.width ? Math.round(el.width * factor) : undefined,
    height: el.height ? Math.round(el.height * factor) : undefined,
    fontSize: el.fontSize ? Math.max(6, Math.round(el.fontSize * factor)) : el.fontSize,
  }));
  return scaled;
}

module.exports = { generateRegistrationPDF, generateInvoicePDF };
