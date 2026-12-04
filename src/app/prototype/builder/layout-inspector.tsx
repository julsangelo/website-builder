import { useContext } from "react";
import { StyleEnvironments } from "./preview-conditions";
import type { StyleEnvironment } from "@/lib/builder-styles";
import { useId, useState, type ReactNode } from "react";
import { ChevronDown, Link2, Unlink2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resolveStyleProperty, resolveStyles, type Breakpoint, type EditorNode, type PageDocument, type StyleValues } from "@/lib/builder-document";
import { combinedGap, gapAxis, layoutLonghands } from "@/lib/builder-layout";
import { canArrange, containerLayout, itemLayout } from "./layout-context";
import { GridAreasField, gridAreaNames } from "./grid-areas-field";
import { AdvancedControls, CssValueInput, InspectorChoices, InspectorField, InspectorNumber, StyleInspectorSection } from "./style-inspector-controls";

const selectClass = "h-8 w-full min-w-0 rounded-lg border border-input bg-zinc-50 px-2 text-xs focus-visible:outline-ring";
const units = ["px", "%", "rem", "em", "vw", "vh"];
const lengthPattern = new RegExp(`^(-?(?:\\d+\\.?\\d*|\\.\\d+))(${units.join("|")})?$`, "i");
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
  const match = typeof value === "string" && value.match(lengthPattern);
  return match && match[2] ? { amount: String(Number(match[1])), unit: match[2].toLowerCase() } : undefined;
}

function LengthField({ label, value, onChange, signed, stacked, placeholder = "Default" }: {
  label: string; value: unknown; signed?: boolean; stacked?: boolean; placeholder?: string; onChange: (value: string) => void;
}) {
  const parsed = length(value);
  const [preferredUnit, setUnit] = useState("px");
  const unit = parsed?.unit ?? preferredUnit;
  return <div className={`grid min-w-0 gap-1 ${stacked ? "" : "grid-cols-[minmax(0,1fr)_3.25rem]"}`}>
    <InspectorNumber label={label} signed={signed} value={parsed?.amount ?? ""} placeholder={placeholder}
      onChange={(amount) => onChange(amount + unit)} />
    <select aria-label={label + " unit"} className={selectClass} value={unit} onChange={(event) => {
      setUnit(event.target.value);
      if (parsed) onChange(parsed.amount + event.target.value);
    }}>{units.map((item) => <option key={item}>{item}</option>)}</select>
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

function Spacing({ label, value, signed, onChange }: {
  label: string; value: string | number | undefined; signed?: boolean; onChange: (value: string) => void;
}) {
  const tokens = typeof value === "number" ? [value + "px"] : value?.trim().split(/\s+/);
  const simple = tokens && tokens.length <= 4 && tokens.every((token) => length(token));
  const [top, right = top, bottom = top, left = right] = simple ? tokens : [];
  const values = [top, right, bottom, left];
  const topLength = length(top);
  const mixed = values.some((side) => {
    const parsed = length(side);
    return parsed?.amount !== topLength?.amount || parsed?.unit !== topLength?.unit;
  });
  const [unlinked, setUnlinked] = useState(false);
  const separate = unlinked || mixed;
  const custom = value !== undefined && !simple;
  const linkHint = useId();
  return <div className="space-y-1.5 rounded-lg border border-zinc-200 p-2">
    {custom && <CustomValue value={value} />}
    {!custom && <>
      {mixed && topLength && <p id={linkHint} className="text-[11px] text-zinc-600">
        Linking applies the top value ({topLength.amount} {topLength.unit}) to all sides.
      </p>}
      <Button size="sm" variant="ghost" className="ml-auto flex h-6 gap-1 px-1 text-[11px]"
        aria-label={(separate ? "Link " : "Unlink ") + label.toLowerCase() + " sides"}
        aria-describedby={mixed ? linkHint : undefined}
        onClick={() => {
          if (mixed && top !== undefined) onChange(top);
          setUnlinked(!separate);
        }}>{separate ? <Link2 aria-hidden="true" /> : <Unlink2 aria-hidden="true" />}{separate ? "Link sides" : "Unlink sides"}</Button>
    </>}
    {separate && !custom ? <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1">
      <span className="col-start-2 row-start-2"><SpacingDiagram outer={signed} /></span>
      {sides.map(({ name, index, position }) => <div key={name} className={`min-w-0 ${position}`}>
        <span className="text-[11px] text-zinc-600">{name}</span>
        <LengthField label={label + " " + name.toLowerCase()} signed={signed} value={values[index]}
          stacked={index === 1 || index === 3} onChange={(next) => {
            setUnlinked(true);
            onChange(values.map((old, i) => i === index ? next : old ?? "0px").join(" "));
          }} />
      </div>)}
    </div> : <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
      <SpacingDiagram outer={signed} />
      <LengthField label={label + " all sides"} signed={signed} value={top} placeholder={custom ? "Replace all" : "Default"} onChange={onChange} />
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
    const height = length(style.height);
    if (!height || style.display === "inline") return false;
    if (height.unit !== "%") return true;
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
  const field = (properties: Property[], label: string, body: ReactNode, fieldId?: string) =>
    <InspectorField inline={!!fieldId} key={label} id={fieldId} label={label} breakpoint={breakpoint} node={node}
      properties={properties} onReset={() => onReset(properties)}>{body}</InspectorField>;
  function raw(property: Property, label: string, hint: string, fallback?: string, common = false) {
    const fieldId = id + property;
    const unitless = ["zIndex", "order", "flexGrow", "flexShrink", "gridRow", "gridColumn"].includes(property);
    const value = property === "gridRow" || property === "gridColumn"
      ? resolveStyleProperty(node, breakpoint, property, environments.get(node.id)).current.value
      : property === "gap" ? gap : style[property];
    const input = <CssValueInput id={fieldId} property={property} hint={hint} pixelUnits={!unitless}
      normalize={property === "order" ? input => /^[+-]?\d+$/.test(input) ? input : undefined : undefined}
      value={value ?? fallback} onChange={(value) => onChange({ [property]: value })} />;
    return common ? <div key={property} data-style-field={"Exact " + label.toLowerCase()} data-properties={property}><label className="text-[11px] text-zinc-600" htmlFor={fieldId}>{label}</label>{input}</div>
      : field([property], label, input, fieldId);
  }
  function select(property: Property, label: string, fallback: string, options: string[], current = style[property]) {
    const value = String(current ?? fallback);
    return field([property], label, <div className="relative"><select className={selectClass + " appearance-none pr-6"} id={id + property} value={value}
      onChange={(event) => onChange({ [property]: event.target.value })}>
      {!options.includes(value) && <option disabled>{value}</option>}
      {options.map((option) => <option key={option}>{option}</option>)}
    </select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 size-3 -translate-y-1/2 text-zinc-500" /></div>, id + property);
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
    const options = sizingModes.filter((item) => item.value === "fixed"
      || (item.value === "100%" ? supportsFill : node.type !== "image"));
    const mode = value === "100%" || value === "fit-content" ? value : length(value) ? "fixed" : undefined;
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
  const paddingField = field(["padding"], "Inner spacing (padding)", <>
    <p className="text-xs wrap-anywhere text-zinc-600">Inside {layerName}</p>
    <Spacing label="Padding" value={style.padding} onChange={(padding) => onChange({ padding })} />
  </>);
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
    {visible && display !== "contents" && display !== "inline" && <>{size("width", "Width")}{size("height", "Height")}</>}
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
      {visible && <>
        {raw("width", "Width", "Enter a size such as 320px or 50%.", undefined, true)}
        {raw("height", "Height", "Enter a size such as 320px or 50%.", undefined, true)}
        {dimensions.map(([key, label]) => raw(key, label, "Enter a size such as 320px or 50%."))}
        {select("overflow", "Overflow", "visible", ["visible", "hidden", "clip", "auto", "scroll"])}
      </>}
    </AdvancedControls>}
  </StyleInspectorSection>
  {visible && display !== "contents" && <>
    <StyleInspectorSection title="Spacing" shortcut="Layout">
      {paddingField}
      {field(["margin"], "Outer spacing (margin)", <Spacing label="Margin" value={style.margin} signed onChange={(margin) => onChange({ margin })} />)}
      <AdvancedControls>
        {raw("padding", "Padding", "Enter one to four nonnegative lengths.", undefined, true)}
        {raw("margin", "Margin", "Enter one to four lengths or auto.", undefined, true)}
      </AdvancedControls>
    </StyleInspectorSection>
    <StyleInspectorSection title="Position & stacking" shortcut="Layout">
      {select("position", "Position", "relative", ["relative", "absolute"])}
      {style.position !== "static" && raw("inset", "Inset", "Enter one to four offsets such as 8px or auto.", "auto")}
      {raw("zIndex", "Z-index", "Enter a whole number or auto.", "auto")}
    </StyleInspectorSection>
  </>}
  </>;
}
