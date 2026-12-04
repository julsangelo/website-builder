import { isContainer, type EditorNode, type StyleValues } from "@/lib/builder-document";

export function canArrange(node: EditorNode) {
  return isContainer(node.type) && node.metadata?.appearance !== "preset-question";
}

export function containerLayout(node: EditorNode, style: StyleValues) {
  if (!canArrange(node)) return;
  if (style.display === "flex" || style.display === "inline-flex") return "flex";
  if (style.display === "grid" || style.display === "inline-grid") return "grid";
}

export function itemLayout(style: StyleValues, parentLayout: ReturnType<typeof containerLayout>) {
  if (style.position === "absolute" || style.position === "fixed" || style.display === "none" || style.display === "contents") return;
  return parentLayout;
}
