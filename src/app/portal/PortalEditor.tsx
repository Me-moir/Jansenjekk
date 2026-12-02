"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type DragEvent, type FormEvent } from "react";
import { Switch } from "@/components/system/Controls";
import { Icon } from "@/components/system/Icon";
import { RichTextInput } from "@/components/system/RichTextInput";
import { site } from "@/content/site";
import { cx } from "@/lib/hooks";
import {
  MAX_ASSET_BYTES,
  SOCIAL_KEYS,
  SOCIAL_LABELS,
  type AssetSlot,
  type EntrySection,
  type PortfolioDocument,
  type PortfolioEntry,
  type PracticeArea,
  type WorkEntry,
} from "@/lib/portfolio-schema";
import { savePortfolio } from "./actions";
import { CONTENT_TABS, useContentTab, type ContentTab } from "./portal-tab";
import { portalPath } from "@/lib/portal-path";
import s from "./portal.module.css";

const ABOUT_FIELDS = [
  ["statement", "Statement", 3],
  ["bio", "Bio", 4],
  ["campus", "Campus & elections", 3],
  ["approach", "Principle", 3],
  ["education", "Education", 3],
] as const;

const TAB_TITLES = Object.fromEntries(CONTENT_TABS.map((t) => [t.id, t.label])) as Record<ContentTab, string>;

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Field({
  label,
  value,
  change,
  multiline = false,
  rows = 3,
  placeholder,
  type = "text",
  plain = false,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  type?: "text" | "email" | "url";
  plain?: boolean;
}) {
  const labelId = useId();
  const richRef = useRef<HTMLDivElement>(null);

  if (type === "text" && !plain) {
    return (
      <div className={s.field}>
        <span id={labelId} onClick={() => richRef.current?.focus()}>
          {label}
        </span>
        <RichTextInput
          inputRef={richRef}
          aria-labelledby={labelId}
          className={multiline ? s.textarea : s.input}
          value={value}
          multiline={multiline}
          rows={rows}
          placeholder={placeholder}
          onChange={change}
        />
      </div>
    );
  }

  return (
    <label className={s.field}>
      <span>{label}</span>
      {multiline ? (
        <textarea
          className={s.textarea}
          value={value}
          rows={rows}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value)}
        />
      ) : (
        <input
          className={s.input}
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </label>
  );
}

function RemoveButton({ onConfirm }: { onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  return armed ? (
    <button
      type="button"
      className={s.dangerConfirmBtn}
      onClick={() => {
        setArmed(false);
        onConfirm();
      }}
    >
      Confirm
    </button>
  ) : (
    <button type="button" className={s.dangerBtn} onClick={() => setArmed(true)}>
      Remove
    </button>
  );
}

export function PortalEditor({
  initial,
  initialRevision,
  initialTab,
}: {
  initial: PortfolioDocument;
  initialRevision: number;
  initialTab: ContentTab;
}) {
  const activeTab = useContentTab(initialTab);
  const [document, setDocument] = useState(initial);
  const [savedSnapshot, setSavedSnapshot] = useState(initial);
  const [revision, setRevision] = useState(initialRevision);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [pending, startTransition] = useTransition();

  const isDirty = useMemo(
    () => JSON.stringify(document) !== JSON.stringify(savedSnapshot),
    [document, savedSnapshot],
  );

  const publish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);
    startTransition(async () => {
      try {
        const result = await savePortfolio(document, revision);
        const succeeded = Boolean(("ok" in result && result.ok) || result.revision !== undefined);
        if (result.revision !== undefined) {
          setRevision(result.revision);
          setSavedSnapshot(document);
        }
        setNotice({ text: result.message, tone: succeeded ? "ok" : "error" });
      } catch {
        setNotice({ text: "Could not publish. Your edits are still here.", tone: "error" });
      }
    });
  };

  const editEntries = (section: EntrySection, entries: PortfolioEntry[]) => {
    setDocument((prev) => ({ ...prev, entries: { ...prev.entries, [section]: entries } }));
  };

  return (
    <form onSubmit={publish} className={s.editor}>
      <header className={cx(s.pageBar, s.pageBarSticky)}>
        <div className={s.pageBarTitle}>
          <h1>{TAB_TITLES[activeTab]}</h1>
          {isDirty && <span className={s.dirtyDot} title="Unsaved changes" aria-label="Unsaved changes" />}
        </div>
        <div className={s.pageBarActions}>
          {isDirty && (
            <button
              type="button"
              className={s.ghostBtn}
              disabled={pending}
              onClick={() => {
                setDocument(savedSnapshot);
                setNotice(null);
              }}
            >
              Discard
            </button>
          )}
          <button type="submit" className={s.primaryBtn} disabled={pending}>
            {pending ? "Publishing…" : "Publish"}
          </button>
        </div>
      </header>

      {notice && (
        <p role="status" className={cx(s.notice, notice.tone === "ok" ? s.noticeOk : s.noticeErr)}>
          {notice.text}
        </p>
      )}

      <fieldset className={s.editorFields} disabled={pending}>
        {activeTab === "profile" && (
          <div className={s.sectionStack}>
            <div className={s.grid2}>
              <Field
                label="Title"
                value={document.about.role}
                change={(role) => setDocument({ ...document, about: { ...document.about, role } })}
              />
              <Field
                label="Email"
                type="email"
                value={document.email}
                change={(email) => setDocument({ ...document, email })}
              />
            </div>

            {ABOUT_FIELDS.map(([field, label, rows]) => (
              <Field
                key={field}
                label={label}
                value={document.about[field]}
                multiline
                rows={rows}
                change={(value) => setDocument({ ...document, about: { ...document.about, [field]: value } })}
              />
            ))}
          </div>
        )}

        {activeTab === "practice" && (
          <PracticeEditor
            areas={document.practiceAreas}
            change={(practiceAreas) => setDocument((prev) => ({ ...prev, practiceAreas }))}
          />
        )}

        {activeTab === "work" && (
          <WorkEditor
            entries={document.work}
            change={(work) => setDocument((prev) => ({ ...prev, work }))}
          />
        )}

        {activeTab !== "profile" && activeTab !== "practice" && activeTab !== "work" && (
          <EntryEditor
            key={activeTab}
            section={activeTab}
            entries={document.entries[activeTab]}
            change={(entries) => editEntries(activeTab, entries)}
          />
        )}
      </fieldset>
    </form>
  );
}

function EntryEditor({
  section,
  entries,
  change,
}: {
  section: EntrySection;
  entries: PortfolioEntry[];
  change: (entries: PortfolioEntry[]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  const update = (id: string, fields: Partial<PortfolioEntry>) =>
    change(entries.map((row) => (row.id === id ? { ...row, ...fields } : row)));

  const add = () => {
    const id = crypto.randomUUID();
    change([...entries, { id, title: "", period: "", organization: "", detail: "", group: "", visible: true }]);
    setOpenId(id);
  };

  return (
    <div className={s.listStack}>
      {entries.map((entry, index) => {
        const open = openId === entry.id;
        return (
          <div className={cx(s.rowCard, open && s.rowCardOpen)} key={entry.id}>
            <button
              type="button"
              className={s.rowTrigger}
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : entry.id)}
            >
              <span className={s.rowTitle}>
                <strong>{entry.title || "Untitled"}</strong>
                {(entry.organization || entry.period) && (
                  <span>{[entry.organization, entry.period].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              {!entry.visible && <span className={s.hiddenTag}>Hidden</span>}
              <Icon name="chevronDown" size={15} className={cx(s.chevron, open && s.chevronOpen)} />
            </button>

            {open && (
              <div className={s.rowBody}>
                <div className={s.grid2}>
                  <Field label="Title" value={entry.title} change={(title) => update(entry.id, { title })} />
                  <Field label="Period" value={entry.period} change={(period) => update(entry.id, { period })} />
                  <Field
                    label="Organization"
                    value={entry.organization}
                    change={(organization) => update(entry.id, { organization })}
                  />
                  {section === "experience" && (
                    <Field label="Group" value={entry.group} change={(group) => update(entry.id, { group })} />
                  )}
                </div>

                <Field
                  label="Description"
                  value={entry.detail}
                  multiline
                  rows={3}
                  change={(detail) => update(entry.id, { detail })}
                />

                <div className={s.rowFooter}>
                  <label className={s.toggleLabel}>
                    <Switch
                      checked={entry.visible}
                      onChange={(visible) => update(entry.id, { visible })}
                      label="Visible"
                    />
                    <span>Visible</span>
                  </label>
                  <div className={s.rowControls}>
                    <button
                      type="button"
                      className={s.iconBtn}
                      disabled={index === 0}
                      onClick={() => change(moveItem(entries, index, -1))}
                      aria-label="Move up"
                    >
                      <Icon name="arrowUp" size={14} />
                    </button>
                    <button
                      type="button"
                      className={s.iconBtn}
                      disabled={index === entries.length - 1}
                      onClick={() => change(moveItem(entries, index, 1))}
                      aria-label="Move down"
                    >
                      <Icon name="chevronDown" size={14} />
                    </button>
                    <RemoveButton onConfirm={() => change(entries.filter(({ id }) => id !== entry.id))} />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <button type="button" className={s.addBtn} disabled={entries.length >= 100} onClick={add}>
        + Add entry
      </button>
    </div>
  );
}

function PracticeEditor({ areas, change }: { areas: PracticeArea[]; change: (areas: PracticeArea[]) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);

  const update = (id: string, fields: Partial<PracticeArea>) =>
    change(areas.map((row) => (row.id === id ? { ...row, ...fields } : row)));

  const add = () => {
    const id = crypto.randomUUID();
    change([
      ...areas,
      {
        id,
        title: "",
        category: "",
        icon: "grid",
        focus: "",
        appliedIn: "",
        capabilities: "",
        description: "",
        highlights: [],
        tools: [],
      },
    ]);
    setOpenId(id);
  };

  return (
    <div className={s.listStack}>
      {areas.map((area, index) => {
        const open = openId === area.id;
        return (
          <div className={cx(s.rowCard, open && s.rowCardOpen)} key={area.id}>
            <button
              type="button"
              className={s.rowTrigger}
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : area.id)}
            >
              <span className={s.rowTitle}>
                <strong>{area.title || "Untitled"}</strong>
                {area.category && <span>{area.category}</span>}
              </span>
              <Icon name="chevronDown" size={15} className={cx(s.chevron, open && s.chevronOpen)} />
            </button>

            {open && (
              <div className={s.rowBody}>
                <div className={s.grid2}>
                  <Field label="Title" value={area.title} change={(title) => update(area.id, { title })} />
                  <Field label="Category" value={area.category} change={(category) => update(area.id, { category })} />
                  <Field label="Focus" value={area.focus} change={(focus) => update(area.id, { focus })} />
                  <Field label="Applied in" value={area.appliedIn} change={(appliedIn) => update(area.id, { appliedIn })} />
                </div>

                <Field
                  label="Capabilities"
                  value={area.capabilities}
                  change={(capabilities) => update(area.id, { capabilities })}
                />

                <Field
                  label="Description"
                  value={area.description}
                  multiline
                  rows={3}
                  change={(description) => update(area.id, { description })}
                />

                <div className={s.grid2}>
                  <Field
                    label="Highlights (one per line)"
                    value={area.highlights.join("\n")}
                    multiline
                    rows={4}
                    change={(value) => update(area.id, { highlights: value.split("\n") })}
                  />
                  <Field
                    label="Tools (one per line)"
                    value={area.tools.join("\n")}
                    multiline
                    rows={4}
                    change={(value) => update(area.id, { tools: value.split("\n") })}
                  />
                </div>

                <div className={s.rowFooter}>
                  <span />
                  <div className={s.rowControls}>
                    <button
                      type="button"
                      className={s.iconBtn}
                      disabled={index === 0}
                      onClick={() => change(moveItem(areas, index, -1))}
                      aria-label="Move up"
                    >
                      <Icon name="arrowUp" size={14} />
                    </button>
                    <button
                      type="button"
                      className={s.iconBtn}
                      disabled={index === areas.length - 1}
                      onClick={() => change(moveItem(areas, index, 1))}
                      aria-label="Move down"
                    >
                      <Icon name="chevronDown" size={14} />
                    </button>
                    <RemoveButton onConfirm={() => change(areas.filter(({ id }) => id !== area.id))} />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <button type="button" className={s.addBtn} disabled={areas.length >= 35} onClick={add}>
        + Add practice area
      </button>
    </div>
  );
}

function WorkEditor({ entries, change }: { entries: WorkEntry[]; change: (entries: WorkEntry[]) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);

  const update = (id: string, fields: Partial<WorkEntry>) =>
    change(entries.map((row) => (row.id === id ? { ...row, ...fields } : row)));

  const add = () => {
    const id = crypto.randomUUID();
    change([
      ...entries,
      {
        id,
        slug: "",
        name: "",
        client: "",
        url: "",
        year: "",
        timeline: "",
        role: "",
        tagline: "",
        summary: "",
        stack: [],
        contributions: [],
        visible: false,
        caseStudy: { context: "", goal: "", problem: "", outcome: "", approach: [] },
      },
    ]);
    setOpenId(id);
  };

  return (
    <div className={s.listStack}>
      {entries.map((entry, index) => {
        const open = openId === entry.id;
        return (
          <div className={cx(s.rowCard, open && s.rowCardOpen)} key={entry.id}>
            <button
              type="button"
              className={s.rowTrigger}
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : entry.id)}
            >
              <span className={s.rowTitle}>
                <strong>{entry.name || "Untitled"}</strong>
                {(entry.slug || entry.year) && (
                  <span>{[entry.slug && `/${entry.slug}`, entry.year].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              {!entry.visible && <span className={s.hiddenTag}>Hidden</span>}
              <Icon name="chevronDown" size={15} className={cx(s.chevron, open && s.chevronOpen)} />
            </button>

            {open && (
              <div className={s.rowBody}>
                <div className={s.grid2}>
                  <Field label="Name" value={entry.name} change={(name) => update(entry.id, { name })} />
                  <Field label="Slug" plain value={entry.slug} change={(slug) => update(entry.id, { slug })} />
                  <Field label="Client" value={entry.client} change={(client) => update(entry.id, { client })} />
                  <Field
                    label="Website"
                    type="url"
                    placeholder="https://"
                    value={entry.url}
                    change={(url) => update(entry.id, { url })}
                  />
                  <Field label="Year" value={entry.year} change={(year) => update(entry.id, { year })} />
                  <Field label="Timeline" value={entry.timeline} change={(timeline) => update(entry.id, { timeline })} />
                  <Field label="Role" value={entry.role} change={(role) => update(entry.id, { role })} />
                  <Field label="Tagline" value={entry.tagline} change={(tagline) => update(entry.id, { tagline })} />
                </div>

                <Field
                  label="Summary"
                  value={entry.summary}
                  multiline
                  rows={3}
                  change={(summary) => update(entry.id, { summary })}
                />

                <div className={s.subGroup}>
                  <h3>Case study</h3>
                  <Field
                    label="Full name"
                    value={entry.caseStudy.expansion ?? ""}
                    change={(expansion) => update(entry.id, { caseStudy: { ...entry.caseStudy, expansion } })}
                  />
                  <Field
                    label="Overview"
                    value={entry.caseStudy.context}
                    multiline
                    rows={3}
                    change={(context) => update(entry.id, { caseStudy: { ...entry.caseStudy, context } })}
                  />
                  <div className={s.grid2}>
                    <Field
                      label="Goal"
                      value={entry.caseStudy.goal}
                      multiline
                      rows={3}
                      change={(goal) => update(entry.id, { caseStudy: { ...entry.caseStudy, goal } })}
                    />
                    <Field
                      label="Challenge"
                      value={entry.caseStudy.problem}
                      multiline
                      rows={3}
                      change={(problem) => update(entry.id, { caseStudy: { ...entry.caseStudy, problem } })}
                    />
                  </div>
                  <Field
                    label="Outcome"
                    value={entry.caseStudy.outcome}
                    multiline
                    rows={3}
                    change={(outcome) => update(entry.id, { caseStudy: { ...entry.caseStudy, outcome } })}
                  />
                  <div className={s.grid2}>
                    <Field
                      label="Stack (one per line)"
                      value={entry.stack.join("\n")}
                      multiline
                      rows={4}
                      change={(value) => update(entry.id, { stack: value.split("\n") })}
                    />
                    <Field
                      label="Contributions (one per line)"
                      value={entry.contributions.join("\n")}
                      multiline
                      rows={4}
                      change={(value) => update(entry.id, { contributions: value.split("\n") })}
                    />
                  </div>
                </div>

                <div className={s.subGroup}>
                  <h3>Approach</h3>
                  {entry.caseStudy.approach.map((step, i) => (
                    <div className={s.stepCard} key={i}>
                      <Field
                        label="Title"
                        value={step.title}
                        change={(title) =>
                          update(entry.id, {
                            caseStudy: {
                              ...entry.caseStudy,
                              approach: entry.caseStudy.approach.map((r, idx) => (idx === i ? { ...r, title } : r)),
                            },
                          })
                        }
                      />
                      <Field
                        label="Description"
                        value={step.body}
                        multiline
                        rows={2}
                        change={(body) =>
                          update(entry.id, {
                            caseStudy: {
                              ...entry.caseStudy,
                              approach: entry.caseStudy.approach.map((r, idx) => (idx === i ? { ...r, body } : r)),
                            },
                          })
                        }
                      />
                      <div className={s.stepActions}>
                        <button
                          type="button"
                          className={s.dangerBtn}
                          onClick={() =>
                            update(entry.id, {
                              caseStudy: {
                                ...entry.caseStudy,
                                approach: entry.caseStudy.approach.filter((_, idx) => idx !== i),
                              },
                            })
                          }
                        >
                          Remove step
                        </button>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    className={s.addBtn}
                    disabled={entry.caseStudy.approach.length >= 18}
                    onClick={() =>
                      update(entry.id, {
                        caseStudy: {
                          ...entry.caseStudy,
                          approach: [...entry.caseStudy.approach, { title: "", body: "" }],
                        },
                      })
                    }
                  >
                    + Add step
                  </button>
                </div>

                <div className={s.rowFooter}>
                  <label className={s.toggleLabel}>
                    <Switch
                      checked={entry.visible}
                      onChange={(visible) => update(entry.id, { visible })}
                      label="Visible"
                    />
                    <span>Visible</span>
                  </label>
                  <div className={s.rowControls}>
                    <button
                      type="button"
                      className={s.iconBtn}
                      disabled={index === 0}
                      onClick={() => change(moveItem(entries, index, -1))}
                      aria-label="Move up"
                    >
                      <Icon name="arrowUp" size={14} />
                    </button>
                    <button
                      type="button"
                      className={s.iconBtn}
                      disabled={index === entries.length - 1}
                      onClick={() => change(moveItem(entries, index, 1))}
                      aria-label="Move down"
                    >
                      <Icon name="chevronDown" size={14} />
                    </button>
                    <RemoveButton onConfirm={() => change(entries.filter(({ id }) => id !== entry.id))} />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <button type="button" className={s.addBtn} disabled={entries.length >= 50} onClick={add}>
        + Add case study
      </button>
    </div>
  );
}

/* ==========================================================================
   Socials
   ========================================================================== */

type SocialKey = (typeof SOCIAL_KEYS)[number];

function SocialCard({
  socialKey,
  username,
  url,
  isUploaded,
  version,
  onChangeUsername,
  onChangeUrl,
  onUploaded,
}: {
  socialKey: SocialKey;
  username: string;
  url: string;
  isUploaded: boolean;
  version: number;
  onChangeUsername: (value: string) => void;
  onChangeUrl: (value: string) => void;
  onUploaded: (slot: AssetSlot, message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectFile = (next: File | null) => {
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : null);
  };

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const pick = (next: File | null) => {
    setError(null);
    if (!next) {
      selectFile(null);
      return;
    }
    if (next.size > MAX_ASSET_BYTES) {
      setError("Max 3 MB.");
      return;
    }
    selectFile(next);
  };

  const onDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setDragOver(false);
    pick(e.dataTransfer.files?.[0] ?? null);
  };

  const uploadAvatar = async () => {
    if (uploading || !file) return;
    const data = new FormData();
    data.set("slot", socialKey);
    data.set("file", file);
    setUploading(true);
    setError(null);
    try {
      const res = await fetch(portalPath("/assets"), { method: "POST", body: data });
      const payload = await res.json();
      if (res.ok) {
        selectFile(null);
        if (inputRef.current) inputRef.current.value = "";
        onUploaded(socialKey, payload.message ?? "Updated.");
      } else {
        setError(payload.message ?? "Upload failed.");
      }
    } catch {
      setError("Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const label = SOCIAL_LABELS[socialKey];
  const fallback = site.profileTooltips[socialKey].avatar;
  const src = preview ?? (isUploaded ? `/media/${socialKey}?v=${version}` : fallback);

  return (
    <div className={s.socialRow}>
      <div className={s.socialIdentityWrap}>
        <div className={s.socialIdentity}>
          <button
            type="button"
            className={cx(s.avatarThumb, s.avatarTrigger, dragOver && s.avatarTriggerOver)}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            disabled={uploading}
            aria-label={`Change ${label} avatar`}
            title="Click to choose image"
          >
            {src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={label} />
            ) : (
              <Icon name={socialKey} size={18} />
            )}
            <span className={s.avatarOverlay} aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="visually-hidden"
            disabled={uploading}
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
          <div className={s.fileInfo}>
            <div className={s.cardLabel}>
              <Icon name={socialKey} size={14} />
              <strong>{label}</strong>
            </div>
            {isUploaded && <span>Published</span>}
          </div>
          {isUploaded && (
            <a
              href={`/media/${socialKey}`}
              target="_blank"
              rel="noreferrer"
              className={s.openLink}
              aria-label={`Open ${label} avatar`}
            >
              <Icon name="external" size={15} />
            </a>
          )}
        </div>

        {error && (
          <p className={s.fileErr} role="alert">
            {error}
          </p>
        )}

        {file && (
          <div className={s.fileActions}>
            <button type="button" className={s.primaryBtn} disabled={uploading} onClick={uploadAvatar}>
              {uploading ? "Uploading…" : "Upload"}
            </button>
            <button
              type="button"
              className={s.ghostBtn}
              disabled={uploading}
              onClick={() => {
                selectFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className={cx(s.socialRowFields, socialKey === "gmail" && s.socialRowFieldsSingle)}>
        {socialKey === "gmail" ? (
          <Field
            label="Email"
            type="email"
            placeholder="name@example.com"
            value={username}
            change={onChangeUsername}
          />
        ) : (
          <>
            <Field label="Username" value={username} change={onChangeUsername} />
            <Field label="URL" type="url" placeholder="https://" value={url} change={onChangeUrl} />
          </>
        )}
      </div>
    </div>
  );
}

export function PortalSocials({
  initial,
  initialRevision,
  uploaded,
}: {
  initial: PortfolioDocument;
  initialRevision: number;
  uploaded: string[];
}) {
  const router = useRouter();
  const [document, setDocument] = useState(initial);
  const [savedSnapshot, setSavedSnapshot] = useState(initial);
  const [revision, setRevision] = useState(initialRevision);
  const [slots, setSlots] = useState<Set<string>>(() => new Set(uploaded));
  const [versions, setVersions] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [pending, startTransition] = useTransition();

  const isDirty = useMemo(
    () =>
      document.email !== savedSnapshot.email ||
      JSON.stringify(document.socials) !== JSON.stringify(savedSnapshot.socials),
    [document.email, document.socials, savedSnapshot.email, savedSnapshot.socials],
  );

  const publish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);
    startTransition(async () => {
      try {
        const result = await savePortfolio(document, revision);
        const succeeded = Boolean(("ok" in result && result.ok) || result.revision !== undefined);
        if (result.revision !== undefined) {
          setRevision(result.revision);
          setSavedSnapshot(document);
        }
        setNotice({ text: result.message, tone: succeeded ? "ok" : "error" });
      } catch {
        setNotice({ text: "Could not publish. Your edits are still here.", tone: "error" });
      }
    });
  };

  const onUploaded = (slot: AssetSlot, message: string) => {
    setSlots((prev) => new Set(prev).add(slot));
    setVersions((prev) => ({ ...prev, [slot]: Date.now() }));
    setNotice({ text: message, tone: "ok" });
    router.refresh();
  };

  return (
    <form onSubmit={publish} className={s.editor}>
      <header className={cx(s.pageBar, s.pageBarSticky)}>
        <div className={s.pageBarTitle}>
          <h1>Socials</h1>
          {isDirty && <span className={s.dirtyDot} title="Unsaved changes" aria-label="Unsaved changes" />}
        </div>
        <div className={s.pageBarActions}>
          {isDirty && (
            <button
              type="button"
              className={s.ghostBtn}
              disabled={pending}
              onClick={() => {
                setDocument(savedSnapshot);
                setNotice(null);
              }}
            >
              Discard
            </button>
          )}
          <button type="submit" className={s.primaryBtn} disabled={pending}>
            {pending ? "Publishing…" : "Publish"}
          </button>
        </div>
      </header>

      {notice && (
        <p role="status" className={cx(s.notice, notice.tone === "ok" ? s.noticeOk : s.noticeErr)}>
          {notice.text}
        </p>
      )}

      <fieldset className={s.editorFields} disabled={pending}>
        <div className={s.socialList}>
          {SOCIAL_KEYS.map((key) => (
            <SocialCard
              key={key}
              socialKey={key}
              username={key === "gmail" ? document.email || document.socials.gmail.username : document.socials[key].username}
              url={document.socials[key].url}
              isUploaded={slots.has(key)}
              version={versions[key] ?? 0}
              onChangeUsername={(value) =>
                setDocument(
                  key === "gmail"
                    ? {
                        ...document,
                        email: value,
                        socials: { ...document.socials, gmail: { ...document.socials.gmail, username: value } },
                      }
                    : {
                        ...document,
                        socials: { ...document.socials, [key]: { ...document.socials[key], username: value } },
                      },
                )
              }
              onChangeUrl={(url) =>
                setDocument({
                  ...document,
                  socials: { ...document.socials, [key]: { ...document.socials[key], url } },
                })
              }
              onUploaded={onUploaded}
            />
          ))}
        </div>
      </fieldset>
    </form>
  );
}

/* ==========================================================================
   Files
   ========================================================================== */

const DOCS: { slot: AssetSlot; label: string; fallbackName: string }[] = [
  { slot: "resume", label: "Résumé", fallbackName: "Resume.pdf" },
  { slot: "cv", label: "CV", fallbackName: "CV.pdf" },
];

export type PortalAssetInfo = {
  fileName: string | null;
  updatedAt: string;
};

const uploadedDateFormat = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

function formatUploadedDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return uploadedDateFormat.format(date);
}

function FileRow({
  slot,
  label,
  fallbackName,
  asset,
  version,
  onUploaded,
}: {
  slot: AssetSlot;
  label: string;
  fallbackName: string;
  asset: PortalAssetInfo | null;
  version: number;
  onUploaded: (slot: AssetSlot, info: PortalAssetInfo, message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = (next: File | null) => {
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    if (next.size > MAX_ASSET_BYTES) {
      setError("Max 3 MB.");
      return;
    }
    setFile(next);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    pick(e.dataTransfer.files?.[0] ?? null);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending || !file) return;
    const data = new FormData();
    data.set("slot", slot);
    data.set("file", file);
    setPending(true);
    setError(null);
    try {
      const res = await fetch(portalPath("/assets"), { method: "POST", body: data });
      const payload = await res.json();
      if (res.ok) {
        const nextInfo: PortalAssetInfo = {
          fileName: typeof payload.fileName === "string" ? payload.fileName : file.name,
          updatedAt: typeof payload.updatedAt === "string" ? payload.updatedAt : new Date().toISOString(),
        };
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
        onUploaded(slot, nextInfo, payload.message ?? "Updated.");
      } else {
        setError(payload.message ?? "Upload failed.");
      }
    } catch {
      setError("Upload failed.");
    } finally {
      setPending(false);
    }
  };

  const uploadedName = asset ? (asset.fileName ?? fallbackName) : null;
  const uploadedDate = asset ? formatUploadedDate(asset.updatedAt) : null;
  const viewHref = version ? `/media/${slot}?inline=1&v=${version}` : `/media/${slot}?inline=1`;

  return (
    <form className={s.fileRow} onSubmit={submit}>
      <div className={s.fileHead}>
        <span className={s.pdfMark} aria-hidden="true">
          PDF
        </span>
        <div className={s.fileInfo}>
          <strong>{label}</strong>
          {uploadedName && (
            <span className={s.fileMetaName} title={uploadedName}>
              {uploadedName}
            </span>
          )}
          {uploadedDate && <span className={s.fileMetaDate}>Uploaded {uploadedDate}</span>}
        </div>
      </div>

      <div className={s.fileRowControl}>
        <div className={s.fileRowBar}>
          {asset && (
            <a href={viewHref} target="_blank" rel="noreferrer" className={s.fileViewBtn}>
              <span>View file</span>
              <Icon name="external" size={14} />
            </a>
          )}
          <div
            className={cx(s.dropzone, dragOver && s.dropzoneOver)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf"
              className="visually-hidden"
              disabled={pending}
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
            />
            <span>{file ? `${file.name} · ${formatBytes(file.size)}` : asset ? "Replace PDF" : "Choose PDF"}</span>
          </div>
        </div>

        {error && (
          <p className={s.fileErr} role="alert">
            {error}
          </p>
        )}

        {file && (
          <div className={s.fileActions}>
            <button type="submit" className={s.primaryBtn} disabled={pending}>
              {pending ? "Uploading…" : "Upload"}
            </button>
            <button
              type="button"
              className={s.ghostBtn}
              disabled={pending}
              onClick={() => {
                setFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </form>
  );
}

export function PortalFiles({ assets }: { assets: Partial<Record<AssetSlot, PortalAssetInfo>> }) {
  const router = useRouter();
  const [assetMap, setAssetMap] = useState<Partial<Record<AssetSlot, PortalAssetInfo>>>(() => assets);
  const [versions, setVersions] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const onUploaded = (slot: AssetSlot, info: PortalAssetInfo, message: string) => {
    setAssetMap((prev) => ({ ...prev, [slot]: info }));
    setVersions((prev) => ({ ...prev, [slot]: Date.now() }));
    setNotice(message);
    router.refresh();
  };

  return (
    <div className={s.files}>
      {notice && (
        <p role="status" className={cx(s.notice, s.noticeOk)}>
          {notice}
        </p>
      )}

      <section className={s.fileGroup}>
        <h2>Documents</h2>
        <div className={s.fileList}>
          {DOCS.map((doc) => (
            <FileRow
              key={doc.slot}
              slot={doc.slot}
              label={doc.label}
              fallbackName={doc.fallbackName}
              asset={assetMap[doc.slot] ?? null}
              version={versions[doc.slot] ?? 0}
              onUploaded={onUploaded}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
