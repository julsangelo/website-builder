import type { CSSProperties } from "react";
import { boxParts, clearStyleLonghands, gapAxis, gridLines, sideShorthands, styleLonghands } from "./builder-layout.ts";
import type { Breakpoint, EditorNode } from "./builder-document.ts";

export type StyleValues = CSSProperties & Partial<Record<`--${string}`, string | number>>;
const separators = {
  transform: " ", filter: " ", backdropFilter: " ",
  backgroundImage: ", ", backgroundBlendMode: ", ", backgroundSize: ", ", backgroundPosition: ", ",
  backgroundRepeat: ", ", backgroundAttachment: ", ", boxShadow: ", ", maskImage: ", ",
  maskMode: ", ", maskSize: ", ", maskRepeat: ", ", maskComposite: ", ", transition: ", ", animationName: ", ",
} as const;

export type StyleDeclarations = {
  [K in keyof StyleValues]?: StyleValues[K] | (K extends keyof typeof separators ? readonly string[] : never);
};
export type SelectorState = "hover" | "active" | "focus" | "focus-visible";
export type RuleConditions = {
  state?: SelectorState;
  colorScheme?: "light" | "dark";
  contrast?: "more" | "less";
  container?: { nodeId: string; axis: "inline" | "block"; min?: number; max?: number };
};
export type StyleRule = { breakpoint: Breakpoint; when: RuleConditions; styles: StyleDeclarations };
export type StyleEnvironment = {
  states?: readonly SelectorState[];
  colorScheme?: RuleConditions["colorScheme"];
  contrast?: RuleConditions["contrast"];
  // Only eligible ancestor containers, measured in unscaled CSS pixels.
  containers?: ReadonlyMap<string, { inline: number; block?: number }>;
};
export type KeyframeDefinition = {
  name: string;
  stops: { offset: number; styles: Record<string, string> }[];
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validConditions(value: unknown): value is RuleConditions {
  if (!record(value) || Object.keys(value).some(key => !["state", "colorScheme", "contrast", "container"].includes(key))) return false;
  const { state, colorScheme, contrast, container } = value;
  if (state !== undefined && (typeof state !== "string" || !["hover", "active", "focus", "focus-visible"].includes(state))) return false;
  if (colorScheme !== undefined && colorScheme !== "dark" && colorScheme !== "light") return false;
  if (contrast !== undefined && contrast !== "more" && contrast !== "less") return false;
  if (container === undefined) return true;
  if (!record(container) || Object.keys(container).some(key => !["nodeId", "axis", "min", "max"].includes(key))
    || typeof container.nodeId !== "string" || !container.nodeId
    || container.axis !== "inline" && container.axis !== "block") return false;
  const { min, max } = container;
  return (min === undefined || typeof min === "number" && Number.isFinite(min) && min >= 0)
    && (max === undefined || typeof max === "number" && Number.isFinite(max) && max >= 0)
    && (min === undefined || max === undefined || min <= max);
}

export function validKeyframes(definition: unknown): definition is KeyframeDefinition {
  if (!record(definition)) return false;
  const { name, stops } = definition;
  return typeof name === "string" && Array.isArray(stops) && /^[a-zA-Z_][\w-]*$/.test(name) && !/^(none|initial|inherit|unset|revert|revert-layer|default)$/i.test(name)
    && stops[0]?.offset === 0 && stops.at(-1)?.offset === 100
    && stops.every((stop, i) => record(stop) && typeof stop.offset === "number" && Number.isFinite(stop.offset)
      && (!i || stop.offset > stops[i - 1].offset) && record(stop.styles) && Object.values(stop.styles).every(value => typeof value === "string"));
}

export function conditionsKey({ state, colorScheme, contrast, container }: RuleConditions = {}) {
  return JSON.stringify([state, colorScheme, contrast, container?.nodeId, container?.axis, container?.min, container?.max]);
}

export function conditionsMatch(when: RuleConditions, env: StyleEnvironment) {
  if (when.state && !env.states?.includes(when.state)) return false;
  if (when.colorScheme && when.colorScheme !== env.colorScheme || when.contrast && when.contrast !== env.contrast) return false;
  if (!when.container) return true;
  const { nodeId, axis, min, max } = when.container;
  const size = env.containers?.get(nodeId)?.[axis];
  return size !== undefined && size >= (min ?? 0) && size <= (max ?? Infinity);
}

function specificity({ colorScheme, contrast, container }: RuleConditions) {
  return Number(!!colorScheme) + Number(!!contrast) + Number(!!container);
}

export function validOrderedValue(property: string, value: unknown): value is string[] {
  return Object.hasOwn(separators, property) && Array.isArray(value) && value.length > 0
    && value.every((entry) => typeof entry === "string" && entry.trim() !== "");
}

function cssValues(styles: StyleDeclarations): StyleValues {
  return Object.fromEntries(Object.entries(styles).map(([property, value]) =>
    [property, typeof value === "object" ? value.join(separators[property as keyof typeof separators]) : value]));
}

const containerStyleDefaults: Record<string, StyleValues> = {
  "split-content": { justifyContent: "center" },
  "preset-card": { display: "grid", gap: "0.75rem", alignContent: "start" },
  "preset-footer-navigation": { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "1rem" },
  "preset-form": { display: "grid", gap: "0.75rem" },
  "preset-links": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "1rem" },
  "preset-quote": { display: "grid", gap: "1rem" },
  "preset-stat": { display: "grid", gap: "0.5rem" },
};

type Layer = { source: Breakpoint | "default"; when?: RuleConditions; styles: StyleValues };

function styleLayers(node: EditorNode, breakpoint: Breakpoint, env: StyleEnvironment): Layer[] {
  const appearance = node.metadata?.appearance;
  const defaults = node.type === "section" && node.metadata?.preset === "navigation"
    ? { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" } as const
    : typeof appearance === "string" && Object.hasOwn(containerStyleDefaults, appearance)
      ? containerStyleDefaults[appearance] : {};
  const frameDefaults: StyleValues = node.type === "image" ? { display: "flex", flexDirection: "column" }
    : node.type === "button" && appearance !== "preset-button" ? { display: "inline-flex" } : {};
  const layers: Layer[] = [{ source: "default", styles: { ...frameDefaults, ...defaults } }];
  for (const source of ["base", "tablet", "mobile"] as const) {
    const plain = node.styles[source];
    if (plain) layers.push({ source, styles: cssValues(plain) });
    const rules = node.rules?.filter(rule => rule.breakpoint === source && conditionsMatch(rule.when, env));
    // Stable sort retains saved order for equally specific matching rules.
    rules?.sort((a, b) => Number(!!a.when.state) - Number(!!b.when.state) || specificity(a.when) - specificity(b.when));
    for (const rule of rules ?? []) layers.push({ source, when: rule.when, styles: cssValues(rule.styles) });
    if (source === breakpoint) break;
  }
  return layers;
}

export function resolveStyles(node: EditorNode, breakpoint: Breakpoint, env: StyleEnvironment = {}): StyleValues {
  const result: StyleValues = {};
  for (const { styles } of styleLayers(node, breakpoint, env)) {
    clearStyleLonghands(result, styles);
    Object.assign(result, styles);
  }
  return result;
}

export function resolveStyleProperty(node: EditorNode, breakpoint: Breakpoint, property: keyof StyleValues,
  env: StyleEnvironment = {}, editing?: RuleConditions) {
  type Value = { source: Layer["source"]; when?: RuleConditions; value: StyleValues[typeof property] };
  let current: Value = { source: "default", value: undefined };
  let fallback = current;
  let local = false;
  for (const layer of styleLayers(node, breakpoint, env)) {
    const boxShorthand = sideShorthands.find(shorthand => (styleLonghands[shorthand] as readonly string[]).includes(property));
    if (boxShorthand) {
      const index = (styleLonghands[boxShorthand] as readonly string[]).indexOf(property);
      const value = layer.styles[property] ?? boxParts(boxShorthand, layer.styles[boxShorthand])?.[index];
      if (value !== undefined || layer.styles[boxShorthand] !== undefined) {
        current = { source: layer.source, ...(layer.when && { when: layer.when }), value };
        if (value !== undefined && layer.source === breakpoint && conditionsKey(layer.when) === conditionsKey(editing)) local = true;
        else fallback = current;
      }
      continue;
    }
    let shorthandValue;
    if ((property === "rowGap" || property === "columnGap") && layer.styles.gap !== undefined) {
      shorthandValue = gapAxis(layer.styles.gap, property);
    }
    if ((property === "gridRow" || property === "gridColumn") && layer.styles.gridArea !== undefined) {
      const lines = gridLines({ gridArea: layer.styles.gridArea });
      const start = lines[`${property}Start`];
      const end = lines[`${property}End`];
      shorthandValue = start === end ? String(start) : `${start} / ${end}`;
    }
    if (shorthandValue !== undefined) {
      current = { source: layer.source, ...(layer.when && { when: layer.when }), value: shorthandValue };
      fallback = current;
    }
    if (!Object.hasOwn(layer.styles, property)) continue;
    current = { source: layer.source, ...(layer.when && { when: layer.when }), value: layer.styles[property] };
    if (layer.source === breakpoint && conditionsKey(layer.when) === conditionsKey(editing)) local = true;
    else fallback = current;
  }
  return local ? { current, resetTo: fallback } : { current };
}
