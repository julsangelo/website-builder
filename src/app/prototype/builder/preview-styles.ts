import type { EditorNode, StyleValues } from "@/lib/builder-document";
import { boxParts, combinedGap, gridLines, layoutLonghands, sideShorthands, styleLonghands } from "@/lib/builder-layout";
import { itemLayout, type containerLayout } from "./layout-context";
import { normalizeBackgroundImage } from "@/lib/builder-fills";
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
export function previewStyles(node: EditorNode, resolved: StyleValues, parentLayout?: ReturnType<typeof containerLayout>, parentHasDepth = false) {
  const { objectFit, objectPosition, ...declarations } = resolved;
  for (const shorthand of sideShorthands) {
    const values = boxParts(shorthand, resolved[shorthand]);
    if (!values) continue;
    delete declarations[shorthand];
    styleLonghands[shorthand].forEach((key, index) => {
      Object.assign(declarations, { [key]: resolved[key] ?? values[index] });
    });
  }
  const layout = itemLayout(resolved, parentLayout);
  if (layout !== "flex") {
    delete declarations.flex;
    delete declarations.flexGrow;
    delete declarations.flexShrink;
    delete declarations.flexBasis;
    delete declarations.order;
  }
  if (layout !== "grid") {
    delete declarations.gridArea;
    for (const key of layoutLonghands.gridArea) delete declarations[key];
    delete declarations.justifySelf;
  } else if (
    (declarations.gridArea !== undefined && layoutLonghands.gridArea.some(key => declarations[key] !== undefined)) ||
    (declarations.gridRow !== undefined && layoutLonghands.gridRow.some(key => declarations[key] !== undefined)) ||
    (declarations.gridColumn !== undefined && layoutLonghands.gridColumn.some(key => declarations[key] !== undefined))
  ) {
    // React updates inline styles individually. Use longhands so removing a shorthand
    // during undo/reparenting cannot erase an unchanged line. Leave standalone
    // shorthands intact, including variables which expand to multiple lines.
    Object.assign(declarations, gridLines(resolved));
    delete declarations.gridArea;
    delete declarations.gridRow;
    delete declarations.gridColumn;
  }
  if (!layout) delete declarations.alignSelf;
  if (resolved.columnGap !== undefined || resolved.rowGap !== undefined) {
    declarations.gap = combinedGap(resolved);
    delete declarations.rowGap;
    delete declarations.columnGap;
  }
  const item: StyleValues = {};
  const surface: StyleValues = {};
  const text: StyleValues = {};
  const inner = innerSurfaceTypes.has(node.type);
  const hasText = ownsText(node);
  for (const [property, value] of Object.entries(declarations)) {
    const itemProperty = property.startsWith("--") || itemProperties.has(property) || itemPrefixes.some(prefix => property.startsWith(prefix));
    const glyphProperty = textProperties.has(property) || property.startsWith("font") || property.startsWith("text");
    const target = itemProperty ? item : glyphProperty && hasText ? text : surface;
    // Input text has its own single-line formatting context. Ignore saved
    // multiline declarations here while retaining them in the document.
    if (target === text && node.type === "input" && ["whiteSpace", "wordBreak", "overflowWrap", "hyphens", "lineClamp", "WebkitLineClamp", "textWrap", "textWrapMode", "textWrapStyle"].includes(property)) continue;
    Object.assign(target, { [property]: value });
  }
  if (typeof surface.backgroundImage === "string" && /^(?:https?:\/\/|\/)/i.test(surface.backgroundImage)) {
    surface.backgroundImage = normalizeBackgroundImage(surface.backgroundImage);
  }
  if (surface.animationName) surface.animationName = previewAnimationName(node, surface.animationName);
  if (inner) {
    // Pass the parent's 3D context through the editor frame to the painted surface.
    if (parentHasDepth) item.transformStyle = "preserve-3d";
    if (surface.visibility !== undefined) item.visibility = surface.visibility;
    if (item.height !== undefined) surface.height = "100%";
    if (item.width !== undefined) surface.width = "100%";
    if (item.boxSizing !== undefined) surface.boxSizing = item.boxSizing;
  }
  return { itemStyle: inner ? item : { ...item, ...surface }, surfaceStyle: surface, textStyle: text, objectFit, objectPosition };
}
