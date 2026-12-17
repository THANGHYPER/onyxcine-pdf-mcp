# onyxcine-pdf-mcp

[![THANGHYPER/onyxcine-pdf-mcp MCP server](https://glama.ai/mcp/servers/THANGHYPER/onyxcine-pdf-mcp/badges/score.svg)](https://glama.ai/mcp/servers/THANGHYPER/onyxcine-pdf-mcp)
[![npm version](https://img.shields.io/npm/v/onyxcine-pdf-mcp)](https://www.npmjs.com/package/onyxcine-pdf-mcp)
[![Official MCP Registry](https://img.shields.io/badge/MCP_Registry-io.github.THANGHYPER%2Fonyxcine--pdf--mcp-blue)](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.THANGHYPER/onyxcine-pdf-mcp)
[![TensorBlock Awesome MCP](https://img.shields.io/badge/TensorBlock_Awesome_MCP-Listed-brightgreen)](https://github.com/TensorBlock/awesome-mcp-servers/pull/8207)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

Zero-dependency **Model Context Protocol (MCP) server** and **n8n automation blueprint kit** for generating print-ready PDFs (invoices, receipts, AI reports, proposals, certificates) and `1200x630` Open Graph social cards from JSON templates, Markdown, HTML, or URLs—without bundling Puppeteer or babysitting Docker containers.

**Live Playground & Free API Keys (50 free renders/month, code `FOUNDING15` for 15% off direct plans):** https://onyxcine.com/pdf  
**RapidAPI Hub (1-Click PayPal / Card Billing):** https://rapidapi.com/StudioOnyxcine/api/onyxcine-pdf-og-image-api  
**API Reference:** https://onyxcine.com/pdf/docs  
**Support:** support@onyxcine.com

## Why use this instead of self-hosted Puppeteer / Gotenberg?

| Option | Serverless Friendly? | Pre-built Invoice/Report JSON Templates? | Unused Credit Rollover? | Free / Starter Price |
|---|---|---|---|---|
| **Onyxcine PDF + MCP** | Yes (`fetch`, 0 MB bundle) | **6 commercial templates built-in** | **Yes (up to 2x)** + never-expiring packs | **50 Free/mo** / $15 mo (3,000) / $19 5K Pack |
| Self-host Gotenberg | No (needs persistent Docker) | Bring your own HTML | N/A | $0 OSS + ~$45–$220/mo TCO (VPS + ops) |
| PDFShift | Yes | Raw HTML/URL only | Monthly reset (no rollover) | 50 Free/mo / ~$9 mo (500) |
| CraftMyPDF | Yes | Drag-and-drop editor | Monthly reset (no rollover) | 50 Free/mo / $29 mo (1,500) |

## 60-Second Claude Desktop / Cursor MCP Setup

1. Grab a free API key (50 renders/month, no card) at https://onyxcine.com/pdf#api-keys
2. Add this block to your MCP client config:

```json
{
  "mcpServers": {
    "onyxcine-pdf": {
      "command": "npx",
      "args": ["-y", "onyxcine-pdf-mcp@1.0.1"],
      "env": {
        "ONYXCINE_PDF_API_KEY": "oxpdf_live_YOUR_KEY"
      }
    }
  }
}
```

### Exposed MCP Tools
- `list_pdf_templates` — Fetch all 6 built-in commercial templates and sample JSON payloads.
- `render_template_pdf` — Render `invoice`, `receipt`, `ai-report`, `proposal`, or `certificate` directly to a local `.pdf` file or base64.
- `render_markdown_pdf` — Turn LLM Markdown (with GFM tables and headings) into a styled A4 PDF.
- `render_html_pdf` — Render custom HTML/CSS to PDF remotely.
- `render_og_image` — Generate a `1200x630` PNG or WebP Open Graph card.

## Included n8n Blueprints (`workflows/`)
- `workflows/n8n-creator-hub-invoice-pdf-pipeline.json` — Production-ready n8n 2.x / Cloud pipeline: Order Webhook -> Payload Validator -> Onyxcine PDF API (Bearer Auth) -> SMTP PDF Attachment + 400/502 Error Handling & Sticky Notes.
- `workflows/n8n-creator-hub-ai-report-pdf-pipeline.json` — Production-ready n8n 2.x / Cloud pipeline: AI Report Webhook -> Markdown & KPI Validator -> Executive A4 PDF Render (Bearer Auth) -> SMTP Attachment + 400/502 Error Handling & Sticky Notes.
- `workflows/n8n-creator-hub-cms-og-card-pipeline.json` — Production-ready n8n 2.x / Cloud pipeline: CMS Publish Webhook -> Title Validator -> 1200x630 OG Card PNG/WebP Render (Bearer Auth) -> Editor Email Attachment + 400/502 Error Handling & Sticky Notes.
- `workflows/n8n-invoice-pdf.json` — Webhook/Stripe order JSON -> B2B Invoice PDF file binary.
- `workflows/n8n-ai-report-pdf.json` — AI Agent Markdown summary -> Executive Report PDF.
- `workflows/n8n-og-image-card.json` — CMS publish webhook -> `1200x630` PNG Open Graph card.

Import any file into n8n (compatible with n8n 2.x and n8n Cloud — no `$env` access required), then select or create a **Bearer Auth** credential using your `oxpdf_live_...` API key. Prefer a native n8n UI node? Install `n8n-nodes-onyxcine-pdf` from npm.

## Benchmarks & Copy-Paste Kits
- **GitHub Action (CI/CD — Official Marketplace):** https://github.com/marketplace/actions/onyxcine-pdf-og-image-generator
- **Copy-Paste Next.js App Router + n8n + MCP Gist (`DR 96`):** https://gist.github.com/THANGHYPER/8a78e73a188eaf1bac3705cf9b9933c6
- **Gotenberg Docker VPS Cost vs. HTML-to-PDF API Math:** https://onyxcine.com/blog/gotenberg-docker-vps-cost-vs-html-to-pdf-api-math
- **Gotenberg Alternatives Breakdown:** https://onyxcine.com/compare/gotenberg-alternatives
- **PDFShift Alternatives Breakdown:** https://onyxcine.com/compare/pdfshift-alternatives

## Glama MCP Server Listing

Explore the hosted listing for `onyxcine-pdf-mcp` on [Glama MCP Servers](https://glama.ai/mcp/servers/THANGHYPER/onyxcine-pdf-mcp) to:
- browse the server's 5 exposed tools and check its quality score
- test the server online using [MCP Inspector](https://glama.ai/mcp/inspector)

## License
MIT
