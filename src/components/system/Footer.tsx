"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { projects } from "@/content/projects";
import { ROUTES } from "@/content/routes";
import { site } from "@/content/site";
import { formatCoordinates } from "@/lib/hud";
import { scrollToTarget } from "@/lib/smoother";
import { RippleGrid } from "../work/RippleGrid";
import { FooterWordmark } from "./FooterWordmark";
import { Icon, type IconName } from "./Icon";
import { SmartLink } from "./SmartLink";
import s from "./Footer.module.css";

const COORDS = formatCoordinates(site.coordinates);
/** "Jansen Jekk": the name without the surname. */
const GIVEN_NAMES = site.name.split(" ").slice(0, 2).join(" ");

const digits = (n: string) => n.replace(/[^\d+]/g, "");

type Qr = { app: string; src: string; href: string | null };

type Item = { label: string; href: string | null; external?: boolean; qr?: Qr; copy?: string };

type Social = { label: string; href: string | null; icon: IconName };

const SOCIALS = (
  [
    { label: "LinkedIn", href: site.linkedin, icon: "linkedin" },
    { label: "GitHub", href: site.profiles.github, icon: "github" },
    { label: "Instagram", href: site.profiles.instagram, icon: "instagram" },
  ] as Social[]
).filter((p): p is Social & { href: string } => Boolean(p.href));

/** The link columns. Connect entries link once their address or number is set in site.ts. */
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Pages",
    items: [
      ...ROUTES.map((r) => ({ label: r.label, href: r.href })),
      { label: "Privacy Policy", href: "/privacy" },
    ],
  },
  { title: "Work", items: projects.map((p) => ({ label: p.name, href: `/work/${p.slug}` })) },
  {
    title: "Profiles",
    items: [
      { label: "LinkedIn", href: site.linkedin, external: true },
      { label: "GitHub", href: site.profiles.github, external: true },
      { label: "Instagram", href: site.profiles.instagram, external: true },
      { label: "Buy me a coffee", href: site.support, external: true },
    ],
  },
  {
    title: "Connect",
    items: [
      { label: "Email", href: null, copy: site.email ?? undefined },
      {
        label: "Viber",
        href: null,
        qr: {
          app: "Viber",
          src: "/contact/viber-qr.png",
          href: site.viber ? `viber://chat?number=${encodeURIComponent(digits(site.viber))}` : null,
        },
      },
      {
        label: "WhatsApp",
        href: null,
        qr: {
          app: "WhatsApp",
          src: "/contact/whatsapp-qr.png",
          href: site.whatsapp ? `https://wa.me/${digits(site.whatsapp).replace("+", "")}` : null,
        },
      },
    ],
  },
];

/**
 * The site's close, full-bleed on the Work landing's background, in two views:
 * a call to talk over the ripple grid, then the name set large (its outline
 * lights up under the pointer) with a panel of links rising over its lower half.
 */
export function Footer() {
  const pathname = usePathname();
  const onContact = pathname.startsWith("/contact");
  const qrRef = useRef<HTMLDialogElement>(null);
  const copyTimer = useRef<number | null>(null);
  const [qr, setQr] = useState<Qr | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const copyEmail = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedEmail(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        setCopiedEmail(false);
        copyTimer.current = null;
      }, 4000);
    } catch {
      /* Clipboard unavailable */
    }
  };

  const openQr = (code: Qr) => {
    setQr(code);
    qrRef.current?.showModal();
  };

  return (
    <footer className={s.footer}>
      <section className={s.cta} aria-labelledby="footer-title">
        <div className={s.edge} aria-hidden="true" />
        <div className={s.spot} aria-hidden="true" />
        <RippleGrid className={s.ripple} />
        <div className={s.ctaBody}>
          <h2 id="footer-title" className={s.title}>
            Every great solution starts
            <br />
            with a conversation.
          </h2>
          <div className={s.actions}>
            {onContact ? (
              <button type="button" className={s.primary} onClick={() => scrollToTarget(0)}>
                Write the message
                <Icon name="arrowUp" size={15} strokeWidth={2.2} className={s.arrow} />
              </button>
            ) : (
              <SmartLink href="/contact" className={s.primary}>
                Start a conversation
                <Icon name="chevronRight" size={15} strokeWidth={2.2} className={s.arrow} />
              </SmartLink>
            )}
          </div>
        </div>
      </section>

      <div className={s.closing}>
        <div className={s.mark}>
          <FooterWordmark text={GIVEN_NAMES} />
        </div>

        <div className={s.panel}>
          <div className={s.edge} aria-hidden="true" />
          <div className={s.spot} aria-hidden="true" />

          <div className={s.inner}>
            <div className={s.about}>
              <p className={s.address}>
                {site.city}, {site.country}
                <br />
                <span className={s.mono}>{COORDS}</span>
              </p>
              <div className={s.socials}>
                {SOCIALS.map((p) => (
                  <a
                    key={p.label}
                    href={p.href}
                    target="_blank"
                    rel="noreferrer"
                    className={s.social}
                    aria-label={p.label}
                  >
                    <Icon name={p.icon} size={16} />
                  </a>
                ))}
              </div>
              <p className={s.status}>
                <span className={s.beacon} aria-hidden="true" />
                Systems Operational
              </p>
            </div>

            <nav className={s.groups} aria-label="Footer">
              {GROUPS.map((g) => (
                <div key={g.title} className={s.group}>
                  <p className={s.heading}>{g.title}</p>
                  <ul className={s.list}>
                    {g.items.map((it) => {
                      if (it.copy) {
                        const value = it.copy;
                        return (
                          <li key={it.label}>
                            <button
                              type="button"
                              className={s.link}
                              onClick={() => void copyEmail(value)}
                              aria-label={`Copy ${value} to clipboard`}
                            >
                              <span aria-live="polite">
                                {copiedEmail ? "Copied to clipboard" : it.label}
                              </span>
                            </button>
                          </li>
                        );
                      }
                      if (it.qr) {
                        const code = it.qr;
                        if (!code.href) return null;
                        return (
                          <li key={it.label}>
                            <button
                              type="button"
                              className={s.link}
                              aria-haspopup="dialog"
                              onClick={() => openQr(code)}
                            >
                              {it.label}
                            </button>
                          </li>
                        );
                      }
                      if (!it.href)
                        return (
                          <li key={it.label}>
                            <span className={s.link} aria-disabled="true">
                              {it.label}
                            </span>
                          </li>
                        );
                      if (it.href.startsWith("/")) {
                        const current = it.href === "/" ? pathname === "/" : pathname === it.href;
                        return (
                          <li key={it.label}>
                            <SmartLink
                              href={it.href}
                              className={s.link}
                              aria-current={current ? "page" : undefined}
                            >
                              {it.label}
                            </SmartLink>
                          </li>
                        );
                      }
                      return (
                        <li key={it.label}>
                          <a
                            href={it.href}
                            className={s.link}
                            {...(it.external ? { target: "_blank", rel: "noreferrer" } : {})}
                          >
                            {it.label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          <div className={s.bar}>
            <p>
              © {site.copyrightYear} {GIVEN_NAMES}
            </p>
            <p className={s.colophon}>Designed and built in {site.city}.</p>
            <button type="button" className={s.top} onClick={() => scrollToTarget(0)}>
              <Icon name="arrowUp" size={14} strokeWidth={2.2} />
              Back to top
            </button>
          </div>
        </div>
      </div>

      <dialog
        ref={qrRef}
        className={s.qr}
        aria-labelledby="footer-qr-title"
        closedby="any"
        onClick={(e) => {
          // A click on the backdrop lands on the dialog itself
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className={s.qrHead}>
          <p id="footer-qr-title" className={s.qrTitle}>
            {qr?.app}
          </p>
          <form method="dialog">
            <button type="submit" className={s.qrClose} aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          </form>
        </div>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={s.qrCode} src={qr.src} alt={`${qr.app} QR code for ${GIVEN_NAMES}`} width={720} height={720} />
        )}
        <p className={s.qrHint}>Scan with the {qr?.app} camera to add me.</p>
        {qr?.href && (
          <a className={s.qrOpen} href={qr.href} target="_blank" rel="noreferrer">
            Open {qr.app}
          </a>
        )}
      </dialog>
    </footer>
  );
}
