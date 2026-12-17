import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.resolve(__dirname, "../bin/mcp-server.mjs");

function runMcpSession(requests, envExtra = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER_PATH], {
      env: { ...process.env, ONYXCINE_PDF_API_KEY: "", ...envExtra },
      stdio: ["pipe", "pipe", "pipe"],
    });

    const responses = [];
    let stderr = "";
    let buffer = "";

    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const t = line.trim();
        if (t) responses.push(JSON.parse(t));
      }
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ code, responses, stderr });
    });

    for (const req of requests) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
    }
    child.stdin.end();
  });
}

test("onyxcine-pdf-mcp responds cleanly to initialize, tools/list, and missing API key guard", async () => {
  const { code, responses, stderr } = await runMcpSession([
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "render_markdown_pdf", arguments: { markdown: "# Hello" } },
    },
  ]);

  assert.equal(code, 0, `Unexpected stderr: ${stderr}`);
  assert.equal(responses.length, 3);

  const init = responses.find((r) => r.id === 1);
  assert.equal(init.result.serverInfo.name, "onyxcine-pdf-mcp");

  const list = responses.find((r) => r.id === 2);
  const names = list.result.tools.map((t) => t.name);
  assert.deepEqual(names, [
    "list_pdf_templates",
    "render_template_pdf",
    "render_markdown_pdf",
    "render_html_pdf",
    "render_og_image",
  ]);

  const call = responses.find((r) => r.id === 3);
  assert.equal(call.result.isError, true);
  assert.match(call.result.content[0].text, /ONYXCINE_PDF_API_KEY/);
});

test("onyxcine-pdf-mcp blocks path traversal, bad extensions, and insecure non-HTTPS remote baseUrl before network calls", async () => {
  const outsideAbs = path.resolve(process.cwd(), "..", "escape.pdf");
  const { code, responses } = await runMcpSession(
    [
      {
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: { name: "render_markdown_pdf", arguments: { markdown: "# Hi", outputPath: "../../escape.pdf" } },
      },
      {
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: { name: "render_markdown_pdf", arguments: { markdown: "# Hi", outputPath: outsideAbs } },
      },
      {
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: { name: "render_markdown_pdf", arguments: { markdown: "# Hi", outputPath: "evil.sh" } },
      },
      {
        jsonrpc: "2.0",
        id: 13,
        method: "tools/call",
        params: { name: "render_og_image", arguments: { html: "<h1>Hi</h1>", outputPath: "card.pdf" } },
      },
    ],
    { ONYXCINE_PDF_API_KEY: "oxpdf_live_00000000000000000000000000000000" },
  );
  assert.equal(code, 0);
  for (const id of [10, 11, 12, 13]) {
    const r = responses.find((x) => x.id === id);
    assert.equal(r.result.isError, true, `Expected path security failure for id=${id}`);
  }

  const badBase = await runMcpSession(
    [
      {
        jsonrpc: "2.0",
        id: 20,
        method: "tools/call",
        params: { name: "render_markdown_pdf", arguments: { markdown: "# Hi" } },
      },
    ],
    {
      ONYXCINE_PDF_API_KEY: "oxpdf_live_00000000000000000000000000000000",
      ONYXCINE_PDF_BASE_URL: "http://evil-remote.example.com",
    },
  );
  assert.equal(badBase.code, 0);
  assert.equal(badBase.responses[0].result.isError, true);
  assert.match(badBase.responses[0].result.content[0].text, /https:\/\//);
});
