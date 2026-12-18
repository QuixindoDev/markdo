import { htmlToOptimizedMarkdown } from '../markdownOptimizer';
import { computeTokenMetrics } from '../tokens';
import { toOutputFileName } from '../format';
import {
  IMAGE_TOKEN_ESTIMATE,
  throwIfCancelled,
  yieldToUi,
  type ConversionResult,
  type ConvertContext,
} from '../types';

export async function parseDocx(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  { onProgress, signal }: ConvertContext
): Promise<ConversionResult> {
  onProgress(0.3, 'Reading document structure');
  await yieldToUi();
  const mod = await import('mammoth');
  const mammoth = (mod as unknown as { default?: typeof mod }).default ?? mod;
  throwIfCancelled(signal);

  let imageCount = 0;
  const [{ value: html }, { value: rawText }] = await Promise.all([
    mammoth.convertToHtml(
      { arrayBuffer: buffer },
      {
        // Images are replaced with placeholders (see htmlToOptimizedMarkdown),
        // so their bytes are never copied into the Markdown.
        convertImage: mammoth.images.imgElement(async () => {
          imageCount += 1;
          return { src: 'data:image/omitted' };
        }),
      }
    ),
    mammoth.extractRawText({ arrayBuffer: buffer }),
  ]);
  throwIfCancelled(signal);

  onProgress(0.85, 'Cleaning up Markdown');
  await yieldToUi();
  const markdown = htmlToOptimizedMarkdown(html);
  const baselineText = html.length > rawText.length ? html : rawText;

  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'docx',
    pageOrSectionLabel: 'DOCX document',
    markdown,
    metrics: computeTokenMetrics(baselineText, markdown, {
      imageCount,
      imageTokensSaved: imageCount * IMAGE_TOKEN_ESTIMATE,
    }),
  };
}
