import { h } from "./dom.ts";

export type OpenSource = (file: string, line: number) => void;

// Makes each place in the text, such as source/App.mc:12, a link to the page's own file of that name.
export function linkPlaces(text: string, files: string[], open: OpenSource): (Node | string)[] {
  return text.split(/((?:[^\s:,()]+\/)*[^\s:,()/]+\.mc:\d+)/).filter(Boolean).map((part) => {
    const [, name, line] = /^(.+\.mc):(\d+)$/.exec(part) ?? [];
    if (!name) return part;
    const [file, another] = files.filter((f) => f === name || f.endsWith(`/${name}`));
    if (!file || another) return h("code", { textContent: part });
    const link = h("a", { textContent: part });
    link.addEventListener("click", () => open(file, Number(line)));
    return link;
  });
}
