import type { StyleDeclarations, StyleValues } from "./builder-styles.ts";

export const backgroundLayerDefaults = {
  backgroundSize: "auto",
  backgroundPosition: "0% 0%",
  backgroundRepeat: "repeat",
  backgroundAttachment: "scroll",
  backgroundBlendMode: "normal",
} as const;
type LayerProperty = keyof typeof backgroundLayerDefaults;
const layerProperties = Object.keys(backgroundLayerDefaults) as LayerProperty[];
export const fillProperties = ["backgroundImage", "backgroundColor", ...layerProperties] as const;

export type PaintColor = { color: string; alpha: number; original?: string };
export type GradientStop = PaintColor & { position: number };
type Paint = { type: "solid"; color: PaintColor }
  | { type: "gradient"; angle: number; stops: GradientStop[] }
  | { type: "image"; source: string }
  | { type: "custom"; value: string };
export type Fill = Paint & Partial<Record<LayerProperty, string>>;

export function normalizeBackgroundImage(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const url = value.match(/^url\(\s*(?:"([^"]+)"|'([^']+)'|([^"'()]+))\s*\)$/i);
  const source = (url?.[1] ?? url?.[2] ?? url?.[3] ?? value).trim();
  if (/[\s"'<>;{}\\]/.test(source)) return;
  if (!/^\/(?!\/)/.test(source) && !(/^https?:\/\//i.test(source) && URL.canParse(source))) return;
  return `url("${source}")`;
}

// A comma inside a CSS function or quoted URL is part of that layer.
export function splitCssList(value = "") {
  return splitCss(value, ",");
}

export function splitCssTokens(value: string) {
  return splitCss(value.trim()).filter(Boolean);
}

export function splitCssFunctions(value: string) {
  return splitCss(value.trim(), undefined, true).filter(Boolean);
}

function splitCss(value: string, delimiter?: ",", splitAfterFunction = false) {
  const entries: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (char === "\\") index++;
    else if (quote) {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") {
      depth--;
      if (splitAfterFunction && depth === 0) {
        entries.push(value.slice(start, index + 1).trim());
        start = index + 1;
      }
    }
    else if (depth === 0 && (delimiter ? char === delimiter : /\s/.test(char))) {
      entries.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  return value ? [...entries, value.slice(start).trim()] : [];
}

export function readPaintColor(value: string): PaintColor {
  if (value.toLowerCase() === "transparent") return { color: "#000000", alpha: 0 };
  const relative = value.match(/^color\(from (.+) srgb r g b \/ ([\d.]+)%\)$/);
  if (relative) return { color: relative[1], alpha: Number(relative[2]) };
  const hex = value.match(/^#([a-f\d]{3}|[a-f\d]{6})([a-f\d]{1,2})$/i);
  if (hex && hex[1].length === hex[2].length * 3) {
    const alpha = parseInt(hex[2].length === 1 ? hex[2].repeat(2) : hex[2], 16) * 100 / 255;
    return { color: `#${hex[1]}`, alpha: Number(alpha.toFixed(2)), original: value };
  }
  const functional = value.match(/^((?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(.+)\s*\/\s*([\d.]+%?)\)$/i)
    ?? value.match(/^((?:rgb|hsl)a?\([^,]+,[^,]+,[^,]+),\s*([\d.]+%?)\)$/i);
  if (functional) {
    const alpha = parseFloat(functional[2]) * (functional[2].endsWith("%") ? 1 : 100);
    return { color: functional[1].trimEnd() + ")", alpha: Math.min(100, alpha), original: value };
  }
  return { color: value, alpha: 100 };
}

export function paintColorCss({ color, alpha, original }: PaintColor) {
  return original ?? (alpha === 100 ? color : `color(from ${color} srgb r g b / ${alpha}%)`);
}

export function gradientCss(angle: number, stops: GradientStop[]) {
  return `linear-gradient(${angle}deg, ${stops.map(stop => `${paintColorCss(stop)} ${stop.position}%`).join(", ")})`;
}

export function paintFromImage(value: string): Paint {
  const source = normalizeBackgroundImage(value);
  if (source) return { type: "image", source };
  const gradient = value.match(/^linear-gradient\(([\s\S]*)\)$/i);
  if (gradient) {
    const parts = splitCssList(gradient[1]);
    if (parts.length === 2 && parts[0] === parts[1]) return { type: "solid", color: readPaintColor(parts[0]) };
    const angle = parts[0]?.match(/^(-?(?:\d+\.?\d*|\.\d+))deg$/i);
    const stops: GradientStop[] = [];
    for (const part of parts.slice(1)) {
      const stop = part.match(/^(.+)\s+([\d.]+)%$/);
      const position = Number(stop?.[2]);
      if (!stop || !Number.isFinite(position) || position < (stops.at(-1)?.position ?? 0) || position > 100) break;
      stops.push({ ...readPaintColor(stop[1].trimEnd()), position });
    }
    if (angle && stops.length >= 2 && stops.length === parts.length - 1) {
      return { type: "gradient", angle: Number(angle[1]), stops };
    }
  }
  return { type: "custom", value };
}

export function fillImageCss(fill: Fill) {
  switch (fill.type) {
    case "image": return fill.source;
    case "gradient": return gradientCss(fill.angle, fill.stops);
    case "solid": {
      const color = paintColorCss(fill.color);
      return `linear-gradient(${color}, ${color})`;
    }
    case "custom": return fill.value;
  }
}

export function readFills(styles: StyleValues): Fill[] {
  const lists = layerProperties.map(property => splitCssList(String(styles[property] ?? "")));
  const images = normalizeBackgroundImage(styles.backgroundImage);
  const fills: Fill[] = styles.backgroundImage === "none" ? [] : (images ? [images] : splitCssList(styles.backgroundImage)).map((value, index) => {
    const fill: Fill = paintFromImage(value);
    layerProperties.forEach((property, i) => {
      const values = lists[i];
      if (values.length) fill[property] = values[index % values.length];
    });
    return fill;
  });
  if (styles.backgroundColor && styles.backgroundColor !== "transparent") {
    fills.push({ type: "solid", color: readPaintColor(styles.backgroundColor) });
  }
  return fills;
}

export function fillDeclarations(fills: Fill[], previous: StyleValues): StyleDeclarations {
  const bottom = fills.at(-1);
  // Keep the bottom solid as CSS background-color when it can act as the base.
  // Higher solids use a constant gradient so they can move and blend like other paints.
  const base = bottom?.type === "solid" && (!bottom.backgroundBlendMode || bottom.backgroundBlendMode === "normal")
    && layerProperties.every(property => bottom[property] === undefined || bottom[property] === backgroundLayerDefaults[property]) ? bottom : undefined;
  const layers = base ? fills.slice(0, -1) : fills;
  const declarations: StyleDeclarations = { backgroundImage: layers.length ? layers.map(fillImageCss) : "none" };
  if (base || previous.backgroundColor !== undefined) declarations.backgroundColor = base ? paintColorCss(base.color) : "transparent";
  for (const property of layerProperties) {
    if (previous[property] === undefined && layers.every(fill => fill[property] === undefined)) continue;
    declarations[property] = layers.length ? layers.map(fill => fill[property] ?? backgroundLayerDefaults[property]) : backgroundLayerDefaults[property];
  }
  return declarations;
}
