/* eslint-disable @next/next/no-img-element */
"use client";

import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import {
  Check,
  CheckCheck,
  EllipsisVertical,
  ImagePlus,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  SendHorizontal,
  Smile,
  Video,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  BackLink,
  EmptyState,
  SearchBox,
  useDocumentTitle,
} from "@/components/app/bits";
import { LogoStacked } from "@/components/brand";
import { FilterChips } from "@/components/ui/chips";
import { idByName, useReference } from "@/lib/api/reference";
import { formatDuration, type CallType } from "@/components/app/call-screen";
import { EmojiPicker } from "@/components/app/emoji-picker";
import { startCall, useCallLogs } from "@/lib/api/calls";
import {
  isMineInList,
  lastMessageReadAt,
  useChat,
  useChatList,
  useClearChats,
  useMarkChatRead,
  useMessages,
  useSendMessage,
  useUploadAttachment,
  type Attachment,
  type ChatMessage,
  type ChatSummary,
} from "@/lib/api/chats";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RoundCheckbox } from "@/components/ui/round-checkbox";
import { ApiError } from "@/lib/api/errors";
import { timeLabel } from "@/lib/api/notifications";
import { PLACEHOLDER_PHOTO, useProfile } from "@/lib/api/profile";
import { realtime } from "@/lib/api/realtime";
import type { Industry, Message } from "@/lib/data";

const remote = (src: string) => /^https?:|^blob:/.test(src);
const photoOf = (c?: { primaryPhotoUrl: string | null } | null) =>
  c?.primaryPhotoUrl || PLACEHOLDER_PHOTO;

const clock = (iso: string) =>
  new Date(iso)
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(/\s/g, " ") // "4:15 am"
    .toLowerCase();

/** Day divider in a thread: "Today", "Yesterday", "Monday", "24 Nov", "24 Nov 2025" */
function dayLabel(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const startOf = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7)
    return d.toLocaleDateString("en-GB", { weekday: "long" });
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
  });
}

const dayKey = (iso: string) => new Date(iso).toDateString();

function previewOf(c: ChatSummary) {
  const m = c.lastMessage;
  if (!m) return "Say hello 👋";
  if (m.preview) return m.hasAttachments ? `📷 ${m.preview}` : m.preview;
  return m.hasAttachments ? "📷 Photo" : "";
}

/** API message → what Bubble/Ticks render */
const toUi = (m: ChatMessage): Message => ({
  id: m.id,
  from: m.isMine ? "me" : "them",
  text: m.body ?? "",
  image: m.attachments?.[0]?.url,
  time: clock(m.createdAt),
  status: m.readAt ? "read" : "sent",
  read: !!m.readAt,
});

/** Downscale a picked photo to a JPEG before uploading (max 10 MB on the API) */
function resizeImage(file: File, max = 1600): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Couldn’t read photo"))),
        "image/jpeg",
        0.85,
      );
    };
    img.onerror = reject;
    img.src = url;
  });
}

/** Calls `onVisible` when the returned ref's element scrolls into view */
function useOnVisible(onVisible: () => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onVisible);
  cb.current = onVisible;
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const io = new IntersectionObserver(
      (e) => e[0]?.isIntersecting && cb.current(),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [enabled]);
  return ref;
}

export function ChatsShell() {
  const params = useParams<{ id?: string }>();
  const routeId = params?.id;
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState<Industry | "All">("All");
  const industries = useReference("industries");
  const qc = useQueryClient();
  const list = useChatList(
    q,
    industry === "All" ? undefined : idByName(industries.data, industry),
  );
  const chats = useMemo(() => list.data ?? [], [list.data]);
  /** No conversations at all (not just no search results) */
  const noChats =
    list.isSuccess && !chats.length && !q.trim() && industry === "All";
  // Only a chat the user opened (no chat is opened for them)
  const activeId = routeId;
  const activeSummary = chats.find((c) => c.matchId === activeId);
  const sentinel = useOnVisible(
    () => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage(),
    !!list.hasNextPage,
  );

  // Select mode: tick chats, then clear them (for me only)
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const clearChats = useClearChats();
  const selected = chats.filter((c) => picked.has(c.matchId));
  const allPicked = !!chats.length && selected.length === chats.length;
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <main id="main" className="lg:p-10">
      <div className="lg:flex lg:h-[calc(100dvh-5rem)] lg:gap-0 lg:rounded-4xl lg:bg-panel lg:p-6">
        {/* List */}
        <section
          aria-labelledby="chats-title"
          className={clsx(
            "px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32 md:px-20 lg:flex lg:shrink-0 lg:flex-col lg:p-0",
            // No chats yet: one full-width panel (no conversation column)
            noChats && !routeId
              ? "lg:w-full"
              : "lg:w-[min(360px,36%)] lg:border-r lg:border-ink/40 lg:pr-6",
            routeId && "hidden lg:flex",
          )}
        >
          <div className="flex items-center justify-between gap-4">
            <h1
              id="chats-title"
              className="font-serif text-[32px] font-semibold"
            >
              Chats
            </h1>
            {!noChats && (
              <button
                type="button"
                onClick={selecting ? stopSelecting : () => setSelecting(true)}
                disabled={!chats.length && !selecting}
                className="cursor-pointer rounded-full bg-fill px-3 py-1 text-xs font-semibold text-ink hover:bg-[#e2e5ea] disabled:opacity-60 lg:text-sm"
              >
                {selecting ? "Cancel" : "Select"}
              </button>
            )}
          </div>
          {selecting && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-fill px-3 py-2 lg:bg-white">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <RoundCheckbox
                  checked={allPicked}
                  onChange={() =>
                    setPicked(
                      selected.length === chats.length
                        ? new Set()
                        : new Set(chats.map((c) => c.matchId)),
                    )
                  }
                />
                Select all
              </label>
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                disabled={!selected.length || clearChats.isPending}
                className="cursor-pointer rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 lg:text-sm"
              >
                {allPicked
                  ? "Clear all"
                  : selected.length
                    ? `Clear (${selected.length})`
                    : "Clear"}
              </button>
            </div>
          )}
          <ConfirmDialog
            open={confirmClear}
            title={
              selected.length === 1
                ? `Clear chat with ${selected[0].firstName}?`
                : allPicked
                  ? "Clear all chats?"
                  : `Clear ${selected.length} chats?`
            }
            confirmLabel="Clear"
            busy={clearChats.isPending}
            onClose={() => setConfirmClear(false)}
            onConfirm={() => {
              clearChats.mutate(selected.map((c) => c.matchId));
              setConfirmClear(false);
              stopSelecting();
            }}
          >
            All messages so far will be removed for you only.{" "}
            {selected.length === 1 ? "They’ll" : "The other people will"} still
            see the full chat. The {selected.length === 1 ? "chat stays" : "chats stay"}{" "}
            in your list.
          </ConfirmDialog>
          <SearchBox
            value={q}
            onChange={setQ}
            label="Search chats"
            className={clsx("mt-6", noChats && "lg:max-w-148")}
          />
          {/* Industry filter (phones/tablets, as in the design) */}
          <FilterChips
            value={industry}
            onChange={setIndustry}
            className="mt-4 lg:hidden"
          />
          {list.isPending ? (
            <ul
              aria-busy="true"
              aria-label="Loading chats"
              className="mt-6 space-y-2"
            >
              {[0, 1, 2].map((i) => (
                <li
                  key={i}
                  className="h-21 animate-pulse rounded-[20px] bg-fill"
                />
              ))}
            </ul>
          ) : list.isError && !chats.length ? (
            <EmptyState className="mt-6">
              We couldn’t load your chats.{" "}
              <button
                type="button"
                onClick={() => list.refetch()}
                className="cursor-pointer font-medium text-brand hover:underline"
              >
                Try again
              </button>
            </EmptyState>
          ) : noChats ? (
            <EmptyState
              className="mt-6"
              tone="plain"
              image="/images/chatEmpty.png"
              title="Your conversations start here"
            >
              No conversations yet. When you connect with someone, you&apos;ll
              find your chats here.
            </EmptyState>
          ) : !chats.length ? (
            <EmptyState
              className="mt-6"
              tone="plain"
              image="/images/chatEmpty.png"
            >
              No chats match your search.
            </EmptyState>
          ) : (
            <ul className="mt-6 space-y-2 lg:-mr-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-3">
              {chats.map((t) => {
                const isOpen = t.matchId === activeId;
                const avatar = photoOf(t);
                return (
                  <li
                    key={t.matchId}
                    // Divider under each chat
                    className="flex items-center gap-2 border-b border-line/70 pb-2"
                  >
                    {selecting && (
                      <RoundCheckbox
                        checked={picked.has(t.matchId)}
                        onChange={() => toggle(t.matchId)}
                        aria-label={`Select chat with ${t.firstName}`}
                      />
                    )}
                    <Link
                      href={`/chats/${t.matchId}`}
                      aria-current={isOpen && routeId ? "page" : undefined}
                      // Select mode: tapping the row ticks it instead of opening
                      onClick={(e) => {
                        if (!selecting) return;
                        e.preventDefault();
                        toggle(t.matchId);
                      }}
                      className={clsx(
                        "flex min-w-0 flex-1 items-center gap-2 rounded-[20px] p-4 transition-colors ",
                        // Small screens: every chat is a card. Large screens:
                        // only the open chat is highlighted. White on hover.
                        "bg-fill hover:bg-white",
                        !isOpen && "lg:bg-transparent",
                      )}
                    >
                      <Image
                        src={avatar}
                        alt=""
                        width={52}
                        height={52}
                        unoptimized={remote(avatar)}
                        className="size-13 rounded-full object-cover"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="font-serif text-lg font-semibold">
                            {t.firstName}
                          </span>
                          <span className="text-sm">
                            {timeLabel(t.lastMessage?.createdAt ?? t.matchedAt)}
                          </span>
                        </span>
                        <span className="mt-1 flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1 text-sm">
                            {/* Like WhatsApp: ticks on my own last message */}
                            {isMineInList(t) && (
                              <ListTicks read={!!lastMessageReadAt(qc, t)} />
                            )}
                            <span className="truncate">{previewOf(t)}</span>
                          </span>
                          {t.unreadCount > 0 && (
                            <span className="grid size-4.5 shrink-0 place-items-center rounded-full bg-[#5ecc91] text-[10px] font-semibold">
                              {t.unreadCount}
                              <span className="sr-only"> unread messages</span>
                            </span>
                          )}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
              <li aria-hidden="true">
                <div ref={sentinel} className="h-px" />
              </li>
            </ul>
          )}
        </section>

        {/* Conversation, or (large screens) a placeholder until one is picked */}
        {activeId ? (
          <Conversation
            key={activeId}
            matchId={activeId}
            summary={activeSummary}
          />
        ) : noChats ? null : (
          <section
            aria-label="No chat selected"
            className="hidden flex-1 flex-col items-center justify-center gap-5 rounded-3xl bg-white p-10 text-center lg:ml-6 lg:flex"
          >
            <LogoStacked />
            <div>
              <h2 className="font-serif text-2xl font-bold">
                Your conversations
              </h2>
              <p className="mx-auto  max-w-80 font-light text-sm text-muted">
                Pick a chat on the left to start messaging.
              </p>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

type Photo = { preview: string; attachment?: Attachment };

function Conversation({
  matchId,
  summary,
  className,
}: {
  matchId: string;
  summary?: ChatSummary;
  className?: string;
}) {
  const chat = useChat(matchId);
  const info = chat.data ?? summary;
  const profile = useProfile(info?.userId ?? "");
  const messages = useMessages(matchId);
  const allLogs = useCallLogs();
  const send = useSendMessage(matchId);
  const upload = useUploadAttachment(matchId);
  const markRead = useMarkChatRead();

  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<Photo>();
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [viewing, setViewing] = useState<string>();
  const logRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const prevHeight = useRef<number | null>(null);

  const firstName = info?.firstName ?? "";
  useDocumentTitle(firstName ? `Chat with ${firstName}` : null);
  const avatar = photoOf(info);
  const role = profile.data?.jobTitle;
  const company = profile.data?.companyName;
  const subtitle =
    role && company
      ? `${role} at ${company}`
      : role || company || info?.industryName || "";

  // Messages + this session's call logs, oldest → newest (with timestamps,
  // for the day dividers)
  const timeline = useMemo(() => {
    const msgs = (messages.data ?? []).map((m) => ({
      at: m.createdAt,
      m: toUi(m),
    }));
    const logs = allLogs
      .filter((l) => l.matchId === matchId)
      .map((l) => ({
        at: l.createdAt,
        m: {
          id: l.id,
          from: "me",
          text: "",
          time: clock(l.createdAt),
          call: { type: l.type, duration: l.duration, missed: l.missed },
        } satisfies Message,
      }));
    return [...msgs, ...logs].sort((a, b) => a.at.localeCompare(b.at));
  }, [messages.data, allLogs, matchId]);
  const items = useMemo(() => timeline.map((x) => x.m), [timeline]);

  // Mark as read on open, and whenever they send something while it's open –
  // but only while the tab is actually visible, so the sender never sees
  // "Read" for messages nobody has seen. Hidden → catch up on return.
  const { mutate: read } = markRead;
  useEffect(() => {
    const visible = () => document.visibilityState === "visible";
    let pending = !visible();
    if (!pending) read(matchId);

    // Always re-mark on return: on iPhone the live connection dies while the
    // app is in the background, so "a message arrived meanwhile" may never
    // have been heard – a spare PUT is cheap, a missed read receipt isn't.
    const onVisible = () => {
      if (!visible()) return;
      pending = false;
      read(matchId);
    };
    document.addEventListener("visibilitychange", onVisible);
    const off = realtime.on("messageReceived", (m: ChatMessage) => {
      if (m.matchId !== matchId) return;
      if (visible()) read(matchId);
      else pending = true;
    });
    return () => {
      off();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [matchId, read]);

  // Newest message → scroll to the bottom. Older page → keep position.
  const lastId = items[items.length - 1]?.id;
  useLayoutEffect(() => {
    const el = logRef.current;
    if (el && prevHeight.current !== null) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
      prevHeight.current = null;
    }
  }, [items.length]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [lastId]);

  function onScroll() {
    const el = logRef.current;
    if (!el || el.scrollTop > 80) return;
    if (!messages.hasNextPage || messages.isFetchingNextPage) return;
    prevHeight.current = el.scrollHeight;
    messages.fetchNextPage();
  }

  // Free the preview URL when it's replaced or the thread closes
  useEffect(() => {
    const url = photo?.preview;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo?.preview]);

  const closeEmoji = useCallback(() => setEmojiOpen(false), []);

  // Insert the emoji where the cursor is
  function insertEmoji(e: string) {
    const el = inputRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    setDraft((d) => d.slice(0, start) + e + d.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + e.length, start + e.length);
    });
  }

  // Upload straight away; × just drops the attachment id
  async function pickPhoto(file?: File) {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const blob = await resizeImage(file);
      const preview = URL.createObjectURL(blob);
      setPhoto({ preview });
      inputRef.current?.focus();
      const attachment = await upload.mutateAsync(blob);
      setPhoto((p) => (p?.preview === preview ? { preview, attachment } : p));
    } catch {
      setPhoto(undefined);
    }
  }

  const uploading = !!photo && !photo.attachment;

  // Grow the composer with its text, up to ~5 lines (then it scrolls)
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [draft]);

  // Desktop: Enter sends, Shift+Enter is a new line. Touch screens: Enter is
  // a new line (there's no Shift), the send button sends.
  function onComposerKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = draft.trim();
    if ((!t && !photo?.attachment) || uploading) return;
    send.mutate({
      body: t,
      attachments: photo?.attachment ? [photo.attachment] : [],
    });
    setDraft("");
    setPhoto(undefined);
    setEmojiOpen(false);
  }

  const call = (type: CallType) =>
    info && startCall(matchId, type, { firstName, avatar });

  const missing =
    chat.isError &&
    !info &&
    chat.error instanceof ApiError &&
    chat.error.status === 404;

  return (
    <section
      aria-label={`Conversation with ${firstName}`}
      className={clsx(
        "chat-wallpaper flex h-dvh flex-col lg:ml-6 lg:h-auto lg:flex-1 lg:overflow-hidden lg:rounded-3xl",
        className,
      )}
    >
      <header className="flex items-center gap-2 bg-linear-to-b from-white via-white to-white/0 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 md:px-20 lg:gap-3 lg:px-6 lg:pt-6">
        <h1 className="sr-only lg:hidden">Chat with {firstName}</h1>
        <BackLink fallback="/chats" className="-ml-2 lg:hidden" />
        <Link
          href={info ? `/profile/${info.userId}` : "/chats"}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl"
        >
          <Image
            src={avatar}
            alt=""
            width={52}
            height={52}
            unoptimized={remote(avatar)}
            className="size-11 rounded-full object-cover lg:size-13"
          />
          <span className="min-w-0">
            <span className="block truncate font-serif text-2xl leading-tight font-semibold text-brand lg:text-[28px]">
              {firstName}
              {info?.age ? `, ${info.age}` : ""}
            </span>
            <span className="block truncate text-xs lg:text-sm">
              {subtitle}
            </span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1 lg:gap-3">
          <button
            type="button"
            aria-label={`Voice call ${firstName}`}
            onClick={() => call("voice")}
            disabled={!info}
            className="grid size-11 place-items-center rounded-full text-brand transition-colors hover:bg-brand-soft disabled:opacity-50"
          >
            <Phone className="size-6" strokeWidth={1.5} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Video call ${firstName}`}
            onClick={() => call("video")}
            disabled={!info}
            className="grid size-11 place-items-center rounded-full text-brand transition-colors hover:bg-brand-soft disabled:opacity-50"
          >
            <Video className="size-6" strokeWidth={1.5} aria-hidden />
          </button>
          <ChatMenu matchId={matchId} firstName={firstName} disabled={!info} />
        </div>
      </header>

      <div
        ref={logRef}
        onScroll={onScroll}
        role="log"
        tabIndex={0}
        aria-live="polite"
        aria-label="Messages"
        aria-busy={messages.isPending || messages.isFetchingNextPage}
        className={clsx(
          "flex-1 space-y-3 overflow-y-auto px-4 py-2 md:px-20 lg:px-5",
          // No messages → centre the message in the thread
          !items.length && "flex flex-col",
        )}
      >
        {timeline.map(({ at, m }, i) => (
          <Fragment key={m.id}>
            {(i === 0 || dayKey(timeline[i - 1].at) !== dayKey(at)) && (
              <p className="flex justify-center pt-2">
                <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-muted shadow-sm">
                  {dayLabel(at)}
                </span>
              </p>
            )}
            {m.call ? (
              <CallLog m={m} onCallBack={call} />
            ) : (
              <Bubble m={m} name={firstName} onView={setViewing} />
            )}
          </Fragment>
        ))}
        {missing ? (
          <p className="m-auto max-w-65 rounded-2xl bg-white/90 p-4 text-center text-sm">
            This chat isn’t available.
          </p>
        ) : messages.isError && !items.length ? (
          <p className="m-auto max-w-65 rounded-2xl bg-white/90 p-4 text-center text-sm">
            We couldn’t load your messages.{" "}
            <button
              type="button"
              onClick={() => messages.refetch()}
              className="cursor-pointer font-medium text-brand hover:underline"
            >
              Try again
            </button>
          </p>
        ) : (
          messages.isSuccess &&
          items.length === 0 && (
            <p className="m-auto max-w-65 rounded-2xl bg-white/90 p-4 text-center text-sm">
              You and {firstName} haven’t chatted yet. Say hello!
            </p>
          )
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={submit}
        className="relative bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-20 lg:px-5 lg:py-4"
      >
        <EmojiPicker
          open={emojiOpen}
          onPick={insertEmoji}
          onClose={closeEmoji}
          className="absolute bottom-full left-4 z-20 mb-2"
        />

        {photo && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-fill p-2">
            <img
              src={photo.preview}
              alt="Ready to send"
              className={clsx(
                "size-16 rounded-xl object-cover",
                uploading && "opacity-60",
              )}
            />
            {/* The caption hint lives in the text field's placeholder */}
            <span className="flex-1 text-sm text-muted" aria-live="polite">
              {uploading ? "Uploading photo…" : ""}
            </span>
            <button
              type="button"
              aria-label="Remove photo"
              onClick={() => setPhoto(undefined)}
              className="grid size-8 place-items-center rounded-full hover:bg-white"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )}

        <div className="flex items-end gap-3 lg:gap-4">
          <button
            type="button"
            data-emoji-toggle
            aria-label={emojiOpen ? "Close emoji picker" : "Open emoji picker"}
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((o) => !o)}
            className={clsx(
              "mb-0.5 grid size-10 shrink-0 place-items-center rounded-full text-brand transition-colors",
              emojiOpen
                ? "bg-brand text-white"
                : "bg-brand-tint hover:bg-brand-tint/80",
            )}
          >
            <Smile className="size-5" aria-hidden />
          </button>
          <div className="relative min-w-0 flex-1">
            <label htmlFor="composer" className="sr-only">
              Message {firstName}
            </label>
            <textarea
              ref={inputRef}
              id="composer"
              rows={1}
              value={draft}
              maxLength={2000}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onComposerKey}
              onPaste={(e) => pickPhoto(e.clipboardData.files[0])}
              placeholder={photo ? "Add a caption…" : "Type a message..."}
              autoComplete="off"
              enterKeyHint="enter"
              className="block max-h-33 min-h-11 w-full resize-none rounded-[22px] bg-fill py-2.5 pr-12 pl-4 text-base leading-6 outline-none placeholder:text-subtle focus:ring-2 focus:ring-brand/30 lg:text-sm lg:leading-6"
            />
            <button
              type="button"
              aria-label="Attach a photo"
              onClick={() => fileRef.current?.click()}
              className="absolute right-1.5 bottom-1.5 grid size-8 place-items-center rounded-full text-brand hover:bg-white"
            >
              <ImagePlus className="size-5" aria-hidden />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              hidden
              onChange={(e) => {
                pickPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          <button
            type="submit"
            aria-label="Send message"
            disabled={(!draft.trim() && !photo?.attachment) || uploading}
            className="mb-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-success text-white transition-opacity hover:bg-[#0fa35e] disabled:opacity-60"
          >
            <SendHorizontal className="size-5 -rotate-45" aria-hidden />
          </button>
        </div>
      </form>

      {viewing && (
        <button
          type="button"
          aria-label="Close photo"
          onClick={() => setViewing(undefined)}
          className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4"
        >
          <img
            src={viewing}
            alt=""
            // Viewport units: a % max-height doesn't resolve inside the grid,
            // which let tall photos overflow and get cropped
            className="h-auto max-h-[calc(100dvh-2rem)] w-auto max-w-[calc(100vw-2rem)] rounded-2xl object-contain"
          />
        </button>
      )}
    </section>
  );
}

/** Thread header "⋮" menu: Clear chat (for me only) */
function ChatMenu({
  matchId,
  firstName,
  disabled,
}: {
  matchId: string;
  firstName: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const clear = useClearChats();
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="grid size-11 cursor-pointer place-items-center rounded-full text-brand transition-colors hover:bg-brand-soft disabled:opacity-50"
      >
        <EllipsisVertical className="size-6" strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 z-30 mt-1 min-w-44 overflow-hidden rounded-2xl bg-white py-1 shadow-[0_12px_40px_rgba(16,24,40,0.18)]"
        >
          <button
            type="button"
            role="menuitem"
            autoFocus
            onClick={() => {
              setOpen(false);
              setConfirm(true);
            }}
            className="block w-full cursor-pointer px-4 py-2.5 text-left text-sm text-[#b42318] hover:bg-fill"
          >
            Clear chat
          </button>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={`Clear chat with ${firstName}?`}
        confirmLabel="Clear chat"
        busy={clear.isPending}
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          clear.mutate([matchId]);
          setConfirm(false);
        }}
      >
        All messages so far will be removed for you only. {firstName} will
        still see the full chat, and new messages will appear here as usual.
      </ConfirmDialog>
    </div>
  );
}

/** Chat list: ✓ sent, ✓✓ (green) read */
function ListTicks({ read }: { read: boolean }) {
  return read ? (
    <span className="shrink-0 text-success-text">
      <CheckCheck className="size-4" aria-hidden />
      <span className="sr-only">You (read): </span>
    </span>
  ) : (
    <span className="shrink-0 text-muted">
      <Check className="size-4" aria-hidden />
      <span className="sr-only">You (sent): </span>
    </span>
  );
}

function Ticks({ m }: { m: Message }) {
  const status = m.status ?? (m.read ? "read" : "delivered");
  const label = { sent: "Sent", delivered: "Delivered", read: "Read" }[status];
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-0.5 font-semibold",
        status === "read" ? "text-success-text" : "text-muted",
      )}
    >
      {status === "sent" ? (
        <Check className="size-3" aria-hidden />
      ) : (
        <CheckCheck className="size-3" aria-hidden />
      )}
      {label}
    </span>
  );
}

function Bubble({
  m,
  name,
  onView,
}: {
  m: Message;
  name: string;
  onView: (src: string) => void;
}) {
  const mine = m.from === "me";
  // A message that is only emojis is shown big, like WhatsApp
  const onlyEmoji =
    !m.image &&
    /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\s){1,8}$/u.test(
      m.text,
    ) &&
    !/^[\d\s#*]+$/.test(m.text);

  return (
    <div className={clsx("flex flex-col", mine ? "items-end" : "items-start")}>
      <p className="mb-1 flex gap-3 px-2 text-[9px] text-ink">
        <span>
          {mine ? "You" : name}: {m.time}
        </span>
        {mine && <Ticks m={m} />}
      </p>
      {onlyEmoji ? (
        <p className="px-1 text-4xl leading-tight">{m.text}</p>
      ) : (
        <div
          className={clsx(
            "relative max-w-[78%] overflow-hidden rounded-[18px] text-sm leading-normal lg:max-w-55",
            mine
              ? "rounded-br-sm bg-brand text-white"
              : "rounded-bl-sm bg-bubble text-ink",
            m.image ? "p-1" : "px-3 py-2.5",
          )}
        >
          {m.image && (
            <button
              type="button"
              aria-label={`View photo from ${m.from === "me" ? "you" : name}`}
              onClick={() => onView(m.image!)}
              className="block"
            >
              <img
                src={m.image}
                alt="" // the button says "View photo"
                className="max-h-64 w-full rounded-[14px] object-cover"
              />
            </button>
          )}
          {m.text && (
            <p
              className={clsx(
                "wrap-break-word whitespace-pre-wrap",
                m.image && "px-2 pt-1.5 pb-1",
              )}
            >
              {m.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function CallLog({
  m,
  onCallBack,
}: {
  m: Message;
  onCallBack: (t: CallType) => void;
}) {
  const c = m.call!;
  const Icon = c.missed
    ? PhoneMissed
    : c.type === "video"
      ? Video
      : PhoneIncoming;
  return (
    <div className="flex justify-center">
      <button
        type="button"
        onClick={() => onCallBack(c.type)}
        className="flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-2.5 text-left text-sm shadow-sm transition-colors hover:bg-brand-soft"
      >
        <span
          className={clsx(
            "grid size-9 place-items-center rounded-full",
            c.missed
              ? "bg-[#fde8e8] text-[#d13438]"
              : "bg-success-soft text-success-text",
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <span>
          <span className="block font-medium">
            {c.missed ? "Cancelled" : ""}{" "}
            {c.type === "video" ? "Video" : "Voice"} call
          </span>
          <span className="block text-xs text-muted">
            {m.time}
            {!c.missed && ` · ${formatDuration(c.duration)}`} · Tap to call back
          </span>
        </span>
      </button>
    </div>
  );
}
