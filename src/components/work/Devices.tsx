import { capturesFor } from "@/content/captures";
import type { Project } from "@/content/projects";
import { cx } from "@/lib/hooks";
import { Icon } from "../system/Icon";
import s from "./Devices.module.css";

/**
 * A project's web and mobile versions side by side: a browser window with
 * the desktop capture and a phone with the mobile one. Hovering the
 * surrounding `[data-devices-host]` pans both screens down the page.
 */
export function Devices({ project, size = "md", className }: { project: Project; size?: "md" | "lg"; className?: string }) {
  const home = capturesFor(project.slug)[0];
  const desktop = home?.desktop.tiles[0];
  const mobile = home?.mobile.tiles[0];

  return (
    <div className={cx(s.stage, size === "lg" && s.large, className)}>
      <div className={s.browser} data-device="web">
        <div className={s.bar} aria-hidden="true">
          <span className={s.lights}>
            <i />
            <i />
            <i />
          </span>
          <span className={s.address}>
            <Icon name="lock" size={9} strokeWidth={2.6} />
            {project.domain}
          </span>
        </div>
        <div className={s.screen}>
          {desktop && (
            // Pre-cut WebP captures skip the image optimiser.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={desktop.src}
              alt={`${project.name} on the web`}
              width={home.desktop.w}
              height={desktop.h}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          )}
        </div>
      </div>

      <div className={s.phone} data-device="mobile">
        <div className={s.phoneScreen}>
          <span className={s.island} aria-hidden="true" />
          {mobile && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mobile.src}
              alt={`${project.name} on a phone`}
              width={home.mobile.w}
              height={mobile.h}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          )}
        </div>
      </div>

      <span className={cx("hud", s.tag, s.tagWeb)} aria-hidden="true">
        WEB / 1280
      </span>
      <span className={cx("hud", s.tag, s.tagMobile)} aria-hidden="true">
        MOBILE / 390
      </span>
    </div>
  );
}
