import { useStyleEnvironment } from "./preview-conditions";
import { useId, useState, type ReactNode } from "react";
import { Plus, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { effectEntries } from "@/lib/builder-effects";
import { borderLonghands, boxParts } from "@/lib/builder-layout";
import type { StyleDeclarations } from "@/lib/builder-styles";
import { ClippingInspector, EffectsInspector } from "./effects-inspector";
import { ColorPicker } from "./inspector-color-picker";
import { FillsInspector } from "./fills-inspector";
import { resolveStyles, type Breakpoint, type EditorNode, type StyleValues } from "@/lib/builder-document";
import { defaultImageFit } from "./preview-image";
import { AdvancedControls, CssValueInput, InspectorChoices, InspectorField, InspectorNumber, StyleInspectorSection } from "./style-inspector-controls";

const borderStyles = ["none", "solid", "dashed", "dotted", "double", "hidden", "groove", "ridge", "inset", "outset"] as const;
const blendModes = [
  "normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn",
  "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity",
] as const;

const sides = ["Top", "Right", "Bottom", "Left"];
const borderProperties = ["borderWidth", "borderStyle", "borderColor"] as const;
const outlineProperties = ["outlineWidth", "outlineStyle", "outlineColor", "outlineOffset"] as const;
const outlineStyles = borderStyles.filter(value => value !== "hidden");
type BorderProperty = typeof borderProperties[number];
type AppearanceProperty = keyof typeof borderLonghands | (typeof borderLonghands)[keyof typeof borderLonghands][number]
  | typeof outlineProperties[number] | "opacity" | "boxShadow" | "mixBlendMode" | "visibility" | "objectFit" | "objectPosition";

function normalizeOpacity(value: string) {
  if (!/^(?:\d*\.\d+|\d+\.?\d*)%?$/.test(value)) return;
  const maximum = value.endsWith("%") ? 100 : 1;
  return Number.parseFloat(value) <= maximum ? value : undefined;
}

const shadows = [
  { value: "none", label: "None" },
  { value: "0 2px 6px #0002", label: "Subtle" },
  { value: "0 6px 16px #0003", label: "Medium" },
  { value: "0 12px 28px #0004", label: "Strong" },
];
const imageFits = [
  { value: "contain", label: "Fit", hint: "Show the whole image inside the frame." },
  { value: "cover", label: "Crop", hint: "Fill the frame, cropping the edges if needed." },
  { value: "none", label: "Original", hint: "Keep the original image size." },
] as const;
const imagePositions = [
  ["left top", "Top left"], ["center top", "Top"], ["right top", "Top right"],
  ["left center", "Left"], ["50% 50%", "Center"], ["right center", "Right"],
  ["left bottom", "Bottom left"], ["center bottom", "Bottom"], ["right bottom", "Bottom right"],
].map(([value, label]) => ({ value, label }));
const corners = ["Top left", "Top right", "Bottom right", "Bottom left"];
const selectClass = "h-8 w-full min-w-0 rounded-lg border border-input bg-zinc-50 px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const imageDefaults = { objectFit: defaultImageFit, objectPosition: "50% 50%" } satisfies Partial<StyleValues>;

function pixelValue(value: string | number | undefined) {
  if (value === undefined || typeof value === "number") return value === undefined ? "" : String(value);
  return /^(?:\d+(?:\.\d+)?|\.\d+)px$/.test(value) ? String(Number.parseFloat(value)) : value === "0" ? "0" : "";
}

export function AppearanceInspector({ breakpoint, device, node, onChange, onReset, onBreakpointHidden }: {
  breakpoint: Breakpoint;
  device: string;
  node: EditorNode;
  onChange: (styles: StyleDeclarations) => void;
  onReset: (property: keyof StyleValues | readonly (keyof StyleValues)[]) => void;
  onBreakpointHidden: (hidden: boolean) => void;
}) {
  const id = useId();
  const environment = useStyleEnvironment(node.id);
  const styles = resolveStyles(node, breakpoint, environment);
  const [separateCorners, setSeparateCorners] = useState(false);
  const [side, setSide] = useState("all");
  const [openedBorder, setOpenedBorder] = useState(false);
  const [openedOutline, setOpenedOutline] = useState(false);
  const opacity = String(styles.opacity ?? 1);
  const percentage = /^(?:\d*\.\d+|\d+\.?\d*)%?$/.test(opacity)
    ? String(Number((Number.parseFloat(opacity) * (opacity.endsWith("%") ? 1 : 100)).toPrecision(15))) : "";
  const opacityPercent = Number(percentage);
  const validPercentage = percentage !== "" && opacityPercent >= 0 && opacityPercent <= 100;
  const cornerProperties = borderLonghands.borderRadius;
  const radiusParts = boxParts("borderRadius", styles.borderRadius);
  const radius = cornerProperties.map((key, index) => styles[key] ?? radiusParts?.[index]);
  const mixedCorners = radius.some(value => value !== radius[0]);
  const sideIndex = sides.indexOf(side);
  const borderKeys = borderProperties.flatMap((property): AppearanceProperty[] => [property, ...borderLonghands[property]]);
  const hasBorder = borderKeys.some(key => styles[key] !== undefined);
  const hasOutline = outlineProperties.some(key => styles[key] !== undefined);
  const borderKey = (property: BorderProperty) => borderLonghands[property][sideIndex] ?? property;
  function borderValue(property: BorderProperty) {
    const parts = boxParts(property, styles[property]);
    const values = borderLonghands[property].map((key, index) => styles[key] ?? parts?.[index]);
    return sideIndex >= 0 ? values[sideIndex] : values.every(value => value === values[0]) ? values[0] ?? styles[property] : undefined;
  }
  const effectiveBorderStyle = borderValue("borderStyle");
  const borderStyle = typeof effectiveBorderStyle === "string" ? effectiveBorderStyle : sideIndex < 0 && hasBorder &&
    borderLonghands.borderStyle.some(key => styles[key] !== undefined) ? "Mixed" : "default";
  const borderOff = borderStyle === "none" || borderStyle === "hidden";
  const shadow = styles.boxShadow ?? "none";
  const shadowEntries = effectEntries(shadow);
  const fit = styles.objectFit ?? imageDefaults.objectFit;
  const position = String(styles.objectPosition ?? imageDefaults.objectPosition);

  function field(property: AppearanceProperty, label: string, render: (fieldId: string) => ReactNode, associateLabel = true,
    keys: readonly AppearanceProperty[] = [property]) {
    const fieldId = `${id}-${property}-${label.replaceAll(" ", "-").toLowerCase()}`;
    return (
      <InspectorField inline={label === "Border width" || label === "Border style"} id={associateLabel ? fieldId : undefined} label={label} properties={keys} node={node} breakpoint={breakpoint}
        rendererDefault={property === "objectFit" || property === "objectPosition" ? imageDefaults[property] : undefined}
        onReset={() => onReset(keys)}>
        {render(fieldId)}
      </InspectorField>
    );
  }

  function cssValue(property: AppearanceProperty, label: string, hint: string, normalize?: (value: string) => string | undefined) {
    return field(property, label, (fieldId) => (
      <CssValueInput
        hint={hint}
        id={fieldId}
        normalize={normalize}
        onChange={(value) => onChange({ [property]: value })}
        pixelUnits={/(?:Width|Radius|Offset)$/.test(property)}
        property={property}
        value={styles[property]}
      />
    ));
  }

  function select<Option extends string>(fieldId: string, value: string, options: readonly { value: Option; label: string }[], change: (value: Option) => void, exact = false) {
    return (
      <select className={selectClass} id={fieldId} onChange={(event) => {
        const selected = options.find((option) => option.value === event.target.value);
        if (selected) change(selected.value);
      }} value={value}>
        {!options.some((option) => option.value === value) && <option value={value}>{exact ? value : "Custom"}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    );
  }

  function setOpacity(value: string) {
    onChange({ opacity: `${value}%` });
  }

  function borderField(property: BorderProperty, label: string, render: (fieldId: string) => ReactNode, associateLabel = true) {
    const key = borderKey(property);
    return field(key, label, render, associateLabel, sideIndex < 0 ? [key, ...borderLonghands[property]] : [key]);
  }

  function setBorderStyle(value: typeof borderStyles[number]) {
    const width = borderValue("borderWidth");
    const updates: StyleDeclarations = { [borderKey("borderStyle")]: value };
    if (value !== "none" && value !== "hidden") {
      const indices = sideIndex < 0 ? [0, 1, 2, 3] : [sideIndex];
      const widths = boxParts("borderWidth", styles.borderWidth);
      const colors = boxParts("borderColor", styles.borderColor);
      for (const index of indices) {
        const widthKey = borderLonghands.borderWidth[index];
        const colorKey = borderLonghands.borderColor[index];
        const effectiveWidth = styles[widthKey] ?? widths?.[index] ?? width;
        if (effectiveWidth === undefined) updates[widthKey] = "1px";
        if (node.type === "button" && styles[colorKey] === undefined && colors?.[index] === undefined && styles.borderColor === undefined) {
          updates[colorKey] = "currentColor";
        }
      }
    }
    onChange(updates);
  }

  return <>
    {node.type === "image" && <StyleInspectorSection title="Framing" shortcut="Paint">
          {field("objectFit", "Image fit", () => (
            <>
              <InspectorChoices diagramColumns={3} label="Image fit options" value={fit} options={imageFits.map((option) => ({
                ...option,
                icon: <span aria-hidden="true" className="aspect-[16/9] w-full max-w-16 rounded-sm border border-zinc-300 bg-zinc-100 bg-[url('/prototype/forma-hero.png')] bg-center bg-no-repeat"
                  style={{ backgroundSize: option.value === "none" ? "24px" : option.value }} />,
              }))} onChange={(value) => {
                const option = imageFits.find((option) => option.value === value);
                if (option) onChange({ objectFit: option.value });
              }} />
              <p className="text-xs text-zinc-600">{imageFits.find((option) => option.value === fit)?.hint ?? "Custom fit. See Advanced."}</p>
            </>
          ), false)}
          {field("objectPosition", "Image position", (fieldId) => select(fieldId, position, imagePositions,
            (objectPosition) => onChange({ objectPosition })))}
      <AdvancedControls>
            {field("objectFit", "Exact image fit", (fieldId) => select(fieldId, fit, [
              ...imageFits, { value: "fill", label: "Stretch" }, { value: "scale-down", label: "Shrink to fit" },
            ] as const, (objectFit) => onChange({ objectFit }), true))}
            {cssValue("objectPosition", "Exact image position", "Enter a position such as top right or 30% 50%.")}
      </AdvancedControls>
    </StyleInspectorSection>}
    <FillsInspector key={node.id + ":" + breakpoint} node={node} breakpoint={breakpoint} styles={styles}
      blendModes={blendModes} onChange={onChange} onReset={onReset} />
    <StyleInspectorSection title="Border & outline" shortcut="Paint" action={
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="Add border or outline" render={<Button size="icon-xs" variant="ghost" />}>
          <Plus aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setOpenedBorder(true)}>Border</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setOpenedOutline(true)}>Outline</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    }>
      {!openedBorder && !hasBorder && !openedOutline && !hasOutline &&
        <p className="rounded-md bg-zinc-50 px-2 py-1.5 text-xs text-zinc-600">No borders or outline</p>}
      {(openedBorder || hasBorder) && <>
        <label className="grid gap-1 text-xs font-medium text-zinc-800" data-style-field="Sides">
          Sides
          {select(id + "-sides", side, [{ value: "all", label: "All sides" }, ...sides.map(value => ({ value, label: value }))], setSide)}
        </label>
        <div key={side} className="space-y-2">
          {borderField("borderStyle", "Border style", (fieldId) => select(fieldId, borderStyle,
            [{ value: "default", label: "Default" },
              ...borderStyles.map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }))], value => {
              const style = borderStyles.find(option => option === value);
              if (style) setBorderStyle(style);
              else if (value === "default") onReset(sideIndex < 0 ? ["borderStyle", ...borderLonghands.borderStyle] : borderKey("borderStyle"));
            }, true))}
          {!borderOff && borderField("borderWidth", "Border width", () => (
            <div className="flex items-start gap-1.5">
              <InspectorNumber label="Border width in pixels" value={pixelValue(borderValue("borderWidth"))}
                placeholder="Default" onChange={width => onChange({ [borderKey("borderWidth")]: width + "px" })} />
              <span aria-hidden="true" className="pt-2 text-xs text-zinc-600">px</span>
            </div>
          ), false)}
          {!borderOff && borderField("borderColor", "Border color", fieldId => (
            <ColorPicker id={fieldId} label="Pick border color" value={borderValue("borderColor")?.toString()} onChange={color => onChange({ [borderKey("borderColor")]: color })} />
          ))}
          {!borderOff && <AdvancedControls>
            {borderProperties.filter(property => property !== "borderStyle").map(property => {
              const label = property === "borderWidth" ? "Exact border width" : "Exact border color";
              const key = borderKey(property);
              return <div key={property}>{borderField(property, label, fieldId => (
                <CssValueInput id={fieldId} property={key} value={borderValue(property)} pixelUnits={property === "borderWidth"}
                  hint={property === "borderWidth" ? "Enter a width such as 2px or thin." : "Enter a CSS color such as #275d38 or currentColor."}
                  onChange={value => onChange({ [key]: value })} />
              ))}</div>;
            })}
          </AdvancedControls>}
        </div>
        <Button type="button" variant="outline" size="xs" onClick={() => {
          onReset(borderKeys);
          setOpenedBorder(false);
        }}>Remove border</Button>
      </>}
      {(openedOutline || hasOutline) && <div className="space-y-2 rounded-md bg-zinc-50 p-2">
        {field("outlineStyle", "Outline style", fieldId => select(fieldId, styles.outlineStyle ?? "none",
          outlineStyles.map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })), outlineStyle => onChange({
            outlineStyle,
            ...(outlineStyle !== "none" && (styles.outlineWidth === undefined || pixelValue(styles.outlineWidth) === "0") && { outlineWidth: "1px" }),
          }), true))}
        {cssValue("outlineWidth", "Outline width", "Enter a nonnegative width such as 2px or thin.")}
        {cssValue("outlineOffset", "Outline offset", "Enter a length such as 3px or -2px.")}
        {cssValue("outlineColor", "Outline color", "Enter a CSS color such as #ad4214 or rgb(173 66 20 / 60%).")}
        <Button type="button" variant="outline" size="xs" onClick={() => {
          onReset(outlineProperties);
          setOpenedOutline(false);
        }}>Remove outline</Button>
      </div>}
    </StyleInspectorSection>
    <StyleInspectorSection title="Appearance" shortcut="Paint">
        {field("opacity", "Opacity", (fieldId) => (
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
            <input aria-label="Opacity slider" aria-valuetext={validPercentage ? `${percentage}%` : "Custom opacity"}
              className="h-8 min-w-14 flex-1 accent-orange-600 focus-visible:outline-ring"
              id={fieldId} type="range" min={0} max={100} step="any" value={validPercentage ? percentage : 100}
              onChange={(event) => setOpacity(String(Math.round(event.target.valueAsNumber)))} />
            <div className="flex w-24 items-start gap-1">
              <InspectorNumber label="Opacity percentage" max={100} value={validPercentage ? percentage : ""} placeholder="Custom" onChange={setOpacity} />
              <span aria-hidden="true" className="pt-2 text-xs text-zinc-600">%</span>
            </div>
          </div>
        ))}
        {field("mixBlendMode", "Blend mode", (fieldId) => select(fieldId, styles.mixBlendMode ?? "normal",
          blendModes.map(value => ({ value, label: value.replaceAll("-", " ") })), mixBlendMode => onChange({ mixBlendMode })))}
        {field("visibility", "Visibility", fieldId => select(fieldId, styles.visibility ?? "visible", [
          { value: "visible", label: "Visible" }, { value: "hidden", label: "Hidden" },
        ], visibility => onChange({ visibility }), true))}
        <div className="flex items-center justify-between gap-2" data-style-field={"Hide on " + device}>
          <label className="flex min-w-0 flex-1 items-center justify-between gap-2 text-xs font-medium text-zinc-800">
            Hide on {device}
            <input className="size-4 accent-orange-600" type="checkbox" role="switch" checked={!!node.hiddenAt?.[breakpoint]}
              onChange={event => onBreakpointHidden(event.target.checked)} />
          </label>
          {node.hiddenAt?.[breakpoint] && <Button type="button" variant="ghost" size="icon-xs"
            aria-label={"Reset hide on " + device} onClick={event => {
              event.currentTarget.parentElement?.querySelector("input")?.focus();
              onBreakpointHidden(false);
            }}><RotateCcw aria-hidden="true" /></Button>}
        </div>
        {field("borderRadius", "Corners", () => (
          <div className="space-y-1">
            <InspectorChoices label="Corner mode" value={separateCorners || mixedCorners ? "separate" : "linked"} options={[
              { value: "linked", label: "Linked", hint: "Set all four corners together." },
              { value: "separate", label: "Separate", hint: "Edit each corner independently." },
            ]} onChange={mode => {
              setSeparateCorners(mode === "separate");
              if (mode === "linked" && mixedCorners) {
                const first = radius[0] ?? "0px";
                onChange(Object.fromEntries(cornerProperties.map(key => [key, first])));
              }
            }} />
            {separateCorners || mixedCorners ? (
              <div className="grid grid-cols-1 items-start gap-1.5 @min-[16rem]:grid-cols-2">
                {cornerProperties.map((key, index) => <div key={key}>
                  {field(key, corners[index], fieldId => {
                    const value = radius[index];
                    const pixels = pixelValue(value);
                    return value !== undefined && pixels === "" ? (
                      <CssValueInput id={fieldId} label={corners[index] + " radius"} property={key} value={value} pixelUnits
                        hint="Enter a radius such as 12px or 50%." onChange={value => onChange({ [key]: value })} />
                    ) : (
                      <InspectorNumber label={corners[index] + " radius in pixels"} value={pixels}
                        placeholder="Default" onChange={value => onChange({ [key]: value + "px" })} />
                    );
                  }, false)}
                </div>)}
              </div>
            ) : (
              <div className="flex items-start gap-1.5">
                <InspectorNumber label="Corner radius in pixels" value={pixelValue(radius[0])}
                  placeholder={styles.borderRadius === undefined && radius[0] === undefined ? "Default" : "Custom"}
                  onChange={value => onChange({ borderRadius: value + "px" })} />
                <span aria-hidden="true" className="pt-2 text-xs text-zinc-600">px</span>
              </div>
            )}
          </div>
        ), false, ["borderRadius", ...cornerProperties])}
      <AdvancedControls>
        {cssValue("opacity", "Exact opacity", "Enter a number from 0 to 1 or a percentage from 0% to 100%.", normalizeOpacity)}
        {cssValue("borderRadius", "Exact corner radius", "Enter a radius such as 12px or 50%.")}
      </AdvancedControls>
    </StyleInspectorSection>
    <EffectsInspector node={node} breakpoint={breakpoint} styles={styles} onChange={onChange} onReset={onReset}
      shadowPresets={field("boxShadow", "Shadow", () => (
          <>
            {shadowEntries.length <= 1 && <InspectorChoices diagramColumns={4} label="Shadow presets" options={shadows.map((option) => ({
              ...option,
              icon: <span aria-hidden="true" className="grid h-8 w-full place-items-center">
                <span className="h-5 w-8 max-w-full scale-75 rounded border border-zinc-300 bg-white" style={{ boxShadow: option.value }} />
              </span>,
            }))} value={shadow} onChange={(boxShadow) => onChange({ boxShadow })} />}
            {shadowEntries.length <= 1 && !shadows.some((option) => option.value === shadow) && <p className="text-xs text-zinc-600">Custom shadow</p>}
          </>
        ), false)}
      exactShadow={<AdvancedControls>
        {cssValue("boxShadow", "Custom shadow", "Enter a shadow such as 0 4px 12px #0003, or none.")}
      </AdvancedControls>} />
    <ClippingInspector node={node} breakpoint={breakpoint} styles={styles} onChange={onChange} onReset={onReset} />
  </>;
}
