import { useId, useState, type ComponentProps, type ReactNode } from "react";

import type { Breakpoint, EditorNode, StyleValues } from "@/lib/builder-document";
import { defaultShadow, effectEntries, filterDefaults, maskDeclarations, maskDefaults, maskProperties, readFilter, readInset, readMasks, readShadow, shadowCss, type Mask } from "@/lib/builder-effects";
import { gradientCss, paintFromImage, splitCssList, splitCssTokens } from "@/lib/builder-fills";
import type { StyleDeclarations } from "@/lib/builder-styles";
import { FillImage, FillImageUrl } from "./fill-image-input";
import { FillSelect, GradientFields, PaintColorFields } from "./fills-inspector";
import { AddEntryMenu, OrderedStyleList } from "./ordered-style-list";
import { CssValueInput, InspectorField, StyleInspectorSection } from "./style-inspector-controls";

type EffectProps = {
  breakpoint: Breakpoint;
  node: EditorNode;
  styles: StyleValues;
  onChange: (styles: StyleDeclarations) => void;
  onReset: (properties: keyof StyleValues | readonly (keyof StyleValues)[]) => void;
};

function EffectValue({ label, ...props }: Omit<ComponentProps<typeof CssValueInput>, "id" | "label"> & { label: string }) {
  const id = useId();
  return <div className="grid min-w-0 content-start gap-1" data-style-field={label}>
    <label htmlFor={id} className="text-xs text-zinc-700">{label}</label>
    <CssValueInput id={id} {...props} />
  </div>;
}

const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
function withUnit(value: string, unit: string) {
  return numeric.test(value) ? value + unit : value;
}

const pairs = "grid grid-cols-2 gap-2";
const shadowFields = [["x", "Offset X"], ["y", "Offset Y"], ["blur", "Blur"], ["spread", "Spread"]] as const;

function ShadowFields({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const shadow = readShadow(value);
  if (!shadow) return <p className="break-all text-xs text-zinc-600">{value}</p>;
  return <>
    <FillSelect label="Shadow type" value={shadow.type} options={[
      { value: "outer", label: "Outer shadow" }, { value: "inset", label: "Inner shadow" },
    ]} onChange={type => onChange(shadowCss({ ...shadow, type: type === "inset" ? "inset" : "outer" }))} />
    <div className={pairs}>
      {shadowFields.map(([key, label]) => <EffectValue key={key} label={label} property="boxShadow" value={value}
        displayValue={shadow[key]} hint={key === "blur" ? "Enter a nonnegative length." : "Enter a signed length."}
        normalize={input => {
          const length = withUnit(input, "px");
          if (CSS.supports("margin-left", length)) return shadowCss({ ...shadow, [key]: length });
        }}
        onChange={onChange} />)}
    </div>
    <PaintColorFields value={shadow.color} label="Shadow color" onChange={color => onChange(shadowCss({ ...shadow, color }))} />
  </>;
}

type FilterProperty = "filter" | "backdropFilter";
const filterStacks = [
  { property: "filter", name: "Filter" },
  { property: "backdropFilter", name: "Backdrop filter" },
] as const;
const filterOptions = [{ value: "blur", label: "Blur" }, { value: "saturate", label: "Saturate" }];

function FilterFields({ property, value, onChange }: { property: FilterProperty; value: string; onChange: (value: string) => void }) {
  const filter = readFilter(value);
  if (!filter) return <p className="break-all text-xs text-zinc-600">{value}</p>;
  const blur = filter.type === "blur";
  return <>
    <FillSelect label="Filter type" value={filter.type} options={filterOptions} onChange={type => {
      if (type === "blur" || type === "saturate") onChange(`${type}(${filterDefaults[type]})`);
    }} />
    <EffectValue label="Amount" property={property} value={value} displayValue={filter.amount}
      hint={blur ? "Enter a nonnegative length." : "Enter a nonnegative percentage."}
      normalize={input => {
        const candidate = `${filter.type}(${withUnit(input, blur ? "px" : "%")})`;
        if (effectEntries(candidate, "space").length === 1) return candidate;
      }}
      onChange={onChange} />
  </>;
}

export function EffectsInspector({ breakpoint, node, styles, onChange, onReset, shadowPresets, exactShadow }: EffectProps & {
  shadowPresets: ReactNode;
  exactShadow: ReactNode;
}) {
  const shadows = effectEntries(styles.boxShadow);
  const filters = effectEntries(styles.filter, "space");
  const backdrop = effectEntries(styles.backdropFilter, "space");
  const stacks = { filter: filters, backdropFilter: backdrop };
  function setFilters(property: FilterProperty, entries: string[]) {
    const declarations: StyleDeclarations = {};
    declarations[property] = entries.length ? entries : "none";
    onChange(declarations);
  }
  return <StyleInspectorSection title="Effects" shortcut="Paint" action={<AddEntryMenu label="Add effect" items={[
    { label: "Shadow", add: () => onChange({ boxShadow: [...shadows, shadowCss(defaultShadow)] }) },
    ...filterStacks.map(({ property, name }) => ({ label: name, add: () => setFilters(property, [...stacks[property], `blur(${filterDefaults.blur})`]) })),
  ]} />}>
    {!shadows.length && !filters.length && !backdrop.length &&
      <p className="rounded-md bg-zinc-50 px-2 py-1.5 text-xs text-zinc-600">No shadows or filters</p>}
    {shadowPresets}
    <OrderedStyleList name="Shadow" entries={shadows} onChange={boxShadow => onChange({ boxShadow: boxShadow.length ? boxShadow : "none" })}>
      {(value, index, edit) => <ShadowFields key={index} value={value} onChange={edit} />}
    </OrderedStyleList>
    {filterStacks.map(({ property, name }) => styles[property] !== undefined && <InspectorField key={property}
      label={name + " effects"} properties={[property]} node={node} breakpoint={breakpoint} onReset={() => onReset(property)}>
      <OrderedStyleList name={name} entries={stacks[property]} onChange={entries => setFilters(property, entries)}>
        {(value, index, edit) => <FilterFields key={index} property={property} value={value} onChange={edit} />}
      </OrderedStyleList>
    </InspectorField>)}
    {exactShadow}
  </StyleInspectorSection>;
}

const insetSides = ["Inset top", "Inset right", "Inset bottom", "Inset left"];
const clipOptions = [{ value: "none", label: "None" }, { value: "inset", label: "Inset" }];
function ClipFields({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const inset = readInset(value);
  const type = inset ? "inset" : value === "none" ? "none" : "custom";
  return <>
    <FillSelect label="Clip path" value={type} options={type === "custom" ? [...clipOptions, { value: "custom", label: "Custom" }] : clipOptions}
      onChange={type => onChange(type === "inset" ? "inset(0px round 12px)" : "none")} />
    {type === "custom" && <p className="break-all text-xs text-zinc-600">{value}</p>}
    {inset && <div className={pairs}>
      {inset.sides.map((side, index) => <EffectValue key={index} label={insetSides[index]} property="clipPath"
        value={value} displayValue={side} hint="Enter a length or percentage."
        normalize={input => splitCssTokens(input).length === 1
          ? `inset(${inset.sides.with(index, withUnit(input, "px")).join(" ")} round ${inset.round})` : undefined}
        onChange={onChange} />)}
      <div className="col-span-2">
        <EffectValue label="Round" property="clipPath" value={value} displayValue={inset.round}
          hint="Enter a nonnegative radius, such as 12px or 10%."
          normalize={input => `inset(${inset.sides.join(" ")} round ${withUnit(input, "px")})`} onChange={onChange} />
      </div>
    </div>}
  </>;
}

const defaultMaskGradient = gradientCss(90, [
  { position: 0, color: "#000000", alpha: 100 },
  { position: 100, color: "#000000", alpha: 0 },
]);
const newMask = (maskImage: string): Mask => ({ ...maskDefaults, maskImage, maskRepeat: "no-repeat", maskSize: "cover" });
const maskSources = [{ value: "gradient", label: "Linear gradient" }, { value: "image", label: "Image" }];
const maskSizes = ["auto", "cover", "contain"];

function MaskFields({ mask, onChange, hasLowerMask }: { mask: Mask; hasLowerMask: boolean; onChange: (mask: Mask) => void }) {
  const id = useId();
  const [imageDraft, setImageDraft] = useState(false);
  const source = paintFromImage(mask.maskImage);
  const type = source.type === "solid" ? "custom" : source.type;
  const setSource = (maskImage: string) => onChange({ ...mask, maskImage });
  const sizeOptions = maskSizes.includes(mask.maskSize) ? maskSizes : [...maskSizes, { value: mask.maskSize, label: "Custom" }];
  return <>
    <FillSelect label="Mask source" value={imageDraft ? "image" : type}
      options={type === "custom" ? [...maskSources, { value: "custom", label: "Custom" }] : maskSources}
      onChange={type => {
        setImageDraft(type === "image");
        if (type === "gradient" && source.type !== "gradient") setSource(defaultMaskGradient);
      }} />
    {imageDraft ? <FillImageUrl id={id} label="Mask image URL" onCancel={() => setImageDraft(false)} onApply={image => {
      setSource(image);
      setImageDraft(false);
    }} /> : <>
      {source.type === "image" && <FillImage image={source.source} label="Mask image URL" onChange={setSource} />}
      {source.type === "gradient" && <GradientFields fill={source} onChange={fill => setSource(gradientCss(fill.angle, fill.stops))} />}
      {type === "custom" && <p className="break-all text-xs text-zinc-600">{mask.maskImage}</p>}
    </>}
    <FillSelect label="Mask mode" value={mask.maskMode} options={["match-source", "alpha", "luminance"]}
      onChange={maskMode => onChange({ ...mask, maskMode })} />
    <div className={pairs}>
      <FillSelect label="Mask size" value={mask.maskSize} options={sizeOptions} onChange={maskSize => onChange({ ...mask, maskSize })} />
      <FillSelect label="Mask repeat" value={mask.maskRepeat} options={["no-repeat", "repeat", "repeat-x", "repeat-y"]}
        onChange={maskRepeat => onChange({ ...mask, maskRepeat })} />
    </div>
    <EffectValue label="Exact mask size" value={mask.maskSize} property="maskSize"
      normalize={input => splitCssList(input).length === 1 && !/^(inherit|initial|unset|revert|revert-layer)$/i.test(input) ? input : undefined}
      hint="Enter one size, such as 120px auto or 100% 100%." onChange={maskSize => onChange({ ...mask, maskSize })} />
    {hasLowerMask && <FillSelect label="Composite" value={mask.maskComposite} options={["add", "subtract", "intersect", "exclude"]}
      onChange={maskComposite => onChange({ ...mask, maskComposite })} />}
  </>;
}

export function ClippingInspector({ breakpoint, node, styles, onChange, onReset }: EffectProps) {
  const id = useId();
  const [imageDraft, setImageDraft] = useState(false);
  const masks = readMasks(styles);
  const commit = (masks: Mask[]) => onChange(maskDeclarations(masks));
  return <StyleInspectorSection title="Clipping & masking" shortcut="Paint" action={<AddEntryMenu label="Add mask" items={[
    { label: "Linear gradient mask", add: () => { setImageDraft(false); commit([...masks, newMask(defaultMaskGradient)]); } },
    { label: "Image mask", add: () => setImageDraft(true) },
  ]} />}>
    <InspectorField label="Clipping" properties={["clipPath"]} node={node} breakpoint={breakpoint} onReset={() => onReset("clipPath")}>
      <ClipFields value={styles.clipPath ?? "none"} onChange={clipPath => onChange({ clipPath })} />
    </InspectorField>
    <InspectorField label="Mask layers" properties={maskProperties} node={node} breakpoint={breakpoint}
      onReset={() => { setImageDraft(false); onReset(maskProperties); }}>
      {!masks.length && !imageDraft && <p className="rounded-md bg-zinc-50 px-2 py-1.5 text-xs text-zinc-600">No masks</p>}
      {imageDraft && <FillImageUrl id={id} label="Mask image URL" onCancel={() => setImageDraft(false)} onApply={source => {
        commit([...masks, newMask(source)]);
        setImageDraft(false);
      }} />}
      <OrderedStyleList name="Mask" entries={masks} onChange={commit}>
        {(mask, index, edit) => <MaskFields key={index} mask={mask} hasLowerMask={index < masks.length - 1} onChange={edit} />}
      </OrderedStyleList>
    </InspectorField>
  </StyleInspectorSection>;
}
