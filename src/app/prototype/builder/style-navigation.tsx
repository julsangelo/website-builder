import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { MoreHorizontal, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { StyleShortcut } from "./style-inspector-controls";

const shortcuts: StyleShortcut[] = ["Type", "Layout", "Paint", "Motion"];
const aliases: Record<string, string> = {
  letterSpacing: "tracking", fontFamily: "typeface", textTransform: "case",
  borderRadius: "corner radius", whiteSpace: "wrap", backgroundImage: "background image URL",
};

function readSections(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>("[data-style-section]"), element => {
    const title = element.dataset.styleSection!;
    const shortcut = element.dataset.shortcut as StyleShortcut;
    const fields = Array.from(element.querySelectorAll<HTMLElement>("[data-style-field]"), field => {
      const label = field.dataset.styleField!;
      const context = field.closest("fieldset")?.querySelector("legend")?.textContent?.trim();
      const properties = (field.dataset.properties ?? "").split(" ");
      const terms = properties.flatMap(property => [
        property, property.replace(/[A-Z]/g, letter => " " + letter.toLowerCase()), aliases[property] ?? "",
      ]);
      return { element: field, label, context, keywords: [title, shortcut, label, context, ...terms].join(" ").toLowerCase() };
    });
    return { element, title, shortcut, fields };
  }).filter(section => section.fields.length);
}

type Section = ReturnType<typeof readSections>[number];
type Field = Section["fields"][number];

export function useStyleNavigation(query: string, setQuery: (query: string) => void) {
  const [sections, setSections] = useState<Section[]>([]);
  const [current, setCurrent] = useState<StyleShortcut>();
  const searchRef = useRef<HTMLInputElement>(null);
  const menuDestination = useRef<HTMLButtonElement | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  // Index the mounted controls, including collapsed disclosures. Changes of
  // display mode or selection therefore update all three navigation surfaces.
  const contentRef = useCallback((root: HTMLDivElement | null) => {
    if (!root) return;
    const refresh = () => setSections(readSections(root));
    refresh();
    setCurrent(undefined);
    const observer = new MutationObserver(records => {
      const selector = "[data-style-section], [data-style-field]";
      if (records.some(record => record.type === "attributes" ||
        [...record.addedNodes, ...record.removedNodes].some(node =>
          node instanceof Element && (node.matches(selector) || node.querySelector(selector))))) refresh();
    });
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-style-field", "data-properties"] });
    return () => observer.disconnect();
  }, []);

  const term = query.trim().toLowerCase();
  const matches = term ? sections.flatMap(section => section.fields
    .filter(field => term.split(/\s+/).every(word => field.keywords.includes(word)))
    .map(field => ({ section, field }))) : [];

  function navigate(section: Section, field?: Field) {
    const heading = section.element.querySelector<HTMLButtonElement>("h2 button")!;
    flushSync(() => {
      if (heading.getAttribute("aria-expanded") === "false") heading.click();
      setQuery("");
      setCurrent(section.shortcut);
    });
    const advanced = field?.element.closest("details");
    if (advanced) advanced.open = true;
    const compact = field?.element.closest("[data-compact-controls]");
    const expanded = compact?.parentElement?.querySelector<HTMLDetailsElement>(":scope > [data-expanded-controls]");
    if (expanded) expanded.open = false;
    const controls = field?.element.querySelector("[data-style-control]") ?? field?.element;
    const target = controls?.querySelector<HTMLElement>("input:not(:disabled), select:not(:disabled), button:not(:disabled), textarea:not(:disabled)") ?? heading;
    target.focus({ preventScroll: true });
    (field ? target : section.element).scrollIntoView({ block: field ? "center" : "start", inline: "nearest" });
  }

  function trackScroll(viewport: HTMLElement) {
    if (term) return;
    const top = viewport.getBoundingClientRect().top + 2;
    const firstVisible = sections.find(section => section.element.getBoundingClientRect().bottom > top);
    if (firstVisible) setCurrent(firstVisible.shortcut);
  }

  const menu = <DropdownMenu onOpenChange={open => { if (open) menuDestination.current = null; }}>
    <DropdownMenuTrigger aria-label="More properties" render={<Button size="icon-xs" variant="ghost" className="ml-auto" />}>
      <MoreHorizontal />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-44" finalFocus={() => menuDestination.current ?? true}>
      {sections.map(section => <DropdownMenuItem key={section.title} onClick={() => {
        menuDestination.current = section.element.querySelector("h2 button");
        navigate(section);
      }}>{section.title}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;

  const controls = <>
    <div className="flex items-center gap-2">
      <Search aria-hidden="true" className="size-3.5 shrink-0 text-zinc-600" />
      <Input aria-label="Search styles" className="h-7 flex-1 border-zinc-200 text-xs md:text-xs" placeholder="Search styles…" type="search"
        ref={searchRef} value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Escape" && query) { event.stopPropagation(); setQuery(""); }
          if (event.key === "ArrowDown" && matches.length) {
            event.preventDefault();
            resultsRef.current?.querySelector("button")?.focus();
          }
          if (event.key === "Enter" && matches.length) {
            event.preventDefault();
            navigate(matches[0].section, matches[0].field);
          }
        }} />
    </div>
    <nav aria-label="Style shortcuts" className="flex gap-1.5">
      {shortcuts.map(shortcut => {
        const destination = sections.find(section => section.shortcut === shortcut);
        return destination && <Button key={shortcut} size="sm" variant="outline" aria-label={"Jump to " + shortcut}
          aria-current={(current ?? sections[0]?.shortcut) === shortcut ? "location" : undefined}
          className="h-6 min-w-0 flex-1 rounded-lg px-1 text-xs aria-[current=location]:bg-orange-50"
          onClick={() => navigate(destination)}>{shortcut}</Button>;
      })}
    </nav>
  </>;

  const results = <div ref={resultsRef} className="p-2" aria-label="Style search results" role="region"
    onKeyDown={event => {
      const focused = event.target;
      if (!(focused instanceof HTMLButtonElement)) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        setQuery("");
        searchRef.current?.focus();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const next = event.key === "ArrowDown" ? focused.nextElementSibling : focused.previousElementSibling;
        if (next instanceof HTMLButtonElement) next.focus();
        else if (event.key === "ArrowUp") searchRef.current?.focus();
      }
    }}>
    {!matches.length && <p role="status" className="p-2 text-xs text-zinc-600">No matching styles.</p>}
    {matches.map(({ section, field }, index) => <Button key={`${section.title}:${field.context}:${field.label}:${index}`} variant="ghost"
      className="h-auto w-full justify-between gap-2 whitespace-normal px-2 py-2 text-left text-xs"
      onClick={() => navigate(section, field)}>
      {field.label}<span className="text-right text-[10px] font-normal text-zinc-500">{field.context || section.title}</span>
    </Button>)}
  </div>;

  return { contentRef, controls, menu, results, searching: Boolean(term), trackScroll };
}
