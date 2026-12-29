/**
 * Generates a multi-page PDF document combining all rendered notebook pages
 * using modern-screenshot (native browser SVG/KaTeX/Tailwind rendering) and jsPDF.
 */

export async function exportNotebookPagesToPdf({
  pageElements,
  filename = 'edunotes-notes.pdf',
  onProgress,
}) {
  if (!pageElements || pageElements.length === 0) {
    throw new Error('No notebook pages available to export.');
  }

  const [{ jsPDF }, { domToPng }] = await Promise.all([
    import('jspdf'),
    import('modern-screenshot'),
  ]);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if external font loading reports warnings
    }
  }

  // Standard A4 Landscape in points (841.89 x 595.28 pt)
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const maxW = pdfWidth - margin * 2;
  const maxH = pdfHeight - margin * 2;

  for (let i = 0; i < pageElements.length; i += 1) {
    const el = pageElements[i];
    onProgress?.({ current: i + 1, total: pageElements.length });

    const captureOpts = {
      scale: 2,
      backgroundColor: '#FAF6EE',
      quality: 0.95,
      timeout: 15000,
    };

    let dataUrl;
    try {
      dataUrl = await domToPng(el, captureOpts);
    } catch {
      // Fallback without font embedding if a remote font stylesheet blocks CORS
      dataUrl = await domToPng(el, {
        ...captureOpts,
        font: false,
      });
    }

    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      throw new Error(`Failed to capture notebook page ${i + 1} for PDF export.`);
    }

    const rect = el.getBoundingClientRect();
    const imgW = Math.max(1, rect.width || el.offsetWidth || 1060);
    const imgH = Math.max(1, rect.height || el.offsetHeight || 660);
    const scale = Math.min(maxW / imgW, maxH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const x = (pdfWidth - drawW) / 2;
    const y = (pdfHeight - drawH) / 2;

    if (i > 0) {
      pdf.addPage('a4', 'landscape');
    }

    // Warm desk tint behind the notebook page
    pdf.setFillColor(237, 230, 214);
    pdf.rect(0, 0, pdfWidth, pdfHeight, 'F');
    pdf.addImage(dataUrl, 'PNG', x, y, drawW, drawH, undefined, 'FAST');
  }

  pdf.save(filename);
}
