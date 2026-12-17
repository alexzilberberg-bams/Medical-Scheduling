import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/**
 * Turns an HTML document into a PDF.
 * Phone: renders a real PDF file and opens the share sheet (save to Files,
 * email, upload to an expenses app). Web: opens the browser print dialog for
 * that document, where "Save as PDF" is the destination.
 */
export async function exportPdf(html: string, fileName: string): Promise<void> {
  if (Platform.OS === 'web') {
    printHtmlOnWeb(html, fileName);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  const target = new File(Paths.cache, fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
  try {
    if (target.exists) target.delete();
    new File(uri).move(target);
  } catch {
    // Fall back to the printed file's own name.
  }
  const shareUri = target.exists ? target.uri : uri;
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', dialogTitle: fileName, UTI: 'com.adobe.pdf' });
  }
}

function printHtmlOnWeb(html: string, title: string) {
  const doc = html.replace('<title></title>', `<title>${title}</title>`);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const w = iframe.contentWindow;
  if (!w) {
    downloadText(`${title}.html`, 'text/html', doc);
    return;
  }
  w.document.open();
  w.document.write(doc);
  w.document.close();
  const cleanup = () => setTimeout(() => iframe.remove(), 1000);
  setTimeout(() => {
    try {
      w.focus();
      w.print();
    } catch {
      downloadText(`${title}.html`, 'text/html', doc);
    }
    cleanup();
  }, 250);
}

/** Saves a text file: download on web, share sheet on phones. */
export async function saveTextFile(fileName: string, mimeType: string, content: string): Promise<void> {
  if (Platform.OS === 'web') {
    downloadText(fileName, mimeType, content);
    return;
  }
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
  }
}

function downloadText(fileName: string, mimeType: string, content: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
