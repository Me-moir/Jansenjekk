import { PORTAL_HOST } from "@/lib/portal-path";

export const appearanceThemeColors = { light: "#f4f5f8", dark: "#16161a" } as const;

/**
 * Runs in <head> before first paint so the saved appearance and theme are
 * applied without a flash. It also decides whether the boot screen plays:
 * once per tab, on the first page opened, never under reduced motion.
 * Adding `?boot` to a public page replays it.
 */
export const themeScript = `(function(){var d=document.documentElement,m,t;try{
m=localStorage.getItem("pf:mode");t=localStorage.getItem("pf:theme");
}catch(e){}
if(m!=="light"&&m!=="dark")m="system";
if(t==="alert")t="riel";if(["obsidian","crimson","sonar","riel"].indexOf(t)<0)t="obsidian";
var dark=m==="dark"||(m==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
d.dataset.modePref=m;d.dataset.mode=dark?"dark":"light";d.dataset.theme=t;
var meta=document.createElement("meta");meta.name="theme-color";meta.content=dark?"${appearanceThemeColors.dark}":"${appearanceThemeColors.light}";document.head.appendChild(meta);
try{
var force=/[?&]boot(=|&|$)/.test(location.search);
var calm=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var portal=location.hostname===${JSON.stringify(PORTAL_HOST ?? "")}||location.pathname==="/portal"||location.pathname.indexOf("/portal/")===0;
d.dataset.boot=!portal&&(force||(!calm&&!sessionStorage.getItem("pf:booted")))?"show":"skip";
}catch(e){d.dataset.boot="skip";}})();`;
