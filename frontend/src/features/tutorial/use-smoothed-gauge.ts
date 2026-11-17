"use client";

import { useEffect, useRef, useState } from "react";

import { labelOf, LABELS, leaveLabel, type GaugeLabel } from "@/domain/gauge/stability";

import { GAUGE_REFERENCE } from "./density-meter";

/** 화면에 보이는 막대가 새 값을 따라가는 데 걸리는 시간(ms). 몇 초에 걸쳐 출렁이는 측정 잡음을 가린다 */
export const GAUGE_SMOOTH_MS = 3000;
const TICK_MS = 100;

export interface SmoothedGauge {
  bar: number | null;
  label: GaugeLabel | null;
}

interface State {
  bar: number | null;
  index: number | null;
}

/**
 * 게이지 막대를 천천히 따라가게 하고, 문구(연해요 · 비슷해요 · 진해요)도 그 다듬은 값에서 정한다.
 * 막대와 문구가 같은 값을 쓰므로 둘이 따로 출렁이지 않는다. 처음 값은 바로 보이고 값이 없으면(null) 바로 비운다.
 * 문구는 지금 문구를 벗어나려면 경계를 여유만큼 넘어야 바뀐다(게이지 문구 규칙과 같다)
 */
export function useSmoothedGauge(bar: number | null): SmoothedGauge {
  const [state, setState] = useState<State>(() => ({
    bar,
    index: bar === null ? null : labelOf(bar / GAUGE_REFERENCE),
  }));
  const latest = useRef(bar);
  useEffect(() => {
    latest.current = bar;
  }, [bar]);
  useEffect(() => {
    const id = setInterval(() => {
      const target = latest.current;
      setState((prev) => {
        if (target === null) return prev.bar === null ? prev : { bar: null, index: null };
        const first = prev.bar === null || prev.index === null;
        const raw = first
          ? target
          : prev.bar! + (target - prev.bar!) * (1 - Math.exp(-TICK_MS / GAUGE_SMOOTH_MS));
        const next = Math.abs(raw - target) < 0.05 ? target : raw;
        const ratio = next / GAUGE_REFERENCE;
        const index = first ? labelOf(ratio) : leaveLabel(prev.index!, ratio);
        return next === prev.bar && index === prev.index ? prev : { bar: next, index };
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);
  return { bar: state.bar, label: state.index === null ? null : LABELS[state.index] };
}
