import { createContext, useContext, useEffect, useState } from "react";
import type { PageDocument } from "@/lib/builder-document";
import type { SelectorState, StyleEnvironment } from "@/lib/builder-styles";

export const StyleEnvironments = createContext<ReadonlyMap<string, StyleEnvironment>>(new Map());
export function useStyleEnvironment(id: string) {
  return useContext(StyleEnvironments).get(id);
}

const states: SelectorState[] = ["hover", "active", "focus", "focus-visible"];

// Observe nodes with conditional rules and the selected node while authoring.
// Both inspector and renderer receive this snapshot; observing never edits the document.
export function usePreviewConditions(page: PageDocument | null, selectedId?: string, queryContainerId?: string) {
  const [environments, setEnvironments] = useState(new Map<string, StyleEnvironment>());
  useEffect(() => {
    const nodes = Object.values(page?.nodes ?? {}).filter(node => node.rules?.length || node.id === selectedId);
    const artboard = document.querySelector("[data-style-preview]");
    if (!nodes.length || !artboard) {
      queueMicrotask(() => setEnvironments(current => current.size ? new Map() : current));
      return;
    }
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const more = matchMedia("(prefers-contrast: more)");
    const less = matchMedia("(prefers-contrast: less)");
    const containerIds = new Set(nodes.flatMap(node => node.rules?.flatMap(rule => rule.when.container ? [rule.when.container.nodeId] : []) ?? []));
    if (queryContainerId) containerIds.add(queryContainerId);
    const sizes = new Map<Element, ResizeObserverSize>();
    const observed = new Set<Element>();
    let frame = 0;
    let previous = "";
    function schedule() {
      if (!frame) frame = requestAnimationFrame(refresh);
    }
    const resize = new ResizeObserver(entries => {
      for (const entry of entries) sizes.set(entry.target, entry.contentBoxSize[0]);
      schedule();
    });
    function refresh() {
      frame = 0;
      const frames = new Map(Array.from(artboard!.querySelectorAll<HTMLElement>("[data-node-id]"), el => [el.dataset.nodeId!, el]));
      const activeContainers = new Set<Element>();
      for (const id of containerIds) {
        const element = frames.get(id);
        if (element) {
          activeContainers.add(element);
          if (!observed.has(element)) { observed.add(element); resize.observe(element); }
        }
      }
      for (const element of observed) {
        if (!activeContainers.has(element)) { resize.unobserve(element); observed.delete(element); sizes.delete(element); }
      }
      const next = new Map<string, StyleEnvironment>();
      for (const node of nodes) {
        const element = frames.get(node.id);
        const target = element?.querySelector(":scope > [data-style-surface]") ?? element;
        const containers = new Map<string, { inline: number; block?: number }>();
        for (const id of containerIds) {
          const ancestor = frames.get(id);
          if (!ancestor || !element || ancestor === element || !ancestor.contains(element)) continue;
          const size = sizes.get(ancestor);
          const type = getComputedStyle(ancestor).containerType;
          if (size && (type === "size" || type === "inline-size")) {
            containers.set(id, { inline: size.inlineSize, ...(type === "size" && { block: size.blockSize }) });
          }
        }
        next.set(node.id, { states: states.filter(state =>
          (!state.startsWith("focus") || node.type === "button" || node.type === "input") &&
          (target?.matches(":" + state) || state.startsWith("focus") && target?.querySelector(":" + state))),
          colorScheme: dark.matches ? "dark" : "light", contrast: more.matches ? "more" : less.matches ? "less" : undefined, containers });
      }
      const signature = JSON.stringify([...next], (_, value) => value instanceof Map ? [...value] : value);
      if (signature !== previous) { previous = signature; setEnvironments(next); }
    }
    const mutation = new MutationObserver(schedule);
    mutation.observe(artboard, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
    const events = ["pointerover", "pointerout", "pointerdown", "pointerup", "pointercancel", "focusin", "focusout", "keydown", "keyup"];
    for (const event of events) document.addEventListener(event, schedule, true);
    for (const media of [dark, more, less]) media.addEventListener("change", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutation.disconnect();
      for (const event of events) document.removeEventListener(event, schedule, true);
      for (const media of [dark, more, less]) media.removeEventListener("change", schedule);
    };
  }, [page, selectedId, queryContainerId]);
  return environments;
}
