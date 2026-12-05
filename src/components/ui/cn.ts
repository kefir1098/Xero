/**
 * Minimal className joiner (like `clsx`, without dependencies).
 *
 * Only string fragments are supported; falsy values (`false`, `null`,
 * `undefined`, `""`) are dropped so conditional classes can be written inline:
 *
 *   cn("base", isActive && "is-active", className)
 *
 * Note: this does NOT merge conflicting Tailwind utilities — later classes win
 * only by CSS specificity/order, so callers append their overrides last.
 */

/** Any value that may appear in a className list. */
export type ClassValue = string | false | null | undefined;

/** Filters out falsy fragments and joins the rest with spaces. */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}
