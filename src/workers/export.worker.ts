import { jsPDF } from 'jspdf';
import type { JSONContent } from '@tiptap/core';

interface ExportRequest {
  type: 'EXPORT_PDF' | 'EXPORT_TXT';
  requestId: string;
  title: string;
  doc: JSONContent;
}

function extractNodeText(node: JSONContent): string {
  if (node.type === 'text') {
    return node.text ?? '';
  }
  if (node.type === 'hardBreak') {
    return '\n';
  }
  if (!node.content || node.content.length === 0) {
    return '';
  }
  return node.content.map(extractNodeText).join('');
}

function serializeToPlainText(title: string, doc: JSONContent): string {
  const lines: string[] = [];
  if (title.trim()) {
    lines.push(title.trim());
    lines.push('='.repeat(Math.min(60, title.trim().length)));
    lines.push('');
  }

  const walk = (node: JSONContent, listIndex?: number) => {
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level ?? 1);
        const prefix = '#'.repeat(level) + ' ';
        lines.push(prefix + extractNodeText(node));
        lines.push('');
        break;
      }
      case 'paragraph': {
        const text = extractNodeText(node);
        if (listIndex !== undefined) {
          lines.push(`  ${listIndex}. ${text}`);
        } else {
          lines.push(text);
          lines.push('');
        }
        break;
      }
      case 'bulletList': {
        for (const item of node.content ?? []) {
          const itemText = (item.content ?? []).map(extractNodeText).join(' ');
          lines.push(`  • ${itemText}`);
        }
        lines.push('');
        break;
      }
      case 'orderedList': {
        let idx = 1;
        for (const item of node.content ?? []) {
          const itemText = (item.content ?? []).map(extractNodeText).join(' ');
          lines.push(`  ${idx}. ${itemText}`);
          idx++;
        }
        lines.push('');
        break;
      }
      case 'blockquote': {
        const quote = (node.content ?? []).map(extractNodeText).join('\n');
        for (const qLine of quote.split('\n')) {
          lines.push(`> ${qLine}`);
        }
        lines.push('');
        break;
      }
      default: {
        for (const child of node.content ?? []) {
          walk(child);
        }
      }
    }
  };

  walk(doc);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

function generatePdfBuffer(title: string, doc: JSONContent): ArrayBuffer {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 64;
  const maxWidth = pageWidth - margin * 2;
  let cursorY = margin;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > pageHeight - margin) {
      pdf.addPage();
      cursorY = margin;
    }
  };

  if (title.trim()) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(20);
    pdf.setTextColor(15, 23, 42);
    const titleLines = pdf.splitTextToSize(title.trim(), maxWidth) as string[];
    for (const line of titleLines) {
      ensureSpace(26);
      pdf.text(line, margin, cursorY);
      cursorY += 26;
    }
    cursorY += 10;
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, cursorY, pageWidth - margin, cursorY);
    cursorY += 20;
  }

  const renderBlock = (text: string, fontSize: number, bold: boolean, align: string, indent = 0, extraGap = 10) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(fontSize);
    pdf.setTextColor(30, 41, 59);
    const lineHeight = fontSize * 1.48;
    const available = maxWidth - indent;
    const wrapped = text.length > 0 ? (pdf.splitTextToSize(text, available) as string[]) : [''];
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      let x = margin + indent;
      if (align === 'center') {
        x = pageWidth / 2;
        pdf.text(line, x, cursorY, { align: 'center' });
      } else if (align === 'right') {
        x = pageWidth - margin;
        pdf.text(line, x, cursorY, { align: 'right' });
      } else {
        pdf.text(line, x, cursorY);
      }
      cursorY += lineHeight;
    }
    cursorY += extraGap;
  };

  for (const node of doc.content ?? []) {
    const align = String(node.attrs?.textAlign ?? 'left');
    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 1);
      const size = level === 1 ? 17 : level === 2 ? 14 : 12;
      cursorY += 6;
      renderBlock(extractNodeText(node), size, true, align, 0, 8);
    } else if (node.type === 'paragraph') {
      renderBlock(extractNodeText(node), 11, false, align, 0, 9);
    } else if (node.type === 'bulletList') {
      for (const item of node.content ?? []) {
        const text = (item.content ?? []).map(extractNodeText).join(' ');
        renderBlock(`•  ${text}`, 11, false, 'left', 14, 5);
      }
      cursorY += 6;
    } else if (node.type === 'orderedList') {
      let idx = 1;
      for (const item of node.content ?? []) {
        const text = (item.content ?? []).map(extractNodeText).join(' ');
        renderBlock(`${idx}.  ${text}`, 11, false, 'left', 14, 5);
        idx++;
      }
      cursorY += 6;
    } else if (node.type === 'blockquote') {
      const text = (node.content ?? []).map(extractNodeText).join(' ');
      renderBlock(`"${text}"`, 11, false, 'left', 18, 10);
    }
  }

  return pdf.output('arraybuffer');
}

self.onmessage = (event: MessageEvent<ExportRequest>) => {
  const msg = event.data;
  if (!msg) return;

  try {
    if (msg.type === 'EXPORT_TXT') {
      const text = serializeToPlainText(msg.title, msg.doc);
      const encoded = new TextEncoder().encode(text);
      const buffer = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
      self.postMessage(
        { type: 'EXPORT_READY', requestId: msg.requestId, mime: 'text/plain;charset=utf-8', buffer },
        { transfer: [buffer] },
      );
    } else if (msg.type === 'EXPORT_PDF') {
      const buffer = generatePdfBuffer(msg.title, msg.doc);
      self.postMessage(
        { type: 'EXPORT_READY', requestId: msg.requestId, mime: 'application/pdf', buffer },
        { transfer: [buffer] },
      );
    }
  } catch (err) {
    self.postMessage({
      type: 'EXPORT_ERROR',
      requestId: msg.requestId,
      error: err instanceof Error ? err.message : 'Export failed',
    });
  }
};
