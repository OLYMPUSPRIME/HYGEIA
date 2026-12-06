"use client";
/**
 * Text extraction for uploaded prescriptions (client-side; nothing leaves the browser).
 *  - PDF with a text layer → pdf.js text content
 *  - Scanned PDF / PNG / JPG → Tesseract OCR (English)
 * Both libraries are loaded lazily only when a file is processed.
 */

export interface ExtractProgress {
  stage: string;
  pct: number | null;
}

type OnProgress = (p: ExtractProgress) => void;

async function ocrImages(images: (Blob | HTMLCanvasElement)[], onProgress: OnProgress): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  onProgress({ stage: "Loading OCR engine…", pct: null });
  let page = 0;
  const worker = await createWorker("eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") {
        onProgress({ stage: `Reading text${images.length > 1 ? ` (page ${page + 1}/${images.length})` : ""}…`, pct: Math.round(m.progress * 100) });
      }
    },
  });
  const out: string[] = [];
  try {
    for (page = 0; page < images.length; page++) {
      const { data } = await worker.recognize(images[page]);
      out.push(data.text);
    }
  } finally {
    await worker.terminate();
  }
  return out.join("\n\n");
}

async function pdfText(file: File, onProgress: OnProgress): Promise<{ text: string; canvases: () => Promise<HTMLCanvasElement[]> }> {
  onProgress({ stage: "Opening PDF…", pct: null });
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let line = "";
    const lines: string[] = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line);
        line = "";
      } else line += " ";
    }
    if (line.trim()) lines.push(line);
    pages.push(lines.join("\n"));
    onProgress({ stage: `Reading page ${i}/${doc.numPages}…`, pct: Math.round((i / doc.numPages) * 100) });
  }
  const canvases = async () => {
    const out: HTMLCanvasElement[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 5); i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      out.push(canvas);
    }
    return out;
  };
  return { text: pages.join("\n\n"), canvases };
}

export async function extractText(file: File, onProgress: OnProgress = () => {}): Promise<{ text: string; method: "pdf-text" | "ocr" }> {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (isPdf) {
    const { text, canvases } = await pdfText(file, onProgress);
    if (text.replace(/\s/g, "").length >= 40) return { text, method: "pdf-text" };
    onProgress({ stage: "No text layer — rendering pages for OCR…", pct: null });
    return { text: await ocrImages(await canvases(), onProgress), method: "ocr" };
  }
  return { text: await ocrImages([file], onProgress), method: "ocr" };
}
