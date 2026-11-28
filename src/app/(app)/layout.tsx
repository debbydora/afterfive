import type { Metadata } from "next";
import { AppNav } from "@/components/app/app-nav";
import { CallHost } from "@/components/app/call-screen";
import { BrowserNotifier } from "@/lib/api/browser-notifications";
import { PushSync } from "@/lib/api/push";
import { RealtimeProvider } from "@/lib/api/realtime";

// Signed-in area: keep it out of search indexes.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <RealtimeProvider />
      <BrowserNotifier />
      <PushSync />
      <AppNav />
      <div className="lg:pl-42.5">{children}</div>
      {/* Incoming/outgoing calls show on any page */}
      <CallHost />
    </div>
  );
}
