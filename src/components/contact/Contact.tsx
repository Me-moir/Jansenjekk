"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronRight } from "@/components/animate-ui/icons/chevron-right";
import { site } from "@/content/site";
import { gsap, useGSAP } from "@/lib/gsap";
import {
  CONTACT_FIELDS,
  CONTACT_LIMITS,
  EMPTY_CONTACT_FORM,
  validateContactField,
  type ContactErrors,
  type ContactField,
  type ContactValues,
} from "@/lib/contact-form";
import { cx } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { Icon } from "../system/Icon";
import { RichTextInput } from "../system/RichTextInput";
import { SmartLink } from "../system/SmartLink";
import { RippleGrid } from "../work/RippleGrid";
import { Turnstile, TURNSTILE_SITE_KEY, type TurnstileHandle } from "./Turnstile";
import s from "./Contact.module.css";

const GIVEN_NAMES = site.name.split(" ").slice(0, 2).join(" ");
const digits = (n: string) => n.replace(/[^\d+]/g, "");

const FIELD_IDS: Record<ContactField, string> = {
  lastName: "contact-last-name",
  firstName: "contact-first-name",
  email: "contact-email",
  reason: "contact-reason",
  message: "contact-message",
};

type Qr = { app: string; src: string; href: string | null };

const QR_APPS: Qr[] = [
  {
    app: "Viber",
    src: "/contact/viber-qr.png",
    href: site.viber
      ? `viber://chat?number=${encodeURIComponent(digits(site.viber))}`
      : null,
  },
  {
    app: "WhatsApp",
    src: "/contact/whatsapp-qr.png",
    href: site.whatsapp
      ? `https://wa.me/${digits(site.whatsapp).replace("+", "")}`
      : null,
  },
];

export function Contact({ email, linkedin }: { email: string; linkedin: string }) {
  const root = useRef<HTMLElement>(null);
  const qrRef = useRef<HTMLDialogElement>(null);
  const copyTimer = useRef<number | null>(null);

  const submissionId = useRef<string | null>(null);
  const sending = useRef(false);
  const turnstile = useRef<TurnstileHandle>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  const [values, setValues] = useState<ContactValues>(EMPTY_CONTACT_FORM);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);
  const [qr, setQr] = useState<Qr | null>(null);

  const { lastName, firstName, email: senderEmail, reason, message } = values;

  useEffect(() => {
    try {
      localStorage.removeItem("pf:contact-draft:v1");
    } catch {
      // The browser can deny access to storage.
    }
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const copyEmail = async () => {
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      setEmailCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        setEmailCopied(false);
        copyTimer.current = null;
      }, 4000);
    } catch {
      /* Clipboard unavailable */
    }
  };

  useGSAP(
    () => {
      ensureSmoother();
      if (prefersReducedMotion()) return;
      const items = gsap.utils.toArray<HTMLElement>("[data-in]");
      gsap.fromTo(
        items,
        { opacity: 0, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.7,
          stagger: 0.07,
          ease: "power3.out",
          clearProps: "transform,opacity",
        },
      );
    },
    { scope: root },
  );

  const setFieldError = (field: ContactField, value: string) => {
    const err = validateContactField(field, value);
    setErrors((prev) => {
      if (prev[field] === err) return prev;
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  };

  const updateField = (field: ContactField, value: string) => {
    if (sending.current) return;
    submissionId.current = null;
    setValues((previous) => ({ ...previous, [field]: value }));
    if (touched[field]) setFieldError(field, value);
    setStatus(null);
  };

  const triggerShake = (fields: ContactField[]) => {
    if (prefersReducedMotion()) return;
    fields.forEach((field) => {
      const el = document.getElementById(FIELD_IDS[field]);
      if (!el) return;
      el.classList.remove(s.shake);
      void el.offsetWidth;
      el.classList.add(s.shake);
    });
  };

  const handleBlur = (field: ContactField, value: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateContactField(field, value);
    setFieldError(field, value);
    if (err) triggerShake([field]);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending.current) return;

    const nextErrors: ContactErrors = {};
    const invalidFields = CONTACT_FIELDS.filter((field) => {
      const error = validateContactField(field, values[field]);
      if (error) nextErrors[field] = error;
      return Boolean(error);
    });
    setErrors(nextErrors);
    setStatus(null);

    if (invalidFields.length > 0) {
      setTouched(Object.fromEntries(CONTACT_FIELDS.map((field) => [field, true])));
      triggerShake(invalidFields);
      document.getElementById(FIELD_IDS[invalidFields[0]])?.focus();
      return;
    }

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setStatus("Checking that you’re human. Try again in a moment.");
      return;
    }

    sending.current = true;
    setPending(true);
    try {
      submissionId.current ??= crypto.randomUUID();
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: submissionId.current,
          ...values,
          turnstileToken: turnstileToken ?? "",
        }),
      });
      if (response.status === 429) {
        setStatus("Too many messages were sent recently. Your message is still here. Try again in a few minutes.");
        return;
      }
      if (response.status === 403) {
        setStatus("I couldn’t verify you’re human. Your message is still here. Complete the check and try again.");
        return;
      }
      if (!response.ok) throw new Error("Contact submission failed");

      submissionId.current = null;
      setValues(EMPTY_CONTACT_FORM);
      setTouched({});
      setStatus("Message sent. Thank you for getting in touch.");
    } catch {
      setStatus("I couldn’t confirm delivery. Your message is still here so you can try again.");
    } finally {
      // Turnstile tokens are single-use, so fetch a fresh one for the next attempt.
      turnstile.current?.reset();
      sending.current = false;
      setPending(false);
    }
  };

  const openQr = (code: Qr) => {
    setQr(code);
    qrRef.current?.showModal();
  };

  return (
    <section ref={root} className={s.section} aria-labelledby="contact-title">
      <RippleGrid className={s.ripple} />

      <div className={s.grid}>
        <header className={s.copy}>
          <h1 id="contact-title" className={s.title} data-in>
            Get in <em>touch.</em>
          </h1>

          <p className={s.lede} data-in>
            Send a message here, or reach out directly on any channel below.
          </p>

          {email && (
            <div className={s.emailRow} data-in>
              <span className={s.emailLabel}>Email:</span>
              <button
                type="button"
                className={s.emailCopy}
                onClick={() => void copyEmail()}
                aria-label={`Copy ${email} to clipboard`}
              >
                <span>{email}</span>
                <Icon
                  name={emailCopied ? "check" : "copy"}
                  size={14}
                  className={s.emailIcon}
                />
              </button>
            </div>
          )}

          <div className={s.channels} data-in>
            {linkedin && <a
              href={linkedin}
              target="_blank"
              rel="noreferrer"
              className={s.channel}
            >
              <Icon name="linkedin" size={16} />
              <span>LinkedIn</span>
            </a>}
            {QR_APPS.filter((item) => item.href).map((item) => (
              <button
                key={item.app}
                type="button"
                className={s.channel}
                aria-haspopup="dialog"
                onClick={() => openQr(item)}
              >
                <Icon
                  name={item.app === "Viber" ? "viber" : "whatsapp"}
                  size={16}
                />
                <span>{item.app}</span>
              </button>
            ))}
          </div>
        </header>

        <div className={s.card} data-in>
          <div className={s.edge} aria-hidden="true" />
          <form className={s.form} onSubmit={handleSubmit} noValidate>
            <div className={s.row}>
              <div className={s.field}>
                <label
                  htmlFor="contact-last-name"
                  className={s.label}
                  data-pointer="free"
                >
                  Last Name
                </label>
                <input
                  id="contact-last-name"
                  type="text"
                  value={lastName}
                  maxLength={CONTACT_LIMITS.lastName}
                  readOnly={pending}
                  onChange={(e) => updateField("lastName", e.target.value.toUpperCase())}
                  onBlur={() => handleBlur("lastName", lastName)}
                  placeholder="Last name"
                  autoComplete="family-name"
                  autoCapitalize="characters"
                  required
                  aria-invalid={Boolean(errors.lastName)}
                  aria-describedby={
                    errors.lastName ? "contact-last-name-error" : undefined
                  }
                  className={cx(s.input, errors.lastName && s.inputInvalid)}
                />
                {errors.lastName && (
                  <p id="contact-last-name-error" className={s.error} role="alert">
                    {errors.lastName}
                  </p>
                )}
              </div>

              <div className={s.field}>
                <label
                  htmlFor="contact-first-name"
                  className={s.label}
                  data-pointer="free"
                >
                  First Name
                </label>
                <input
                  id="contact-first-name"
                  type="text"
                  value={firstName}
                  maxLength={CONTACT_LIMITS.firstName}
                  readOnly={pending}
                  onChange={(e) => updateField("firstName", e.target.value.toUpperCase())}
                  onBlur={() => handleBlur("firstName", firstName)}
                  placeholder="First name"
                  autoComplete="given-name"
                  autoCapitalize="characters"
                  required
                  aria-invalid={Boolean(errors.firstName)}
                  aria-describedby={
                    errors.firstName ? "contact-first-name-error" : undefined
                  }
                  className={cx(s.input, errors.firstName && s.inputInvalid)}
                />
                {errors.firstName && (
                  <p id="contact-first-name-error" className={s.error} role="alert">
                    {errors.firstName}
                  </p>
                )}
              </div>
            </div>

            <div className={s.field}>
              <label
                htmlFor="contact-email"
                className={s.label}
                data-pointer="free"
              >
                Email
              </label>
              <input
                id="contact-email"
                type="email"
                value={senderEmail}
                maxLength={CONTACT_LIMITS.email}
                readOnly={pending}
                onChange={(e) => updateField("email", e.target.value)}
                onBlur={() => handleBlur("email", senderEmail)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? "contact-email-error" : undefined
                }
                className={cx(s.input, errors.email && s.inputInvalid)}
              />
              {errors.email && (
                <p id="contact-email-error" className={s.error} role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            <div className={s.field}>
              <span
                id="contact-reason-label"
                className={s.label}
                data-pointer="free"
                onClick={() => document.getElementById("contact-reason")?.focus()}
              >
                Reason
              </span>
              <RichTextInput
                id="contact-reason"
                value={reason}
                maxLength={CONTACT_LIMITS.reason}
                readOnly={pending}
                onChange={(val) => updateField("reason", val)}
                onBlur={() => handleBlur("reason", reason)}
                placeholder="Inquiry, project, or career offer"
                required
                aria-labelledby="contact-reason-label"
                aria-invalid={Boolean(errors.reason)}
                aria-describedby={
                  errors.reason ? "contact-reason-error" : undefined
                }
                className={cx(s.input, errors.reason && s.inputInvalid)}
              />
              {errors.reason && (
                <p id="contact-reason-error" className={s.error} role="alert">
                  {errors.reason}
                </p>
              )}
            </div>

            <div className={s.field}>
              <span
                id="contact-message-label"
                className={s.label}
                data-pointer="free"
                onClick={() => document.getElementById("contact-message")?.focus()}
              >
                Message <span className={s.optional}>optional</span>
              </span>
              <RichTextInput
                id="contact-message"
                multiline
                rows={4}
                value={message}
                maxLength={CONTACT_LIMITS.message}
                readOnly={pending}
                onChange={(val) => updateField("message", val)}
                placeholder="Write your message..."
                aria-labelledby="contact-message-label"
                aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? "contact-message-error" : undefined}
                className={cx(s.textarea, errors.message && s.inputInvalid)}
              />
              {errors.message && (
                <p id="contact-message-error" className={s.error} role="alert">
                  {errors.message}
                </p>
              )}
            </div>

            <Turnstile ref={turnstile} className={s.turnstile} onToken={setTurnstileToken} />
            <p className={s.formNote}>
              I use your details to respond to your inquiry.{" "}
              <SmartLink href="/privacy" className={s.textLink}>Privacy Policy</SmartLink>
            </p>
            <div className={s.actions}>
              <AnimateIcon asChild animateOnHover>
                <button type="submit" className={s.primary} disabled={pending}>
                  <span>{pending ? "Sending…" : "Send message"}</span>
                  <ChevronRight
                    size={15}
                    strokeWidth={2.2}
                    className={s.arrow}
                  />
                </button>
              </AnimateIcon>
              <p className={s.status} role="status">{status}</p>
            </div>
          </form>
        </div>
      </div>

      <dialog
        ref={qrRef}
        className={s.qr}
        aria-labelledby="contact-qr-title"
        closedby="any"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className={s.qrHead}>
          <p id="contact-qr-title" className={s.qrTitle}>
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
          <img
            className={s.qrCode}
            src={qr.src}
            alt={`${qr.app} QR code for ${GIVEN_NAMES}`}
            width={720}
            height={720}
          />
        )}
        <p className={s.qrHint}>Scan with the {qr?.app} camera to add me.</p>
        {qr?.href && (
          <a
            className={s.qrOpen}
            href={qr.href}
            target="_blank"
            rel="noreferrer"
          >
            Open {qr.app}
          </a>
        )}
      </dialog>
    </section>
  );
}
