import type { StyleDeclarations, StyleValues } from "./builder-styles.ts";

// A later shorthand replaces earlier longhands at the same scope and across breakpoints.
export const layoutLonghands = {
  gap: ["rowGap", "columnGap"],
  gridArea: ["gridRow", "gridColumn", "gridRowStart", "gridRowEnd", "gridColumnStart", "gridColumnEnd"],
  gridRow: ["gridRowStart", "gridRowEnd"],
  gridColumn: ["gridColumnStart", "gridColumnEnd"],
} as const;

export function clearLayoutLonghands(styles: StyleDeclarations, updates: StyleDeclarations) {
  for (const [property, longhands] of Object.entries(layoutLonghands)) {
    if (updates[property as keyof typeof layoutLonghands] !== undefined) {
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
