import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exportNotebookPagesToPdf } from '../PdfExporter.js';

const mockSave = vi.fn();
const mockAddPage = vi.fn();
const mockAddImage = vi.fn();
const mockRect = vi.fn();
const mockSetFillColor = vi.fn();
const mockDomToPng = vi.fn();

vi.mock('jspdf', () => ({
  jsPDF: vi.fn().mockImplementation(() => ({
    internal: { pageSize: { getWidth: () => 841.89, getHeight: () => 595.28 } },
    addPage: mockAddPage,
    addImage: mockAddImage,
    rect: mockRect,
    setFillColor: mockSetFillColor,
    save: mockSave,
  })),
}));

vi.mock('modern-screenshot', () => ({
  domToPng: (...args) => mockDomToPng(...args),
}));

describe('PdfExporter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDomToPng.mockResolvedValue('data:image/png;base64,AAAA');
  });

  it('combines all notebook pages into one multi-page PDF and triggers download', async () => {
    const fakePages = [1, 2, 3].map(() => ({
      offsetWidth: 1060,
      offsetHeight: 660,
      getBoundingClientRect: () => ({ width: 1060, height: 660 }),
    }));

    const progressUpdates = [];
    await exportNotebookPagesToPdf({
      pageElements: fakePages,
      filename: 'test-notes.pdf',
      onProgress: (p) => progressUpdates.push(p),
    });

    expect(progressUpdates).toEqual([
      { current: 1, total: 3 },
      { current: 2, total: 3 },
      { current: 3, total: 3 },
    ]);
    expect(mockAddPage).toHaveBeenCalledTimes(2);
    expect(mockAddImage).toHaveBeenCalledTimes(3);
    expect(mockSave).toHaveBeenCalledWith('test-notes.pdf');
  });

  it('falls back to font:false if font embedding fails during page capture', async () => {
    mockDomToPng
      .mockRejectedValueOnce(new Error('CORS font error'))
      .mockResolvedValueOnce('data:image/png;base64,BBBB');

    await exportNotebookPagesToPdf({
      pageElements: [
        { offsetWidth: 1060, offsetHeight: 660, getBoundingClientRect: () => ({ width: 1060, height: 660 }) },
      ],
      filename: 'fallback-notes.pdf',
    });

    expect(mockDomToPng).toHaveBeenCalledTimes(2);
    expect(mockDomToPng.mock.calls[1][1]).toMatchObject({ font: false });
    expect(mockSave).toHaveBeenCalledWith('fallback-notes.pdf');
  });
});
