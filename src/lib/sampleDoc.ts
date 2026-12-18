import type { ConversionResult } from './types';

const SAMPLE_RAW_EXTRACTED = `
ACME INFRASTRUCTURE SYSTEMS  —  CONFIDENTIAL ENGINEERING REPORT  —  PAGE 1 OF 18
Document ID: ENG-RAG-2026-Q1   |   Classification: INTERNAL ONLY   |   Distribution: Platform & AI Teams
====================================================================================================

Quarterly RAG Architecture (2026)

ACME INFRASTRUCTURE SYSTEMS  —  CONFIDENTIAL ENGINEERING REPORT  —  PAGE 2 OF 18
Document ID: ENG-RAG-2026-Q1   |   Classification: INTERNAL ONLY   |   Distribution: Platform & AI Teams

2.1   Hybrid   Retrieval   Pipeline

In production retrieval-augmented generation deployments, naive dense vector lookups often fail on exact identifiers, error codes, and SKU strings. We combine BM25 lexical scoring with HNSW dense embeddings using Reciprocal Rank Fusion (k = 60).

Stage          |  Index Type        |  Top-K    |  P99 Latency (ms)
---------------|--------------------|-----------|--------------------
Lexical        |  BM25 / Tantivy    |  100      |  11.4
Semantic       |  HNSW (1536d)      |  100      |  18.2
Reranker       |  Cross-Encoder     |  12       |  42.0

© 2026 Acme Infrastructure Systems Inc. All rights reserved. Page 2 of 18. Do not redistribute.
ACME INFRASTRUCTURE SYSTEMS  —  CONFIDENTIAL ENGINEERING REPORT  —  PAGE 3 OF 18
Document ID: ENG-RAG-2026-Q1   |   Classification: INTERNAL ONLY   |   Distribution: Platform & AI Teams

2.2   Context   Window   Budgeting

Stripping repeated page headers, legal footers, and layout padding eliminates 2.4x–3.1x token overhead across multi-document prompts.

retrieval:
  lexical:   { engine: tantivy, top_k: 100 }
  semantic:  { index: hnsw, dims: 1536, top_k: 100 }
  fusion:    { method: rrf, k: 60, final_k: 12 }

ACME INFRASTRUCTURE SYSTEMS  —  CONFIDENTIAL ENGINEERING REPORT  —  PAGE 4 OF 18
Document ID: ENG-RAG-2026-Q1   |   Classification: INTERNAL ONLY   |   Distribution: Platform & AI Teams
Appendix Note: Every multi-page PDF report exported from legacy corporate tooling includes recurring watermark banners, wide table spacing, and duplicated legal disclaimers that consume LLM prompt context without adding semantic signal.
© 2026 Acme Infrastructure Systems Inc. All rights reserved. Page 4 of 18. Do not redistribute.
`.trim();

const SAMPLE_CLEAN_MARKDOWN = `# Quarterly RAG Architecture (2026)

## 2.1 Hybrid Retrieval Pipeline

Combines BM25 lexical scoring with HNSW dense embeddings via Reciprocal Rank Fusion (\`k = 60\`) to preserve exact identifiers, error codes, and SKU strings.

| Stage | Index Type | Top-K | P99 Latency (ms) |
| --- | --- | --- | --- |
| Lexical | BM25 / Tantivy | 100 | 11.4 |
| Semantic | HNSW (1536d) | 100 | 18.2 |
| Reranker | Cross-Encoder | 12 | 42.0 |

## 2.2 Context Window Budgeting

Stripping repeated page headers, legal footers, and layout padding eliminates 2.4x–3.1x token overhead across multi-document prompts.

\`\`\`yaml
retrieval:
  lexical: { engine: tantivy, top_k: 100 }
  semantic: { index: hnsw, dims: 1536, top_k: 100 }
  fusion: { method: rrf, k: 60, final_k: 12 }
\`\`\`
`;

export async function loadSampleDocument(): Promise<ConversionResult> {
  const { computeTokenMetrics } = await import('./tokens');
  const byteSize = new TextEncoder().encode(SAMPLE_RAW_EXTRACTED).length;
  return {
    fileName: 'quarterly-rag-architecture-2026.md',
    fileSizeBytes: byteSize,
    format: 'pdf',
    pageOrSectionLabel: '18 pages (sample PDF)',
    markdown: SAMPLE_CLEAN_MARKDOWN,
    metrics: computeTokenMetrics(SAMPLE_RAW_EXTRACTED, SAMPLE_CLEAN_MARKDOWN, {
      pdfOverheadTokens: 18 * 1200,
    }),
    isSample: true,
  };
}
