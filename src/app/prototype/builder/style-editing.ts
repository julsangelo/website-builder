import { createContext, useContext } from "react";
import type { RuleConditions, StyleEnvironment } from "@/lib/builder-styles";

export const StyleEditing = createContext<{
  when: RuleConditions; preview: boolean; inherited: boolean;
  setWhen: (when: RuleConditions) => void; setPreview: (preview: boolean) => void; setInherited: (inherited: boolean) => void;
}>({
  when: {},
  preview: true,
  inherited: false,
  setWhen: () => {},
  setPreview: () => {},
  setInherited: () => {},
});
export const useStyleEditing = () => useContext(StyleEditing);

export function selectorStates(state: RuleConditions["state"]) {
  return state === "focus-visible" ? ["focus", "focus-visible"] as const : state ? [state] : [];
}

// Inspector values describe the condition being authored, even when the live
// preview is outside a query. The canvas continues to use measured conditions.
export function editingEnvironment(env: StyleEnvironment = {}, when: RuleConditions): StyleEnvironment {
  const containers = new Map(env.containers);
  if (when.container) {
    const { nodeId, axis, min, max } = when.container;
    const size = containers.get(nodeId) ?? { inline: 0 };
    containers.set(nodeId, { ...size, [axis]: Math.max(min ?? 0, Math.min(size[axis] ?? 0, max ?? Infinity)) });
  }
  return { ...env, states: [...new Set([...(env.states ?? []), ...selectorStates(when.state)])],
    colorScheme: when.colorScheme ?? env.colorScheme, contrast: when.contrast ?? env.contrast, containers };
}

export function conditionLabel(when: RuleConditions, containerName?: string) {
  return [when.state ? { hover: "Hover", active: "Active", focus: "Focus", "focus-visible": "Focus visible" }[when.state] : "Default",
    when.container && `${containerName ?? "Container"} · ${when.container.axis} ${when.container.min ?? 0}–${when.container.max ?? "∞"} px`,
    when.colorScheme && `${when.colorScheme} scheme`, when.contrast && `${when.contrast} contrast`].filter(Boolean).join(" · ");
}
