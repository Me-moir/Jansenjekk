"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HoverPreview, type HoverPreviewItem } from "@/components/ui/hover-preview";
import { ROUTES } from "@/content/routes";
import type { PortfolioDocument } from "@/lib/portfolio-schema";
import { givenNames, site } from "@/content/site";
import { gsap, useGSAP } from "@/lib/gsap";
import { formatCoordinates } from "@/lib/hud";
import { ensureSmoother, scrollToTarget } from "@/lib/smoother";
import { RippleGrid } from "../work/RippleGrid";
import { FooterClosing } from "./FooterClosing";
import { Icon } from "./Icon";
import { SmartLink } from "./SmartLink";
import s from "./Footer.module.css";

const COORDS = formatCoordinates(site.coordinates);

const digits = (n: string) => n.replace(/[^\d+]/g, "");

type Qr = { app: string; src: string; href: string | null };

type Item = { label: string; href: string | null; external?: boolean; qr?: Qr; copy?: string; previewKey?: string };
type PreviewLink = Item & { previewKey: string; preview: HoverPreviewItem };
type ProfileKey = "linkedin" | "github" | "instagram";

const profileSnapshots: Record<ProfileKey, { href: string; image: string; imageAspectRatio?: number }> = {
  linkedin: { href: site.linkedin, image: "/socials/linkedin-profile.webp" },
  github: {
    href: site.profiles.github,
    image: "/socials/github-profile-readme.webp",
    imageAspectRatio: 1280 / 684,
  },
  instagram: {
    href: site.profiles.instagram,
    image: "/socials/instagram-profile-dark.webp",
    imageAspectRatio: 1280 / 569,
  },
};

/**
 * The site's close, full-bleed on the Work landing's background, in two views:
 * a call to talk over the ripple grid, then the name set large (its outline
 * lights up under the pointer) with a panel of links rising over its lower half.
 */
export function Footer({ email, files, socialLinks, workLinks }: {
  email: string;
  files: Partial<Record<ProfileKey, true>>;
  socialLinks: PortfolioDocument["socials"];
  workLinks: { name: string; slug: string; visitUrl: string; tagline: string; image?: string }[];
}) {
  const socials = (
    [
      { label: "LinkedIn", href: socialLinks.linkedin.url, icon: "linkedin" },
      { label: "GitHub", href: socialLinks.github.url, icon: "github" },
      { label: "Instagram", href: socialLinks.instagram.url, icon: "instagram" },
    ] as const
  ).filter(({ href }) => Boolean(href));

  const workItems: PreviewLink[] = workLinks.map(({ name, slug, visitUrl, tagline, image }) => ({
    label: name,
    href: visitUrl || `/work/${slug}`,
    external: Boolean(visitUrl),
    previewKey: `work-${slug}`,
    preview: { title: name, subtitle: tagline, image, imagePosition: "top" },
  }));
  const profileItems: PreviewLink[] = socials.map(({ label, href, icon }) => {
    const { username, avatar } = site.profileTooltips[icon];
    const uploaded = Boolean(files[icon]);
    const snapshot = profileSnapshots[icon];
    const pageImage = snapshot.href.replace(/\/$/, "") === href.replace(/\/$/, "") ? snapshot.image : undefined;
    return {
      label,
      href,
      external: true,
      previewKey: icon,
      preview: {
        title: label,
        subtitle: socialLinks[icon].username || username,
        image: pageImage ?? (uploaded ? `/media/${icon}` : avatar),
        imageFit: pageImage ? "cover" : "contain",
        imageAspectRatio: pageImage ? snapshot.imageAspectRatio : undefined,
        unoptimized: !pageImage && uploaded,
      },
    };
  });
  profileItems.push({
    label: "Buy me a coffee",
    href: site.support,
    external: true,
    previewKey: "support",
    preview: { title: "Buy me a coffee", subtitle: "Support Jansen Jekk", image: "/socials/support-profile.webp" },
  });
  const previews = Object.fromEntries([...workItems, ...profileItems].map(({ previewKey, preview }) => [previewKey, preview]));

  /** The link columns. Connect entries link once their address or number is set in site.ts. */
  const groups: { title: string; items: Item[] }[] = [
    {
      title: "Pages",
      items: [
        ...ROUTES.map((r) => ({ label: r.label, href: r.href })),
        { label: "Privacy Policy", href: "/privacy" },
      ],
    },
    { title: "Work", items: workItems },
    { title: "Profiles", items: profileItems },
    {
      title: "Connect",
      items: [
        ...(email ? [{ label: "Email", href: null, copy: email }] : []),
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

  const pathname = usePathname();
  const onContact = pathname.startsWith("/contact");
  const footerRef = useRef<HTMLElement>(null);
  const qrRef = useRef<HTMLDialogElement>(null);
  const copyTimer = useRef<number | null>(null);
  const [qr, setQr] = useState<Qr | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useGSAP(() => {
    const footer = footerRef.current;
    if (!footer) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      ensureSmoother();
      // Move the contents behind the footer's stationary top edge.
      gsap.fromTo(
        footer,
        { "--footer-offset": () => `${-Math.min(window.innerHeight * 0.18, 144)}px` },
        {
          "--footer-offset": "0px",
          ease: "none",
          scrollTrigger: {
            trigger: footer,
            start: "top bottom",
            end: "top 20%",
            scrub: true,
            invalidateOnRefresh: true,
          },
        },
      );
    });
    return () => media.revert();
  }, { scope: footerRef });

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
    <footer ref={footerRef} className={s.footer}>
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

      <FooterClosing>
        <div className={s.inner}>
          <div className={s.about}>
            <p className={s.address}>
              {site.city}, {site.country}
              <br />
              <span className={s.mono}>{COORDS}</span>
            </p>
            <div className={s.socials}>
              {socials.map((p) => (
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

          <HoverPreview as="nav" className={s.groups} aria-label="Footer" items={previews}>
            {groups.map((g) => (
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
                            data-copied={copiedEmail ? "true" : undefined}
                            onClick={() => void copyEmail(value)}
                            aria-label={`Copy ${value} to clipboard`}
                          >
                            <span className={s.copyLabel}>
                              <span className={s.copyDefault} aria-hidden={copiedEmail}>
                                {it.label}
                              </span>
                              <span className={s.copyFeedback} aria-hidden={!copiedEmail}>
                                <svg
                                  className={s.copyCheck}
                                  width={15}
                                  height={15}
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth={2.4}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path
                                    className={s.copyCheckPath}
                                    d="M5 12.6l4.4 4.4L19 7.4"
                                    pathLength={1}
                                  />
                                </svg>
                                Copied to clipboard
                              </span>
                            </span>
                            <span className={s.srOnly} aria-live="polite">
                              {copiedEmail ? "Copied to clipboard" : ""}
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
                    if (it.href === "") return null;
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
                            data-hover-preview={it.previewKey}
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
                          data-hover-preview={it.previewKey}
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
          </HoverPreview>
        </div>

        <div className={s.bar}>
          <p>
            © {site.copyrightYear} {givenNames}
          </p>
          <p className={s.colophon}>Designed and built in {site.city}.</p>
          <button type="button" className={s.top} onClick={() => scrollToTarget(0)}>
            <Icon name="arrowUp" size={14} strokeWidth={2.2} />
            Back to top
          </button>
        </div>
      </FooterClosing>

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
          <img className={s.qrCode} src={qr.src} alt={`${qr.app} QR code for ${givenNames}`} width={720} height={720} />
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
