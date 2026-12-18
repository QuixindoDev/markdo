// Copies the OCR engine and language data into public/ocr so they are served
// from this site. OCR then works without any request to a third-party host.
import { cp, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const out = 'public/ocr';
const core = 'node_modules/tesseract.js-core';
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`],
  ...['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm'].map(
    (name) => [`${core}/${name}.wasm.js`, `${out}/${name}.wasm.js`]
  ),
  ...['eng', 'por'].map((lang) => [
    `node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,
    `${out}/lang/${lang}.traineddata.gz`,
  ]),
];

await mkdir(`${out}/lang`, { recursive: true });
for (const [from, to] of files) {
  if (!existsSync(from)) throw new Error(`Missing OCR asset: ${from}. Run npm install.`);
  await cp(from, to);
}
console.log(`Copied ${files.length} OCR assets to ${out}`);
