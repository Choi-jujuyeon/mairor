/**
 * 묶음 사진 뒤 하단에 띄우는 단계 끝 안내 문장(최대 3줄). 준비 카드(z-[4])와 상단 바(z-[5]) 위에 떠서
 * 다음 묶음 준비 카드와 같이 읽힌다. 누르면 닫히고, 점수 · 합격 · 숫자는 보이지 않는다
 */
export function StepFeedback({ lines, onDismiss }: { lines: string[]; onDismiss: () => void }) {
  if (!lines.length) return null;
  return (
    <button
      type="button"
      onClick={onDismiss}
      aria-label="안내 닫기"
      className="absolute inset-x-7 bottom-[18px] z-[6] flex animate-fade flex-col gap-2 rounded-[24px] bg-night/90 px-6 py-5 text-left text-white backdrop-blur-sm"
    >
      <div role="status" aria-live="polite" className="flex flex-col gap-2">
        {lines.map((line) => (
          <span key={line} className="text-[20px] leading-[1.4] font-bold text-pretty">
            {line}
          </span>
        ))}
      </div>
    </button>
  );
}
