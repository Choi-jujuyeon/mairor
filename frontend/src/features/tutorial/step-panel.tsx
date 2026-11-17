import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { DensityMeter } from "./density-meter";
import { ActCard } from "./step-cards";
import { enteredStepNotice, type EnteredStep, type TutorialStep } from "./tutorial-steps";

export interface StepMeter {
  /** 게이지를 띄우는 단계다 */
  show: boolean;
  /** 막대 옆에 보이는 글자. 없으면 숨긴다 */
  text: string | null;
  /** 막대 값(0~100). 아직 못 쟀으면 null */
  value: number | null;
  color: string;
  /** 카메라가 잠깐 못 재서 회색으로 비운다 */
  blocked: boolean;
}

/** 밝은 카메라 영상 위에서도 제목과 할 일이 읽히도록 어두운 배경을 둔 단계 안내 카드 */
export function StepPanel({
  info,
  groupNumber,
  groupDetail,
  act,
  paced,
  flash,
  meter,
  debug,
}: {
  info: TutorialStep;
  /** 상단 바 기준 몇 번째 묶음인지(1부터) */
  groupNumber: number;
  /** 묶음 안 위치. 한 단계뿐인 묶음이면 null */
  groupDetail: string | null;
  /** 지금 하는 동작 번호(0부터) */
  act: number;
  /** 동작을 하나씩 넘긴다 */
  paced: boolean;
  /** 준비 카드 없이 들어온 단계에서 잠깐 보이는 강조 */
  flash: EnteredStep | null;
  meter: StepMeter;
  /** 개발 도구에서 켠 게이지 디버그 */
  debug?: ReactNode;
}) {
  // 화면에 띄우고 읽어 줄 동작. 단계 설명에 동작이 비어 있으면 아무것도 띄우지 않는다
  const shownActs = paced ? (info.acts[act] ? [act] : []) : info.acts.map((_, i) => i);
  return (
    <div
      className={cn(
        "-mx-3 flex flex-col gap-3.5 rounded-[22px] bg-night/85 px-4 py-4 shadow-modal backdrop-blur-xl transition-[background,box-shadow] duration-500",
        flash && "bg-night/95 ring-2 ring-blush",
      )}
    >
      {flash && (
        <span role="status" className="text-[17px] font-bold text-blush">
          {enteredStepNotice(flash)}
        </span>
      )}
      <div className="flex items-end gap-3">
        <span className="shrink-0 font-serif text-[34px] leading-[.9] text-blush italic tabular">
          {String(groupNumber).padStart(2, "0")}
        </span>
        <h1 className="font-display text-[26px] leading-[1.15] text-white">{info.title}</h1>
        {groupDetail && (
          <span className="shrink-0 text-[15px] text-line-2 tabular">{groupDetail}</span>
        )}
        {paced && info.acts.length > 1 && (
          <span className="shrink-0 text-[15px] text-line-2 tabular">
            할 일 {act + 1}/{info.acts.length}
          </span>
        )}
        {meter.show && meter.text && (
          <span
            className="ml-auto shrink-0 text-[20px] leading-tight font-extrabold whitespace-nowrap transition-colors"
            style={{ color: meter.color }}
          >
            {meter.text}
          </span>
        )}
      </div>
      {/* 지금 할 동작을 카드 한 장으로 크게, 다음 동작은 흐리게 미리 보여 준다. */}
      <div className="flex flex-col gap-2">
        {shownActs.map((i) => (
          <ActCard
            key={info.acts[i].text}
            n={i + 1}
            act={info.acts[i]}
            doneWhen={i === info.acts.length - 1 ? info.doneWhen : null}
          />
        ))}
        {paced && act < info.acts.length - 1 && (
          <span className="truncate px-2 text-[16px] text-ash">
            다음 {act + 2}. {info.acts[act + 1].text}
          </span>
        )}
      </div>

      {meter.show && (
        <DensityMeter value={meter.value} color={meter.color} blocked={meter.blocked} />
      )}
      {debug}
    </div>
  );
}
