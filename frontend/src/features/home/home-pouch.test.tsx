// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomePouch } from "./home-pouch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

let root: Root;
let host: HTMLDivElement;
let boardHeight = 0;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ height: boardHeight }) as DOMRect,
  );
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = (compact: boolean) =>
  act(() =>
    root.render(
      <HomePouch
        pouch={[]}
        sync={{ status: "ready", retry: () => {} }}
        waiting={false}
        hidden={false}
        compact={compact}
      />,
    ),
  );

describe("HomePouch 빈 파우치", () => {
  it("보드가 넉넉하면 예시 스티커를 흐리게 보여 주고 머리말로 예시임을 알린다", () => {
    boardHeight = 400;
    render(false);
    expect(host.textContent).toContain("예시 · 제품을 담으면 내 파우치로 바뀌어요");
    expect(host.querySelectorAll("button[aria-label$='수정']").length).toBeGreaterThan(0);
    expect(host.textContent).not.toContain("파우치가 비어 있어요");
  });

  it("보드가 낮아 스티커를 숨기면 예시 대신 빈 상태 안내를 보여 준다", () => {
    boardHeight = 200;
    render(true);
    expect(host.textContent).toContain("파우치가 비어 있어요");
    expect(host.textContent).toContain("내 파우치 · 0개");
    expect(host.querySelectorAll("button[aria-label$='수정']").length).toBe(0);
  });
});
