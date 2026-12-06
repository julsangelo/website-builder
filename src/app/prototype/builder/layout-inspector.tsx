import { useContext } from "react";
import { StyleEnvironments } from "./preview-conditions";
import type { StyleEnvironment } from "@/lib/builder-styles";
import { useId, useState, type ReactNode } from "react";
import { ChevronDown, Link2, Unlink2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resolveStyleProperty, resolveStyles, type Breakpoint, type EditorNode, type PageDocument, type StyleValues } from "@/lib/builder-document";
import { boxParts, boxShorthands, combinedGap, gapAxis, layoutLonghands } from "@/lib/builder-layout";
import { canArrange, containerLayout, itemLayout } from "./layout-context";
import { GridAreasField, gridAreaNames } from "./grid-areas-field";
import { AdvancedControls, CssValueInput, InspectorChoices, InspectorField, InspectorNumber, StyleInspectorSection } from "./style-inspector-controls";

const selectClass = "h-8 w-full min-w-0 rounded-lg border border-input bg-zinc-50 px-2 text-xs focus-visible:outline-ring";
const units = ["px", "%", "rem", "em", "vw", "vh"];
const lengthPattern = new RegExp(`^(-?(?:\\d+\\.?\\d*|\\.\\d+))(${units.join("|")})?$`, "i");
const dimensionPattern = /^(-?(?:\d+\.?\d*|\.\d+))(%|px|r?em|r?ex|r?ch|r?cap|r?ic|r?lh|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max)|cm|mm|q|in|pt|pc)$/i;
const sides = [
  { name: "Top", index: 0, position: "col-start-1 col-end-4 row-start-1 mx-auto w-full max-w-28" },
  { name: "Left", index: 3, position: "col-start-1 row-start-2" },
  { name: "Right", index: 1, position: "col-start-3 row-start-2" },
  { name: "Bottom", index: 2, position: "col-start-1 col-end-4 row-start-3 mx-auto w-full max-w-28" },
] as const;
const sizingModes = [
  { value: "fit-content", label: "Fit content", hint: "Size the box around its content" },
  { value: "100%", label: "Fill available space", hint: "Match the available size in the parent" },
  { value: "fixed", label: "Fixed size", hint: "Set an amount and unit" },
  { value: "auto", label: "Auto", hint: "Use the browser’s automatic size" },
] as const;
const arrange = [
  { value: "row", label: "Row", hint: "Place children side by side" },
  { value: "column", label: "Column", hint: "Stack children from top to bottom" },
  { value: "grid", label: "Grid", hint: "Arrange children in columns and rows" },
  { value: "block", label: "Free", hint: "Use the natural flow of each child" },
] as const;
const alignments = [
  { value: "start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "end", label: "End" },
] as const;
const stretch = { value: "stretch", label: "Stretch" } as const;
const distributions = [
  { value: "space-between", label: "Spread out" },
  { value: "space-around", label: "Space around" },
  { value: "space-evenly", label: "Space evenly" },
] as const;
const dimensions = [["minWidth", "Min width"], ["maxWidth", "Max width"], ["minHeight", "Min height"], ["maxHeight", "Max height"]] as const;
const overflowOptions = ["visible", "hidden", "clip", "auto", "scroll"];

type Arrangement = typeof arrange[number]["value"];
type AlignmentProperty = "alignItems" | "justifyContent";

function ExampleChild({ second }: { second?: boolean }) {
  return <span className={`block rounded-sm bg-current ${second ? "min-h-2 min-w-3" : "min-h-1.5 min-w-2"}`} />;
}

function LayoutDiagram({ arrangement, columns = 2, direction, property, value }: {
  arrangement: Arrangement; columns?: number; direction?: StyleValues["flexDirection"];
  property?: AlignmentProperty; value?: string;
}) {
  const grid = arrangement === "grid";
  const distributing = property === "justifyContent";
  const display = grid || arrangement === "block" ? arrangement : "flex";
  const stackInGrid = grid && columns === 1;
  return (
    <span aria-hidden="true" data-layout-diagram={arrangement}
      className="relative h-9 w-full max-w-14 rounded border border-dashed border-zinc-400 p-0.5 text-zinc-600 group-aria-pressed/button:text-orange-700"
      style={{
        display, flexDirection: direction ?? (arrangement === "column" ? "column" : "row"),
        gridTemplateColumns: grid ? distributing
          ? `repeat(${columns}, ${value === "stretch" ? "auto" : "13px"})` : `repeat(${columns}, minmax(0, 1fr))` : undefined,
        gridTemplateRows: grid ? `repeat(${stackInGrid ? 2 : 1}, minmax(0, 1fr))` : undefined,
        justifyContent: distributing ? value : display === "flex" ? "center" : undefined,
        alignItems: property === "alignItems" ? value : "center",
        gap: 2,
      }}>
      {[false, true].map((second) => (
        <span key={String(second)} className={grid ? "grid h-full min-w-0 items-[inherit] justify-items-center rounded-sm bg-zinc-100" : "contents"}>
          <ExampleChild second={second} />
        </span>
      ))}
    </span>
  );
}

function GapDiagram({ vertical }: { vertical: boolean }) {
  return <span aria-hidden="true" data-gap-diagram={vertical ? "vertical" : "horizontal"}
    className={`flex h-8 w-6 shrink-0 items-center justify-center text-zinc-600 ${vertical ? "flex-col" : ""}`}>
    <ExampleChild />
    <span className={vertical ? "h-2 w-2 border-y border-orange-500 bg-orange-100" : "h-2 w-3 border-x border-orange-500 bg-orange-100"} />
    <ExampleChild second />
  </span>;
}

function SizeDiagram({ axis, mode }: { axis: "width" | "height"; mode: typeof sizingModes[number]["value"] }) {
  const vertical = axis === "height";
  const extent = mode === "100%" ? "100%" : mode === "fixed" ? "72%" : "46%";
  return <span aria-hidden="true" data-size-diagram={mode}
    className="flex h-9 w-full max-w-14 items-center justify-center rounded border border-dashed border-zinc-400 p-0.5">
    <span className="relative flex items-center justify-center rounded-sm border border-current bg-orange-100 text-orange-700"
      style={{ width: vertical ? "56%" : extent, height: vertical ? extent : "56%" }}>
      <span className="h-1.5 w-2 rounded-xs bg-current" />
      {mode === "fixed" && <span className={vertical
        ? "absolute inset-y-0 -right-1.5 w-1 border-y border-r border-current"
        : "absolute inset-x-0 -bottom-1.5 h-1 border-x border-b border-current"} />}
    </span>
  </span>;
}

function CustomValue({ value }: { value: string | number }) {
  return <small className="block text-[11px] wrap-anywhere text-zinc-600">Custom · {value}</small>;
}

function length(value: unknown) {
  if (typeof value === "number" || value === "0") return { amount: String(value), unit: "px" };
  const match = typeof value === "string" && value.match(dimensionPattern);
  return match && match[2] ? { amount: String(Number(match[1])), unit: match[2].toLowerCase() } : undefined;
}

function LengthField({ label, value, onChange, property, stacked }: {
  label: string; value: string | number | undefined; property?: Property; stacked?: boolean; onChange: (value: string) => void;
}) {
  const id = useId();
  const parsed = length(value);
  const [preferredUnit, setUnit] = useState("px");
  const unit = parsed?.unit ?? preferredUnit;
  const options = units.includes(unit) ? units : [...units, unit];
  return <div className={`grid min-w-0 gap-1 ${stacked ? "" : "grid-cols-[minmax(0,1fr)_3.25rem]"}`}>
    {property ? <CssValueInput id={id} label={label} property={property} value={value} displayValue={parsed?.amount}
      pixelUnits hint={property.startsWith("margin") ? "Enter a length, percentage, or auto." : "Enter a nonnegative length or percentage."}
      normalize={(text) => /^-?(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) + unit : text} onChange={onChange} />
      : <InspectorNumber label={label} value={parsed?.amount ?? ""} placeholder="Default"
        onChange={(amount) => onChange(amount + unit)} />}
    <select aria-label={label + " unit"} className={selectClass} value={unit} onChange={(event) => {
      setUnit(event.target.value);
      if (parsed) onChange(parsed.amount + event.target.value);
    }}>{options.map((item) => <option key={item}>{item}</option>)}</select>
  </div>;
}

function GapField({ id, label = "Gap amount", value, onChange }: {
  id: string; label?: string; value: string | number | undefined; onChange: (value: string) => void;
}) {
  const match = typeof value === "string" ? value.trim().match(lengthPattern) : null;
  const pixelValue = typeof value === "number" || value === "0" ? String(value) : undefined;
  const amount = match?.[2] ? match[1] : pixelValue;
  const [preferredUnit, setPreferredUnit] = useState("px");
  const unit = match?.[2]?.toLowerCase() ?? (pixelValue === undefined ? preferredUnit : "px");
  const [draft, setDraft] = useState<{ source: typeof value; text: string; invalid: boolean } | null>(null);
  const activeDraft = draft?.source === value ? draft : null;
  const custom = amount === undefined && value !== undefined && value !== "normal";
  const errorId = `${id}-error`;

  return <div className="min-w-0 space-y-1">
    <div className="grid grid-cols-[minmax(0,1fr)_3.25rem] rounded-lg border border-input bg-zinc-50 focus-within:border-ring">
      <Input id={id} aria-label={label} aria-invalid={activeDraft?.invalid || undefined}
        aria-describedby={activeDraft?.invalid ? errorId : undefined}
        className="rounded-r-none border-0 text-xs md:text-xs"
        placeholder={custom ? "Custom" : "Automatic"} spellCheck={false}
        value={activeDraft?.text ?? amount ?? ""} onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDraft(null);
          if (event.key === "Enter" && !activeDraft?.invalid) event.currentTarget.blur();
        }}
        onChange={(event) => {
          const text = event.target.value;
          const input = text.trim().match(lengthPattern);
          const number = Number(input?.[1]);
          if (!input || !Number.isFinite(number) || number < 0) {
            setDraft({ source: value, text, invalid: true });
            return;
          }
          const nextAmount = input[1].replace(/\.$/, "");
          const nextUnit = input[2]?.toLowerCase() ?? unit;
          const next = nextAmount + nextUnit;
          const source = nextAmount === amount && nextUnit === unit ? value : next;
          setDraft(input[2] ? null : { source, text, invalid: false });
          if (source !== value) onChange(next);
        }} />
      <select aria-label={label + " unit"}
        className="min-w-0 rounded-r-lg border-l border-input bg-transparent px-1.5 text-xs focus-visible:outline-ring"
        value={unit} onChange={(event) => {
          setDraft(null);
          setPreferredUnit(event.target.value);
          if (amount !== undefined) onChange(amount + event.target.value);
        }}>{units.map((item) => <option key={item}>{item}</option>)}</select>
    </div>
    {activeDraft?.invalid && <p id={errorId} className="text-xs text-destructive">
      Enter a nonnegative amount, optionally with px, %, rem, em, vw, or vh.
    </p>}
    {custom && <CustomValue value={value} />}
  </div>;
}

function SpacingDiagram({ outer }: { outer?: boolean }) {
  return <span aria-hidden="true" className={`grid size-8 place-items-center rounded border p-1 ${outer
    ? "border-dashed border-orange-500 bg-orange-100" : "border-zinc-500 bg-zinc-50"}`}>
    <span className={`grid size-full place-items-center rounded-xs ${outer
      ? "border border-zinc-500 bg-zinc-50" : "border border-dashed border-orange-500 bg-orange-100"}`}>
      <span className="size-2 rounded-xs bg-zinc-500" />
    </span>
  </span>;
}

function Spacing({ property, style, onChange, sideField }: {
  property: "margin" | "padding"; style: StyleValues; onChange: (styles: StyleValues) => void;
  sideField: (property: Property, label: string, input: ReactNode) => ReactNode;
}) {
  const label = property === "padding" ? "Padding" : "Margin";
  const value = style[property];
  const parts = boxParts(property, value);
  const keys = layoutLonghands[property];
  const values = keys.map((key, index) => style[key] ?? parts?.[index]);
  const top = values[0];
  const topLength = length(top);
  const comparable = (side: string | number | undefined) => {
    const parsed = length(side);
    return parsed ? parsed.amount + parsed.unit : side;
  };
  const mixed = values.some((side) => comparable(side) !== comparable(top));
  const [unlinked, setUnlinked] = useState(false);
  const separate = unlinked || mixed || keys.some((key) => style[key] !== undefined);
  const linkHint = useId();
  return <div className="space-y-1.5 rounded-lg border border-zinc-200 p-2">
    {mixed && <p id={linkHint} className="text-[11px] text-zinc-600">
        Linking applies the top value ({topLength ? topLength.amount + " " + topLength.unit : top ?? "0 px"}) to all sides.
      </p>}
      <Button size="sm" variant="ghost" className="ml-auto flex h-6 gap-1 px-1 text-[11px]"
        aria-label={(separate ? "Link " : "Unlink ") + label.toLowerCase() + " sides"}
        aria-describedby={mixed ? linkHint : undefined}
        onClick={() => {
          if (separate && (mixed || keys.some((key) => style[key] !== undefined))) onChange({ [property]: top ?? "0px" });
          setUnlinked(!separate);
        }}>{separate ? <Link2 aria-hidden="true" /> : <Unlink2 aria-hidden="true" />}{separate ? "Link sides" : "Unlink sides"}</Button>
    {separate ? <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1">
      <span className="col-start-2 row-start-2"><SpacingDiagram outer={property === "margin"} /></span>
      {sides.map(({ name, index, position }) => <div key={name} className={`min-w-0 ${position}`}>
        {sideField(keys[index], label + " " + name.toLowerCase(), <LengthField label={label + " " + name.toLowerCase()} property={keys[index]} value={values[index]}
          stacked={index === 1 || index === 3} onChange={(next) => onChange({ [keys[index]]: next })} />)}
      </div>)}
    </div> : <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
      <SpacingDiagram outer={property === "margin"} />
      <LengthField label={label + " all sides"} property={property} value={top ?? value} onChange={(next) => onChange({ [property]: next })} />
    </div>}
  </div>;
}

function parentSupportsHeightFill(page: PageDocument, node: EditorNode, breakpoint: Breakpoint, environments: ReadonlyMap<string, StyleEnvironment>) {
  // The root preview flows with its content. A percentage height needs a sized containing block.
  for (let id = node.parentId; id; ) {
    const parent = page.nodes[id];
    const style = resolveStyles(parent, breakpoint, environments.get(parent.id));
    id = parent.parentId;
    if (style.display === "contents") continue;
    const height = String(style.height ?? "");
    if (!height || style.display === "inline" || /^(?:auto|.*content|stretch|fit-content\(|inherit|initial|unset|revert|var\()/i.test(height)) return false;
    if (!height.includes("%")) return true;
  }
  return false;
}

function columnCount(tracks?: string | number) {
  if (typeof tracks !== "string") return "";
  const track = "(?:1fr|minmax\\(0,\\s*1fr\\))";
  const repeat = tracks.match(new RegExp("^repeat\\((\\d+),\\s*" + track + "\\)$"));
  if (repeat) return repeat[1];
  return new RegExp("^" + track + "(?:\\s+" + track + ")*$").test(tracks) ? String(tracks.match(/1fr/g)?.length) : "";
}

type Property = keyof StyleValues;
export function LayoutInspector({ breakpoint, node, layerName, page, onChange, onReset }: {
  breakpoint: Breakpoint; node: EditorNode; layerName: string; page: PageDocument; onChange: (styles: StyleValues) => void;
  onReset: (property: Property | readonly Property[]) => void;
}) {
  const id = useId();
  const environments = useContext(StyleEnvironments);
  const style = resolveStyles(node, breakpoint, environments.get(node.id));
  const display = style.display ?? "block";
  const arrangeable = canArrange(node);
  const layout = containerLayout(node, style);
  const flex = layout === "flex";
  const grid = layout === "grid";
  const parent = node.parentId ? page.nodes[node.parentId] : undefined;
  const parentStyle = parent && resolveStyles(parent, breakpoint, environments.get(parent.id));
  const item = itemLayout(style, parent && parentStyle && containerLayout(parent, parentStyle));
  const box = display !== "none" && display !== "contents";
  const sized = box && (display !== "inline" || item !== undefined);
  const positioned = (style.position ?? "relative") !== "static";
  const normalFlow = !item && style.position !== "absolute" && style.position !== "fixed";
  const overflowDefault = ["card", "quote", "stat", "form", "navigation", "footer"].includes(node.type) ? "hidden" : "visible";
  const selfAlignments = ["auto", "start", "center", "end", "stretch"];
  const columnGap = style.columnGap ?? gapAxis(style.gap, "columnGap");
  const rowGap = style.rowGap ?? gapAxis(style.gap, "rowGap");
  const gap = combinedGap(style);
  const direction = style.flexDirection ?? "row";
  const mode = display === "flex" ? direction : display;
  const visible = display !== "none";
  const count = columnCount(style.gridTemplateColumns);
  const columns = !style.gridTemplateColumns || style.gridTemplateColumns === "none" ? 1 : Math.min(Number(count) || 2, 3);
  const arrangement = grid ? "grid" : direction.startsWith("column") ? "column" : "row";
  const field = (properties: readonly Property[], label: string, body: ReactNode, fieldId?: string, stacked = false) =>
    <InspectorField inline={!!fieldId && !stacked} key={label} id={fieldId} label={label} breakpoint={breakpoint} node={node}
      properties={properties} onReset={() => onReset(properties)}>{body}</InspectorField>;
  function raw(property: Property, label: string, hint: string, fallback?: string, common = false, stacked = false, clearable = false) {
    const fieldId = id + property;
    const unitless = ["aspectRatio", "zIndex", "order", "flexGrow", "flexShrink", "gridRow", "gridColumn"].includes(property);
    const isBoxSide = boxShorthands.some(shorthand => (layoutLonghands[shorthand] as readonly string[]).includes(property));
    const value = isBoxSide || property === "gridRow" || property === "gridColumn"
      ? resolveStyleProperty(node, breakpoint, property, environments.get(node.id)).current.value
      : property === "gap" ? gap : style[property];
    const input = <CssValueInput id={fieldId} property={property} hint={hint} pixelUnits={!unitless}
      normalize={property === "order" ? input => /^[+-]?\d+$/.test(input) ? input : undefined
        : property === "aspectRatio" ? input => /(?:^|[\s/])0+(?:\.0*)?(?=$|[\s/])/.test(input) ? undefined : input : undefined}
      onClear={clearable ? () => onReset(property) : undefined}
      value={value ?? fallback} onChange={(value) => onChange({ [property]: value })} />;
    return common ? <div key={property} data-style-field={"Exact " + label.toLowerCase()} data-properties={property}><label className="text-[11px] text-zinc-600" htmlFor={fieldId}>{label}</label>{input}</div>
      : field([property], label, input, fieldId, stacked);
  }
  function select(property: Property, label: string, fallback: string, options: string[], current = style[property], stacked = false) {
    const value = String(current ?? fallback);
    return field([property], label, <div className="relative"><select className={selectClass + " appearance-none pr-6"} id={id + property} value={value}
      onChange={(event) => onChange({ [property]: event.target.value })}>
      {!options.includes(value) && <option disabled>{value}</option>}
      {options.map((option) => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1).replaceAll("-", " ")}</option>)}
    </select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 size-3 -translate-y-1/2 text-zinc-500" /></div>, id + property, stacked);
  }
  function alignment(property: AlignmentProperty, horizontal: boolean) {
    const align = property === "alignItems";
    const label = (align ? "Align " : "Distribute ") + (horizontal ? "horizontally" : "vertically");
    const value = style[property] ?? "normal";
    const choices = [...alignments, ...(align ? [stretch] : distributions), ...(!align && grid ? [stretch] : [])].map((item) => ({
      ...item, icon: <LayoutDiagram arrangement={arrangement} columns={columns} direction={direction} property={property} value={item.value} />,
    }));
    return field([property], label, <>
      <InspectorChoices label={label + " choices"} diagramColumns={align ? 4 : 3} options={choices} value={value}
        onChange={(next) => onChange({ [property]: next })} />
      {!choices.some((item) => item.value === value) && (value === "normal"
        ? <small className="block text-[11px] text-zinc-500">Automatic</small>
        : <CustomValue value={value} />)}
    </>);
  }
  function size(property: "width" | "height", label: string) {
    const value = style[property];
    const supportsFill = property === "width" || parentSupportsHeightFill(page, node, breakpoint, environments);
    // Preview images are positioned inside their frame and have no intrinsic frame size.
    const options = sizingModes.filter((item) => item.value === "fixed" || item.value === "auto"
      || (item.value === "100%" ? supportsFill : node.type !== "image" || !!node.content.imageUrl));
    const mode = value === "100%" || value === "fit-content" ? value : length(value) ? "fixed" : value === undefined || value === "auto" ? "auto" : undefined;
    const active = options.some((option) => option.value === mode) ? mode : undefined;
    return field([property], label, <>
      <InspectorChoices label={label + " choices"} value={active} diagramColumns={3}
        options={options.map((option) => ({ ...option, icon: <SizeDiagram axis={property} mode={option.value} /> }))}
        onChange={(next) => onChange({ [property]: next === "fixed" ? active === "fixed" ? value : "100px" : next })} />
      {active === "fixed" && <LengthField label={label + " value"} value={value} onChange={(next) => {
        // The saved spelling "100%" identifies the Fill preset.
        onChange({ [property]: next === "100%" ? "100.0%" : next });
      }} />}
      {!active && (value === undefined || value === "auto"
        ? <small className="block text-[11px] text-zinc-500">Automatic</small>
        : <CustomValue value={value} />)}
    </>);
  }
  const setCount = (next: string) => onChange({ gridTemplateColumns: `repeat(${next}, minmax(0, 1fr))` });
  function spacing(property: "margin" | "padding") {
    const padding = property === "padding";
    return <InspectorField label={padding ? "Inner spacing (padding)" : "Outer spacing (margin)"}
      node={node} breakpoint={breakpoint} properties={layoutLonghands[property]}
      onReset={() => onReset([property, ...layoutLonghands[property]])}>
      {padding && <p className="text-xs wrap-anywhere text-zinc-600">Inside {layerName}</p>}
      <Spacing property={property} style={style} onChange={onChange}
        sideField={(key, label, input) => field([key], label, input)} />
    </InspectorField>;
  }
  const paired = "grid grid-cols-2 items-start gap-2";
  return <><StyleInspectorSection title="Layout & size" shortcut="Layout">
    {select("display", "Display", "block", ["block", "inline", "inline-block", "flex", "inline-flex", "grid", "inline-grid", "none"])}
    {arrangeable && field(["display", "flexDirection"], "Arrange children", <>
      <InspectorChoices label="Arrangement" diagramColumns={4} value={mode} onChange={(next) =>
        onChange(next === "row" || next === "column" ? { display: "flex", flexDirection: next } : { display: next })}
        options={arrange.map((option) => ({
          ...option, icon: <LayoutDiagram arrangement={option.value} columns={columns} />,
        }))} />
      {!arrange.some((option) => option.value === mode) && (display === "none"
        ? <small>Hidden</small>
        : <CustomValue value={flex ? `${display} · ${direction}` : display} />)}
    </>)}
    {grid && field(["gridTemplateColumns"], "Grid columns", <>
      <InspectorChoices label="Column presets" value={count} onChange={setCount}
        options={["1", "2", "3", "4"].map((n) => ({ value: n, label: n }))} />
      <InspectorNumber label="Column count" value={count} placeholder={style.gridTemplateColumns ? "Custom" : "Automatic"} onChange={setCount} count />
      {!count && style.gridTemplateColumns && style.gridTemplateColumns !== "none" && <CustomValue value={style.gridTemplateColumns} />}
    </>)}
    {(flex || grid) && <>
      {alignment("alignItems", flex && direction.startsWith("column"))}
      {alignment("justifyContent", grid || direction.startsWith("row"))}
    </>}
    {(flex || grid) && field(["gap"], "Gap",
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-1">
        <GapDiagram vertical={grid ? columns === 1 || style.gridAutoFlow?.startsWith("column") === true : arrangement === "column"} />
        <GapField id={id + "gap-amount"} value={gap} onChange={(gap) => onChange({ gap })} />
      </div>, id + "gap-amount")}
    {box && arrangeable && spacing("padding")}
    {item && <fieldset className="min-w-0 space-y-2 rounded-lg bg-zinc-50 p-2">
      <legend className="px-1 text-xs font-semibold">{item === "flex" ? "Flex item" : "Grid item"}</legend>
      {item === "flex" ? <>
        {raw("flexGrow", "Grow", "Enter a nonnegative factor.", "0")}
        {raw("flexShrink", "Shrink", "Enter a nonnegative factor.", "1")}
        {raw("flexBasis", "Basis", "Enter auto, content, or a nonnegative size.", "auto")}
        {select("alignSelf", "Align self", "auto", [...selfAlignments, "baseline"])}
        {raw("order", "Order", "Enter a whole number.", "0")}
      </> : <>
        {raw("gridColumn", "Column", "Enter a grid line or range such as 2 / span 2.", "auto")}
        {raw("gridRow", "Row", "Enter a grid line or range such as 1 / span 1.", "auto")}
        {select("gridArea", "Area", "auto", ["auto", ...gridAreaNames(parentStyle?.gridTemplateAreas)],
          layoutLonghands.gridArea.some(key => style[key] !== undefined) ? "Explicit lines" : style.gridArea)}
        {select("justifySelf", "Justify self", "auto", selfAlignments)}
        {select("alignSelf", "Align self", "auto", selfAlignments)}
      </>}
    </fieldset>}
    {sized && <>
      {size("width", "Width")}{size("height", "Height")}
      <div className={paired}>
        {dimensions.map(([key, label]) => raw(key, label, "Enter a size such as 320px or 50%. Clear to reset.", undefined, false, true, true))}
        {raw("aspectRatio", "Aspect ratio", "Enter auto or a positive ratio such as 16 / 9.", "auto", false, true)}
        {select("boxSizing", "Box sizing", "border-box", ["border-box", "content-box"], style.boxSizing, true)}
      </div>
      <div className={paired}>
        {(["overflowX", "overflowY"] as const).map((key) =>
          select(key, key === "overflowX" ? "Overflow X" : "Overflow Y", overflowDefault, overflowOptions,
            resolveStyleProperty(node, breakpoint, key, environments.get(node.id)).current.value, true))}
      </div>
    </>}
    {visible && <AdvancedControls>
      {layout && <fieldset className="min-w-0 space-y-2 rounded-lg border border-zinc-200 p-2">
        <legend className="px-1 text-xs font-semibold">{flex ? "Flex layout" : "Grid layout"}</legend>
        {flex && select("flexDirection", "Direction", "row", ["row", "column", "row-reverse", "column-reverse"])}
        {flex && select("flexWrap", "Wrap", "nowrap", ["nowrap", "wrap", "wrap-reverse"])}
        {select("justifyContent", "Justify content", "normal", ["normal", "start", "center", "end", "space-between", "space-around", "space-evenly", ...(grid ? ["stretch"] : [])])}
        {select("alignItems", "Align items", "normal", ["normal", "start", "center", "end", "stretch", "baseline"])}
        {flex && (style.flexWrap === "wrap" || style.flexWrap === "wrap-reverse") && select("alignContent", "Align content", "normal",
          ["normal", "start", "center", "end", "stretch", "space-between", "space-around", "space-evenly"])}
        {grid && <>
          {raw("gridTemplateColumns", "Grid columns", "Enter column sizes such as 1fr 2fr.", "none", true)}
          {raw("gridTemplateRows", "Grid rows", "Enter row sizes such as 80px auto.", "none")}
          {raw("gridAutoColumns", "Auto columns", "Enter implicit column sizes such as 80px.", "auto")}
          {raw("gridAutoRows", "Auto rows", "Enter implicit row sizes such as minmax(80px, auto).", "auto")}
          {select("gridAutoFlow", "Auto flow", "row", ["row", "column", "row dense", "column dense"])}
          {field(["gridTemplateAreas"], "Areas", <GridAreasField key={style.gridTemplateAreas}
            id={id + "areas"} value={style.gridTemplateAreas} onChange={gridTemplateAreas => onChange({ gridTemplateAreas })} />, id + "areas")}
          {select("justifyItems", "Justify items", "normal", ["normal", "start", "center", "end", "stretch"])}
        </>}
        {(["columnGap", "rowGap"] as const).map(property => {
          const column = property === "columnGap";
          const label = grid ? (column ? "Gap X" : "Gap Y") : (column ? "Column gap" : "Row gap");
          return field([property], label, <GapField id={id + property} label={label} value={column ? columnGap : rowGap}
            onChange={value => onChange({ [property]: value })} />, id + property);
        })}
        {raw("gap", "Gap", "Enter one or two spacing values such as 12px or 1rem 2rem.", "normal", true)}
      </fieldset>}
      {sized && <>
        {raw("width", "Width", "Enter a length, percentage, expression, or intrinsic size such as min-content.", undefined, true)}
        {raw("height", "Height", "Enter a length, percentage, expression, or intrinsic size such as max-content.", undefined, true)}
        {select("overflow", "Overflow", overflowDefault, overflowOptions)}
      </>}
    </AdvancedControls>}
  </StyleInspectorSection>
  {box && <>
    <StyleInspectorSection title="Spacing" shortcut="Layout">
      {!arrangeable && spacing("padding")}
      {spacing("margin")}
      <AdvancedControls>
        {raw("padding", "Padding", "Enter one to four nonnegative lengths.", undefined, true)}
        {raw("margin", "Margin", "Enter one to four lengths or auto.", undefined, true)}
      </AdvancedControls>
    </StyleInspectorSection>
    <StyleInspectorSection title="Position & stacking" shortcut="Layout">
      {select("position", "Position", "relative", ["static", "relative", "absolute", "fixed", "sticky"])}
      {positioned && <>
        <div className={paired}>
          {layoutLonghands.inset.map(key => raw(key, key[0].toUpperCase() + key.slice(1), "Enter a signed length, percentage, or auto.", "auto", false, true))}
        </div>
        <AdvancedControls>{raw("inset", "Inset", "Enter one to four offsets such as 8px or auto.", "auto")}</AdvancedControls>
      </>}
      {(positioned || item) && raw("zIndex", "Z-index", "Enter a whole number or auto.", "auto")}
      {select("isolation", "Isolation", "auto", ["auto", "isolate"])}
      {normalFlow && <div className={paired}>
        {select("float", "Float", "none", ["none", "left", "right", "inline-start", "inline-end"], style.float, true)}
        {(display !== "inline" || style.float && style.float !== "none") &&
          select("clear", "Clear", "none", ["none", "left", "right", "both", "inline-start", "inline-end"], style.clear, true)}
      </div>}
    </StyleInspectorSection>
  </>}
  </>;
}
