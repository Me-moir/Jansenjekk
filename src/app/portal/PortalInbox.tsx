"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/system/Icon";
import { cx } from "@/lib/hooks";
import { portalPath } from "@/lib/portal-path";
import s from "./portal.module.css";

export type PortalInquiry = {
  id: string;
  created_at: string;
  first_name: string;
  last_name: string;
  email: string;
  reason: string;
  message: string | null;
};

const READ_KEY = "pf:portal:read";
const STAR_KEY = "pf:portal:starred";

const timeOnly = new Intl.DateTimeFormat("en-PH", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

const monthDay = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  timeZone: "Asia/Manila",
});

const shortNumeric = new Intl.DateTimeFormat("en-PH", {
  month: "2-digit",
  day: "2-digit",
  year: "2-digit",
  timeZone: "Asia/Manila",
});

const fullDate = new Intl.DateTimeFormat("en-PH", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function formatGmailDate(iso: string, today: string, thisYear: string) {
  const date = new Date(iso);
  const d = dayKey.format(date);
  if (d === today) return timeOnly.format(date);
  if (d.startsWith(thisYear)) return monthDay.format(date);
  return shortNumeric.format(date);
}

function readIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

function writeIdSet(key: string, values: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(values).slice(-500)));
  } catch {
    /* ignore storage errors */
  }
}

// localStorage-backed id sets exposed as an external store, so they hydrate
// without a setState-in-effect pass. Snapshots are cached per key so
// useSyncExternalStore sees a stable reference until the set changes.
const EMPTY_IDS: Set<string> = new Set();
const idSetCache = new Map<string, Set<string>>();
const idSetListeners = new Set<() => void>();

function subscribeIdSets(listener: () => void) {
  idSetListeners.add(listener);
  return () => {
    idSetListeners.delete(listener);
  };
}

function getIdSet(key: string): Set<string> {
  let cached = idSetCache.get(key);
  if (!cached) {
    cached = readIdSet(key);
    idSetCache.set(key, cached);
  }
  return cached;
}

function updateIdSet(key: string, update: (prev: Set<string>) => Set<string>) {
  const next = update(getIdSet(key));
  idSetCache.set(key, next);
  writeIdSet(key, next);
  for (const listener of idSetListeners) listener();
}

function useIdSet(key: string): Set<string> {
  return useSyncExternalStore(
    subscribeIdSets,
    () => getIdSet(key),
    () => EMPTY_IDS,
  );
}

const noopSubscribe = () => () => {};

function useTodayKey(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => dayKey.format(new Date()),
    () => "",
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.8" />
      <path d="m20 20-4.2-4.2" />
    </svg>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3.4 2.65 5.38 5.93.86-4.29 4.18 1.01 5.91L12 16.94l-5.3 2.79 1.01-5.91-4.29-4.18 5.93-.86L12 3.4Z" />
    </svg>
  );
}

function ReplyIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 14 4 9l5-5" />
      <path d="M20 20v-5a6 6 0 0 0-6-6H4" />
    </svg>
  );
}

function MailStateIcon({ read }: { read: boolean }) {
  return read ? (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="m4.5 7 7.5 5.4L19.5 7" />
    </svg>
  ) : (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 9.5 12 4l8.5 5.5V18a1.8 1.8 0 0 1-1.8 1.8H5.3A1.8 1.8 0 0 1 3.5 18V9.5Z" />
      <path d="m3.5 9.8 8.5 5.2 8.5-5.2" />
    </svg>
  );
}

type MailboxFilter = "all" | "unread" | "starred";

export function PortalInbox({
  inquiries,
  page,
  totalCount,
  pageSize,
  hasNext,
}: {
  inquiries: PortalInquiry[];
  page: number;
  totalCount: number;
  pageSize: number;
  hasNext: boolean;
}) {
  const [query, setQuery] = useState("");
  const [mailbox, setMailbox] = useState<MailboxFilter>("all");
  const [topic, setTopic] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const readIds = useIdSet(READ_KEY);
  const starredIds = useIdSet(STAR_KEY);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const todayKey = useTodayKey();
  const today = { day: todayKey, year: todayKey.slice(0, 4) };

  const topics = useMemo(() => {
    const unique = new Set<string>();
    for (const item of inquiries) unique.add(item.reason);
    return Array.from(unique);
  }, [inquiries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inquiries.filter((item) => {
      if (mailbox === "unread" && readIds.has(item.id)) return false;
      if (mailbox === "starred" && !starredIds.has(item.id)) return false;
      if (topic !== "all" && item.reason !== topic) return false;
      if (!q) return true;
      return `${item.first_name} ${item.last_name} ${item.email} ${item.reason} ${item.message ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [inquiries, mailbox, topic, query, readIds, starredIds]);

  const activeIndex = openId ? filtered.findIndex((item) => item.id === openId) : -1;
  const active = activeIndex >= 0 ? filtered[activeIndex] : null;

  const markRead = (ids: string[], read: boolean) => {
    updateIdSet(READ_KEY, (prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (read) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const toggleStar = (id: string) => {
    updateIdSet(STAR_KEY, (prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openThread = (id: string) => {
    setOpenId(id);
    markRead([id], true);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected = filtered.length > 0 && filtered.every((item) => selectedIds.has(item.id));
  const someSelected = selectedIds.size > 0;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((item) => item.id)));
    }
  };

  const copyText = async (text: string, token: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(token);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === token ? null : cur));
      }, 1800);
    } catch {
      /* clipboard may be blocked */
    }
  };

  const copySelectedEmails = () => {
    const emails = Array.from(
      new Set(inquiries.filter((item) => selectedIds.has(item.id)).map((item) => item.email)),
    );
    if (emails.length) copyText(emails.join(", "), "bulk");
  };

  const rangeStart = (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, (page - 1) * pageSize + inquiries.length);

  if (inquiries.length === 0) {
    return (
      <div className={s.empty}>
        <p>{page > 1 ? "No inquiries on this page." : "Your inbox is empty."}</p>
        {page > 1 && (
          <Link href={portalPath()} className={s.ghostBtn}>
            Back to inbox
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className={s.gmail}>
      {/* Gmail Search Bar */}
      <div className={s.gmailSearchWrap}>
        <label className={s.gmailSearch}>
          <span className={s.gmailSearchIcon}>
            <SearchIcon />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpenId(null);
            }}
            placeholder="Search mail"
            aria-label="Search inquiries"
          />
          {query && (
            <button
              type="button"
              className={s.iconBtn}
              onClick={() => setQuery("")}
              aria-label="Clear search"
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
      </div>

      {/* Main Gmail Container */}
      <div className={s.gmailSurface}>
        {active ? (
          /* ======================== MESSAGE VIEW ======================== */
          <>
            <div className={s.gmailToolbar}>
              <div className={s.gmailToolLeft}>
                <button
                  type="button"
                  className={s.iconBtn}
                  onClick={() => setOpenId(null)}
                  aria-label="Back to inbox"
                  title="Back to inbox"
                >
                  <Icon name="chevronLeft" size={16} />
                </button>
                <span className={s.toolSep} aria-hidden="true" />
                <button
                  type="button"
                  className={cx(s.iconBtn, starredIds.has(active.id) && s.starActive)}
                  onClick={() => toggleStar(active.id)}
                  aria-label={starredIds.has(active.id) ? "Remove star" : "Star inquiry"}
                  title={starredIds.has(active.id) ? "Unstar" : "Star"}
                >
                  <StarIcon filled={starredIds.has(active.id)} />
                </button>
                <button
                  type="button"
                  className={s.iconBtn}
                  onClick={() => {
                    markRead([active.id], false);
                    setOpenId(null);
                  }}
                  aria-label="Mark as unread"
                  title="Mark as unread"
                >
                  <MailStateIcon read />
                </button>
                <button
                  type="button"
                  className={s.iconBtn}
                  onClick={() => copyText(active.email, active.id)}
                  aria-label="Copy sender email"
                  title={copiedId === active.id ? "Copied" : "Copy email"}
                >
                  <Icon name={copiedId === active.id ? "check" : "copy"} size={15} />
                </button>
              </div>

              <div className={s.gmailToolRight}>
                <span className={s.gmailRange}>
                  {activeIndex + 1} of {filtered.length}
                </span>
                <button
                  type="button"
                  className={s.iconBtn}
                  disabled={activeIndex <= 0}
                  onClick={() => openThread(filtered[activeIndex - 1].id)}
                  aria-label="Newer inquiry"
                  title="Newer"
                >
                  <Icon name="chevronLeft" size={15} />
                </button>
                <button
                  type="button"
                  className={s.iconBtn}
                  disabled={activeIndex >= filtered.length - 1}
                  onClick={() => openThread(filtered[activeIndex + 1].id)}
                  aria-label="Older inquiry"
                  title="Older"
                >
                  <Icon name="chevronRight" size={15} />
                </button>
              </div>
            </div>

            <article className={s.gmailThread}>
              <header className={s.gmailThreadHead}>
                <h2>
                  {active.last_name}, {active.first_name}
                </h2>
                <time className={s.gmailSubmittedAt} dateTime={active.created_at}>
                  {fullDate.format(new Date(active.created_at))}
                </time>
              </header>

              <dl className={s.gmailFields}>
                <div className={s.gmailField}>
                  <dt>Email</dt>
                  <dd>
                    <a
                      href={`mailto:${active.email}?subject=${encodeURIComponent(`Re: ${active.reason}`)}`}
                      className={s.gmailFieldLink}
                    >
                      {active.email}
                    </a>
                  </dd>
                </div>

                <div className={s.gmailField}>
                  <dt>Reason</dt>
                  <dd>{active.reason}</dd>
                </div>

                <div className={s.gmailField}>
                  <dt>Message</dt>
                  <dd className={s.gmailBody}>
                    {active.message?.trim() ? (
                      active.message
                    ) : (
                      <span className={s.muted}>(No message body)</span>
                    )}
                  </dd>
                </div>
              </dl>

              <div className={s.gmailReplyBar}>
                <a
                  href={`mailto:${active.email}?subject=${encodeURIComponent(`Re: ${active.reason}`)}`}
                  className={s.gmailPillBtn}
                >
                  <ReplyIcon />
                  <span>Reply</span>
                </a>
                <button
                  type="button"
                  className={s.gmailPillBtn}
                  onClick={() => copyText(active.email, active.id)}
                >
                  <Icon name={copiedId === active.id ? "check" : "copy"} size={14} />
                  <span>{copiedId === active.id ? "Email copied" : "Copy email"}</span>
                </button>
              </div>
            </article>
          </>
        ) : (
          /* ======================== INBOX LIST VIEW ======================== */
          <>
            <div className={s.gmailToolbar}>
              <div className={s.gmailToolLeft}>
                <label className={s.gmailCheckWrap} title={allSelected ? "Deselect all" : "Select all"}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all inquiries"
                  />
                </label>

                {someSelected ? (
                  <>
                    <button
                      type="button"
                      className={s.iconBtn}
                      onClick={() => {
                        markRead(Array.from(selectedIds), true);
                        setSelectedIds(new Set());
                      }}
                      aria-label="Mark selected as read"
                      title="Mark as read"
                    >
                      <MailStateIcon read={false} />
                    </button>
                    <button
                      type="button"
                      className={s.iconBtn}
                      onClick={() => {
                        markRead(Array.from(selectedIds), false);
                        setSelectedIds(new Set());
                      }}
                      aria-label="Mark selected as unread"
                      title="Mark as unread"
                    >
                      <MailStateIcon read />
                    </button>
                    <button
                      type="button"
                      className={s.iconBtn}
                      onClick={copySelectedEmails}
                      aria-label="Copy selected emails"
                      title={copiedId === "bulk" ? "Copied" : "Copy emails"}
                    >
                      <Icon name={copiedId === "bulk" ? "check" : "copy"} size={15} />
                    </button>
                    <span className={s.gmailSelectedCount}>{selectedIds.size} selected</span>
                  </>
                ) : (
                  <div className={s.gmailFilterTabs} role="tablist" aria-label="Mailbox filter">
                    {(
                      [
                        ["all", "All"],
                        ["unread", "Unread"],
                        ["starred", "Starred"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={mailbox === id}
                        className={cx(s.gmailFilterBtn, mailbox === id && s.gmailFilterBtnActive)}
                        onClick={() => setMailbox(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className={s.gmailToolRight}>
                <span className={s.gmailRange}>
                  {rangeStart}–{rangeEnd} of {totalCount}
                </span>
                {page > 1 ? (
                  <Link href={portalPath(`?page=${page - 1}`)} className={s.iconBtn} aria-label="Newer page" title="Newer">
                    <Icon name="chevronLeft" size={15} />
                  </Link>
                ) : (
                  <span className={cx(s.iconBtn, s.iconBtnDisabled)} aria-disabled="true">
                    <Icon name="chevronLeft" size={15} />
                  </span>
                )}
                {hasNext ? (
                  <Link href={portalPath(`?page=${page + 1}`)} className={s.iconBtn} aria-label="Older page" title="Older">
                    <Icon name="chevronRight" size={15} />
                  </Link>
                ) : (
                  <span className={cx(s.iconBtn, s.iconBtnDisabled)} aria-disabled="true">
                    <Icon name="chevronRight" size={15} />
                  </span>
                )}
              </div>
            </div>

            {/* Gmail Category Tabs (when multiple inquiry topics exist) */}
            {topics.length > 1 && (
              <div className={s.gmailCategoryBar} role="tablist" aria-label="Topics">
                <button
                  type="button"
                  role="tab"
                  aria-selected={topic === "all"}
                  className={cx(s.gmailCategoryTab, topic === "all" && s.gmailCategoryTabActive)}
                  onClick={() => setTopic("all")}
                >
                  Primary
                </button>
                {topics.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={topic === item}
                    className={cx(s.gmailCategoryTab, topic === item && s.gmailCategoryTabActive)}
                    onClick={() => setTopic(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}

            {/* Message Rows */}
            <div className={s.gmailList} role="list">
              {filtered.length === 0 ? (
                <div className={s.emptyPane}>
                  <p>No matching inquiries.</p>
                </div>
              ) : (
                filtered.map((item) => {
                  const isRead = readIds.has(item.id);
                  const isStarred = starredIds.has(item.id);
                  const isChecked = selectedIds.has(item.id);
                  const snippet = item.message?.replace(/\s+/g, " ").trim();

                  return (
                    <div
                      key={item.id}
                      role="listitem"
                      className={cx(
                        s.gmailRow,
                        !isRead && s.gmailRowUnread,
                        isChecked && s.gmailRowSelected,
                      )}
                      onClick={() => openThread(item.id)}
                    >
                      <div className={s.gmailRowControls} onClick={(e) => e.stopPropagation()}>
                        <label className={s.gmailCheckWrap}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(item.id)}
                            aria-label={`Select inquiry from ${item.first_name} ${item.last_name}`}
                          />
                        </label>
                        <button
                          type="button"
                          className={cx(s.starBtn, isStarred && s.starActive)}
                          onClick={() => toggleStar(item.id)}
                          aria-label={isStarred ? "Unstar" : "Star"}
                        >
                          <StarIcon filled={isStarred} />
                        </button>
                      </div>

                      <button
                        type="button"
                        className={s.gmailRowTrigger}
                        onClick={(e) => {
                          e.stopPropagation();
                          openThread(item.id);
                        }}
                      >
                        <span className={s.gmailSenderCol}>
                          {item.first_name} {item.last_name}
                        </span>
                        <span className={s.gmailContentCol}>
                          <span className={s.gmailSubject}>{item.reason}</span>
                          <span className={s.gmailSnippet}>
                            {" — "}
                            {snippet || item.email}
                          </span>
                        </span>
                      </button>

                      <div className={s.gmailRightCol}>
                        <time className={s.gmailDate} dateTime={item.created_at}>
                          {today.day ? formatGmailDate(item.created_at, today.day, today.year) : monthDay.format(new Date(item.created_at))}
                        </time>
                        <div className={s.gmailHoverActions} onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={s.iconBtn}
                            onClick={() => copyText(item.email, item.id)}
                            aria-label="Copy email"
                            title={copiedId === item.id ? "Copied" : "Copy email"}
                          >
                            <Icon name={copiedId === item.id ? "check" : "copy"} size={14} />
                          </button>
                          <a
                            href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.reason}`)}`}
                            className={s.iconBtn}
                            aria-label="Reply"
                            title="Reply"
                          >
                            <ReplyIcon />
                          </a>
                          <button
                            type="button"
                            className={s.iconBtn}
                            onClick={() => markRead([item.id], !isRead)}
                            aria-label={isRead ? "Mark as unread" : "Mark as read"}
                            title={isRead ? "Mark as unread" : "Mark as read"}
                          >
                            <MailStateIcon read={isRead} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
