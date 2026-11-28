import { isServer, MutationCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "./errors";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        // Don't retry client errors (4xx) – only network/5xx, up to twice
        retry: (count, err) => {
          const status = err instanceof ApiError ? err.status : null;
          if (status && status >= 400 && status < 500) return false;
          return count < 2;
        },
      },
      mutations: { retry: false },
    },
    mutationCache: new MutationCache({
      onError: (err) => {
        // 4xx (wrong password, validation…) are expected and shown in the
        // form, so only log network/server errors
        const status = err instanceof ApiError ? err.status : null;
        if (status && status >= 400 && status < 500) return;
        if (process.env.NODE_ENV !== "production")
          console.error("[mutation]", err);
      },
    }),
  });
}

let browserClient: QueryClient | undefined;

/** New client per request on the server, single shared client in the browser */
export function getQueryClient() {
  if (isServer) return makeQueryClient();
  return (browserClient ??= makeQueryClient());
}
