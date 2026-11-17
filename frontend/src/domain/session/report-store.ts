"use client";

import { STORAGE_KEYS } from "./storage";
import { createStore } from "./store";
import type { ReportSummary } from "./types";

function parseReports(raw: unknown): ReportSummary[] | undefined {
  return Array.isArray(raw) ? raw : undefined;
}

export const reportStore = createStore<ReportSummary[]>(
  "useReports",
  STORAGE_KEYS.reports,
  [],
  parseReports,
);

export function useReports() {
  const { value, set } = reportStore.useStore();
  return { reports: value, setReports: set };
}
