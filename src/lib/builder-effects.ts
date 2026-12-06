import { paintColorCss, readPaintColor, splitCssFunctions, splitCssList, splitCssTokens, type PaintColor } from "./builder-fills.ts";
import { boxParts } from "./builder-layout.ts";
import type { StyleDeclarations, StyleValues } from "./builder-styles.ts";

const wholeValue = /^(?:none|initial|inherit|unset|revert|revert-layer)$/i;

export function effectEntries(value: string | undefined, separator: "comma" | "space" = "comma") {
  if (!value || wholeValue.test(value.trim())) return [];
  return separator === "space" ? splitCssFunctions(value) : splitCssList(value);
}

type Shadow = {
  type: "outer" | "inset";
  x: string;
  y: string;
  blur: string;
  spread: string;
  color: PaintColor;
};

export const defaultShadow: Shadow = {
  type: "outer", x: "0px", y: "12px", blur: "28px", spread: "-8px",
  color: { color: "#322118", alpha: 22 },
};

const length = /^(?:[+-]?(?:\d+\.?\d*|\.\d+)[a-z]+|[+-]?0|(?:calc|min|max|clamp)\(.+\))$/i;

export function readShadow(value: string): Shadow | undefined {
  const parts = splitCssTokens(value);
  const inset = parts.findIndex(part => /^inset$/i.test(part));
  if (inset >= 0) parts.splice(inset, 1);
  const colorIndex = parts.findIndex(part => !length.test(part));
  const color = colorIndex >= 0 ? parts.splice(colorIndex, 1)[0] : "currentColor";
  if (parts.length < 2 || parts.length > 4 || parts.some(part => !length.test(part))) return;
  const [x, y, blur = "0px", spread = "0px"] = parts;
  return { type: inset >= 0 ? "inset" : "outer", x, y, blur, spread, color: readPaintColor(color) };
}

export function shadowCss({ type, x, y, blur, spread, color }: Shadow) {
  return `${type === "inset" ? "inset " : ""}${x} ${y} ${blur} ${spread} ${paintColorCss(color)}`;
}

export const filterDefaults = { blur: "12px", saturate: "120%" } as const;
export type FilterType = keyof typeof filterDefaults;

export function readFilter(value: string) {
  const match = value.match(/^(blur|saturate)\(([\s\S]*)\)$/i);
  if (!match) return;
  const type = match[1].toLowerCase() as FilterType;
  return { type, amount: match[2].trim() || (type === "blur" ? "0px" : "100%") };
}

export function readInset(value: string) {
  const match = value.match(/^inset\(([\s\S]*)\)$/i);
  if (!match) return;
  const parts = splitCssTokens(match[1]);
  const roundIndex = parts.findIndex(part => part.toLowerCase() === "round");
  const sides = boxParts("inset", (roundIndex < 0 ? parts : parts.slice(0, roundIndex)).join(" "));
  if (sides) return { sides: sides.map(String), round: roundIndex < 0 ? "0px" : parts.slice(roundIndex + 1).join(" ") };
}

export const maskDefaults = { maskMode: "match-source", maskSize: "auto", maskRepeat: "repeat", maskComposite: "add" } as const;
export const maskProperties = ["maskImage", "maskMode", "maskSize", "maskRepeat", "maskComposite"] as const;
const maskSettings = ["maskMode", "maskSize", "maskRepeat", "maskComposite"] as const;
export type Mask = { maskImage: string } & Record<typeof maskSettings[number], string>;

export function readMasks(styles: StyleValues): Mask[] {
  const lists = maskSettings.map(property => splitCssList(String(styles[property] ?? "")));
  return effectEntries(styles.maskImage).map((maskImage, index) => {
    const mask: Mask = { maskImage, ...maskDefaults };
    maskSettings.forEach((property, i) => {
      const values = lists[i];
      mask[property] = values[index % values.length] ?? maskDefaults[property];
    });
    return mask;
  });
}

export function maskDeclarations(masks: Mask[]): StyleDeclarations {
  if (!masks.length) return { maskImage: "none", ...maskDefaults };
  return {
    maskImage: masks.map(mask => mask.maskImage),
    maskMode: masks.map(mask => mask.maskMode),
    maskSize: masks.map(mask => mask.maskSize),
    maskRepeat: masks.map(mask => mask.maskRepeat),
    maskComposite: masks.map(mask => mask.maskComposite),
  };
}
