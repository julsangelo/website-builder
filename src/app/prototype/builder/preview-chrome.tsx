import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const ChromeHost = createContext<HTMLDivElement | null>(null);

export function ChromeControl({ children }: { children: ReactNode }) {
  const host = useContext(ChromeHost);
  return host && createPortal(children, host);
}

// The ring and controls live beside the authored tree, including for nested
// selections. Follow the element through canvas zoom, scroll and authored motion.
export function PreviewChrome({ anchor, id, selected, onHost, children, transformedSurface }: {
  anchor: HTMLElement;
  id: string;
  selected: boolean;
  onHost: (host: HTMLDivElement | null) => void;
  children: ReactNode;
  transformedSurface: boolean;
}) {
  const root = anchor.closest("[data-style-preview]")?.querySelector<HTMLElement>("[data-preview-overlays]");
  const overlay = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!root || !overlay.current) return;
    const box = overlay.current;
    let frame = 0;
    let previous = "";
    function follow() {
      const origin = root!.getBoundingClientRect();
      const scale = origin.width / root!.offsetWidth;
      const target = (transformedSurface && anchor.querySelector<HTMLElement>("[data-style-surface]")) || anchor;
      const rect = target.getBoundingClientRect();
      const geometry = scale && rect.width && rect.height && getComputedStyle(target).visibility === "visible"
        ? `display:block;left:${(rect.left - origin.left) / scale}px;top:${(rect.top - origin.top) / scale}px;width:${rect.width / scale}px;height:${rect.height / scale}px`
        : "display:none";
      if (geometry !== previous) { box.style.cssText = geometry; previous = geometry; }
      frame = requestAnimationFrame(follow);
    }
    follow();
    return () => cancelAnimationFrame(frame);
  }, [anchor, root, transformedSurface]);
  return root && createPortal(<div
    className={`pointer-events-none absolute outline-offset-2 ${selected ? "z-10 outline-2 outline-orange-400" : "outline-1 outline-orange-300"}`}
    data-chrome-for={id}
    ref={overlay}
  ><div className="contents [&>button]:pointer-events-auto" ref={onHost}>{children}</div></div>, root);
}
