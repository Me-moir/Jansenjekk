import type { IconName } from "@/components/system/Icon";

/** The site's pages, each treated as an app. */
export type Route = { href: string; label: string; icon: IconName; blurb: string };

export const ROUTES: Route[] = [
  { href: "/", label: "Home", icon: "home", blurb: "Start" },
  { href: "/about", label: "About", icon: "user", blurb: "Profile, education and capabilities" },
  { href: "/work", label: "Work", icon: "windows", blurb: "Case studies, on web and mobile" },
  { href: "/contact", label: "Contact", icon: "bubble", blurb: "Send a message" },
];

export function routeFor(pathname: string): Route {
  const match = ROUTES.filter((r) => r.href !== "/" && pathname.startsWith(r.href)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
  return match ?? ROUTES[0];
}
