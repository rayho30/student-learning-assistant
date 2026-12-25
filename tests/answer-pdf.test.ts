import { describe, expect, it } from "vitest";
import { buildAnswerPdfFileName, getPageSlices } from "../lib/answer-pdf";

describe("buildAnswerPdfFileName", () => {
  it("formats the local date and time with zero padding", () => {
    expect(buildAnswerPdfFileName(new Date(2026, 0, 5, 9, 7))).toBe(
      "study-desk-answer-2026-01-05-0907.pdf",
    );

    expect(buildAnswerPdfFileName(new Date(2026, 11, 25, 14, 30))).toBe(
      "study-desk-answer-2026-12-25-1430.pdf",
    );
  });
});

describe("getPageSlices", () => {
  it("splits content into full pages plus a remainder", () => {
    expect(getPageSlices(1000, 400)).toEqual([
      { offsetPx: 0, heightPx: 400 },
      { offsetPx: 400, heightPx: 400 },
      { offsetPx: 800, heightPx: 200 },
    ]);
  });

  it("returns a single slice when content fits on one page", () => {
    expect(getPageSlices(250, 400)).toEqual([
      { offsetPx: 0, heightPx: 250 },
    ]);
  });

  it("does not add an empty page for an exact multiple", () => {
    expect(getPageSlices(800, 400)).toEqual([
      { offsetPx: 0, heightPx: 400 },
      { offsetPx: 400, heightPx: 400 },
    ]);
  });

  it("drops trailing sub-pixel slivers after full pages", () => {
    expect(getPageSlices(801, 400)).toEqual([
      { offsetPx: 0, heightPx: 400 },
      { offsetPx: 400, heightPx: 400 },
    ]);
  });

  it("keeps the only slice when the full content is tiny", () => {
    expect(getPageSlices(1, 400)).toEqual([{ offsetPx: 0, heightPx: 1 }]);
  });

  it("uses a custom break finder for pages before the last one", () => {
    expect(getPageSlices(1000, 400, (startPx) => startPx + 300)).toEqual([
      { offsetPx: 0, heightPx: 300 },
      { offsetPx: 300, heightPx: 300 },
      { offsetPx: 600, heightPx: 400 },
    ]);
  });

  it("falls back to the ideal page end for an invalid break", () => {
    expect(getPageSlices(900, 400, () => 0)).toEqual([
      { offsetPx: 0, heightPx: 400 },
      { offsetPx: 400, heightPx: 400 },
      { offsetPx: 800, heightPx: 100 },
    ]);
  });

  it("returns no slices for invalid dimensions", () => {
    expect(getPageSlices(0, 400)).toEqual([]);
    expect(getPageSlices(400, 0)).toEqual([]);
    expect(getPageSlices(Number.NaN, 400)).toEqual([]);
    expect(getPageSlices(400, -10)).toEqual([]);
  });
});
