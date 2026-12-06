import { useContext, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isContainer, resolveStyles, type Breakpoint, type EditorNode, type PageDocument, type StyleValues } from "@/lib/builder-document";
import { conditionsKey, validConditions, type RuleConditions, type StyleDeclarations, type StyleEnvironment } from "@/lib/builder-styles";
import { breakpointRanges } from "@/lib/builder-breakpoints";
import { CssValueInput, InspectorField, StyleInspectorSection } from "./style-inspector-controls";
import { useStyleEditing } from "./style-editing";
import { StyleEnvironments } from "./preview-conditions";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div data-style-field={label} className="grid min-w-0 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-center gap-1.5">
    <span className="text-[11px] text-zinc-600">{label}</span><div data-style-control="" className="min-w-0">{children}</div>
  </div>;
}
function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return <div className="relative min-w-0"><select aria-label={label} value={value} onChange={event => onChange(event.target.value)}
    className="h-7 w-full min-w-0 appearance-none rounded-lg border border-input bg-white pl-2 pr-6 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring">
    {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
  </select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-1 top-1.5 size-4 text-zinc-500" /></div>;
}
function Bounds({ value, onChange }: { value: NonNullable<RuleConditions["container"]>; onChange: (value: NonNullable<RuleConditions["container"]>) => void }) {
  const [error, setError] = useState(false);
  const errorId = useId();
  return <>
    <Row label="Min / max"><div className="flex gap-1">
      {(["min", "max"] as const).map(bound => <Input key={`${value.nodeId}:${value.axis}:${bound}:${value[bound]}`} aria-label={`Container ${bound} (px)`}
        aria-invalid={error || undefined} aria-describedby={error ? errorId : undefined}
        className="h-7 min-w-0 px-1.5 text-xs md:text-xs" placeholder="None" defaultValue={value[bound] ?? ""} inputMode="decimal"
        onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
        onBlur={event => {
          const raw = event.currentTarget.value.trim();
          const candidate = { ...value, [bound]: raw ? Number(raw) : undefined };
          const valid = (!raw || /^(?:\d+\.?\d*|\.\d+)$/.test(raw)) && validConditions({ container: candidate });
          setError(!valid);
          if (valid) onChange(candidate);
        }} />)}
    </div></Row>
    {error && <p role="alert" id={errorId} className="text-xs text-destructive">Use nonnegative CSS pixels; max must be at least min.</p>}
  </>;
}

export function ResponsiveInspector({ node, page, breakpoint, environment, onTarget, onChange, onReset }: {
  node: EditorNode; page: PageDocument; breakpoint: Breakpoint; environment?: StyleEnvironment;
  onTarget: (value: Breakpoint) => void; onChange: (styles: StyleDeclarations) => void;
  onReset: (properties: readonly (keyof StyleValues)[]) => void;
}) {
  const editing = useStyleEditing();
  const environments = useContext(StyleEnvironments);
  const { when, setWhen } = editing;
  const id = useId();
  const ancestors: EditorNode[] = [];
  for (let parent = node.parentId; parent; parent = page.nodes[parent]?.parentId) {
    const ancestor = page.nodes[parent];
    if (!ancestor) break;
    ancestors.push(ancestor);
  }
  const containers = ancestors.map(ancestor => ({ node: ancestor, styles: resolveStyles(ancestor, breakpoint, environments.get(ancestor.id)) }))
    .filter(({ styles }) => styles.containerType === "inline-size" || styles.containerType === "size");
  const container = containers.find(candidate => candidate.node.id === when.container?.nodeId);
  const local = conditionsKey(when) === conditionsKey() ? node.styles[breakpoint]
    : node.rules?.find(rule => rule.breakpoint === breakpoint && conditionsKey(rule.when) === conditionsKey(when))?.styles;
  const properties = Object.keys(local ?? {}) as (keyof StyleValues)[];
  const styles = resolveStyles(node, breakpoint, environment);
  const choose = <K extends "state" | "colorScheme" | "contrast">(key: K, value: string) => setWhen({ ...when, [key]: value || undefined });
  return <StyleInspectorSection title="Responsive & states" shortcut="Motion">
    <p className="text-[11px] text-zinc-600">Make overrides without changing the base style.</p>
    <Row label="Target"><Choice label="Breakpoint target" value={breakpoint} options={[["base", "Desktop"], ["tablet", "Tablet"], ["mobile", "Mobile"]]} onChange={value => onTarget(value as Breakpoint)} /></Row>
    <Row label="Range"><output aria-label="Breakpoint range" className="block rounded-lg border border-input px-2 py-1 text-[11px]">{breakpointRanges[breakpoint]}</output></Row>
    <Row label="Selector state"><Choice label="Selector state" value={when.state ?? ""} options={[["", "Default"], ["hover", "Hover"], ["active", "Active"],
      ...(node.type === "button" || node.type === "input" ? [["focus", "Focus"], ["focus-visible", "Focus visible"]] as const : [])]} onChange={value => choose("state", value)} /></Row>
    {when.state && <label className="flex items-center gap-2 text-[11px] text-zinc-600"><input type="checkbox" checked={editing.preview} onChange={event => editing.setPreview(event.target.checked)} />Preview selector state</label>}
    <Row label="Cascade"><Choice label="Cascade" value={editing.inherited ? "inherited" : "local"} options={[["local", "Local override"], ["inherited", "Inherited values"]]} onChange={value => editing.setInherited(value === "inherited")} /></Row>
    <p className="text-[11px] text-zinc-500">{editing.inherited ? "Showing values without this override. Choose Local override to edit." : properties.length ? `${properties.length} local declarations. Each field shows its effective source.` : "Inherited values; the next edit creates a local override."}</p>
    <div className="space-y-1.5 rounded-md bg-[#f8f7f4] p-2">
      <h3 className="text-[11px] font-semibold text-zinc-600">Container query</h3>
      <Row label="Container"><Choice label="Query container" value={when.container?.nodeId ?? ""} options={[["", "None"], ...containers.map(({ node: ancestor, styles }) => [ancestor.id, String(styles.containerName ?? ancestor.metadata?.label ?? ancestor.type)] as const),
        ...(when.container && !container ? [[when.container.nodeId, "Unavailable ancestor"]] as const : [])]} onChange={value => setWhen({ ...when, container: value ? { nodeId: value, axis: "inline" } : undefined })} /></Row>
      {when.container ? <>
        <Row label="Container name"><output className="block break-words text-xs">{String(container?.styles.containerName ?? container?.node.metadata?.label ?? container?.node.type ?? "Unavailable")}</output></Row>
        <Row label="Query axis"><Choice label="Query axis" value={when.container.axis} options={[["inline", "Inline size"], ...(container?.styles.containerType === "size" || when.container.axis === "block" ? [["block", "Block size"]] as const : [])]}
          onChange={value => setWhen({ ...when, container: { ...when.container!, axis: value as "inline" | "block" } })} /></Row>
        <p className="text-[10px] text-zinc-500">Containment: {container?.styles.containerType ?? "unavailable"}. Bounds are inclusive.</p>
        <Bounds key={`${when.container.nodeId}:${when.container.axis}`} value={when.container} onChange={value => setWhen({ ...when, container: value })} />
      </> : <p className="text-[10px] text-zinc-500">Name and enable containment on an ancestor to query its size.</p>}
    </div>
    <div className="space-y-1.5 rounded-md bg-[#f8f7f4] p-2">
      <h3 className="text-[11px] font-semibold text-zinc-600">Preference query</h3>
      <Row label="Color scheme"><Choice label="Color scheme" value={when.colorScheme ?? ""} options={[["", "System"], ["light", "Light"], ["dark", "Dark"]]} onChange={value => choose("colorScheme", value)} /></Row>
      <Row label="Contrast"><Choice label="Contrast" value={when.contrast ?? ""} options={[["", "Unrestricted"], ["more", "More"], ["less", "Less"]]} onChange={value => choose("contrast", value)} /></Row>
      <Button variant="outline" size="sm" className="h-7 text-xs" disabled={!properties.length} onClick={() => onReset(properties)}>Reset override</Button>
    </div>
    {isContainer(node.type) && <fieldset className="space-y-2 rounded-md border border-zinc-200 p-2" disabled={editing.inherited}>
      <legend className="px-1 text-[11px] font-semibold text-zinc-600">This query container</legend>
      <InspectorField label="Container name" id={`${id}-name`} node={node} breakpoint={breakpoint} properties={["containerName"]} onReset={() => onReset(["containerName"])}>
        <CssValueInput id={`${id}-name`} label="Container name" property="containerName" value={styles.containerName} hint="Enter a CSS container name." onChange={containerName => onChange({ containerName })} onClear={() => onReset(["containerName"])} />
      </InspectorField>
      <InspectorField label="Containment" node={node} breakpoint={breakpoint} properties={["containerType"]} onReset={() => onReset(["containerType"])}>
        <Choice label="Containment" value={styles.containerType ?? "normal"} options={[["normal", "None"], ["inline-size", "Inline size"], ["size", "Inline & block size"]]} onChange={value => onChange({ containerType: value })} />
      </InspectorField>
      <p className="text-[10px] text-zinc-500">Block-size containment needs an explicit height.</p>
    </fieldset>}
  </StyleInspectorSection>;
}
