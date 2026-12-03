import { useLayoutEffect, useRef } from "react";
import type { EditorNode } from "@/lib/builder-document";

// Encode both identifiers so copies can bind the same local name independently.
function animationId(owner: string, name: string) {
  return "forma-" + Array.from(owner, char => char.codePointAt(0)!.toString(16)).join("-") + "_" + name;
}

export function previewAnimationName(node: EditorNode, value?: string) {
  if (!value || !node.keyframes?.length) return value;
  return value.split(",").map(part => {
    const name = part.trim();
    return node.keyframes!.some(def => def.name === name) ? animationId(node.id, name) : name;
  }).join(", ");
}

export function PreviewKeyframes({ node }: { node: EditorNode }) {
  const ref = useRef<HTMLStyleElement>(null);
  const { id, keyframes } = node;
  useLayoutEffect(() => {
    const sheet = ref.current?.sheet;
    if (!sheet || !keyframes) return;
    for (const definition of keyframes) {
      const index = sheet.insertRule(`@keyframes ${animationId(id, definition.name)} {}`, sheet.cssRules.length);
      const rule = sheet.cssRules[index] as CSSKeyframesRule;
      for (const { offset, styles } of definition.stops) {
        rule.appendRule(`${offset}% {}`);
        const stop = rule.cssRules[rule.cssRules.length - 1] as CSSKeyframeRule;
        for (const [property, value] of Object.entries(styles)) {
          const cssName = property.startsWith("--") ? property : property.replace(/[A-Z]/g, char => "-" + char.toLowerCase());
          stop.style.setProperty(cssName, value);
        }
      }
    }
    return () => { while (sheet.cssRules.length) sheet.deleteRule(0); };
  }, [id, keyframes]);
  return <style ref={ref} />;
}
