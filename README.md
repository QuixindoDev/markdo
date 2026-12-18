# markdo

Turn documents into clean Markdown you can actually use with an LLM.

Markdo is a local, browser-based document converter for developers, researchers, and anyone who works with information in PDFs and Office files. Drop in a document, get editable Markdown, see an estimate of the tokens saved, then copy or download the result. Your document is processed in your browser rather than uploaded to a conversion service.

## Why use it?

Documents are written for people and page layouts; LLMs work best with focused, text-first context. A PDF can carry repeated page furniture, awkward line wraps, and visual structure that becomes noise when pasted into a prompt.

Markdo helps bridge that gap:

- **Keep useful structure.** Convert headings, lists, tables, and code into familiar Markdown where the source format exposes that information.
- **Spend less context on clutter.** Clean up repeated page elements and spacing, and see an estimated before-and-after token count.
- **Stay in control of your files.** Conversion happens client-side. Review and edit the Markdown before you copy or download it.
- **Move straight into your workflow.** Use the `.md` output in a prompt, repository, issue, notebook, documentation draft, or your preferred AI tool.

Token savings depend on the document and its extracted structure. The displayed counts are estimates, not a guarantee of how a particular model provider will bill an attachment.

## Features

### Convert common documents and text

- **PDF:** Extract selectable text in a background worker, infer headings from relative font sizes, read two-column pages in order, turn aligned rows into Markdown tables, normalize common bullet symbols, rejoin wrapped paragraphs, and format detected monospace runs as fenced code.
- **Scanned PDF:** When a PDF has no selectable text, run optional OCR (English and Portuguese) entirely on your device.
- **Word (`.docx`):** Convert document content and common structures such as headings, lists, and tables to Markdown. Embedded images become short placeholders instead of base64 data.
- **PowerPoint (`.pptx`):** Extract slides in presentation order with titles, bullets, tables, image placeholders and speaker notes.
- **Excel (`.xlsx`):** Extract worksheet cell values into Markdown tables, in workbook order, with dates shown as dates.
- **HTML (`.html`, `.htm`):** Convert supported HTML structures to Markdown.
- **Text (`.md`, `.markdown`, `.txt`, `.json`):** Clean up text while preserving its basic content. **CSV** becomes a Markdown table (a table can use a few more tokens than raw CSV).
- **Clipboard:** Paste rich HTML or plain text directly into the workspace.

Several files can be converted at once (up to 25). Files can be selected with the file picker, dropped onto the page, or pasted with `Ctrl+V` / `Cmd+V`. The app also includes a sample document to try the workflow without choosing a file.

### Make PDF output easier to read

PDF cleanup can:

- Use the document's font-size distribution to suggest `#` and `##` headings.
- Join likely artificial line breaks when a line continues in lowercase, and repair words split by hyphenated line wraps.
- Normalize common PDF bullet marks to Markdown list markers.
- Wrap runs from recognized monospace fonts in fenced code blocks.
- Remove repeated page-boundary text and common standalone page-number patterns.
- Replace detected page images with small dimension-labelled placeholders instead of putting image data in the Markdown.
- Warn when a PDF has no selectable text, which often means it is a scan that needs OCR before its text can be converted.

PDF parsing does not perform OCR and does not embed extracted image pixels in the output. Image token savings are estimates.

### Review, edit, and export

- Edit the generated Markdown in place and see the token count update as you type.
- Switch to a rendered Markdown preview.
- Copy the result or download it as a `.md` file.
- Compare the clean output with an estimated original token count and percentage saved.
- Watch a progress bar while the file converts (and cancel it if needed), then review a summary dialog with tokens saved, the PDF page-overhead and omitted-image estimates, repeated headers/footers removed, and the selected model context preset. Reopen it any time with **View savings**.
- Check the output's estimated share of a 32k, 128k, 200k or 1M context window.
- Download one `.md` file, or all converted files as a `.zip`. Shortcuts: `Ctrl/⌘+Shift+C` copies, `Ctrl/⌘+Shift+D` downloads.

Context presets are sizes, not model names, so they stay valid as models change. Token counts use a GPT-style tokenizer and are estimates; other models count differently. The system theme (light or dark) is followed automatically.

## Privacy and file limits

Markdo reads and converts the selected file in your browser. The converter does not upload document contents to a Markdo conversion server. The footer totals (tokens saved and documents processed) are kept in your browser's `localStorage`; no file names or contents are stored. Files larger than **50 MB** are rejected by the client-side size limit. OCR assets are served from this site, so scanned PDFs are also read without any request to a third-party host.

This is a browser-based utility, not a full document-rendering or OCR suite. Complex layouts, charts, scanned pages, and format-specific features may not translate completely. Review the Markdown before relying on it.

## Try it locally

Requirements: Node.js and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, then select, drop, or paste a document.

### Checks

```bash
npm test
npm run build
```

`npm run dev` and `npm run build` first copy the OCR engine and language data into `public/ocr` (git-ignored). The same checks run in CI on every pull request.

## Built with

- React and TypeScript
- Vite
- PDF.js for PDF text and page-operator inspection (in a Web Worker)
- Tesseract.js for optional on-device OCR
- Mammoth for DOCX conversion
- JSZip for extracting PPTX and XLSX contents
- Turndown for HTML-to-Markdown conversion
- `gpt-tokenizer` for local token estimates

## Contributing

Issues and pull requests are welcome. When changing a converter, include a focused test for the format behavior or cleanup rule being changed.
