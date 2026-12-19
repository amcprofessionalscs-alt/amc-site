import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/lib/csv";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes and newlines inside fields", () => {
    const rows = parseCsv('a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n');
    expect(rows).toEqual([
      ["a", "b", "c"],
      ["x, y", 'say "hi"', "line1\nline2"],
    ]);
  });
  it("drops blank lines and a BOM", () => {
    expect(parseCsv("﻿a,b\n\n1,2\n")).toEqual([["a", "b"], ["1", "2"]]);
  });
});
