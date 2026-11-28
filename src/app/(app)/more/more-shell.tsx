"use client";

import clsx from "clsx";
import { ChevronRight, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogoutDialog } from "@/components/app/logout-dialog";
import { DeleteAccountDialog } from "./delete-account-dialog";
import { DELETE_ICON as Trash, SECTIONS } from "./sections";

const rowCls =
  "flex w-full items-center gap-3 border-b border-line/70 py-4 text-left font-serif text-base font-bold transition-colors last:border-0 hover:text-brand";

export function MoreShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isIndex = pathname === "/more";
  // On desktop the index shows Edit Profile alongside the list
  const activeSlug = isIndex ? "edit-profile" : pathname.split("/")[2];
  const [del, setDel] = useState(false);
  const [logout, setLogout] = useState(false);

  const groups = ["Account", "Privacy & Security"] as const;

  return (
    <main
      id="main"
      className="px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32 md:px-20 lg:p-10"
    >
      {/* Large screens: fixed-height panel – the menu stays put and only the
          right side scrolls */}
      <div className="lg:flex lg:h-[calc(100dvh-5rem)] lg:gap-6 lg:rounded-4xl lg:bg-panel lg:p-6">
        <nav
          aria-labelledby="more-title"
          className={clsx(
            // Scrolls only if the screen is too short to fit the menu
            "lg:w-[min(320px,34%)] lg:shrink-0 lg:overflow-y-auto",
            !isIndex && "hidden lg:block",
          )}
        >
          <h1 id="more-title" className="font-serif text-[32px] font-bold">
            More
          </h1>
          <div className="mt-6 space-y-4">
            {groups.map((g) => (
              <section
                key={g}
                aria-label={g}
                className="rounded-[20px] bg-fill px-3 pt-4 pb-1"
              >
                <h2 className="font-serif text-base md:text-lg font-bold text-[#636669]">
                  {g}
                </h2>
                <ul>
                  {SECTIONS.filter((s) => s.group === g).map((s) => {
                    const active = activeSlug === s.slug;
                    return (
                      <li
                        key={s.slug}
                        className="border-b border-line/70 last:border-0"
                      >
                        <Link
                          href={`/more/${s.slug}`}
                          aria-current={active && !isIndex ? "page" : undefined}
                          className={clsx(
                            rowCls,
                            "border-0 ",
                            active && "text-brand",
                          )}
                        >
                          <s.icon
                            className={clsx(
                              "size-5",
                              active ? "text-brand" : "text-brand",
                            )}
                            strokeWidth={1.6}
                            aria-hidden
                          />
                          <span className="flex-1 font-bold md:text-lg">
                            {s.label}
                          </span>
                          <ChevronRight
                            className={clsx(
                              "size-5",
                              active ? "text-brand" : "text-muted",
                            )}
                            aria-hidden
                          />
                        </Link>
                      </li>
                    );
                  })}
                  {g === "Privacy & Security" && (
                    <li>
                      <button
                        type="button"
                        onClick={() => setDel(true)}
                        className={clsx(rowCls, "border-0 cursor-pointer")}
                      >
                        <Trash
                          className={clsx("size-5", "text-brand")}
                          strokeWidth={1.6}
                          aria-hidden
                        />
                        <span className="flex-1 font-bold md:text-lg">
                          Delete Account
                        </span>
                        <ChevronRight
                          className="size-5 text-muted"
                          aria-hidden
                        />
                      </button>
                    </li>
                  )}
                </ul>
              </section>
            ))}
            <button
              type="button"
              onClick={() => setLogout(true)}
              className="flex w-full items-center gap-3 rounded-[20px] bg-fill px-3 py-4 font-serif text-base font-semibold text-brand-hover lg:hidden"
            >
              <LogOut
                className="size-5 -scale-x-100"
                strokeWidth={1.6}
                aria-hidden
              />
              Log out
            </button>
          </div>
        </nav>

        <div
          className={clsx(
            "min-w-0 flex-1 lg:-mr-3 lg:overflow-y-auto lg:overscroll-contain lg:pr-3",
            isIndex && "hidden lg:block",
          )}
        >
          {children}
        </div>
      </div>

      <DeleteAccountDialog open={del} onClose={() => setDel(false)} />
      <LogoutDialog open={logout} onClose={() => setLogout(false)} />
    </main>
  );
}
