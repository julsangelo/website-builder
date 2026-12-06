import { useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Breakpoint, EditorNode, StyleValues } from "@/lib/builder-document";
import { backgroundLayerDefaults, fillDeclarations, fillImageCss, fillProperties, gradientCss, normalizeBackgroundImage, paintColorCss, readFills, readPaintColor, splitCssList, type Fill, type PaintColor } from "@/lib/builder-fills";
import type { StyleDeclarations } from "@/lib/builder-styles";
import { FillImage, FillImageUrl } from "./fill-image-input";
import { ColorPicker } from "./inspector-color-picker";
import { AdvancedControls, CssValueInput, InspectorField, InspectorNumber, StyleInspectorSection } from "./style-inspector-controls";

const paintTypes = { solid: "Solid", gradient: "Linear gradient", image: "Image", custom: "Custom" };
const addTypes = ["solid", "gradient", "image"] as const;
const checkerboard = "bg-[conic-gradient(#e4e4e7_25%,white_0_50%,#e4e4e7_0_75%,white_0)] bg-[length:8px_8px]";

function newFill(type: "solid" | "gradient"): Fill {
  return type === "solid" ? { type, color: { color: "#fff8f3", alpha: 100 } } : {
    type, angle: 135, stops: [
      { position: 0, color: "#c4572b", alpha: 75 },
      { position: 100, color: "#fce7d6", alpha: 0 },
    ],
  };
}

export function FillSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: readonly (string | { value: string; label: string })[];
  onChange: (value: string) => void;
}) {
  const entries = options.map(option => typeof option === "string" ? { value: option, label: option.replaceAll("-", " ") } : option);
  return <label className="grid min-w-0 gap-1 text-xs text-zinc-700" data-style-field={label}>
    {label}
    <select className="h-8 min-w-0 rounded-lg border border-input bg-white px-2 text-xs focus-visible:outline-ring"
      value={value} onChange={event => onChange(event.target.value)}>
      {!entries.some(option => option.value === value) && <option value={value}>{value}</option>}
      {entries.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

export function PaintColorFields({ value, label, onChange }: {
  value: PaintColor;
  label: string;
  onChange: (color: PaintColor) => void;
}) {
  const id = useId();
  return <div className="grid gap-1.5">
    <ColorPicker id={id + "-picker"} label={`Pick ${label.toLowerCase()}`} value={value.color}
      swatch={paintColorCss(value)} onChange={color => onChange({ color, alpha: value.alpha })} />
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,4.5rem)] gap-2">
      <div className="grid content-start gap-1" data-style-field={label}>
        <label className="text-xs text-zinc-700" htmlFor={id}>{label}</label>
        <CssValueInput id={id} property="backgroundColor" value={value.original ?? value.color}
          hint="Enter a CSS color such as #c4572b or rgb(39 93 56 / 80%)."
          normalize={color => CSS.supports("background-image", `linear-gradient(${color}, ${color})`) && splitCssList(color).length === 1 ? color : undefined}
          onChange={color => {
            const next = readPaintColor(color);
            onChange(next.original || next.alpha !== 100 ? next : { color: next.color, alpha: value.alpha });
          }} />
      </div>
      <div className="grid content-start gap-1 text-xs text-zinc-700" data-style-field={label + " alpha"}>
        <span>Alpha (%)</span>
        <InspectorNumber label={label + " alpha percentage"} max={100} value={String(value.alpha)}
          onChange={alpha => onChange({ color: value.color, alpha: Number(alpha) })} />
      </div>
    </div>
  </div>;
}

export function GradientFields<T extends Extract<Fill, { type: "gradient" }>>({ fill, onChange }: {
  fill: T;
  onChange: (fill: T) => void;
}) {
  const [activeStop, setActiveStop] = useState(0);
  const index = Math.min(activeStop, fill.stops.length - 1);
  const stop = fill.stops[index];
  const label = `Stop ${index + 1}`;
  const before = fill.stops[index - 1]?.position ?? 0;
  const after = fill.stops[index + 1]?.position ?? 100;
  function addStop() {
    const insert = index === fill.stops.length - 1 ? index : index + 1;
    const position = (fill.stops[insert - 1].position + fill.stops[insert].position) / 2;
    const stops = fill.stops.toSpliced(insert, 0, { ...stop, position });
    setActiveStop(insert);
    onChange({ ...fill, stops });
  }
  return <>
    <div className="grid gap-1 text-xs text-zinc-700" data-style-field="Gradient angle">
      <span>Angle (°)</span>
      <InspectorNumber label="Gradient angle in degrees" signed value={String(fill.angle)}
        onChange={angle => onChange({ ...fill, angle: Number(angle) })} />
    </div>
    <div className={`rounded ${checkerboard}`}>
      <div aria-hidden="true" className="h-4 rounded" style={{ backgroundImage: gradientCss(90, fill.stops) }} />
    </div>
    <ol className="flex flex-wrap gap-1" aria-label="Gradient stops">
      {fill.stops.map((entry, i) => <li key={i}>
        <Button type="button" variant="outline" size="xs" aria-pressed={i === index} aria-label={`Select stop ${i + 1}`}
          onClick={() => setActiveStop(i)} className="aria-pressed:border-orange-500 aria-pressed:bg-orange-50">
          <span aria-hidden="true" className="size-2.5 rounded-sm border" style={{ backgroundColor: paintColorCss(entry) }} />
          {entry.position}%
        </Button>
      </li>)}
    </ol>
    <div className="grid gap-1 text-xs text-zinc-700" data-style-field={label + " position"}>
      <span>{label} position (%)</span>
      <InspectorNumber key={index} label={label + " position percentage"} min={Math.min(before, stop.position)} max={Math.max(after, stop.position)}
        value={String(stop.position)} onChange={position => onChange({ ...fill, stops: fill.stops.with(index, { ...stop, position: Number(position) }) })} />
    </div>
    <PaintColorFields key={index} value={stop} label={label + " color"}
      onChange={color => onChange({ ...fill, stops: fill.stops.with(index, { ...color, position: stop.position }) })} />
    <div className="flex flex-wrap gap-1">
      <Button type="button" variant="outline" size="xs" onClick={addStop}>Add stop</Button>
      <Button type="button" variant="outline" size="xs" disabled={fill.stops.length <= 2} onClick={() => {
        setActiveStop(Math.max(0, index - 1));
        onChange({ ...fill, stops: fill.stops.toSpliced(index, 1) });
      }}>Remove stop</Button>
    </div>
  </>;
}

function ImageFields({ fill, onChange, onSource }: {
  fill: Extract<Fill, { type: "image" }>;
  onChange: (fill: Fill) => void;
  onSource: (source: string) => void;
}) {
  const id = useId();
  const size = fill.backgroundSize ?? backgroundLayerDefaults.backgroundSize;
  const position = fill.backgroundPosition ?? backgroundLayerDefaults.backgroundPosition;
  return <>
    <div className="grid gap-1" data-style-field="Background image source" data-properties="backgroundImage">
      <span className="text-xs text-zinc-700">Source</span>
      <FillImage image={fill.source} onChange={onSource} />
    </div>
    <FillSelect label="Size / fit" value={size}
      options={["auto", "cover", "contain"]} onChange={backgroundSize => onChange({ ...fill, backgroundSize })} />
    <FillSelect label="Position" value={position}
      options={["left top", "center top", "right top", "left center", "center", "right center", "left bottom", "center bottom", "right bottom"]}
      onChange={backgroundPosition => onChange({ ...fill, backgroundPosition })} />
    <FillSelect label="Repeat" value={fill.backgroundRepeat ?? backgroundLayerDefaults.backgroundRepeat}
      options={["no-repeat", "repeat", "repeat-x", "repeat-y"]} onChange={backgroundRepeat => onChange({ ...fill, backgroundRepeat })} />
    <FillSelect label="Attachment" value={fill.backgroundAttachment ?? backgroundLayerDefaults.backgroundAttachment}
      options={["scroll", "local", "fixed"]} onChange={backgroundAttachment => onChange({ ...fill, backgroundAttachment })} />
    <AdvancedControls>
      <label className="text-xs text-zinc-700" htmlFor={id + "-size"}>Exact background size</label>
      <CssValueInput id={id + "-size"} property="backgroundSize" value={size}
        normalize={value => splitCssList(value).length === 1 ? value : undefined}
        hint="Enter one size such as 120px auto or 100% 100%." onChange={backgroundSize => onChange({ ...fill, backgroundSize })} />
      <label className="text-xs text-zinc-700" htmlFor={id + "-position"}>Exact background position</label>
      <CssValueInput id={id + "-position"} property="backgroundPosition" value={position}
        normalize={value => splitCssList(value).length === 1 ? value : undefined}
        hint="Enter one position such as top right or 30% 50%." onChange={backgroundPosition => onChange({ ...fill, backgroundPosition })} />
    </AdvancedControls>
  </>;
}

export function FillsInspector({ node, breakpoint, styles, blendModes, onChange, onReset }: {
  node: EditorNode;
  breakpoint: Breakpoint;
  styles: StyleValues;
  blendModes: readonly string[];
  onChange: (styles: StyleDeclarations) => void;
  onReset: (properties: typeof fillProperties) => void;
}) {
  const id = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [imageDraft, setImageDraft] = useState<"add" | "replace">();
  const fills = readFills(styles);
  const index = Math.min(activeIndex, fills.length - 1);
  const active = fills[index];
  const commit = (next: Fill[]) => onChange(fillDeclarations(next, styles));
  const edit = (fill: Fill) => commit(fills.with(index, fill));
  const move = (from: number, to: number) => {
    setActiveIndex(to);
    commit(fills.with(from, fills[to]).with(to, fills[from]));
  };
  function chooseType(type: string, action: "add" | "replace") {
    if (type === "image") {
      setImageDraft(action);
      return;
    }
    if (type !== "solid" && type !== "gradient") return;
    const fill = newFill(type);
    setImageDraft(undefined);
    if (action === "replace") edit({ ...fill, backgroundBlendMode: active.backgroundBlendMode });
    else {
      setActiveIndex(0);
      commit([fill, ...fills]);
    }
  }
  function closeDraft() {
    setImageDraft(undefined);
    addButton.current?.focus();
  }
  return <StyleInspectorSection title="Fills" shortcut="Paint" action={
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Add fill" render={<Button ref={addButton} type="button" variant="ghost" size="icon-xs" />}>
        <Plus aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" finalFocus={() => true} positionerClassName="!z-[72]">
        {addTypes.map(type => <DropdownMenuItem key={type} onClick={() => chooseType(type, "add")}>{paintTypes[type]}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  }>
    <InspectorField label="Background fills" properties={fillProperties} node={node} breakpoint={breakpoint}
      onReset={() => { setImageDraft(undefined); setActiveIndex(0); onReset(fillProperties); }}>
      {fills.length === 0 && !imageDraft && <p className="rounded-md bg-zinc-50 px-2 py-1.5 text-xs text-zinc-600">No background fills</p>}
      {fills.length > 0 && <ol aria-label="Fill layers, top to bottom" className="grid gap-1.5">
        {fills.map((fill, row) => <li key={row} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1">
          <Button type="button" variant="outline" size="sm" aria-pressed={index === row}
            aria-label={`${paintTypes[fill.type]} fill ${row + 1}`}
            onClick={() => { setImageDraft(undefined); setActiveIndex(row); }}
            className="min-w-0 justify-start px-1.5 text-xs aria-pressed:border-orange-500 aria-pressed:bg-orange-50">
            <span aria-hidden="true" className={`size-5 shrink-0 rounded border ${checkerboard}`}>
              <span className="block size-full rounded-[inherit] bg-cover bg-center" style={{ backgroundImage: fillImageCss(fill) }} />
            </span>
            <span className="truncate">{paintTypes[fill.type]}</span>
          </Button>
          <div className="flex items-center gap-0.5">
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Move fill ${row + 1} up`}
              disabled={row === 0} onClick={() => { setImageDraft(undefined); move(row, row - 1); }}><ArrowUp aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Move fill ${row + 1} down`}
              disabled={row === fills.length - 1} onClick={() => { setImageDraft(undefined); move(row, row + 1); }}><ArrowDown aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove fill ${row + 1}`}
              onClick={() => {
                setImageDraft(undefined);
                setActiveIndex(index > row ? index - 1 : index);
                commit(fills.toSpliced(row, 1));
                addButton.current?.focus();
              }}><X aria-hidden="true" /></Button>
          </div>
        </li>)}
      </ol>}
      {imageDraft && <div className="rounded-md bg-zinc-50 p-2">
        <FillImageUrl id={id + "-new-image"} onCancel={closeDraft} onApply={source => {
          const fill: Fill = { type: "image", source, backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat" };
          if (imageDraft === "replace" && active) edit({ ...fill, backgroundBlendMode: active.backgroundBlendMode });
          else {
            setActiveIndex(0);
            commit([fill, ...fills]);
          }
          closeDraft();
        }} />
      </div>}
      {active && !imageDraft && <div key={`${index}:${active.type}`} className="grid min-w-0 gap-2 rounded-md bg-zinc-50 p-2">
        <FillSelect label="Paint type" value={active.type} options={addTypes.map(value => ({ value, label: paintTypes[value] }))}
          onChange={type => chooseType(type, "replace")} />
        {active.type === "solid" && <PaintColorFields value={active.color} label="Fill color" onChange={color => edit({ ...active, color })} />}
        {active.type === "gradient" && <GradientFields fill={active} onChange={edit} />}
        {active.type === "image" && <ImageFields fill={active} onChange={edit} onSource={source => {
          // A source-only edit of a legacy single image keeps its existing scope and CSS settings.
          if (normalizeBackgroundImage(styles.backgroundImage)) onChange({ backgroundImage: source });
          else edit({ ...active, source });
        }} />}
        {active.type === "custom" && <p className="break-all text-xs text-zinc-600">{active.value}</p>}
        {(index < fills.length - 1 || !!active.backgroundBlendMode && active.backgroundBlendMode !== "normal") &&
          <FillSelect label="Background blend" value={active.backgroundBlendMode ?? "normal"} options={blendModes}
            onChange={backgroundBlendMode => edit({ ...active, backgroundBlendMode })} />}
      </div>}
    </InspectorField>
  </StyleInspectorSection>;
}
