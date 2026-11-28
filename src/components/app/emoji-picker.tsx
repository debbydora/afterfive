"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";

const CATEGORIES: { label: string; icon: string; emojis: string[] }[] = [
  {
    label: "Recent & smileys",
    icon: "😊",
    emojis:
      "😀 😃 😄 😁 😆 😅 😂 🤣 🙂 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 😋 😛 😜 🤪 😝 🤗 🤭 🤫 🤔 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠".split(
        " ",
      ),
  },
  {
    label: "Hearts & gestures",
    icon: "❤️",
    emojis:
      "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 👋 🤚 ✋ 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 👍 👎 ✊ 👊 👏 🙌 👐 🤲 🙏 💪 😻 💋".split(
        " ",
      ),
  },
  {
    label: "Food & drink",
    icon: "☕",
    emojis:
      "☕ 🍵 🧋 🍷 🥂 🍸 🍹 🍺 🍻 🥃 🍕 🍔 🍟 🌮 🌯 🍣 🍜 🍝 🥗 🥐 🥞 🧇 🍩 🍪 🎂 🍰 🧁 🍫 🍿 🍓 🍒 🍑 🥭 🍍 🍉".split(
        " ",
      ),
  },
  {
    label: "Activities & places",
    icon: "🎉",
    emojis:
      "🎉 🎊 🎈 🎁 🎶 🎵 🎤 🎧 🎬 🎨 🎭 🎮 🎳 ⚽ 🏀 🎾 🏐 🧘 🏃 🚴 🏊 🌍 🏖️ 🏝️ ⛰️ 🏕️ 🌆 🌃 🌇 ✈️ 🚗 🚲 🗓️ ⏰ 💼 💻 📚 ✨ 🔥 🌟 ⭐ 🌙 ☀️ 🌈 🌸 🌹 🌻 💐".split(
        " ",
      ),
  },
];

export function EmojiPicker({
  open,
  onPick,
  onClose,
  className,
}: {
  open: boolean;
  onPick: (emoji: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const [cat, setCat] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (ref.current?.contains(t) || t.closest("[data-emoji-toggle]")) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Emoji picker"
      className={clsx(
        "flex w-[min(340px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_12px_40px_rgba(16,24,40,0.18)]",
        className,
      )}
    >
      <div role="tablist" className="flex gap-1 border-b border-fill p-2">
        {CATEGORIES.map((c, i) => (
          <button
            key={c.label}
            type="button"
            role="tab"
            aria-selected={cat === i}
            aria-label={c.label}
            onClick={() => setCat(i)}
            className={clsx(
              "grid size-10 place-items-center rounded-full text-xl transition-colors",
              cat === i ? "bg-brand-soft" : "hover:bg-fill",
            )}
          >
            {c.icon}
          </button>
        ))}
      </div>
      <p className="px-4 pt-3 text-xs font-medium text-muted">
        {CATEGORIES[cat].label}
      </p>
      <div
        role="tabpanel"
        className="grid h-56 grid-cols-8 content-start gap-0.5 overflow-y-auto p-2"
      >
        {CATEGORIES[cat].emojis.map((e) => (
          <button
            key={e}
            type="button"
            aria-label={`Insert ${e}`}
            onClick={() => onPick(e)}
            className="grid aspect-square place-items-center rounded-xl text-2xl transition-transform hover:scale-110 hover:bg-fill"
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
