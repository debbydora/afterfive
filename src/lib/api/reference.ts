"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "./client";

export type ReferenceOption = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
};

export type ReferenceCategory =
  | "states"
  | "industries"
  | "career-levels"
  | "relationship-intentions"
  | "date-availability"
  | "interests";

export type Company = {
  id: string;
  name: string;
  /** Verified work-email domains for this company */
  domains?: string[];
  [key: string]: unknown;
};

export const referenceApi = {
  list: (category: ReferenceCategory) =>
    api.get<ReferenceOption[]>(`/reference-data/${category}`, { silent: true }),
  /** GET /reference-data/companies?search=… (no search → all companies) */
  companies: (search: string) =>
    api.get<Company[]>("/reference-data/companies", {
      params: search ? { search } : undefined,
      silent: true,
    }),
};

/** Reference options rarely change – cache them for the session */
export function useReference(category: ReferenceCategory) {
  return useQuery({
    queryKey: ["reference", category],
    queryFn: () => referenceApi.list(category),
    staleTime: Infinity,
  });
}

/**
 * Company search. Fetches as soon as `enabled` (e.g. the field is focused),
 * and again as the user types (debounced 300ms).
 */
export function useCompanySearch(search: string, enabled = true) {
  const [q, setQ] = useState(search.trim());
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  return useQuery({
    queryKey: ["reference", "companies", q.toLowerCase()],
    queryFn: () => referenceApi.companies(q),
    enabled,
    staleTime: 5 * 60_000,
    placeholderData: (prev) => prev,
  });
}

/** Find an option's id by its display name (case/space-insensitive) */
export function idByName(options: ReferenceOption[] | undefined, name: string) {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return options?.find((o) => norm(o.name) === norm(name))?.id;
}
