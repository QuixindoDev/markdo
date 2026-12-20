---
name: markdo
description: 100% client-side developer utility converting PDFs and Office documents into token-optimized Markdown for LLMs.
colors:
  paper: "#F8F7F4"
  paper-subtle: "#F1EFEA"
  ink: "#111111"
  ink-muted: "#57554F"
  hairline: "#DCDAD3"
  accent: "#FF4D00"
  error: "#B42318"
  error-bg: "#FEF3F2"
typography:
  display:
    fontFamily: "Space Grotesk, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 600
    lineHeight: "38px"
    letterSpacing: "-0.03em"
  logo:
    fontFamily: "JetBrains Mono, monospace"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: "24px"
  callout:
    fontFamily: "Space Grotesk, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "20px"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Space Grotesk, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
    letterSpacing: "-0.01em"
  code:
    fontFamily: "JetBrains Mono, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "22px"
  counter:
    fontFamily: "JetBrains Mono, monospace"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: "32px"
    letterSpacing: "-0.02em"
    fontFeature: "tabular-nums"
  label:
    fontFamily: "JetBrains Mono, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "16px"
    letterSpacing: "0.08em"
rounded:
  none: "0px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "28px"
  gutter: "40px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "#262624"
    textColor: "{colors.paper}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "10px 18px"
---

# Design System: markdo

## Overview

**Creative North Star: "Swiss Stationery Instrument"**

Markdo behaves like an architectural drafting sheet and mechanical split-flap counter rather than a multi-page SaaS application. Every rule, control, and surface sits directly on warm archival paper (`#F8F7F4`) separated by crisp 1px structural hairlines (`#DCDAD3`). Hierarchy comes from sharp weight contrast between `Space Grotesk` headings and `JetBrains Mono` telemetry rather than elevated cards, gradients, or blurs.

**Key Characteristics:**
- Single-viewport (`100dvh`) desktop layout with internal scroll inside the converted Markdown pane only.
- Zero shadows, zero gradients, and zero rounded SaaS card shells (`0px` corner radius across all controls and containers).
- Orange (`#FF4D00`) as the lead accent, supported by flat signal colours (green, blue, yellow) and one colour per file format.
- Self-hosted `@fontsource` fonts bundled locally to enforce `connect-src 'none'` zero-network CSP after initial load.

## Colors

Restrained archival paper palette anchored by deep ink and one high-chroma signal orange.

### Primary & Neutral

- **Paper** (`#F8F7F4`): Primary viewport ground and editor surface.
- **Paper Subtle** (`#F1EFEA`): Hover fill, active drag surface, preview code/table header tint.
- **Ink** (`#111111`): Primary typography, solid action buttons, wordmark text, and dropzone dashed border.
- **Ink Muted** (`#57554F`): Secondary labels, file metadata, and monospace captions (high-contrast warm charcoal on `#F8F7F4`).
- **Hairline** (`#DCDAD3`): 1px structural dividers across header, toolbar, footer, and secondary borders.
- **International Orange** (`#FF4D00`): Single accent for the savings banner edge, kinetic logo `c`, drag-over border, and status indicator.
- **Error / Error BG** (`#B42318` / `#FEF3F2`): Inline alert banner when unsupported or corrupt files fail parsing.

### Named Rules

**Flat colour, still no effects.** International Orange stays the primary signal (icon block, progress fill, kinetic `c`, caret). A small set of supporting flat colours adds life: green (`#0E9F5B`) for savings and privacy status, blue (`#2457F5`) for headings and the docs counter, highlighter yellow (`#FFD84D`) as a single text mark and drag-over fill, plus one colour per file format (PDF red, DOCX blue, PPTX amber, XLSX green, CSV teal). Colour is applied as solid blocks, bars, dots and left rules only: never gradients, shadows or blurs.

## Typography

**Display / Body / Label-Mono Fonts:** `Space Grotesk` (weights 400–700) paired with `JetBrains Mono` (weights 400–700), both bundled locally via `@fontsource`.

### Hierarchy

- **Display** (`Space Grotesk`, 600, `32px` / `38px`, `-0.03em`): Dropzone primary prompt.
- **Logo** (`JetBrains Mono`, 700, `24px` / `24px`): Baseline-aligned `markod` / `marcod` wordmark with a mirrored final `d`.
- **Callout** (`Space Grotesk`, 600, `15px` / `20px`, `-0.01em`): Savings summary sentence above the converted output.
- **Body** (`Space Grotesk`, 400, `14px` / `20px`): Tagline, button labels, and rendered Markdown preview prose (`max-width: 74ch`).
- **Code / Editor** (`JetBrains Mono`, 400, `13px` / `22px`): Single-pane Markdown editor and preview code blocks.
- **Counter** (`JetBrains Mono`, 700, `26px` / `32px`, `tabular-nums`): Bottom impact counters animating smoothly from `0` on load.
- **Label** (`JetBrains Mono`, 500, `11px` / `16px`, `0.08em`): Uppercase section headers and counter captions.

## Layout

Three-band single-viewport desktop shell (`100dvh`, `overflow: hidden` above `960px`):
1. **Header (`72px`):** Left kinetic logo (`40px` horizontal gutter), right tagline + `LOCAL · NO EGRESS` badge, `1px solid #DCDAD3` bottom rule.
2. **Center Workspace (`flex: 1`, `min-height: 0`):** Empty state fills available height with a `36px 40px` padded dashed dropzone. Converted state swaps in-place to a single-pane Markdown editor/preview topped by the inline savings callout banner and `44px` pane toolbar.
3. **Bottom Impact Footer (`84px`):** Two `tabular-nums` counters separated by a `1px` vertical hairline and a right-aligned demo snapshot indicator.

Below `960px`, outer shell height unlocks (`height: auto; min-height: 100dvh`), horizontal gutter tightens to `20px`, and toolbars/counters stack cleanly.

## Dark mode

The palette inverts automatically with the system setting (`prefers-color-scheme: dark`): ink and paper swap, hairlines darken, and the single orange accent and all structure stay unchanged.

## Elevation & Depth

Strictly flat (`box-shadow: none`, no gradients, no backdrop blur). Layering is achieved solely with `1px solid` rules (`#DCDAD3`), `1px dashed` boundaries (`#111111`), and crisp tonal contrast (`#F8F7F4` vs. `#F1EFEA` vs. `#111111`).

## Shapes

Strict `0px` radius across all buttons, badges, inputs, segmented controls, and dropzones.

## Components

- **Kinetic Wordmark (`KineticLogo`):** Alternates `markod` and `marcod` on hover or every 3.5s by vertically sliding and fading only the fourth character; the final `d` is mirrored and remains baseline-aligned.
- **Dropzone (`Dropzone`):** 1px dashed `#111111` box shifting to `#FF4D00` border and `#F1EFEA` fill on drag-over, supporting drag/drop, file picker, `Ctrl+V` paste, and `Try sample doc`.
- **Savings Callout Banner (`MarkdownWorkspace`):** `4px` left `#FF4D00` accent rule, one-line token savings summary, Copy and Download actions, and a collapsed Breakdown disclosure for detailed metrics.
- **Single-Pane Markdown Editor / Preview:** Monospace `<textarea>` with `#FF4D00` caret and live token recalculation, toggled cleanly with sanitized GFM HTML `Preview`.

## Do's and Don'ts

### Do:
- **Do** keep all controls at `0px` border radius with crisp `1px` hairline borders (`#DCDAD3` or `#111111`).
- **Do** use `font-variant-numeric: tabular-nums` on every token count, percentage, and footer counter.
- **Do** bundle fonts and worker scripts locally so the production CSP (`connect-src 'none'`) holds without network requests.

### Don't:
- **Don't** add gradients, box shadows, glassmorphism, or rounded SaaS cards.
- **Don't** restore a raw-vs-clean side-by-side split view in the converted workspace.
- **Don't** emit external network calls or telemetry from client-side parsing or counters.
