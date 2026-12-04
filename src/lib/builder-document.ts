import { clearStyleLonghands, resetBoxSides } from "./builder-layout.ts";
import {
  conditionsKey, validConditions, validKeyframes, validOrderedValue,
  type KeyframeDefinition, type RuleConditions, type StyleDeclarations, type StyleRule,
} from "./builder-styles.ts";
export { resolveStyles, resolveStyleProperty, type StyleValues } from "./builder-styles.ts";

export type Breakpoint = "base" | "tablet" | "mobile";

export const blockTypes = [
  "section", "box", "stack", "grid", "heading", "text", "image", "button",
  "divider", "card", "quote", "stat", "accordion", "form", "navigation", "footer", "input",
] as const;

export type BlockType = typeof blockTypes[number];

export const headingLevels = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
export type HeadingLevel = typeof headingLevels[number];

export type NodeContent = {
  alt?: string;
  body?: string;
  buttonLabel?: string;
  headingLevel?: HeadingLevel;
  href?: string;
  imageAssetId?: string;
  imageUrl?: string;
  target?: "_self" | "_blank";
  title?: string;
};

export type EditorNode = {
  childIds: string[];
  content: NodeContent;
  hiddenAt?: Partial<Record<Breakpoint, true>>;
  id: string;
  metadata?: Record<string, string | number | boolean>;
  parentId: string | null;
  rules?: StyleRule[];
  keyframes?: KeyframeDefinition[];
  styles: {
    base: StyleDeclarations;
    mobile?: StyleDeclarations;
    tablet?: StyleDeclarations;
  };
  type: BlockType;
  visible: boolean;
};

export type PageDocument = {
  id: string;
  metadata?: Record<string, string | number | boolean>;
  name: string;
  nodes: Record<string, EditorNode>;
  rootIds: string[];
  slug: string;
  title: string;
};

export type SiteDocument = {
  id: string;
  name: string;
  pages: PageDocument[];
  updatedAt: string;
  version: 3;
};

export function isContainer(type: BlockType) {
  return type === "section" || type === "box" || type === "stack" || type === "grid";
}

export function resolveHeadingLevel(node: EditorNode): HeadingLevel {
  return headingLevels.find((level) => level === node.content.headingLevel)
    ?? (node.metadata?.appearance === "hero-heading" ? "h1" : "h2");
}

export type DocumentOperation =
  | { type: "node.insert"; pageId: string; parentId: string | null; index: number; node: EditorNode; descendants?: Record<string, EditorNode> }
  | { type: "node.move"; pageId: string; nodeId: string; parentId: string | null; index: number }
  | { type: "node.updateContent"; pageId: string; nodeId: string; content: Partial<NodeContent> }
  | { type: "node.updateStyle"; pageId: string; nodeId: string; breakpoint: Breakpoint; when?: RuleConditions; styles: StyleDeclarations }
  | { type: "node.resetStyle"; pageId: string; nodeId: string; breakpoint: Breakpoint; when?: RuleConditions; property: keyof StyleDeclarations | readonly (keyof StyleDeclarations)[] }
  | { type: "node.setKeyframes"; pageId: string; nodeId: string; name: string; stops: KeyframeDefinition["stops"] | null }
  | { type: "node.setVisibility"; pageId: string; nodeId: string; visible: boolean }
  | { type: "node.setBreakpointHidden"; pageId: string; nodeId: string; breakpoint: Breakpoint; hidden: boolean }
  | { type: "node.delete"; pageId: string; nodeId: string };

type MoveOperation = Extract<DocumentOperation, { type: "node.move" }>;
export type MovePlacement = "before" | "after" | "inside";
export type InsertionTarget = {
  pageId: string;
  parentId: string | null;
  index: number;
  placement: MovePlacement;
};

export function validatePageTree(page: PageDocument) {
  const visited = new Set<string>();
  const pending = page.rootIds.map((id) => ({ id, parentId: null as string | null }));

  while (pending.length) {
    const { id, parentId } = pending.pop()!;
    if (!Object.hasOwn(page.nodes, id)) throw new Error(`Missing node ${id}`);
    if (visited.has(id)) throw new Error(`Repeated node ${id}`);
    const node = page.nodes[id];
    if (node.id !== id || node.parentId !== parentId) throw new Error(`Invalid identity or parent for ${id}`);
    if (parentId !== null && node.type === "section") throw new Error("Sections belong at the page root");
    if (node.childIds.length && !isContainer(node.type)) throw new Error(`Node ${id} cannot contain children`);
    visited.add(id);
    for (const childId of node.childIds) pending.push({ id: childId, parentId: id });
  }

  if (visited.size !== Object.keys(page.nodes).length) throw new Error("Page contains unreachable nodes");
}

function validatePlacement(page: PageDocument, parentId: string | null, type: BlockType) {
  const error = placementError(page, parentId, type);
  if (error) throw new Error(error);
}

function placementError(page: PageDocument, parentId: string | null, type: BlockType) {
  if (parentId === null) return null;
  if (type === "section") return "Sections belong at the page root";
  if (!Object.hasOwn(page.nodes, parentId) || !isContainer(page.nodes[parentId].type)) {
    return "The destination is not a container";
  }
  return null;
}

function moveError(page: PageDocument, node: EditorNode, parentId: string | null) {
  const error = placementError(page, parentId, node.type);
  if (error) return error;
  for (let id = parentId; id !== null; id = page.nodes[id].parentId) {
    if (id === node.id) return "A node cannot be moved into itself or its descendant";
  }
  return null;
}

function siblingsAt(page: PageDocument, parentId: string | null) {
  return parentId === null ? page.rootIds : page.nodes[parentId].childIds;
}

export function canInsertAt(page: PageDocument, type: BlockType, target: InsertionTarget) {
  return target.pageId === page.id
    && !placementError(page, target.parentId, type)
    && Number.isInteger(target.index)
    && target.index >= 0
    && target.index <= siblingsAt(page, target.parentId).length;
}

export function insertionAtSelection(page: PageDocument, type: BlockType, selection: EditorNode | null): InsertionTarget {
  if (!selection) return { pageId: page.id, parentId: null, index: page.rootIds.length, placement: "after" };
  if (type !== "section" && isContainer(selection.type)) {
    return { pageId: page.id, parentId: selection.id, index: selection.childIds.length, placement: "inside" };
  }
  // A Section must follow the selected root when the selection is nested.
  while (type === "section" && selection.parentId !== null) selection = page.nodes[selection.parentId];
  const { parentId, id } = selection;
  return { pageId: page.id, parentId, index: siblingsAt(page, parentId).indexOf(id) + 1, placement: "after" };
}

export function proposeNodeMove(page: PageDocument, nodeId: string, targetId: string, placement: MovePlacement):
  { operation: MoveOperation; reason: null } | { operation: null; reason: string } {
  if (!Object.hasOwn(page.nodes, nodeId) || !Object.hasOwn(page.nodes, targetId)) {
    return { operation: null, reason: "The layer is no longer available" };
  }
  const target = page.nodes[targetId];
  const parentId = placement === "inside" ? target.id : target.parentId;
  const siblings = siblingsAt(page, parentId);
  const index = placement === "inside" ? siblings.length : siblings.indexOf(targetId) + Number(placement === "after");
  return proposeNodeMoveAt(page, nodeId, { pageId: page.id, parentId, index, placement });
}

export function proposeNodeMoveAt(page: PageDocument, nodeId: string, target: InsertionTarget):
  { operation: MoveOperation; reason: null } | { operation: null; reason: string } {
  if (target.pageId !== page.id || !Object.hasOwn(page.nodes, nodeId)) {
    return { operation: null, reason: "The layer is no longer available" };
  }
  const node = page.nodes[nodeId];
  const { parentId, index: boundary } = target;
  const error = moveError(page, node, parentId);
  if (error) return { operation: null, reason: error };

  // Move indices are relative to the destination after removing the source.
  const siblings = siblingsAt(page, parentId);
  if (!Number.isInteger(boundary) || boundary < 0 || boundary > siblings.length) {
    return { operation: null, reason: "The destination position is no longer available" };
  }
  const sourceIndex = siblings.indexOf(nodeId);
  const index = sourceIndex !== -1 && sourceIndex < boundary ? boundary - 1 : boundary;
  if (sourceIndex === index) return { operation: null, reason: "The layer is already in this position" };
  return { operation: { type: "node.move", pageId: page.id, nodeId, parentId, index }, reason: null };
}

export function selectionAfterDelete(page: PageDocument, node: EditorNode) {
  const siblings = siblingsAt(page, node.parentId);
  const index = siblings.indexOf(node.id);
  return siblings[index + 1] ?? siblings[index - 1] ?? node.parentId;
}

function pageFor(document: SiteDocument, pageId: string) {
  const page = document.pages.find((candidate) => candidate.id === pageId);
  if (!page) throw new Error(`Page ${pageId} was not found`);
  return page;
}

function insertAt<T>(items: T[], index: number, item: T) {
  const next = [...items];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
  return next;
}

function updatePage(document: SiteDocument, pageId: string, update: (page: PageDocument) => PageDocument): SiteDocument {
  return {
    ...document,
    pages: document.pages.map((page) => page.id === pageId ? update(page) : page),
    updatedAt: new Date().toISOString(),
  };
}

function sameValue(a: unknown, b: unknown) {
  return a === b || Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((entry, i) => entry === b[i]);
}

// Reuse the insert operation so the entire copy is one history entry.
export function duplicateSubtree(page: PageDocument, node: EditorNode, newId: () => string):
  Extract<DocumentOperation, { type: "node.insert" }> {
  const ids = new Map<string, string>();
  function allocate(id: string) {
    ids.set(id, newId());
    page.nodes[id].childIds.forEach(allocate);
  }
  allocate(node.id);
  const copies = new Map<string, EditorNode>();
  for (const [id, copyId] of ids) {
    const copy = structuredClone(page.nodes[id]);
    copy.id = copyId;
    if (copy.parentId !== null) copy.parentId = ids.get(copy.parentId) ?? copy.parentId;
    copy.childIds = copy.childIds.map(child => ids.get(child)!);
    for (const rule of copy.rules ?? []) {
      const container = rule.when.container;
      if (container) container.nodeId = ids.get(container.nodeId) ?? container.nodeId;
    }
    copies.set(copyId, copy);
  }
  const root = copies.get(ids.get(node.id)!)!;
  copies.delete(root.id);
  return { type: "node.insert", pageId: page.id, node: root, descendants: Object.fromEntries(copies),
    parentId: node.parentId, index: siblingsAt(page, node.parentId).indexOf(node.id) + 1 };
}

export function applyDocumentOperation(document: SiteDocument, operation: DocumentOperation): SiteDocument {
  const page = pageFor(document, operation.pageId);

  switch (operation.type) {
    case "node.insert": {
      const { parentId, index, node, descendants = {} } = operation;
      validatePlacement(page, parentId, node.type);
      const added = { [node.id]: { ...node, parentId: null }, ...descendants };
      if (Object.hasOwn(descendants, node.id)) throw new Error(`Repeated node ${node.id}`);
      validatePageTree({ ...page, nodes: added, rootIds: [node.id] });
      for (const id of Object.keys(added)) {
        if (Object.hasOwn(page.nodes, id)) throw new Error(`Node ${id} already exists`);
      }
      const nodes = { ...page.nodes, ...added, [node.id]: { ...node, parentId } };
      const rootIds = parentId === null ? insertAt(page.rootIds, index, node.id) : page.rootIds;
      if (parentId !== null) {
        const parent = nodes[parentId];
        nodes[parentId] = { ...parent, childIds: insertAt(parent.childIds, index, node.id) };
      }
      return updatePage(document, page.id, (current) => ({ ...current, nodes, rootIds }));
    }
    case "node.move": {
      const node = page.nodes[operation.nodeId];
      if (!Object.hasOwn(page.nodes, operation.nodeId)) throw new Error(`Node ${operation.nodeId} was not found`);
      const error = moveError(page, node, operation.parentId);
      if (error) throw new Error(error);
      const siblings = siblingsAt(page, operation.parentId);
      const sameParent = node.parentId === operation.parentId;
      const index = Math.max(0, Math.min(operation.index, siblings.length - Number(sameParent)));
      if (sameParent && siblings[index] === node.id) return document;
      const nodes = { ...page.nodes };
      const rootIds = [...page.rootIds];
      if (node.parentId !== null) nodes[node.parentId] = { ...nodes[node.parentId], childIds: nodes[node.parentId].childIds.filter((id) => id !== node.id) };
      else rootIds.splice(rootIds.indexOf(node.id), 1);
      if (operation.parentId !== null) nodes[operation.parentId] = { ...nodes[operation.parentId], childIds: insertAt(nodes[operation.parentId].childIds, index, node.id) };
      else rootIds.splice(index, 0, node.id);
      nodes[node.id] = { ...node, parentId: operation.parentId };
      return updatePage(document, page.id, (current) => ({ ...current, nodes, rootIds }));
    }
    case "node.updateContent": {
      const node = page.nodes[operation.nodeId];
      if (!Object.hasOwn(page.nodes, operation.nodeId)) throw new Error(`Node ${operation.nodeId} was not found`);
      return updatePage(document, page.id, (current) => ({ ...current, nodes: { ...current.nodes, [node.id]: { ...node, content: { ...node.content, ...operation.content } } } }));
    }
    case "node.updateStyle":
    case "node.resetStyle": {
      const node = page.nodes[operation.nodeId];
      if (!Object.hasOwn(page.nodes, operation.nodeId)) throw new Error(`Node ${operation.nodeId} was not found`);
      const { breakpoint, when } = operation;
      if (when && !validConditions(when)) throw new Error("Invalid style conditions");
      const conditional = conditionsKey(when) !== conditionsKey();
      const rules = node.rules ?? [];
      const index = conditional ? rules.findIndex(rule => rule.breakpoint === breakpoint && conditionsKey(rule.when) === conditionsKey(when)) : -1;
      const current = (conditional ? rules[index]?.styles : node.styles[breakpoint]) ?? {};
      const next = { ...current };
      if (operation.type === "node.resetStyle") {
        const properties = typeof operation.property === "string" ? [operation.property] : operation.property;
        const split = resetBoxSides(next, properties);
        if (!split && !properties.some((key) => Object.hasOwn(current, key))) return document;
        for (const key of properties) delete next[key];
      } else {
        clearStyleLonghands(next, operation.styles);
        const changes = Object.entries(operation.styles).filter(([key, value]) =>
          value !== undefined && !sameValue(next[key as keyof StyleDeclarations], value));
        if (changes.some(([key, value]) => Array.isArray(value) && !validOrderedValue(key, value))) throw new Error("Invalid ordered style");
        if (!changes.length && Object.keys(current).length === Object.keys(next).length) return document;
        Object.assign(next, Object.fromEntries(changes));
      }
      let updated: EditorNode;
      if (conditional && when) {
        const nextRules = [...rules];
        const rule = { breakpoint, when, styles: next };
        if (index < 0) nextRules.push(rule);
        else if (Object.keys(next).length) nextRules[index] = rule;
        else nextRules.splice(index, 1);
        updated = { ...node, rules: nextRules };
      } else {
        updated = { ...node, styles: { ...node.styles, [breakpoint]: next } };
      }
      return updatePage(document, page.id, current => ({ ...current, nodes: { ...current.nodes, [node.id]: updated } }));
    }
    case "node.setKeyframes": {
      if (!Object.hasOwn(page.nodes, operation.nodeId)) throw new Error("Missing animation owner");
      const node = page.nodes[operation.nodeId];
      const keyframes = [...node.keyframes ?? []];
      const index = keyframes.findIndex(def => def.name === operation.name);
      if (operation.stops === null) {
        if (index < 0) return document;
        keyframes.splice(index, 1);
      } else {
        const definition = { name: operation.name, stops: operation.stops };
        if (!validKeyframes(definition)) throw new Error("Invalid keyframe definition");
        keyframes.splice(index < 0 ? keyframes.length : index, Number(index >= 0), definition);
      }
      return updatePage(document, page.id, current => ({
        ...current, nodes: { ...current.nodes, [node.id]: { ...node, keyframes } },
      }));
    }
    case "node.setVisibility": {
      const node = page.nodes[operation.nodeId];
      if (!Object.hasOwn(page.nodes, operation.nodeId)) throw new Error(`Node ${operation.nodeId} was not found`);
      return updatePage(document, page.id, (current) => ({ ...current, nodes: { ...current.nodes, [node.id]: { ...node, visible: operation.visible } } }));
    }
    case "node.setBreakpointHidden": {
      const { nodeId, breakpoint, hidden } = operation;
      if (!Object.hasOwn(page.nodes, nodeId)) throw new Error(`Node ${nodeId} was not found`);
      const node = page.nodes[nodeId];
      if (Boolean(node.hiddenAt?.[breakpoint]) === hidden) return document;
      const hiddenAt = { ...node.hiddenAt };
      if (hidden) hiddenAt[breakpoint] = true;
      else delete hiddenAt[breakpoint];
      return updatePage(document, page.id, current => ({
        ...current,
        nodes: { ...current.nodes, [nodeId]: { ...node, hiddenAt: Object.keys(hiddenAt).length ? hiddenAt : undefined } },
      }));
    }
    case "node.delete": {
      const node = page.nodes[operation.nodeId];
      if (!Object.hasOwn(page.nodes, operation.nodeId)) throw new Error(`Node ${operation.nodeId} was not found`);
      const deleted = new Set([node.id]);
      for (const id of deleted) {
        for (const childId of page.nodes[id].childIds) deleted.add(childId);
      }
      const nodes = Object.fromEntries(Object.entries(page.nodes).filter(([id]) => !deleted.has(id)).map(([id, candidate]) => [id, { ...candidate, childIds: candidate.childIds.filter((childId) => !deleted.has(childId)) }]));
      return updatePage(document, page.id, (current) => ({
        ...current,
        nodes,
        rootIds: current.rootIds.filter((id) => !deleted.has(id)),
      }));
    }
  }
}
