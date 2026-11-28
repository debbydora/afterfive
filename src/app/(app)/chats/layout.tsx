import type { Metadata } from "next";
import { ChatsShell } from "./chats-shell";

export const metadata: Metadata = { title: "Chats" };

/** The shell lives in the layout so chat state survives switching threads. */
export default function ChatsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChatsShell />
      {children}
    </>
  );
}
