import type { IconName } from "@/components/system/Icon";
import type { EntrySection } from "@/lib/portfolio-schema";

export type ContentTab = "profile" | "practice" | "work" | EntrySection;

export const CONTENT_TABS: { id: ContentTab; label: string; icon: IconName }[] = [
  { id: "profile", label: "Profile", icon: "user" },
  { id: "practice", label: "Practice", icon: "grid" },
  { id: "work", label: "Work", icon: "windows" },
  { id: "experience", label: "Experience", icon: "briefcase" },
  { id: "education", label: "Education", icon: "cap" },
  { id: "certifications", label: "Certifications", icon: "award" },
  { id: "projects", label: "Projects", icon: "code" },
  { id: "startupProjects", label: "Startups", icon: "rocket" },
  { id: "seminars", label: "Seminars", icon: "mic" },
];

const VALID = new Set<string>(CONTENT_TABS.map((t) => t.id));

export function parseContentTab(value?: string | null): ContentTab {
  return value && VALID.has(value) ? (value as ContentTab) : "profile";
}
