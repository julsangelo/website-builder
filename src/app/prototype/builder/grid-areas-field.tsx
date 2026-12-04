import { useState } from "react";

function areaRows(value: string) {
  return Array.from(value.matchAll(/"([^"]*)"|'([^']*)'/g), match => match[1] ?? match[2]);
}

export function gridAreaNames(template?: string) {
  const names = areaRows(template ?? "").flatMap(row => row.match(/[\w\u0080-\uFFFF-]+/g) ?? []);
  return [...new Set(names.filter(name => !/^(auto|span|default|initial|inherit|unset|revert|revert-layer)$/i.test(name))
    .map(name => CSS.escape(name)))];
}

export function GridAreasField({ id, value = "none", onChange }: {
  id: string; value?: string; onChange: (value: string) => void;
}) {
  const rows = areaRows(value);
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (rows.length ? rows.join("\n") : value);
  const input = text.trim();
  const template = !input || input === "none" ? "none" : /^["']/.test(input) ? input
    : input.split(/\r?\n/).map(row => JSON.stringify(row.trim())).join(" ");
  // The browser checks row width and that each named area forms one rectangle.
  const valid = draft === null || CSS.supports("grid-template-areas", template);
  function commit() {
    if (draft !== null && valid) {
      if (template !== value) onChange(template);
      setDraft(null);
    }
  }
  return <div>
    <textarea id={id} rows={2} className="w-full min-w-0 rounded-lg border border-input bg-zinc-50 px-2 py-1 text-xs"
      spellCheck={false} value={text} placeholder=". header header" aria-invalid={!valid || undefined}
      aria-describedby={id + "-hint"} onChange={event => setDraft(event.target.value)} onBlur={commit}
      onKeyDown={event => {
        if (event.key === "Escape") setDraft(null);
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) event.currentTarget.blur();
      }} />
    <p className={valid ? "text-[11px] text-zinc-500" : "text-xs text-destructive"} id={id + "-hint"}>
      {valid ? "One row per line. Use a dot for an empty cell." : "Use equal-width rows and rectangular named areas."}
    </p>
  </div>;
}
