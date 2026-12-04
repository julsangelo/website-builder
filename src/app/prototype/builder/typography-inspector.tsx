import { useStyleEnvironment } from "./preview-conditions";
import { useId, useState, type ReactNode } from "react";

import {
  resolveStyles,
  type Breakpoint,
  type EditorNode,
  type StyleValues,
} from "@/lib/builder-document";
import { Combobox } from "@base-ui/react/combobox";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ChevronDown } from "lucide-react";
import {
  AdvancedControls, CssValueInput, InspectorChoices, InspectorField, InspectorNumber, StyleInspectorSection,
} from "./style-inspector-controls";

export function ownsText(node: EditorNode) {
  switch (node.type) {
    case "input":
    case "heading":
    case "text":
    case "button":
    case "card":
    case "quote":
    case "stat":
    case "accordion":
    case "form":
    case "navigation":
    case "footer":
      return true;
    case "section":
      return typeof node.metadata?.preset !== "string"
        && (node.content.title !== undefined || node.content.body !== undefined);
    case "box":
      return (!node.metadata?.appearance || node.metadata.appearance === "section")
        && (node.content.body !== undefined || (node.metadata?.appearance === "section" && node.content.title !== undefined));
    case "stack":
      return node.metadata?.appearance !== "split-content"
        && (node.content.title !== undefined || node.content.body !== undefined);
    default:
      return false;
  }
}


const textEffects = [
  ["textDecorationLine", "Decoration", [
    ["none", "None"], ["underline", "Underline"], ["overline", "Overline"], ["line-through", "Strikethrough"],
  ]],
  ["textTransform", "Capitalization", [
    ["none", "Original"], ["uppercase", "Uppercase"], ["lowercase", "Lowercase"], ["capitalize", "Capitalize"],
  ]],
] as const;

type TypographyProperty = "fontFamily" | "fontWeight" | "fontSize" | "lineHeight" | "color" | "textAlign" | "fontStyle" | "letterSpacing"
  | "textIndent" | "wordSpacing" | "whiteSpace" | "textWrapStyle" | "wordBreak" | "textOverflow" | "WebkitLineClamp"
  | "direction" | "fontKerning" | typeof textEffects[number][0];

const wrapOptions = [
  ["normal", "Wrap"], ["pre-wrap", "Wrap (keep breaks)"], ["balance", "Balance"],
  ["pre", "No wrap (keep breaks)"], ["nowrap", "No wrap"],
] as const;

// Known local faces from the picker with kerning pairs. Custom stacks may
// resolve to a different font on each device.
const kerningFamilies = new Set(["Arial, sans-serif", "Georgia, serif", '"Times New Roman", serif', "Verdana, sans-serif"]);
const editableAlpha = /^rgb\(from (.+) r g b \/ ([\d.]+)%\)$/i;

function textPaint(color: string | undefined) {
  const edited = color?.match(editableAlpha);
  if (edited) return { base: edited[1], alpha: edited[2] };
  const hex = color?.match(/^#([\da-f]{6})([\da-f]{2})?$|^#([\da-f]{3})([\da-f])?$/i);
  if (hex) {
    const base = "#" + (hex[1] ?? [...hex[3]].map(digit => digit.repeat(2)).join(""));
    const alpha = parseInt(hex[2] ?? hex[4]?.repeat(2) ?? "ff", 16) / 255 * 100;
    return { base, alpha: String(Number(alpha.toFixed(2))) };
  }
  if (color?.toLowerCase() === "transparent") return { base: "#000000", alpha: "0" };
  const functionalAlpha = color?.match(/(?:\/\s*|^rgba?\([^,]+,[^,]+,[^,]+,\s*|^hsla?\([^,]+,[^,]+,[^,]+,\s*)([\d.]+)(%?)\s*\)$/i);
  if (functionalAlpha && color) {
    const alpha = Number(functionalAlpha[1]) * (functionalAlpha[2] ? 1 : 100);
    return { base: color, alpha: String(Math.min(100, alpha)) };
  }
  return { base: color ?? "currentColor", alpha: undefined };
}

function withAlpha(base: string, alpha: string | undefined) {
  if (alpha !== undefined && /^(inherit|initial|unset|revert|revert-layer)$/i.test(base)) base = "currentColor";
  return alpha === undefined || (Number(alpha) === 100 && /^#[\da-f]{6}$/i.test(base))
    ? base : `rgb(from ${base} r g b / ${alpha}%)`;
}

const selectClass = "h-8 min-w-0 rounded-lg border border-input bg-zinc-50 px-2 text-xs focus-visible:outline-2 focus-visible:outline-ring";
const fonts = [
  ["System sans", "system-ui"], ["Arial", "Arial, sans-serif"], ["Georgia", "Georgia, serif"],
  ["Times New Roman", '"Times New Roman", serif'], ["Verdana", "Verdana, sans-serif"],
  ["Courier New", '"Courier New", monospace'],
].map(([label, value]) => ({ label, value }));

const weights = [
  ["100", "Thin"], ["200", "Extra light"], ["300", "Light"], ["400", "Regular"],
  ["500", "Medium"], ["600", "Semibold"], ["700", "Bold"], ["800", "Extra bold"], ["900", "Black"],
] as const;

function FontPicker({ id, styles, onChange }: {
  id: string;
  styles: Pick<StyleValues, "fontFamily" | "fontWeight" | "fontStyle">;
  onChange: (value: string) => void;
}) {
  const family = styles.fontFamily;
  const selected = fonts.find((font) => font.value === family) ?? (family ? { label: family, value: family } : null);
  return (
    <div className="min-w-0 space-y-1">
      <Combobox.Root items={fonts} value={selected} onValueChange={(font) => {
        if (font) onChange(font.value);
      }}>
        <div className="relative">
          <Combobox.Input id={id} className={selectClass + " w-full pr-8"} placeholder="Search fonts" title={selected?.label} />
          <Combobox.Trigger aria-label="Show fonts" className="absolute inset-y-0 right-0 grid w-8 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </Combobox.Trigger>
        </div>
        <Combobox.Portal>
          <Combobox.Positioner align="start" sideOffset={4} className="z-[75]">
            <Combobox.Popup className="max-h-[min(14rem,var(--available-height))] w-[var(--anchor-width)] max-w-[var(--available-width)] overflow-auto rounded-lg border bg-white p-1 text-xs shadow-md">
              <Combobox.Empty className="p-2">No matching fonts</Combobox.Empty>
              <Combobox.List>
                {(font: typeof fonts[number]) => (
                  <Combobox.Item key={font.value} value={font}
                    className="cursor-default rounded px-2 py-1.5 data-highlighted:bg-orange-50 data-selected:font-semibold"
                    style={{ fontFamily: font.value }}
                  >{font.label}</Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
      <p className="wrap-anywhere rounded border border-zinc-100 px-2 py-1 text-sm" style={{
        fontFamily: family, fontWeight: styles.fontWeight, fontStyle: styles.fontStyle,
      }}>
        Aa Bb Cc
      </p>
    </div>
  );
}

const sizeUnits = [["px", "px"], ["rem", "rem"], ["em", "em"], ["%", "%"], ["vw", "vw"], ["vh", "vh"]] as const;
const spacingUnits = [["", "×"], ...sizeUnits] as const;

function TypographyMeasure({ label, value, onChange, lineSpacing }: {
  label: string; value?: string | number; onChange: (value: string) => void; lineSpacing?: boolean;
}) {
  const units = lineSpacing ? spacingUnits : sizeUnits;
  const [preferredUnit, setPreferredUnit] = useState(lineSpacing ? "" : "px");
  const cssValue = typeof value === "number" && !lineSpacing ? value + "px" : String(value ?? "");
  const match = /^(?:([+]?(?:\d+\.?\d*|\.\d+))([a-z%]*))$/i.exec(cssValue);
  const parsed = match && units.some(([unit]) => unit === match[2].toLowerCase()) ? match : null;
  const amount = parsed?.[1] ?? (cssValue === "0" ? "0" : "");
  const unit = parsed?.[2].toLowerCase() ?? preferredUnit;
  const step = unit === "" || unit === "em" || unit === "rem" ? 0.1 : 1;

  function stepValue(direction: number) {
    const start = amount === "" ? (lineSpacing ? (unit === "%" ? 100 : unit === "" ? 1 : 16) : 16) : Number(amount);
    const next = Math.max(0, Number((start + direction * step).toFixed(8)));
    onChange(next + unit);
  }

  return (
    <div className="space-y-1">
      <div className="flex min-w-0 items-start rounded-lg border border-input bg-zinc-50 focus-within:border-ring">
        <InspectorNumber label={label} value={amount} onStep={stepValue} placeholder={cssValue && !amount ? "Custom" : "Default"}
          onChange={(number) => onChange(number + unit)} />
        <select aria-label={label + " unit"} className="h-8 w-12 shrink-0 rounded-r-lg bg-transparent text-xs text-zinc-600 focus-visible:outline-ring" value={unit}
          onChange={(event) => {
            setPreferredUnit(event.target.value);
            if (amount !== "") onChange(amount + event.target.value);
          }}>
          {units.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </div>
      {cssValue && !amount && <p className="wrap-anywhere text-xs text-zinc-500">{cssValue}</p>}
    </div>
  );
}

const alignmentOptions = [
  { value: "left", label: "Left", icon: <AlignLeft aria-hidden="true" /> },
  { value: "center", label: "Center", icon: <AlignCenter aria-hidden="true" /> },
  { value: "right", label: "Right", icon: <AlignRight aria-hidden="true" /> },
  { value: "justify", label: "Justify", icon: <AlignJustify aria-hidden="true" /> },
];

export function TypographyInspector({ breakpoint, node, onChange, onReset }: {
  breakpoint: Breakpoint;
  node: EditorNode;
  onChange: (styles: Partial<StyleValues>) => void;
  onReset: (property: TypographyProperty | readonly TypographyProperty[]) => void;
}) {
  const id = useId();
  const environment = useStyleEnvironment(node.id);
  const styles = resolveStyles(node, breakpoint, environment);
  const fieldId = (property: TypographyProperty) => id + "-" + property;

  function field(property: TypographyProperty, label: string, children: ReactNode, controlId?: string,
    properties: readonly TypographyProperty[] = [property]) {
    return (
      <InspectorField key={property} compactPair={["fontWeight", "fontSize", "lineHeight", "letterSpacing", "textIndent", "wordSpacing"].includes(property)} id={controlId} label={label} properties={properties} node={node}
        breakpoint={breakpoint} onReset={() => onReset(properties.length === 1 ? property : properties)}>
        {children}
      </InspectorField>
    );
  }

  function raw(property: TypographyProperty, hint: string, controlId = fieldId(property)) {
    return (
      <CssValueInput id={controlId} property={property} hint={hint} value={styles[property]}
        pixelUnits={["fontSize", "letterSpacing", "textIndent", "wordSpacing"].includes(property)}
        onChange={(value) => onChange({ [property]: value })} />
    );
  }

  function select(property: TypographyProperty, label: string, options: readonly (readonly [string, string])[],
    value = String(styles[property] ?? ""), change = (value: string) => onChange({ [property]: value }),
    properties?: readonly TypographyProperty[]) {
    return field(property, label, (
      <select className={selectClass + " w-full"} id={fieldId(property)} value={value}
        onChange={(event) => change(event.target.value)}>
        <option disabled value="">Default</option>
        {value && !options.some(([option]) => value === option) && <option value={value}>Custom · {value}</option>}
        {options.map(([option, name]) => <option key={option} value={option}>{name}</option>)}
      </select>
    ), fieldId(property), properties);
  }

  const color = styles.color;
  const paint = textPaint(color);
  const multiline = node.type !== "input";
  const balance = styles.textWrapStyle === "balance" && !["pre", "nowrap"].includes(styles.whiteSpace ?? "");
  const alignment = styles.textAlign;
  const weight = String(styles.fontWeight ?? "");
  const namedWeight = weight.toLowerCase();
  const weightOptions = weights.map(([value, label]) => [
    (namedWeight === "normal" && value === "400") || (namedWeight === "bold" && value === "700") ? weight : value,
    label,
  ] as const);
  return (
    <StyleInspectorSection title="Typography" shortcut="Type">
      {field("fontFamily", "Font", <FontPicker id={fieldId("fontFamily")} styles={styles}
        onChange={(value) => onChange({ fontFamily: value })} />, fieldId("fontFamily"))}
      {select("fontWeight", "Weight", weightOptions)}
      {field("fontSize", "Size", <TypographyMeasure label="Size" value={styles.fontSize}
        onChange={(value) => onChange({ fontSize: value })} />)}
      {field("lineHeight", "Line spacing", <TypographyMeasure label="Line spacing" value={styles.lineHeight}
        onChange={(value) => onChange({ lineHeight: value })} lineSpacing />)}
      {field("letterSpacing", "Letter spacing", raw("letterSpacing", "Enter a length such as -0.02em or 1px."),
        fieldId("letterSpacing"))}
      {field("color", "Text color", (
        <div className="flex min-w-0 items-start gap-2">
          <div className="relative size-8 shrink-0 rounded-md border border-input focus-within:ring-2 focus-within:ring-ring"
            style={{ backgroundColor: color }}>
            <input type="color" aria-label="Pick text color" title="Pick text color"
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              value={/^#[\da-f]{6}$/i.test(paint.base) ? paint.base : "#000000"}
              onInput={(event) => onChange({ color: withAlpha(event.currentTarget.value, paint.alpha) })} />
          </div>
          <div className="min-w-0 flex-1">{raw("color", "Enter a color such as #275d38 or red.")}</div>
          <div className="flex w-[4.5rem] shrink-0 items-center rounded-lg border border-input bg-zinc-50 pr-1 text-xs">
            <InspectorNumber label="Text color alpha" value={paint.alpha ?? ""} placeholder="Auto" max={100}
              onChange={(alpha) => onChange({ color: withAlpha(paint.base, alpha) })} />
            <span aria-hidden="true">%</span>
          </div>
        </div>
      ), fieldId("color"))}
      {field("textAlign", "Alignment", <>
        <InspectorChoices label="Text alignment" options={alignmentOptions} value={alignment} diagramColumns={4}
          onChange={(value) => onChange({ textAlign: value as StyleValues["textAlign"] })} />
        {alignment && !alignmentOptions.some(({ value }) => value === alignment) &&
          <p className="wrap-anywhere text-xs text-zinc-500">{alignment}</p>}
      </>)}
      {field("textIndent", "Text indent", raw("textIndent", "Enter a length or percentage such as 1em or 5%."), fieldId("textIndent"))}
      {field("wordSpacing", "Word spacing", raw("wordSpacing", "Enter a length such as 2px, or normal."), fieldId("wordSpacing"))}
      <fieldset className="min-w-0 rounded-lg bg-zinc-50 p-2">
        <legend className="px-1 text-xs font-medium text-zinc-700">Text flow &amp; features</legend>
        <div className="grid min-w-0 grid-cols-2 gap-2">
          {multiline && select("whiteSpace", "Wrapping", wrapOptions, balance ? "balance" : styles.whiteSpace ?? "",
            (value) => {
              if (value === "balance") onChange({ whiteSpace: "pre-wrap", textWrapStyle: "balance" });
              else onChange({ whiteSpace: value as StyleValues["whiteSpace"], ...(styles.textWrapStyle === "balance" && { textWrapStyle: "auto" }) });
            }, ["whiteSpace", "textWrapStyle"])}
          {multiline && select("wordBreak", "Word break", [["normal", "Normal"], ["break-all", "Break all"], ["keep-all", "Keep all"]])}
          {select("textOverflow", "Text overflow", [["clip", "Clip"], ["ellipsis", "Ellipsis"]])}
          {multiline && field("WebkitLineClamp", "Line clamp", (
            <CssValueInput id={fieldId("WebkitLineClamp")} property="WebkitLineClamp"
              value={styles.WebkitLineClamp ?? styles.lineClamp} displayValue={String(styles.WebkitLineClamp ?? styles.lineClamp ?? "None")}
              normalize={(value) => /^none$/i.test(value) ? "none" : /^[1-9]\d*$/.test(value) ? value : undefined}
              hint="Enter None or a positive whole number."
              onChange={(value) => onChange({ WebkitLineClamp: value })} />
          ), fieldId("WebkitLineClamp"))}
          {textEffects.map(([property, label, options]) => select(property, label, options))}
          {select("direction", "Language flow", [["inherit", "Inherit"], ["ltr", "Left to right"], ["rtl", "Right to left"]], styles.direction ?? "inherit")}
          {(kerningFamilies.has(styles.fontFamily ?? "") || styles.fontKerning !== undefined) &&
            select("fontKerning", "Font features", [["auto", "Automatic kerning"], ["normal", "Kerning on"], ["none", "Kerning off"]], styles.fontKerning ?? "auto")}
        </div>
      </fieldset>
      <AdvancedControls>
        {select("fontStyle", "Style", [["normal", "Normal"], ["italic", "Italic"]])}
        {([
          ["fontFamily", "Custom font family", 'Enter a font family or stack such as Georgia, serif.'],
          ["fontWeight", "Custom weight", "Enter a weight from 1 to 1000, or use a name such as bold."],
          ["fontStyle", "Custom style", "Enter normal, italic, or an oblique angle such as oblique 12deg."],
          ["fontSize", "Custom size", "Enter a nonnegative CSS size such as 24px or clamp(1rem, 3vw, 2rem)."],
          ["lineHeight", "Custom line height", "Enter a nonnegative multiple, percentage, or length, or use normal."],
          ["textAlign", "Custom alignment", "Enter a text alignment such as start or end."],
        ] as const).map(([property, label, hint]) => {
          const controlId = fieldId(property) + "-advanced";
          return <div key={property} data-style-field={label} data-properties={property}>
            <label className="text-[11px] font-medium text-zinc-700" htmlFor={controlId}>{label}</label>
            {raw(property, hint, controlId)}
          </div>;
        })}
      </AdvancedControls>
    </StyleInspectorSection>
  );
}
