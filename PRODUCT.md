# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React + TypeScript for client-side bundling, local self-hosted typography, and in-browser PDF/document parsing libraries. (Hosting target remains undecided.)

## Users

Software engineers and AI builders working with local files, terminals, or repositories who need to turn heavy documents into LLM-ready Markdown.

## Product Purpose

Markdo is a 100% client-side developer utility that converts PDFs and heavy Office documents into clean, token-optimized Markdown for LLMs. Success means fast, accurate local conversion with transparent token-budget awareness and zero server dependency.

## Positioning

Unlike server-side document parsers or generic PDF-to-text tools, markdo runs 100% client-side with zero network calls after load and optimizes output specifically for LLM token efficiency and context budgets.

## Operating Context

Developers and AI builders moving between local files, repositories, terminals, and LLM prompts or coding agents, often handling sensitive or proprietary documents that cannot leave their machine.

## Capabilities and Constraints

- **Supported inputs:** PDF (`.pdf`) and Word / Office documents (`.docx`, `.pptx`, `.xlsx`).
- **Core capabilities:** Convert documents into clean, token-optimized Markdown; estimate token counts and LLM context budgets (e.g., tiktoken / model presets).
- **Privacy and execution constraint:** 100% client-side processing; strict privacy and offline readiness with zero network calls after initial load and CSP enforcement.
- **Open / undecided facts:** Deployment/hosting target, exact list of supported model presets for token estimation, and whether Vite + TypeScript uses vanilla DOM or a minimal framework.

## Brand Commitments

- **Name:** `markdo`
- **User-specified binding aesthetic constraints (recorded verbatim from brief, not expanded):** Technical editorial / Swiss stationery (inspired by Linear and Stripe Docs); warm off-white background (`#F8F7F4`), deep ink black (`#111111`), 1px hairline borders (`#DCDAD3`), single accent International Orange (`#FF4D00`); fonts `Space Grotesk` and `JetBrains Mono`; strictly no gradients, drop shadows, or generic SaaS cards. (Note: self-hosted font assets or offline fallback strategy will need to align with the zero-network-after-load CSP constraint.)

## Evidence on Hand

- [README.md](README.md): Minimal placeholder (`# markdo`).
- No product copy, benchmarks, sample documents, testimonials, or visual assets exist in the repository yet; do not fabricate claims or metrics.

## Product Principles

1. **Zero-egress privacy by construction:** All document parsing, Markdown conversion, and token counting run 100% locally in the browser with no network calls after load.
2. **Token-optimized signal over raw extraction:** Output clean Markdown structured for LLM comprehension rather than noisy layout artifacts.
3. **Context-budget clarity:** Pair converted Markdown with immediate token counts and model budget visibility so builders know what fits before using it.
4. **Developer-grade utility:** Respect local file and terminal workflows without account walls, SaaS clutter, or unnecessary friction.
