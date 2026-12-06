import { conditionsKey, type RuleConditions } from "@/lib/builder-styles";
import { useStyleEnvironment } from "./preview-conditions";
import { useStyleEditing } from "./style-editing";
import { useId, useState, type ReactNode } from "react";
import { ChevronDown, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { resolveStyleProperty, type Breakpoint, type EditorNode, type StyleValues } from "@/lib/builder-document";

export type StyleShortcut = "Type" | "Layout" | "Paint" | "Motion";

export function StyleInspectorSection({ title, shortcut, action, children }: {
  title: string; shortcut: StyleShortcut; action?: ReactNode; children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();

  return (
    <section className="@container min-w-0 border-b border-zinc-200" data-style-section={title} data-shortcut={shortcut}>
      <h2 className="sticky top-0 z-10 flex bg-white shadow-[0_1px_2px_rgba(24,24,27,0.08)]">
        <Button
          aria-controls={id}
          aria-expanded={expanded}
          className="h-9 min-w-0 flex-1 justify-between rounded-none border-b border-zinc-100 bg-white px-4 text-xs font-semibold text-zinc-950 hover:bg-zinc-50 focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-500 aria-expanded:bg-white"
          onClick={() => setExpanded((open) => !open)}
          variant="ghost"
        >
          {title}
          <ChevronDown aria-hidden="true" className={`size-3.5 text-zinc-500 ${expanded ? "" : "-rotate-90"}`} />
        </Button>
        {action && <span className="grid shrink-0 place-items-center border-b border-zinc-100 pr-3"
          onClickCapture={() => setExpanded(true)}>{action}</span>}
      </h2>
      <div className={title === "Typography"
        ? "grid grid-cols-2 gap-2 px-3 pb-3 pt-2 [&>*:not([data-compact-pair])]:col-span-2"
        : "space-y-2 px-3 pb-3 pt-2"} hidden={!expanded} id={id}>{children}</div>
    </section>
  );
}

export function CssValueInput({ id, label, property, value: resolved, displayValue, hint, onChange, onClear, normalize, pixelUnits = false }: {
  id: string;
  label?: string;
  property: keyof StyleValues;
  value?: string | number;
  displayValue?: string;
  hint: string;
  normalize?: (value: string) => string | undefined;
  pixelUnits?: boolean;
  onChange: (value: string) => void;
  onClear?: () => void;
}) {
  const value = typeof resolved === "number" && pixelUnits ? `${resolved}px` : String(resolved ?? "");
  const cssProperty = property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  const [draft, setDraft] = useState<{ source: string; text: string; invalid: boolean } | null>(null);
  const activeDraft = draft?.source === value ? draft : null;
  const errorId = `${id}-error`;
  return (
    <div className="min-w-0">
      <Input
        aria-label={label}
        aria-describedby={activeDraft?.invalid ? errorId : undefined}
        aria-invalid={activeDraft?.invalid || undefined}
        className="bg-zinc-50 text-xs md:text-xs"
        id={id}
        onBlur={() => {
          if (onClear && activeDraft?.text === "") onClear();
          setDraft(null);
        }}
        onChange={(event) => {
          const text = event.target.value;
          const input = text.trim();
          if (!input && onClear) {
            setDraft({ source: value, text: "", invalid: false });
            return;
          }
          const candidate = normalize ? normalize(input) : input;
          const valid = candidate !== undefined && !/[;{}\\]/.test(candidate) && CSS.supports(cssProperty, candidate);
          setDraft({ source: valid ? candidate : value, text, invalid: !valid });
          if (valid && candidate !== value) onChange(candidate);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !activeDraft?.invalid) event.currentTarget.blur();
          if (event.key === "Escape") setDraft(null);
        }}
        placeholder="Default"
        spellCheck={false}
        value={activeDraft?.text ?? displayValue ?? value}
      />
      {activeDraft?.invalid && (
        <p className="mt-1 text-xs text-destructive" id={errorId}>
          {hint}
        </p>
      )}
    </div>
  );
}

const deviceNames = { base: "Desktop", tablet: "Tablet", mobile: "Mobile" };
const unitlessProperties: readonly (keyof StyleValues)[] = ["fontWeight", "lineHeight", "opacity", "zIndex", "order", "flexGrow", "flexShrink", "gridRow", "gridColumn"];

function formatStyleValue(property: keyof StyleValues, value: unknown) {
  if (typeof value === "number") return unitlessProperties.includes(property) ? String(value) : `${value} px`;
  if (typeof value === "string" && value.trim()) {
    return value.replace(/^([+-]?(?:\d+\.?\d*|\.\d+))(px|rem|em|vw|vh)$/i, "$1 $2");
  }
}

function propertyLabel(property: keyof StyleValues) {
  return property[0].toUpperCase() + property.slice(1).replace(/[A-Z]/g, (letter) => " " + letter.toLowerCase());
}

export function InspectorField({ label, id, node, breakpoint, properties, rendererDefault, inline = false, compactPair = false, onReset, children }: {
  label: string;
  id?: string;
  node: EditorNode;
  breakpoint: Breakpoint;
  properties: readonly (keyof StyleValues)[];
  rendererDefault?: string;
  inline?: boolean;
  compactPair?: boolean;
  onReset: () => void;
  children: ReactNode;
}) {
  const environment = useStyleEnvironment(node.id);
  const { when } = useStyleEditing();
  const values = properties.map((property) => ({ property, ...resolveStyleProperty(node, breakpoint, property, environment, when) }));
  const mixed = values.some(({ current }) => current.source !== values[0].current.source || conditionsKey(current.when) !== conditionsKey(values[0].current.when));
  const resetOutcomes = values.flatMap(({ property, resetTo }) => {
    if (!resetTo) return [];
    const name = properties.length === 1 ? label : propertyLabel(property);
    const inheritedValue = formatStyleValue(property, resetTo.value);
    const value = inheritedValue ?? rendererDefault;
    if (value === undefined) return [`Restore default · ${name}`];
    const source = inheritedValue === undefined || resetTo.source === "default" ? "default" : deviceNames[resetTo.source] + (resetTo.when ? ` · ${[resetTo.when.state, resetTo.when.colorScheme, resetTo.when.contrast && resetTo.when.contrast + " contrast", resetTo.when.container && "container query"].filter(Boolean).join(", ")}` : "");
    return [`Restore ${source} ${name.toLowerCase()} · ${value}`];
  });
  const resetLabel = resetOutcomes.join(". ");
  function sourceLabel(source: Breakpoint | "default", when?: RuleConditions) {
    if (source === "default") return "Default";
    if (when) {
      const conditions = [when.state, when.colorScheme, when.contrast && when.contrast + " contrast", when.container && "container query"].filter(Boolean);
      return `From ${deviceNames[source]} · ${conditions.join(", ")}`;
    }
    return `${source === breakpoint ? "Changed on" : "From"} ${deviceNames[source]}`;
  }

  return (
    <div data-compact-pair={compactPair || undefined} data-style-field={label} data-properties={properties.join(" ")} className={`min-w-0 items-center gap-x-2 gap-y-1 rounded-sm focus-visible:outline-2 focus-visible:outline-ring ${inline
      ? "grid grid-cols-[auto_minmax(0,8rem)] justify-between"
      : "flex flex-wrap"}`} role="group" aria-label={label} tabIndex={-1}>
      <label htmlFor={id} className="col-start-1 row-start-1 text-xs font-medium text-zinc-800">{label}</label>
      {(mixed || values[0].current.source !== "default") && (
        <div className={`ml-auto flex items-center gap-x-1 text-[10px] leading-tight text-zinc-600 ${inline
          ? "col-span-full row-start-2" : ""}`}>
          <span>{mixed ? "Mixed sources" : sourceLabel(values[0].current.source, values[0].current.when)}</span>
          {resetLabel && (
            <Tooltip>
              <TooltipTrigger aria-label={resetLabel} className="size-6 text-zinc-600 hover:text-orange-600"
                onClick={(event) => {
                  if (event.detail === 0) event.currentTarget.closest<HTMLElement>('[role="group"]')?.focus();
                  onReset();
                }}
                render={<Button variant="ghost" size="icon-sm" />} type="button">
                <RotateCcw aria-hidden="true" className="size-3" />
              </TooltipTrigger>
              <TooltipContent className="grid gap-1 wrap-anywhere">
                {resetOutcomes.map((outcome) => <span key={outcome}>{outcome}</span>)}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      )}
      {mixed && <ul className="w-full text-[11px] text-zinc-600">
        {values.map(({ property, current }) => <li key={property}>
          {propertyLabel(property)} · {sourceLabel(current.source, current.when)}
        </li>)}
      </ul>}
      <div data-style-control="" className={inline ? "col-start-2 row-start-1 min-w-0" : "w-full min-w-0 space-y-1"}>{children}</div>
    </div>
  );
}

export function AdvancedControls({ children }: { children: ReactNode }) {
  return <details className="min-w-0 border-t border-zinc-200 pt-2">
    <summary className="cursor-pointer rounded text-xs font-medium text-zinc-700 focus-visible:outline-ring">Advanced</summary>
    <div className="mt-3 space-y-3">{children}</div>
  </details>;
}

export function InspectorChoices({ label, options, value, onChange, diagramColumns }: {
  label: string;
  options: readonly { value: string; label: string; icon?: ReactNode; hint?: string }[];
  value?: string;
  onChange: (value: string) => void;
  diagramColumns?: 3 | 4;
}) {
  const layout = diagramColumns === 4 ? "grid grid-cols-4" : diagramColumns === 3 ? "grid grid-cols-3" : "flex flex-wrap";
  return <div role="group" aria-label={label} className={layout + " gap-1"}>
    {options.map((option) => <Button key={option.value} size="sm" variant="outline"
      aria-pressed={value === option.value} title={option.hint ?? option.label}
      className={(diagramColumns ? "h-auto min-w-0 flex-col whitespace-normal px-0.5 py-1 leading-tight" : "h-7 px-2")
        + " gap-1 text-[11px] aria-pressed:border-orange-400 aria-pressed:bg-orange-50 aria-pressed:text-orange-800"}
      onClick={() => onChange(option.value)}>{option.icon}{option.label}</Button>)}
  </div>;
}

export function InspectorNumber({ label, value, onChange, signed = false, count = false, min, max, placeholder, onStep }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  signed?: boolean;
  count?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  onStep?: (direction: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<{ source: string; text: string; invalid: boolean } | null>(null);
  const active = draft?.source === value ? draft : null;
  return <div className="min-w-0 flex-1">
    <Input aria-label={label} aria-invalid={active?.invalid || undefined} aria-describedby={active?.invalid ? id : undefined}
      inputMode={count ? "numeric" : "decimal"} className={`h-8 min-w-0 text-xs md:text-xs ${onStep ? "rounded-r-none border-0 text-right tabular-nums" : "bg-zinc-50"}`}
      onFocus={(event) => event.currentTarget.select()}
      value={active?.text ?? value} placeholder={placeholder} onBlur={() => setDraft(null)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setDraft(null);
        if (onStep && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
          event.preventDefault();
          setDraft(null);
          onStep(event.key === "ArrowUp" ? 1 : -1);
        }
        if (event.key === "Enter" && !active?.invalid) event.currentTarget.blur();
      }}
      onChange={(event) => {
        const text = event.target.value;
        const number = Number(text);
        const valid = /^-?(?:\d+\.?\d*|\.\d+)$/.test(text) && Number.isFinite(number)
          && number >= (min ?? (signed ? -Infinity : 0)) && (max === undefined || number <= max)
          && (!count || (Number.isSafeInteger(number) && number >= 1 && number <= 1000));
        const next = String(number);
        setDraft({ source: valid ? next : value, text, invalid: !valid });
        if (valid && next !== value) onChange(next);
      }} />
    {active?.invalid && <p id={id} className="mt-1 text-xs text-destructive">
      {count ? "Enter a whole number from 1 to 1000." : max !== undefined ? `Enter a number from ${min ?? 0} to ${max}.` : signed ? "Enter a number." : "Enter zero or a positive number."}
    </p>}
  </div>;
}
