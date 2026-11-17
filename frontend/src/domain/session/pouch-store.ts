"use client";

import type { PouchItem } from "@/domain/pouch";

import { STORAGE_KEYS } from "./storage";
import { createStore } from "./store";

function parsePouch(raw: unknown): PouchItem[] | undefined {
  return Array.isArray(raw) ? raw : undefined;
}

export const pouchStore = createStore<PouchItem[]>(
  "useMyPouch",
  STORAGE_KEYS.pouch,
  [],
  parsePouch,
);

/** 내 파우치 목록. 서버 응답이나 편집 결과를 setPouch로 넣는다 */
export function useMyPouch() {
  const { value, set } = pouchStore.useStore();
  return { pouch: value, setPouch: set };
}
