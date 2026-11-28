"use client";

import clsx from "clsx";
import {
  ChatIcon,
  HomeIcon,
  LikeIcon,
  LogoutIcon,
  MenuIcon,
} from "@/components/icons";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogoStacked } from "@/components/brand";
import { UserRound } from "lucide-react";
import { useUnreadCounts } from "@/lib/api/notifications";
import { approvedPhotoUrl, useMyProfile } from "@/lib/api/profile";
import { LogoutDialog } from "./logout-dialog";

type Item = {
  href: string;
  label: string;
  match: (p: string) => boolean;
  icon: (active: boolean) => ReactNode;
};

/** My approved photo; a person icon until one is approved */
function Avatar({ active }: { active: boolean }) {
  const src = approvedPhotoUrl(useMyProfile().data?.photos);
  const ring = active && "ring-2 ring-brand ring-offset-1";
  return src ? (
    <Image
      src={src}
      alt=""
      width={24}
      height={24}
      unoptimized={/^https?:/.test(src)}
      className={clsx("size-6 rounded-full object-cover", ring)}
    />
  ) : (
    <span
      className={clsx(
        "grid size-6 place-items-center rounded-full bg-fill text-muted",
        ring,
      )}
    >
      <UserRound className="size-4" aria-hidden />
    </span>
  );
}

const ITEMS: Item[] = [
  {
    href: "/home",
    label: "Home",
    match: (p) =>
      p === "/home" || p.startsWith("/profile/") || p === "/notifications",
    icon: (a) => <HomeIcon active={a} />,
  },
  {
    href: "/likes",
    label: "Likes",
    match: (p) => p.startsWith("/likes"),
    icon: (a) => <LikeIcon active={a} />,
  },
  {
    href: "/chats",
    label: "Chats",
    match: (p) => p.startsWith("/chats"),
    icon: (a) => <ChatIcon active={a} />,
  },
  {
    href: "/me",
    label: "Profile",
    match: (p) => p === "/me",
    icon: (a) => <Avatar active={a} />,
  },
];

const MORE: Item = {
  href: "/more",
  label: "More",
  match: (p) => p.startsWith("/more"),
  icon: (a) => <MenuIcon active={a} />,
};

/** Icon with an unread count bubble (same style as the bell badge on Home) */
function IconWithBadge({ icon, count }: { icon: ReactNode; count: number }) {
  return (
    <span className="relative inline-grid">
      {icon}
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[9px] font-semibold text-white"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </span>
  );
}

const unreadLabel = (n: number) =>
  n > 0 ? <span className="sr-only">, {n} unread</span> : null;

function SideLink({
  item,
  active,
  badge = 0,
}: {
  item: Item;
  active: boolean;
  badge?: number;
}) {
  return (
    <li className="group relative">
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={clsx(
          "flex flex-col items-center gap-1.5 rounded-2xl px-2 py-2 text-[10px] transition-colors",
          active ? "font-semibold text-ink" : "text-muted",
        )}
      >
        <IconWithBadge icon={item.icon(active)} count={badge} />
        {item.label}
        {unreadLabel(badge)}
      </Link>
      <span
        aria-hidden="true"
        className={clsx(
          "pointer-events-none absolute top-2 -right-2 h-4 w-2 rounded-l-full transition-opacity",
          active
            ? "bg-brand"
            : "bg-success opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100",
        )}
      />
    </li>
  );
}

/** Desktop side rail + mobile floating bottom bar */
export function AppNav() {
  const pathname = usePathname();
  const [logout, setLogout] = useState(false);
  // Unread chat messages → badge on Chats (kept fresh by realtime events)
  const unreadMessages = useUnreadCounts().data?.messages ?? 0;
  const badgeFor = (href: string) => (href === "/chats" ? unreadMessages : 0);
  const hideMobile =
    pathname.startsWith("/profile/") ||
    pathname === "/notifications" ||
    /^\/chats\/.+/.test(pathname) ||
    /^\/more\/.+/.test(pathname);

  return (
    <>
      {/* Desktop */}
      <nav
        aria-label="Main"
        className="fixed inset-y-0 left-0 z-30 hidden w-42.5 flex-col items-center py-10 lg:flex"
      >
        <Link href="/home" aria-label="Afterfive home" className="rounded-xl">
          <LogoStacked />
        </Link>
        <ul className="mt-[clamp(2rem,10vh,100px)] flex w-22.5 flex-col gap-6 rounded-full bg-fill px-2 py-6">
          {ITEMS.map((it) => (
            <SideLink
              key={it.href}
              item={it}
              active={it.match(pathname)}
              badge={badgeFor(it.href)}
            />
          ))}
        </ul>
        <ul className="mt-auto flex w-22.5 flex-col gap-6 rounded-full bg-fill px-2 py-6">
          <SideLink item={MORE} active={MORE.match(pathname)} />
          <li className="group relative">
            <button
              type="button"
              onClick={() => setLogout(true)}
              className="flex w-full flex-col items-center gap-1.5 rounded-2xl px-2 py-2 text-[10px] text-muted transition-colors"
            >
              <LogoutIcon />
              Logout
            </button>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 -right-2 h-4 w-2 rounded-l-full bg-success opacity-0 transition-opacity group-hover:opacity-100 group-has-focus-visible:opacity-100"
            />
          </li>
        </ul>
      </nav>

      {/* Mobile */}
      {!hideMobile && (
        <nav
          aria-label="Main"
          className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-140 lg:hidden"
        >
          <ul className="flex items-stretch justify-between rounded-full border border-white/60 bg-white/75 px-3 py-2 shadow-[0_8px_30px_rgba(16,24,40,0.12)] backdrop-blur-xl">
            {[...ITEMS, MORE].map((it) => {
              const active = it.match(pathname);
              return (
                <li key={it.href} className="relative flex-1">
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-3 left-1/2 h-2 w-4 -translate-x-1/2 rounded-b-full bg-brand"
                    />
                  )}
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    className={clsx(
                      "flex flex-col items-center gap-1 rounded-full py-1.5 text-[11px]",
                      active ? "font-semibold text-ink" : "text-muted",
                    )}
                  >
                    <IconWithBadge
                      icon={it.icon(active)}
                      count={badgeFor(it.href)}
                    />
                    {it.label}
                    {unreadLabel(badgeFor(it.href))}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <LogoutDialog open={logout} onClose={() => setLogout(false)} />
    </>
  );
}
