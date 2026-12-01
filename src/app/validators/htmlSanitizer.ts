/**
 * Sanitiza HTML rico submetido ao CMS/API removendo vetores XSS comuns
 * (scripts, iframes, embeds, handlers `on*` e esquemas `javascript:`/`vbscript:`/`data:text/html`)
 * mantendo marcação editorial segura (`p`, `strong`, `a`, `img`, listas, títulos, etc.).
 */
export function sanitizeRichHtml(input: string): string {
  if (!input) return "";

  return input
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<iframe\b[\s\S]*?<\/iframe\s*>/gi, "")
    .replace(/<object\b[\s\S]*?<\/object\s*>/gi, "")
    .replace(/<embed\b[^>]*\/?>/gi, "")
    .replace(/<applet\b[\s\S]*?<\/applet\s*>/gi, "")
    .replace(/<form\b[\s\S]*?<\/form\s*>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, "")
    .replace(/<(?:meta|link|base)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /(\s+(?:href|src|xlink:href|action|formaction)\s*=\s*)(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)\s*:[^"']*\2/gi,
      '$1"#" '
    )
    .replace(
      /(\s+(?:href|src|xlink:href|action|formaction)\s*=\s*)(?:javascript|vbscript|data\s*:\s*text\/html)\s*:[^\s>]+/gi,
      '$1"#"'
    )
    .trim();
}
