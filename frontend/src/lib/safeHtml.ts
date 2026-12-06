/**
 * Allow a TipTap-safe HTML subset for product descriptions (mirrors backend-api richHtml).
 * Strips unknown tags and rejects scripts / event handlers.
 */

const SCRIPT_TAG_RE = /<\s*\/?\s*script\b/i;
const PHP_TAG_RE = /<\?(?:php|=)?|\?>/i;
const JS_PROTOCOL_RE = /javascript\s*:/i;
const EVENT_HANDLER_RE = /\bon[a-z]+\s*=/i;
const DATA_URI_RE = /data\s*:/i;

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "h4",
  "a",
  "blockquote",
  "code",
  "pre",
  "span",
]);

const VOID_TAGS = new Set(["br"]);

function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;
  if (JS_PROTOCOL_RE.test(trimmed) || DATA_URI_RE.test(trimmed)) return false;
  // `//host` and `/\host` are protocol-relative (off-site) — only plain paths count as relative.
  if (/^\/[\/\\]/.test(trimmed)) return false;
  return /^(https?:\/\/|\/|#|mailto:)/i.test(trimmed);
}

/** Decode the entity tricks used to hide `javascript:` in attributes (`jav&#x61;script&colon;`). */
function decodeAttr(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16) || 32))
    .replace(/&#(\d+);?/g, (_, dec: string) => String.fromCodePoint(Number(dec) || 32))
    .replace(/&colon;?/gi, ":")
    .replace(/&(tab|newline);?/gi, "")
    .replace(/&quot;?/gi, '"')
    .replace(/&apos;?/gi, "'")
    .replace(/&amp;?/gi, "&");
}

function escapeText(text: string): string {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Rebuild the HTML from allowed tags only. Every tag is matched — including `<iframe/src=…>`
 * (browsers treat `/` as an attribute separator) — and any `<` / `>` left in text is escaped,
 * so nothing outside the allowlist can reach the browser as markup.
 */
function rebuildAllowedHtml(input: string): string {
  const TAG_RE = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let out = "";
  let last = 0;
  for (let match = TAG_RE.exec(input); match; match = TAG_RE.exec(input)) {
    out += escapeText(input.slice(last, match.index));
    last = TAG_RE.lastIndex;
    const tag = match[1]!.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (match[0].startsWith("</")) {
      if (!VOID_TAGS.has(tag)) out += `</${tag}>`;
      continue;
    }
    if (VOID_TAGS.has(tag)) {
      out += `<${tag}>`;
      continue;
    }
    if (tag === "a") {
      const hrefMatch = match[2]?.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) ?? null;
      const href = decodeAttr(hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "")
        // Browsers drop control characters and whitespace inside the scheme.
        .replace(/[\u0000-\u001f\u007f\s]+/g, "");
      out += isSafeHref(href)
        ? `<a href="${escapeAttr(href)}" rel="noopener noreferrer" target="_blank">`
        : "<a>";
      continue;
    }
    out += `<${tag}>`;
  }
  return out + escapeText(input.slice(last));
}

/** TipTap HTML has visible text (an empty editor still yields `<p></p>`). */
export function hasRichText(html: string | null | undefined): html is string {
  return Boolean(
    html && html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim(),
  );
}

/** Strip tags for plain-text blurb / meta fallbacks. */
export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeProductHtml(input: string): string {
  if (!input) return "";
  if (
    SCRIPT_TAG_RE.test(input) ||
    PHP_TAG_RE.test(input) ||
    JS_PROTOCOL_RE.test(input) ||
    EVENT_HANDLER_RE.test(input)
  ) {
    // stripHtml decodes entities, so re-escape before this goes back into innerHTML.
    return escapeText(stripHtml(input));
  }

  const html = rebuildAllowedHtml(input);

  const collapsed = html.trim();
  if (!collapsed || collapsed === "<p></p>" || collapsed === "<p><br></p>") {
    return "";
  }
  return collapsed;
}
