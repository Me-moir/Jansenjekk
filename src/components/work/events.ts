import type { ProjectSlug } from "@/content/projects";

/** Lets the project list ask the desktop (or the mobile switcher) to open a project. */
export const OPEN_PROJECT_EVENT = "portfolio:open-project";

export function requestOpenProject(slug: ProjectSlug) {
  window.dispatchEvent(new CustomEvent<ProjectSlug>(OPEN_PROJECT_EVENT, { detail: slug }));
}

export function onOpenProject(handler: (slug: ProjectSlug) => void) {
  const listener = (event: Event) => handler((event as CustomEvent<ProjectSlug>).detail);
  window.addEventListener(OPEN_PROJECT_EVENT, listener);
  return () => window.removeEventListener(OPEN_PROJECT_EVENT, listener);
}

/** `?open=slug` deep links into a project window. */
export function readOpenParam(slugs: readonly ProjectSlug[]): ProjectSlug | null {
  const value = new URLSearchParams(window.location.search).get("open");
  return value && (slugs as readonly string[]).includes(value) ? (value as ProjectSlug) : null;
}
