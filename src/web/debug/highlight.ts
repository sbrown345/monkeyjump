import { h } from "./dom.ts";

const TOKEN = /(\/\/.*|\/\*.*?(?:\*\/|$))|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)|\b(0x[\da-fA-F]+|\d+\.?\d*[fdl]?)\b|\b(module|class|function|var|const|if|else|for|while|do|switch|case|default|break|continue|return|new|try|catch|finally|throw|import|using|as|instanceof|has|extends|static|private|protected|public|hidden|enum|typedef|me|self|and|or|not|interface)\b|\b(true|false|null|NaN)\b|(:[A-Za-z_]\w*)|\b([A-Z]\w*)\b|\b([a-z_]\w*)(?=\()/g;
const KINDS = ["", "comment", "string", "number", "keyword", "atom", "symbol", "type", "call"];

export function colour(line: string, into: HTMLElement, inComment = false): boolean {
  let from = 0;
  if (inComment) {
    const end = line.indexOf("*/");
    from = end < 0 ? line.length : end + 2;
    into.append(h("i", { className: "comment", textContent: line.slice(0, from) }));
    if (end < 0) return true;
  }
  let open = false;
  TOKEN.lastIndex = from;
  for (let m = TOKEN.exec(line); m; m = TOKEN.exec(line)) {
    if (m.index > from) into.append(line.slice(from, m.index));
    const kind = m.findIndex((x, i) => i > 0 && x !== undefined);
    into.append(h("i", { className: KINDS[kind], textContent: m[0] }));
    from = m.index + m[0].length;
    open = m[0].startsWith("/*") && !m[0].endsWith("*/");
  }
  into.append(line.slice(from));
  return open;
}
