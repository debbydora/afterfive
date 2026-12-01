"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Toaster } from "sonner";
import { getQueryClient } from "@/lib/api/query-client";
import { SessionKeeper } from "@/lib/api/session-keeper";
import { InputModality } from "./input-modality";

export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  return (
    <QueryClientProvider client={queryClient}>
      <SessionKeeper />
      <InputModality />
      {children}
      <Toaster
        position="top-center"
        richColors
        closeButton
        style={{ zIndex: 2147483647 }}
        toastOptions={{ className: "rounded-2xl! font-sans!" }}
      />
      {process.env.NODE_ENV === "development" && (
        <ReactQueryDevtools buttonPosition="bottom-left" />
      )}
    </QueryClientProvider>
  );
}
