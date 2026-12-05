// HTML рассылок от админа (htmlBody): оставляем только безопасные теги, как Html.fromHtml в Android
const TAGS = new Set(["B", "STRONG", "I", "EM", "U", "BR", "P", "A", "SPAN", "FONT", "H1", "H2", "H3", "UL", "OL", "LI", "S", "SMALL", "BIG"]);
export function sanitizeHtml(html: string): string {
  if (typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (node: Element) => {
    Array.from(node.children).forEach((el) => {
      if (!TAGS.has(el.tagName)) { el.replaceWith(...Array.from(el.childNodes)); return; }
      Array.from(el.attributes).forEach((a) => {
        const ok = (el.tagName === "A" && a.name === "href" && /^(https?:|tg:|mailto:)/i.test(a.value)) || (el.tagName === "FONT" && a.name === "color");
        if (!ok) el.removeAttribute(a.name);
      });
      if (el.tagName === "A") { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener noreferrer"); }
      walk(el);
    });
  };
  walk(doc.body);
  return doc.body.innerHTML;
}
