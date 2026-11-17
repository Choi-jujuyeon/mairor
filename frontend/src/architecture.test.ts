import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * 폴더 계층과 순환 검사. 계층(app → features → domain → vision)은 eslint가 막고,
 * 같은 계층 안의 폴더끼리 서로 가져오는 순환은 여기서 잡는다. 테스트 파일도 센다.
 */
const SRC = join(__dirname);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** features/home/x.ts → "features/home". 폴더 단위가 아닌 파일은 null */
function nodeOf(path: string) {
  const m = relative(SRC, path)
    .replaceAll("\\", "/")
    .match(/^(features|domain|vision)\/([^/]+)\//);
  return m ? `${m[1]}/${m[2]}` : null;
}

function graph() {
  const edges = new Map<string, Set<string>>();
  for (const path of files(SRC)) {
    const from = nodeOf(path);
    if (!from) continue;
    const text = readFileSync(path, "utf8");
    for (const m of text.matchAll(
      /(?:from|vi\.mock\()\s*"@\/(features|domain|vision)\/([^/"]+)/g,
    )) {
      const to = `${m[1]}/${m[2]}`;
      if (to === from) continue;
      if (!edges.has(from)) edges.set(from, new Set());
      edges.get(from)!.add(to);
    }
  }
  return edges;
}

function cycles(edges: Map<string, Set<string>>) {
  const found = new Set<string>();
  const done = new Set<string>();
  const visit = (node: string, path: string[]) => {
    for (const next of edges.get(node) ?? []) {
      const at = path.indexOf(next);
      if (at >= 0) found.add([...path.slice(at), next].join(" -> "));
      else if (!done.has(next)) visit(next, [...path, next]);
    }
    done.add(node);
  };
  for (const node of edges.keys()) visit(node, [node]);
  return [...found];
}

describe("폴더 구조", () => {
  const edges = graph();

  it("폴더끼리 서로 가져오는 순환이 없다", () => {
    expect(cycles(edges)).toEqual([]);
  });

  it("vision은 domain·features를, domain은 features를 가져오지 않는다", () => {
    const bad: string[] = [];
    for (const [from, tos] of edges)
      for (const to of tos) {
        const [a] = from.split("/");
        const [b] = to.split("/");
        if ((a === "vision" && b !== "vision") || (a === "domain" && b === "features"))
          bad.push(`${from} -> ${to}`);
      }
    expect(bad).toEqual([]);
  });

  it("순환 검사 자체가 순환을 알아본다", () => {
    const sample = new Map([
      ["features/a", new Set(["features/b"])],
      ["features/b", new Set(["features/a"])],
    ]);
    expect(cycles(sample)).toEqual(["features/a -> features/b -> features/a"]);
  });
});
