import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const SRC_HTML = path.join(ROOT, "src", "index.html");
const OUT_HTML = path.join(ROOT, "public", "index.html");

function getAssetHash(relPublicPath) {
  const fullPath = path.join(ROOT, "public", relPublicPath);
  if (!existsSync(fullPath)) return null;
  const buf = readFileSync(fullPath);
  return createHash("sha256").update(buf).digest("hex").slice(0, 10);
}

function stampImmutableAssetVersions(html) {
  const assets = ["app.min.css", "i18n.js", "app.js"];
  let stamped = html;
  const summary = [];
  for (const asset of assets) {
    const hash = getAssetHash(asset);
    if (!hash) continue;
    const escaped = asset.replace(/\./g, "\\.");
    const re = new RegExp(`(\\./${escaped})(?:\\?v=[^"'\\s>]+)?`, "g");
    stamped = stamped.replace(re, `$1?v=${hash}`);
    summary.push(`${asset}?v=${hash}`);
  }
  return { html: stamped, summary };
}

const BLOCK_OR_STRUCTURAL_TAG =
  /^(?:!doctype|html|head|body|meta|link|title|script|noscript|style|header|footer|main|nav|section|article|aside|div|form|fieldset|table|thead|tbody|tfoot|tr|th|td|ul|ol|li|dl|dt|dd|h[1-6]|p|hr|br|svg|g|path|rect|polygon|circle|ellipse|line|polyline|defs|lineargradient|stop|picture|source|img|input|label|canvas)$/i;

function minifyHtmlSafe(input) {
  const preserved = [];
  const placeholder = (idx) => `___ZWUSH_KEEP_${idx}___`;

  // 1. Protect <script>, <style>, <pre>, <textarea> contents verbatim (minify JSON-LD safely)
  let html = input.replace(
    /<(script|style|pre|textarea)\b([^>]*)>([\s\S]*?)<\/\1>/gi,
    (full, tag, attrs, body) => {
      let replacement = full;
      if (tag.toLowerCase() === "script" && /type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) {
        try {
          const compactJson = JSON.stringify(JSON.parse(body));
          replacement = `<script${attrs}>${compactJson}</script>`;
        } catch {
          replacement = full;
        }
      }
      const idx = preserved.push(replacement) - 1;
      return placeholder(idx);
    }
  );

  // 2. Strip HTML comments
  html = html.replace(/<!--[\s\S]*?-->/g, "");

  // 3. Normalize line breaks & trim indentation on every line
  const lines = html
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  // 4. Join lines cleanly: no space between structural/block tags, single space for text/inline tags
  let out = "";
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    if (i === 0) {
      out = cur;
      continue;
    }
    const prev = lines[i - 1];
    const prevEndsTag = prev.endsWith(">");
    const curStartsTag = cur.startsWith("<");
    const prevPlaceholder = /___ZWUSH_KEEP_\d+___$/.test(prev);
    const curPlaceholder = /^___ZWUSH_KEEP_\d+___/.test(cur);

    if (prevPlaceholder || curPlaceholder) {
      out += cur;
      continue;
    }

    if (prevEndsTag && curStartsTag) {
      const prevTagMatch = prev.match(/<\/?([a-zA-Z0-9!-]+)(?:\s[^>]*)?\/?>$/);
      const curTagMatch = cur.match(/^<\/?([a-zA-Z0-9!-]+)/);
      const prevTag = prevTagMatch ? prevTagMatch[1] : "";
      const curTag = curTagMatch ? curTagMatch[1] : "";
      if (BLOCK_OR_STRUCTURAL_TAG.test(prevTag) || BLOCK_OR_STRUCTURAL_TAG.test(curTag)) {
        out += cur;
      } else {
        out += " " + cur;
      }
    } else if (prevEndsTag && !curStartsTag) {
      // Opening tag followed by text content on next line (e.g., <button ...>\n  Label\n</button>)
      const opensTag = /<[a-zA-Z0-9-]+(?:\s[^>]*)?>$/.test(prev) && !prev.endsWith("/>");
      out += opensTag ? cur : " " + cur;
    } else if (!prevEndsTag && curStartsTag) {
      // Text followed by closing tag on next line (e.g., Label\n</button>)
      const closesTag = /^<\/[a-zA-Z0-9-]+>/.test(cur);
      out += closesTag ? cur : " " + cur;
    } else {
      out += " " + cur;
    }
  }

  // 5. Collapse accidental repeated spaces outside preserved blocks
  out = out.replace(/[ \t]{2,}/g, " ");

  // 6. Restore protected blocks
  out = out.replace(/___ZWUSH_KEEP_(\d+)___/g, (_m, idx) => preserved[Number(idx)] ?? "");

  return out.trim() + "\n";
}

const raw = readFileSync(SRC_HTML, "utf8");
const { html: stamped, summary: stampedSummary } = stampImmutableAssetVersions(raw);
const minified = minifyHtmlSafe(stamped);
writeFileSync(OUT_HTML, minified, "utf8");

const rawBytes = Buffer.byteLength(raw, "utf8");
const minBytes = Buffer.byteLength(minified, "utf8");
const saved = rawBytes - minBytes;
console.log(
  `[build:html] public/index.html ${minBytes.toLocaleString()} B (saved ${saved.toLocaleString()} B / ${((saved / rawBytes) * 100).toFixed(1)}%) [${stampedSummary.join(", ")}]`
);
