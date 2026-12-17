#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";

const RAW_BASE_URL = (process.env.ONYXCINE_PDF_BASE_URL || "https://onyxcine.com").trim().replace(/\/+$/, "");
const OUTPUT_ROOT = path.resolve(process.env.ONYXCINE_PDF_OUTPUT_DIR || process.cwd());

function validateBaseUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, message: "Invalid ONYXCINE_PDF_BASE_URL." };
  }
  const isLocalHttp =
    u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]");
  if (u.protocol !== "https:" && !isLocalHttp) {
    return { ok: false, message: "ONYXCINE_PDF_BASE_URL must use https:// (plaintext http is only allowed for localhost)." };
  }
  return { ok: true, baseUrl: raw };
}

function validateOutputPath(outputPath, allowedExtensions) {
  if (outputPath === undefined || outputPath === null || String(outputPath).trim() === "") {
    return { ok: true, resolved: null };
  }
  if (typeof outputPath !== "string") {
    return { ok: false, message: "outputPath must be a string." };
  }
  const clean = outputPath.trim();
  if (/[\x00-\x1f\x7f]/.test(clean)) {
    return { ok: false, message: "outputPath contains invalid control characters." };
  }
  const ext = path.extname(clean).toLowerCase();
  if (!allowedExtensions.includes(ext)) {
    return {
      ok: false,
      message: `outputPath must end with ${allowedExtensions.join(" or ")} (received "${ext || "none"}").`,
    };
  }
  const resolved = path.resolve(OUTPUT_ROOT, clean);
  const rel = path.relative(OUTPUT_ROOT, resolved);
  if (!rel || rel === ".." || rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || path.isAbsolute(rel)) {
    return {
      ok: false,
      message: `outputPath must stay inside working/output directory (${OUTPUT_ROOT}).`,
    };
  }
  return { ok: true, resolved };
}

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

async function saveOrEncodeBinary(bytes, resolvedOutputPath, meta) {
  if (resolvedOutputPath) {
    await mkdir(path.dirname(resolvedOutputPath), { recursive: true });
    await writeFile(resolvedOutputPath, bytes);
    return toolResultText(JSON.stringify({ ok: true, savedTo: resolvedOutputPath, ...meta }, null, 2));
  }
  return toolResultText(
    JSON.stringify({ ok: true, ...meta, base64: Buffer.from(bytes).toString("base64") }, null, 2),
  );
}

async function callRenderEndpoint(endpoint, body, outputPath, allowedExtensions) {
  const baseCheck = validateBaseUrl(RAW_BASE_URL);
  if (!baseCheck.ok) {
    return toolResultText(baseCheck.message, true);
  }
  const pathCheck = validateOutputPath(outputPath, allowedExtensions);
  if (!pathCheck.ok) {
    return toolResultText(pathCheck.message, true);
  }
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
    signal: AbortSignal.timeout(35_000),
  };
  let res = await fetch(`${baseCheck.baseUrl}${endpoint}`, requestInit);
  if (res.status === 503) {
    const waitMs = Math.min(12000, Math.max(2000, Number(res.headers.get("Retry-After") || "5") * 1000));
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    res = await fetch(`${baseCheck.baseUrl}${endpoint}`, {
      ...requestInit,
      signal: AbortSignal.timeout(35_000),
    });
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
  return saveOrEncodeBinary(bytes, pathCheck.resolved, meta);
}

async function handleToolCall(name, args = {}) {
  if (name === "list_pdf_templates") {
    const baseCheck = validateBaseUrl(RAW_BASE_URL);
    if (!baseCheck.ok) {
      return toolResultText(baseCheck.message, true);
    }
    const res = await fetch(`${baseCheck.baseUrl}/api/v1/pdf/templates`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return toolResultText(`Failed to fetch templates (${res.status}).`, true);
    }
    const json = await res.json();
    return toolResultText(JSON.stringify(json, null, 2));
  }

  if (name === "render_template_pdf") {
    return callRenderEndpoint("/api/v1/pdf", { template: args.template, data: args.data || {} }, args.outputPath, [".pdf"]);
  }

  if (name === "render_markdown_pdf") {
    return callRenderEndpoint(
      "/api/v1/pdf",
      { markdown: args.markdown, title: args.title, brandName: args.brandName },
      args.outputPath,
      [".pdf"],
    );
  }

  if (name === "render_html_pdf") {
    return callRenderEndpoint(
      "/api/v1/pdf",
      { html: args.html, options: { format: args.format || "a4", landscape: Boolean(args.landscape) } },
      args.outputPath,
      [".pdf"],
    );
  }

  if (name === "render_og_image") {
    const type = args.type === "webp" ? "webp" : "png";
    const payload = args.html
      ? { html: args.html, options: { type, width: 1200, height: 630 } }
      : { template: "og-card", data: args.data || {}, options: { type, width: 1200, height: 630 } };
    return callRenderEndpoint("/api/v1/screenshot", payload, args.outputPath, [".png", ".webp"]);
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
        serverInfo: { name: "onyxcine-pdf-mcp", version: "1.0.1" },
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
