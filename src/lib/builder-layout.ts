import type { StyleDeclarations, StyleValues } from "./builder-styles.ts";

// A later shorthand replaces earlier longhands at the same scope and across breakpoints.
export const layoutLonghands = {
  gap: ["rowGap", "columnGap"],
  margin: ["marginTop", "marginRight", "marginBottom", "marginLeft"],
  padding: ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"],
  inset: ["top", "right", "bottom", "left"],
  overflow: ["overflowX", "overflowY"],
  gridArea: ["gridRow", "gridColumn", "gridRowStart", "gridRowEnd", "gridColumnStart", "gridColumnEnd"],
  gridRow: ["gridRowStart", "gridRowEnd"],
  gridColumn: ["gridColumnStart", "gridColumnEnd"],
} as const;

export const borderLonghands = {
  borderWidth: ["borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth"],
  borderStyle: ["borderTopStyle", "borderRightStyle", "borderBottomStyle", "borderLeftStyle"],
  borderColor: ["borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor"],
  borderRadius: ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"],
} as const;

export const styleLonghands = { ...layoutLonghands, ...borderLonghands };
export const boxShorthands = ["margin", "padding", "inset", "overflow"] as const;
export const sideShorthands = [...boxShorthands, "borderWidth", "borderStyle", "borderColor", "borderRadius"] as const;

export function boxParts(property: typeof sideShorthands[number], value: StyleValues[typeof property]): (string | number)[] | undefined {
  if (typeof value === "number") return styleLonghands[property].map(() => value);
  if (!value?.trim()) return;
  // Spaces inside functions (including var() fallbacks) belong to the same value.
  const tokens: string[] = [];
  const input = value.trim();
  let axisSeparator = -1;
  let depth = 0;
  let start = 0;
  for (let index = 0; index < input.length; index++) {
    const character = input[index];
    if (character === "(") depth++;
    if (character === ")") depth--;
    if (!depth && property === "borderRadius" && character === "/") {
      if (axisSeparator >= 0) return;
      axisSeparator = index;
    } else if (!depth && /\s/.test(character)) {
      if (start < index) tokens.push(input.slice(start, index));
      start = index + 1;
    }
  }
  if (axisSeparator >= 0) {
    const horizontal = boxParts("borderRadius", input.slice(0, axisSeparator));
    const vertical = boxParts("borderRadius", input.slice(axisSeparator + 1));
    return horizontal && vertical ? horizontal.map((size, index) => `${size} ${vertical[index]}`) : undefined;
  }
  tokens.push(input.slice(start));
  if (tokens.length > styleLonghands[property].length) return;
  const [top, right = top, bottom = top, left = right] = tokens;
  if (tokens.length === 1 && /^(?:var|env)\(/i.test(top)) return;
  return property === "overflow" ? [top, right] : [top, right, bottom, left];
}

export function resetBoxSides(styles: StyleDeclarations, properties: readonly (keyof StyleValues)[]) {
  let changed = false;
  for (const shorthand of sideShorthands) {
    const keys = styleLonghands[shorthand];
    if (properties.includes(shorthand) || !keys.some(key => properties.includes(key))) continue;
    const values = boxParts(shorthand, styles[shorthand]);
    if (!values) continue;
    keys.forEach((key, index) => {
      if (styles[key] === undefined && !properties.includes(key)) Object.assign(styles, { [key]: values[index] });
    });
    delete styles[shorthand];
    changed = true;
  }
  return changed;
}

export function clearStyleLonghands(styles: StyleDeclarations, updates: StyleDeclarations) {
  for (const [property, longhands] of Object.entries(styleLonghands)) {
    if (updates[property as keyof typeof styleLonghands] !== undefined) {
      for (const key of longhands) delete styles[key];
    }
  }
}

export function gapAxis(gap: StyleValues["gap"], axis: "rowGap" | "columnGap") {
  if (typeof gap !== "string") return gap;
  const value = gap.trim();
  let depth = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    else if (value[i] === ")") depth--;
    else if (!depth && /\s/.test(value[i])) {
      return axis === "rowGap" ? value.slice(0, i) : value.slice(i).trim();
    }
  }
  return value;
}

export function combinedGap(style: StyleValues) {
  if (style.columnGap === undefined && style.rowGap === undefined) return style.gap;
  const cssLength = (value: StyleValues["gap"]) => typeof value === "number" ? value + "px" : value ?? "normal";
  const row = cssLength(style.rowGap ?? gapAxis(style.gap, "rowGap"));
  const column = cssLength(style.columnGap ?? gapAxis(style.gap, "columnGap"));
  return row === column ? row : row + " " + column;
}

// A missing grid line repeats a custom identifier. Numeric lines and spans default to auto.
function implicitLine(line: string) {
  return /^[-_\p{L}][\w\p{L}-]*$/u.test(line) ? line : "auto";
}

export function gridLines(style: StyleValues) {
  const [r, c = implicitLine(r), re = implicitLine(r), ce = implicitLine(c)] = String(style.gridArea ?? "auto").split(/\s*\/\s*/);
  const [row, rowEnd = implicitLine(row)] = style.gridRow === undefined ? [r, re] : String(style.gridRow).split(/\s*\/\s*/);
  const [column, columnEnd = implicitLine(column)] = style.gridColumn === undefined ? [c, ce] : String(style.gridColumn).split(/\s*\/\s*/);
  return {
    gridRowStart: style.gridRowStart ?? row, gridRowEnd: style.gridRowEnd ?? rowEnd,
    gridColumnStart: style.gridColumnStart ?? column, gridColumnEnd: style.gridColumnEnd ?? columnEnd,
  };
}
