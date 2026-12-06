/** Markdown mínimo e seguro (escapa HTML): ## títulos, **negrito**, *itálico*, listas "- " e parágrafos. */
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function inline(s: string) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
}
export function renderMarkdown(md: string): string {
  const out: string[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>`);
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    list = [];
    para = [];
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (/^###\s+/.test(line)) { flush(); out.push(`<h3>${inline(line.replace(/^###\s+/, ""))}</h3>`); }
    else if (/^##?\s+/.test(line)) { flush(); out.push(`<h2>${inline(line.replace(/^##?\s+/, ""))}</h2>`); }
    else if (/^\s*[-*]\s+/.test(line)) { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } list.push(line.replace(/^\s*[-*]\s+/, "")); }
    else if (!line.trim()) flush();
    else { if (list.length) { out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>`); list = []; } para.push(line.trim()); }
  }
  flush();
  return out.join("\n");
}
