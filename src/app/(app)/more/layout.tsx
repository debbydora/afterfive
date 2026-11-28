import type { Metadata } from "next";
import { MoreShell } from "./more-shell";

export const metadata: Metadata = { title: "More" };

export default function MoreLayout({ children }: { children: React.ReactNode }) {
  return <MoreShell>{children}</MoreShell>;
}
