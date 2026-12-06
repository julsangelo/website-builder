import type { Breakpoint } from "./builder-document.ts";

// Canvas width is measured in CSS pixels, before preview zoom.
export const breakpointLimits = { mobile: 510, tablet: 768 } as const;
export function breakpointForWidth(width: number): Breakpoint {
  if (width < breakpointLimits.mobile) return "mobile";
  return width <= breakpointLimits.tablet ? "tablet" : "base";
}
export const breakpointRanges: Record<Breakpoint, string> = {
  base: `Above ${breakpointLimits.tablet} px`,
  tablet: `${breakpointLimits.mobile}–${breakpointLimits.tablet} px (inclusive)`,
  mobile: `Below ${breakpointLimits.mobile} px`,
};
