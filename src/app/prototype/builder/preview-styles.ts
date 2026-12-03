import type { EditorNode, StyleValues } from "@/lib/builder-document";
import { normalizeBackgroundImage } from "./appearance-inspector";
import { ownsText } from "./typography-inspector";
import { previewAnimationName } from "./preview-keyframes";

const itemProperties = new Set([
  "display", "position", "top", "right", "bottom", "left", "zIndex", "float", "clear", "isolation",
  "width", "height", "aspectRatio", "boxSizing", "order", "gap", "columnGap", "rowGap", "placeItems", "placeContent", "placeSelf",
  "container", "containerType", "containerName", "contain",
]);
const itemPrefixes = ["minWidth", "maxWidth", "minHeight", "maxHeight", "inlineSize", "blockSize", "minInlineSize", "maxInlineSize",
  "minBlockSize", "maxBlockSize", "margin", "inset", "align", "justify", "grid", "flex", "scrollSnapAlign", "scrollMargin"];
const textProperties = new Set([
  "color", "direction", "lineHeight", "letterSpacing", "wordSpacing", "whiteSpace", "wordBreak", "overflowWrap",
  "WebkitLineClamp", "lineClamp", "hyphens", "writingMode",
]);
const innerSurfaceTypes = new Set(["card", "quote", "stat", "form", "navigation", "footer", "accordion", "input", "divider", "button"]);

// The property determines its target. For a container the authored surface is
// also the direct layout item, so its children continue to participate in flow.
export function previewStyles(node: EditorNode, resolved: StyleValues) {
  const { objectFit, objectPosition, ...declarations } = resolved;
  const item: StyleValues = {};
  const surface: StyleValues = {};
  const text: StyleValues = {};
  const inner = innerSurfaceTypes.has(node.type);
  const hasText = node.type === "input" || ownsText(node);
  for (const [property, value] of Object.entries(declarations)) {
    const itemProperty = property.startsWith("--") || itemProperties.has(property) || itemPrefixes.some(prefix => property.startsWith(prefix));
    const glyphProperty = textProperties.has(property) || property.startsWith("font") || property.startsWith("text");
    const target = itemProperty ? item : glyphProperty && hasText ? text : surface;
    Object.assign(target, { [property]: value });
  }
  if (typeof surface.backgroundImage === "string" && /^(?:https?:\/\/|\/)/i.test(surface.backgroundImage)) {
    surface.backgroundImage = normalizeBackgroundImage(surface.backgroundImage);
  }
  if (surface.animationName) surface.animationName = previewAnimationName(node, surface.animationName);
  if (inner) {
    if (item.height !== undefined) surface.height = "100%";
    if (item.width !== undefined) surface.width = "100%";
    if (item.boxSizing !== undefined) surface.boxSizing = item.boxSizing;
  }
  return { itemStyle: inner ? item : { ...item, ...surface }, surfaceStyle: surface, textStyle: text, objectFit, objectPosition };
}
