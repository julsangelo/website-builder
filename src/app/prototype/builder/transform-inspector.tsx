import { useId } from "react";

import { isContainer, resolveStyles, type Breakpoint, type EditorNode, type StyleValues } from "@/lib/builder-document";
import { splitCssFunctions, splitCssList, splitCssTokens } from "@/lib/builder-fills";
import type { StyleDeclarations } from "@/lib/builder-styles";
import { FillSelect } from "./fills-inspector";
import { AddEntryMenu, OrderedStyleList } from "./ordered-style-list";
import { useStyleEnvironment } from "./preview-conditions";
import { CssValueInput, InspectorField, StyleInspectorSection } from "./style-inspector-controls";

const operations = {
  translate: { label: "Translate X / Y", axes: ["Translate X", "Translate Y"], defaults: ["0px", "0px"], unit: "px" },
  translateZ: { label: "Translate Z", axes: ["Translate Z"], defaults: ["0px"], unit: "px" },
  scale: { label: "Scale X / Y", axes: ["Scale X", "Scale Y"], defaults: ["1", "1"], unit: "" },
  rotateX: { label: "Rotate X", axes: ["Rotate X"], defaults: ["0deg"], unit: "deg" },
  rotateY: { label: "Rotate Y", axes: ["Rotate Y"], defaults: ["0deg"], unit: "deg" },
  rotateZ: { label: "Rotate Z", axes: ["Rotate Z"], defaults: ["0deg"], unit: "deg" },
  skew: { label: "Skew X / Y", axes: ["Skew X", "Skew Y"], defaults: ["0deg", "0deg"], unit: "deg" },
};
type Operation = keyof typeof operations;
type EditableEntry = { kind: Operation; name: string; values: string[] };
const kinds = Object.keys(operations) as Operation[];
const number = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const length = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)[a-z]*$/i;
const wholeTransform = /^(inherit|initial|unset|revert|revert-layer)$/i;
const pairs = "grid grid-cols-2 gap-2";

function readEntry(entry: string): EditableEntry | undefined {
  const match = /^([a-z][\da-z]*)\(([\s\S]*)\)$/i.exec(entry);
  if (!match) return;
  const name = match[1].toLowerCase();
  const args = splitCssList(match[2]);
  const kind = kinds.find(key => key.toLowerCase() === name);
  if (kind) {
    const { defaults } = operations[kind];
    if (args.length > defaults.length || args.some(arg => !arg)) return;
    const values = defaults.map((value, index) => args[index] ?? (kind === "scale" ? args[0] : value));
    return { kind, name: kind, values };
  }
  if (name === "rotate" && args.length === 1) return { kind: "rotateZ", name: "rotate", values: args };
  if (args.length === 3 && (name === "translate3d" || name === "scale3d")) {
    return { kind: name === "translate3d" ? "translate" : "scale", name, values: args };
  }
  const axis = /^(translate|scale|skew)(x|y)$/.exec(name);
  if (axis && args.length === 1 && args[0]) {
    const kind = axis[1] as "translate" | "scale" | "skew";
    return { kind, name: kind, values: operations[kind].defaults.with(axis[2] === "x" ? 0 : 1, args[0]) };
  }
}

function transformFunction(name: string, values: string[]) {
  return `${name}(${values.join(", ")})`;
}

function transformValue(value: string, unit: string) {
  if (unit === "" && value.endsWith("%") && number.test(value.slice(0, -1))) return String(Number(value.slice(0, -1)) / 100);
  if (unit === "deg" && value.endsWith("°") && number.test(value.slice(0, -1))) return value.slice(0, -1) + unit;
  if (number.test(value)) return Number.isFinite(Number(value)) ? value + unit : undefined;
  if (value && splitCssTokens(value).length === 1 && splitCssList(value).length === 1) return value;
}

function TransformValue({ label, source, value, normalize, onChange }: {
  label: string;
  source: string;
  value: string;
  normalize: (value: string) => string | undefined;
  onChange: (entry: string) => void;
}) {
  const id = useId();
  return <div className="grid min-w-0 content-start gap-1" data-style-field={label} data-properties="transform">
    <label className="text-xs text-zinc-700" htmlFor={id}>{label}</label>
    <CssValueInput id={id} property="transform" value={source} displayValue={value} normalize={normalize}
      hint={`Enter a valid value for ${label.toLowerCase()}.`} onChange={onChange} />
  </div>;
}

const originOptions = [
  { value: "center", label: "Center" }, { value: "top", label: "Top" }, { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" }, { value: "right", label: "Right" },
  { value: "left top", label: "Top left" }, { value: "right top", label: "Top right" },
  { value: "left bottom", label: "Bottom left" }, { value: "right bottom", label: "Bottom right" },
];

export function TransformInspector({ node, breakpoint, onChange, onReset }: {
  node: EditorNode;
  breakpoint: Breakpoint;
  onChange: (styles: StyleDeclarations) => void;
  onReset: (property: keyof StyleValues) => void;
}) {
  const id = useId();
  const styles = resolveStyles(node, breakpoint, useStyleEnvironment(node.id));
  const entries = styles.transform && styles.transform.trim().toLowerCase() !== "none" ? splitCssFunctions(styles.transform) : [];
  const parsed = entries.map(readEntry);
  const hasGlobalValue = entries.some(entry => wholeTransform.test(entry));
  const controlsChildren = isContainer(node.type);
  const commit = (next: string[]) => onChange({ transform: next.length ? next : "none" });
  const edit = (index: number, entry: string) => commit(index < 0 ? [...entries, entry] : entries.with(index, entry));

  function compact(kind: Operation, label: string, axis = 0) {
    const matches = parsed.flatMap((entry, index) => entry?.kind === kind ? [{ entry, index }] : []);
    if (hasGlobalValue || matches.length > 1) {
      return <div className="min-w-0 text-xs text-zinc-700" data-style-field={label} data-properties="transform">
        {label}<p className="mt-1 rounded-lg border border-input px-2 py-1.5" title="Edit entries in 2D & 3D transforms">Mixed</p>
      </div>;
    }
    const index = matches[0]?.index ?? -1;
    const { name, values } = matches[0]?.entry ?? { name: kind, values: operations[kind].defaults };
    const uniform = kind === "scale";
    let display = values[axis];
    if (uniform && values[0] !== values[1]) display = "Mixed";
    else if (uniform && number.test(display) && Number.isFinite(Number(display) * 100)) {
      display = `${Number((Number(display) * 100).toPrecision(15))}%`;
    }
    return <TransformValue label={label} source={entries[index] ?? ""} value={display}
      normalize={input => {
        const value = transformValue(input, operations[kind].unit);
        if (value !== undefined) return transformFunction(name, uniform ? [value, value, ...values.slice(2)] : values.with(axis, value));
      }} onChange={entry => edit(index, entry)} />;
  }

  return <StyleInspectorSection title="Transform" shortcut="Paint">
    <InspectorField label="Transform sequence" properties={["transform"]} node={node} breakpoint={breakpoint} onReset={() => onReset("transform")}>
      <div className="flex flex-col gap-2">
        <details className="peer order-last min-w-0" data-expanded-controls>
          <summary className="cursor-pointer rounded py-1 text-xs font-medium text-zinc-700 focus-visible:outline-ring">2D &amp; 3D transforms</summary>
          <div className="mt-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-600">{entries.length ? "Reorder entries to change the result." : "No transforms"}</p>
              {!hasGlobalValue && <AddEntryMenu label="Add transform" items={kinds.map(kind => ({
                label: operations[kind].label,
                add: () => edit(-1, transformFunction(kind, operations[kind].defaults)),
              }))} />}
            </div>
            <OrderedStyleList name="Transform" entries={entries} onChange={commit}>
              {(source, index, change) => {
                const entry = parsed[index];
                if (!entry) return <p className="break-all text-xs text-zinc-600">{source}</p>;
                const { axes, unit } = operations[entry.kind];
                const labels = entry.name === "translate3d" ? [...axes, "Translate Z"] : axes;
                return <div className={labels.length > 1 ? pairs : undefined}>
                  {labels.map((label, axis) => <TransformValue key={label} label={label} source={source} value={entry.values[axis]}
                    normalize={input => {
                      const value = transformValue(input, unit);
                      if (value !== undefined) return transformFunction(entry.name, entry.values.with(axis, value));
                    }} onChange={change} />)}
                </div>;
              }}
            </OrderedStyleList>
            <InspectorField label="Exact origin" id={`${id}-origin`} properties={["transformOrigin"]} node={node} breakpoint={breakpoint}
              onReset={() => onReset("transformOrigin")}>
              <CssValueInput id={`${id}-origin`} property="transformOrigin" value={styles.transformOrigin ?? "center"}
                hint="Enter an anchor or coordinates, such as 25% 75% or left top."
                onChange={transformOrigin => onChange({ transformOrigin })} />
            </InspectorField>
            <InspectorField label="Backface visibility" properties={["backfaceVisibility"]} node={node} breakpoint={breakpoint}
              onReset={() => onReset("backfaceVisibility")}>
              <FillSelect label="Backface" value={styles.backfaceVisibility ?? "visible"} options={["visible", "hidden"]}
                onChange={value => onChange({ backfaceVisibility: value === "hidden" ? "hidden" : "visible" })} />
            </InspectorField>
            {controlsChildren && <InspectorField label="Child depth" properties={["transformStyle"]} node={node} breakpoint={breakpoint}
              onReset={() => onReset("transformStyle")}>
              <FillSelect label="3D children" value={styles.transformStyle ?? "flat"}
                options={[{ value: "flat", label: "Flat" }, { value: "preserve-3d", label: "Preserve 3D" }]}
                onChange={value => onChange({ transformStyle: value === "preserve-3d" ? "preserve-3d" : "flat" })} />
            </InspectorField>}
          </div>
        </details>
        <div className={pairs + " peer-open:hidden"} data-compact-controls>
          {compact("rotateZ", "Rotate")}{compact("scale", "Scale")}
          {compact("translate", "Translate X")}{compact("translate", "Translate Y", 1)}
          {compact("skew", "Skew X")}{compact("skew", "Skew Y", 1)}
        </div>
      </div>
    </InspectorField>
    <div className={controlsChildren ? pairs : undefined}>
      <InspectorField label="Transform origin" properties={["transformOrigin"]} node={node} breakpoint={breakpoint} onReset={() => onReset("transformOrigin")}>
        <FillSelect label="Origin" value={String(styles.transformOrigin ?? "center")} options={originOptions}
          onChange={transformOrigin => onChange({ transformOrigin })} />
      </InspectorField>
      {controlsChildren && <InspectorField label="Perspective" id={`${id}-perspective`} properties={["perspective"]} node={node} breakpoint={breakpoint}
        onReset={() => onReset("perspective")}>
        <CssValueInput id={`${id}-perspective`} property="perspective" value={styles.perspective ?? "none"} pixelUnits
          normalize={input => {
            const value = transformValue(input, "px");
            if (value === undefined || wholeTransform.test(value)) return;
            const magnitude = length.exec(value)?.[1];
            if (magnitude === undefined || Number(magnitude) > 0) return value;
          }} hint="Enter none or a positive length, such as 800px."
          onChange={perspective => onChange({ perspective })} />
      </InspectorField>}
    </div>
  </StyleInspectorSection>;
}
