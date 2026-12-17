import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

// File output that works on phones, in a normal browser, and inside a
// Claude artifact (where the page must ask the host to save files).

type DownloadsApi = { save: (req: { filename: string; data: string | Blob }) => Promise<unknown> };
let downloadsPromise: Promise<DownloadsApi | null> | null = null;

/** The Claude artifact host's downloads API, or null in a normal browser. */
function hostDownloads(): Promise<DownloadsApi | null> {
  if (Platform.OS !== 'web') return Promise.resolve(null);
  if (!downloadsPromise) {
    const use = (globalThis as any).claude?.use as ((n: string) => Promise<DownloadsApi | null>) | undefined;
    downloadsPromise = use
      ? Promise.race([use('downloads').catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))])
      : Promise.resolve(null);
  }
  return downloadsPromise;
}

// Ask early so the first click does not wait.
if (Platform.OS === 'web') setTimeout(() => hostDownloads(), 0);

export type SaveOutcome = 'saved' | 'declined' | 'failed';

async function saveOnWeb(fileName: string, data: string | Blob, mimeType: string): Promise<SaveOutcome> {
  const host = await hostDownloads();
  if (host) {
    try {
      await host.save({ filename: fileName, data });
      return 'saved';
    } catch (e: any) {
      if (e?.code === 'declined' || e?.code === 'rate_limited') return 'declined';
      // Any other refusal: fall through to a plain browser download.
    }
  }
  try {
    const blob = typeof data === 'string' ? new Blob([data], { type: mimeType }) : data;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** Renders an HTML document to a letter-size PDF in the browser. */
async function htmlToPdfBlob(html: string): Promise<Blob> {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([import('jspdf'), import('html2canvas')]);
  const html2canvas = (html2canvasMod as any).default ?? html2canvasMod;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:816px;background:#fff;';
  parsed.head.querySelectorAll('style').forEach((s) => host.appendChild(s.cloneNode(true)));
  Array.from(parsed.body.childNodes).forEach((n) => host.appendChild(document.importNode(n, true)));
  document.body.appendChild(host);
  try {
    const canvas: HTMLCanvasElement = await html2canvas(host, { scale: 2, backgroundColor: '#ffffff', logging: false });
    const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const sliceH = Math.floor((canvas.width * pageH) / pageW);
    for (let y = 0, page = 0; y < canvas.height; y += sliceH, page++) {
      const h = Math.min(sliceH, canvas.height - y);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = h;
      slice.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      if (page > 0) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, (h * pageW) / canvas.width);
    }
    return pdf.output('blob');
  } finally {
    host.remove();
  }
}

/**
 * Turns an HTML document into a PDF and hands it to the viewer.
 * Phone: real PDF via the system print engine, then the share sheet (save to
 * Files, email, upload to an expenses app). Web: PDF rendered in the browser,
 * then downloaded.
 */
export async function exportPdf(html: string, fileName: string): Promise<SaveOutcome> {
  const name = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  if (Platform.OS === 'web') {
    try {
      const blob = await htmlToPdfBlob(html);
      return await saveOnWeb(name, blob, 'application/pdf');
    } catch {
      return saveOnWeb(name.replace(/\.pdf$/, '.html'), html, 'text/html');
    }
  }
  try {
    const { uri } = await Print.printToFileAsync({ html });
    const target = new File(Paths.cache, name);
    try {
      if (target.exists) target.delete();
      new File(uri).move(target);
    } catch {
      // Keep the printed file's own name.
    }
    const shareUri = target.exists ? target.uri : uri;
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', dialogTitle: name, UTI: 'com.adobe.pdf' });
    }
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** Saves a text file: download on web, share sheet on phones. */
export async function saveTextFile(fileName: string, mimeType: string, content: string): Promise<SaveOutcome> {
  if (Platform.OS === 'web') return saveOnWeb(fileName, content, mimeType);
  try {
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create();
    file.write(content);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
    }
    return 'saved';
  } catch {
    return 'failed';
  }
}
