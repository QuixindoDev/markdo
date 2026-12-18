import { parsePdf } from './parsePdf';

export interface PdfWorkerRequest {
  buffer: ArrayBuffer;
  fileName: string;
  fileSizeBytes: number;
}

self.onmessage = async (event: MessageEvent<PdfWorkerRequest>) => {
  const { buffer, fileName, fileSizeBytes } = event.data;
  try {
    const result = await parsePdf(buffer, fileName, fileSizeBytes, (fraction, label) =>
      self.postMessage({ type: 'progress', fraction, label })
    );
    self.postMessage({ type: 'done', result });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message:
        (error instanceof Error ? `${error.name}: ${error.message}` : String(error)) ||
        'Unable to read this PDF.',
    });
  }
};
