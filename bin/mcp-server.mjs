#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";

const BASE_URL = (process.env.ONYXCINE_PDF_BASE_URL || "https://onyxcine.com").replace(/\/+$/, "");

const TOOLS = [
  {
    name: "list_pdf_templates",
    description: "List all 6 pre-built Onyxcine PDF & OG image JSON templates with sample payloads.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "render_template_pdf",
    description: "Render a commercial PDF (invoice, receipt, ai-report, proposal, certificate) from structured JSON data.",
    inputSchema: {
      type: "object",
      required: ["template", "data"],
      properties: {
        template: { type: "string", enum: ["invoice", "receipt", "ai-report", "proposal", "certificate"] },
        data: { type: "object" },
        outputPath: { type: "string", description: "Optional local file path to save the rendered PDF." },
      },
    },
  },
  {
    name: "render_markdown_pdf",
    description: "Convert a Markdown document (with optional title/brand header) into a styled print-ready PDF.",
    inputSchema: {
      type: "object",
      required: ["markdown"],
      properties: {
        markdown: { type: "string" },
        title: { type: "string" },
        brandName: { type: "string" },
        outputPath: { type: "string" },
      },
    },
  },
  {
    name: "render_html_pdf",
    description: "Convert custom HTML/CSS into a clean PDF document without running local Puppeteer.",
    inputSchema: {
      type: "object",
      required: ["html"],
      properties: {
        html: { type: "string" },
        format: { type: "string", enum: ["a4", "letter"] },
        landscape: { type: "boolean" },
        outputPath: { type: "string" },
      },
    },
  },
  {
    name: "render_og_image",
    description: "Generate a crisp 1200x630 PNG or WebP Open Graph card from the og-card template or custom HTML.",
    inputSchema: {
      type: "object",
      properties: {
        template: { type: "string", enum: ["og-card"] },
        data: { type: "object" },
        html: { type: "string" },
        type: { type: "string", enum: ["png", "webp"] },
        outputPath: { type: "string" },
      },
    },
  },
];

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function toolResultText(text, isError = false) {
  return {
    content: [{ type: "text", text }],
    ...(isError ? { isError: true } : {}),
  };
}

function getApiKey() {
  return (process.env.ONYXCINE_PDF_API_KEY || "").trim();
}

async function saveOrEncodeBinary(bytes, outputPath, meta) {
  if (typeof outputPath === "string" && outputPath.trim()) {
    const resolved = path.resolve(outputPath.trim());
    await mkdir(path.dirname(resolved), { recursive: true });
    await writeFile(resolved, bytes);
    return toolResultText(JSON.stringify({ ok: true, savedTo: resolved, ...meta }, null, 2));
  }
  return toolResultText(
    JSON.stringify({ ok: true, ...meta, base64: Buffer.from(bytes).toString("base64") }, null, 2),
  );
}

async function callRenderEndpoint(endpoint, body, outputPath) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return toolResultText(
      "Missing ONYXCINE_PDF_API_KEY environment variable. Get 50 free monthly renders at https://onyxcine.com/pdf#api-keys (support: support@onyxcine.com).",
      true,
    );
  }
  const requestInit = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  };
  let res = await fetch(`${BASE_URL}${endpoint}`, requestInit);
  if (res.status === 503) {
    const waitMs = Math.min(12000, Math.max(2000, Number(res.headers.get("Retry-After") || "5") * 1000));
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    res = await fetch(`${BASE_URL}${endpoint}`, requestInit);
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => `HTTP ${res.status}`);
    return toolResultText(`Onyxcine PDF API error (${res.status}): ${errText}`, true);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const meta = {
    bytes: bytes.byteLength,
    renderMs: Number(res.headers.get("X-Onyxcine-Render-Ms") || "0") || undefined,
    queueWaitMs: Number(res.headers.get("X-Onyxcine-Queue-Wait-Ms") || "0") || undefined,
    creditsRemaining: res.headers.get("X-Onyxcine-Credits-Remaining") || undefined,
  };
  return saveOrEncodeBinary(bytes, outputPath, meta);
}

async function handleToolCall(name, args = {}) {
  if (name === "list_pdf_templates") {
    const res = await fetch(`${BASE_URL}/api/v1/pdf/templates`);
    if (!res.ok) {
      return toolResultText(`Failed to fetch templates (${res.status}).`, true);
    }
    const json = await res.json();
    return toolResultText(JSON.stringify(json, null, 2));
  }

  if (name === "render_template_pdf") {
    return callRenderEndpoint("/api/v1/pdf", { template: args.template, data: args.data || {} }, args.outputPath);
  }

  if (name === "render_markdown_pdf") {
    return callRenderEndpoint(
      "/api/v1/pdf",
      { markdown: args.markdown, title: args.title, brandName: args.brandName },
      args.outputPath,
    );
  }

  if (name === "render_html_pdf") {
    return callRenderEndpoint(
      "/api/v1/pdf",
      { html: args.html, options: { format: args.format || "a4", landscape: Boolean(args.landscape) } },
      args.outputPath,
    );
  }

  if (name === "render_og_image") {
    const payload = args.html
      ? { html: args.html, options: { type: args.type || "png", width: 1200, height: 630 } }
      : { template: "og-card", data: args.data || {}, options: { type: args.type || "png", width: 1200, height: 630 } };
    return callRenderEndpoint("/api/v1/screenshot", payload, args.outputPath);
  }

  return toolResultText(`Unknown tool: ${name}`, true);
}

async function handleMessage(msg) {
  const { id, method, params } = msg || {};
  if (!method) return;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return;
  }

  if (method === "initialize") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "onyxcine-pdf-mcp", version: "1.0.0" },
      },
    });
    return;
  }

  if (method === "ping") {
    send({ jsonrpc: "2.0", id, result: {} });
    return;
  }

  if (method === "tools/list") {
    send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    return;
  }

  if (method === "tools/call") {
    try {
      const result = await handleToolCall(params?.name, params?.arguments);
      send({ jsonrpc: "2.0", id, result });
    } catch (err) {
      send({
        jsonrpc: "2.0",
        id,
        result: toolResultText(err instanceof Error ? err.message : "Tool execution failed.", true),
      });
    }
    return;
  }

  if (id !== undefined && id !== null) {
    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const parsed = JSON.parse(trimmed);
    void handleMessage(parsed);
  } catch {
    send({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
  }
});
