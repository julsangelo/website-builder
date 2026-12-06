import { Fragment, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function AddEntryMenu({ label, items }: { label: string; items: { label: string; add: () => void }[] }) {
  return <DropdownMenu>
    <DropdownMenuTrigger aria-label={label} render={<Button type="button" size="icon-xs" variant="ghost" />}>
      <Plus aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" positionerClassName="!z-[72]">
      {items.map(item => <DropdownMenuItem key={item.label} onClick={item.add}>{item.label}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function OrderedStyleList<T>({ name, entries, onChange, children }: {
  name: string;
  entries: T[];
  onChange: (entries: T[]) => void;
  children: (entry: T, index: number, edit: (value: T) => void) => ReactNode;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [orderRevision, setOrderRevision] = useState(0);
  if (!entries.length) return null;
  function move(from: number, to: number) {
    setOrderRevision(revision => revision + 1);
    onChange(entries.with(from, entries[to]).with(to, entries[from]));
    list.current?.querySelectorAll("fieldset")[to]?.focus();
  }
  return <ol aria-label={name + " stack"} ref={list} className="grid gap-2">
    {entries.map((entry, index) => {
      const label = `${name} ${index + 1}`;
      return <li key={index} className="min-w-0">
        <fieldset tabIndex={-1} className="min-w-0 space-y-2 rounded-md bg-zinc-50 p-2 focus-visible:outline-ring">
          <legend className="px-1 text-xs font-medium text-zinc-700">{label}</legend>
          <div className="flex justify-end gap-0.5">
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Move ${label.toLowerCase()} up`}
              disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Move ${label.toLowerCase()} down`}
              disabled={index === entries.length - 1} onClick={() => move(index, index + 1)}><ArrowDown aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove ${label.toLowerCase()}`}
              onClick={event => {
                const fields = list.current?.querySelectorAll("fieldset");
                const fallback = event.currentTarget.closest("section")?.querySelector<HTMLButtonElement>("h2 button");
                (fields?.[Math.min(index, entries.length - 2)] ?? fallback)?.focus();
                setOrderRevision(revision => revision + 1);
                onChange(entries.toSpliced(index, 1));
              }}><X aria-hidden="true" /></Button>
          </div>
          <Fragment key={orderRevision}>{children(entry, index, value => onChange(entries.with(index, value)))}</Fragment>
        </fieldset>
      </li>;
    })}
  </ol>;
}
