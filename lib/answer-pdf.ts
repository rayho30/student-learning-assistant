const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 12;
const MARGIN_Y_MM = 14;
const USABLE_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2;
const USABLE_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_Y_MM * 2;

const CAPTURE_WIDTH_PX = 794;
const CAPTURE_SCALE = 2;
const JPEG_QUALITY = 0.95;
const MIN_SLICE_PX = 2;

export interface PageSlice {
  offsetPx: number;
  heightPx: number;
}

export type PageBreakFinder = (startPx: number, idealEndPx: number) => number;

export interface ExportAnswerPdfOptions {
  fileName?: string;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

export function buildAnswerPdfFileName(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `study-desk-answer-${year}-${month}-${day}-${hours}${minutes}.pdf`;
}

export function getPageSlices(
  totalHeightPx: number,
  pageHeightPx: number,
  findBreak?: PageBreakFinder,
): PageSlice[] {
  if (
    !Number.isFinite(totalHeightPx) ||
    !Number.isFinite(pageHeightPx) ||
    totalHeightPx <= 0 ||
    pageHeightPx <= 0
  ) {
    return [];
  }

  const slices: PageSlice[] = [];
  let offsetPx = 0;

  while (offsetPx < totalHeightPx) {
    const remainingPx = totalHeightPx - offsetPx;

    if (remainingPx <= pageHeightPx) {
      if (remainingPx < MIN_SLICE_PX && slices.length > 0) break;
      slices.push({ offsetPx, heightPx: remainingPx });
      break;
    }

    const idealEndPx = offsetPx + pageHeightPx;
    let endPx = idealEndPx;

    if (findBreak) {
      const candidate = findBreak(offsetPx, idealEndPx);
      if (
        Number.isFinite(candidate) &&
        candidate > offsetPx &&
        candidate <= idealEndPx
      ) {
        endPx = candidate;
      }
    }

    slices.push({ offsetPx, heightPx: endPx - offsetPx });
    offsetPx = endPx;
  }

  return slices;
}

function normalizeClone(element: HTMLElement): HTMLElement {
  const clone = element.cloneNode(true) as HTMLElement;

  Object.assign(clone.style, {
    width: "100%",
    maxWidth: "none",
    margin: "0",
    background: "#ffffff",
    border: "0",
    borderRadius: "0",
    boxShadow: "none",
  });

  clone.querySelectorAll<HTMLElement>("pre, table").forEach((node) => {
    node.style.overflow = "visible";
    node.style.overflowX = "visible";

    if (node.tagName === "TABLE") {
      node.style.display = "table";
      node.style.width = "100%";
      node.style.tableLayout = "fixed";
    } else {
      node.style.whiteSpace = "pre-wrap";
      node.style.wordBreak = "break-word";
    }
  });

  clone
    .querySelectorAll<HTMLElement>("pre code, code, a, td, th")
    .forEach((node) => {
      node.style.overflowWrap = "anywhere";
    });

  clone.querySelectorAll<HTMLElement>("pre code").forEach((node) => {
    node.style.whiteSpace = "pre-wrap";
  });

  return clone;
}

export async function exportAnswerPdf(
  element: HTMLElement,
  options: ExportAnswerPdfOptions = {},
): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  await document.fonts.ready;

  const wrapper = document.createElement("div");
  wrapper.setAttribute("aria-hidden", "true");
  Object.assign(wrapper.style, {
    position: "fixed",
    top: "0",
    left: "0",
    zIndex: "-1",
    width: `${CAPTURE_WIDTH_PX}px`,
    margin: "0",
    padding: "0",
    background: "#ffffff",
    pointerEvents: "none",
  });

  const clone = normalizeClone(element);
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    const canvas = await html2canvas(wrapper, {
      backgroundColor: "#ffffff",
      scale: CAPTURE_SCALE,
      useCORS: true,
      logging: false,
      windowWidth: CAPTURE_WIDTH_PX,
      x: 0,
      y: 0,
      width: CAPTURE_WIDTH_PX,
      height: wrapper.scrollHeight,
    });

    const pxPerMm = canvas.width / USABLE_WIDTH_MM;
    const pageHeightPx = Math.floor(USABLE_HEIGHT_MM * pxPerMm);
    const scanContext = canvas.getContext("2d");

    const findSafeBreak: PageBreakFinder = (startPx, idealEndPx) => {
      if (!scanContext) return idealEndPx;

      const pageHeight = idealEndPx - startPx;
      const scanWindow = Math.min(
        pageHeight,
        Math.max(48, Math.ceil(pageHeight * 0.16)),
      );
      const scanBottom = Math.floor(idealEndPx);
      const scanTop = Math.max(
        Math.ceil(startPx + pageHeight * 0.5),
        scanBottom - scanWindow,
      );
      const scanHeight = scanBottom - scanTop;
      if (scanHeight <= 0) return idealEndPx;

      let pixels: ImageData;
      try {
        pixels = scanContext.getImageData(
          0,
          scanTop,
          canvas.width,
          scanHeight,
        );
      } catch {
        return idealEndPx;
      }

      const { data, width } = pixels;

      for (let row = scanHeight - 1; row >= 0; row -= 1) {
        let blank = true;
        const rowOffset = row * width * 4;

        for (let x = 0; x < width; x += 1) {
          const index = rowOffset + x * 4;
          if (
            data[index] < 250 ||
            data[index + 1] < 250 ||
            data[index + 2] < 250
          ) {
            blank = false;
            break;
          }
        }

        if (blank) return scanTop + row;
      }

      return idealEndPx;
    };

    const slices = getPageSlices(canvas.height, pageHeightPx, findSafeBreak);

    if (slices.length === 0) {
      throw new Error("There is no answer content to export.");
    }

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    slices.forEach((slice, index) => {
      if (index > 0) pdf.addPage();

      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = slice.heightPx;

      const context = pageCanvas.getContext("2d");
      if (!context) {
        throw new Error("Canvas is unavailable in this browser.");
      }

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      context.drawImage(
        canvas,
        0,
        slice.offsetPx,
        canvas.width,
        slice.heightPx,
        0,
        0,
        canvas.width,
        slice.heightPx,
      );

      pdf.addImage(
        pageCanvas.toDataURL("image/jpeg", JPEG_QUALITY),
        "JPEG",
        MARGIN_X_MM,
        MARGIN_Y_MM,
        USABLE_WIDTH_MM,
        slice.heightPx / pxPerMm,
        undefined,
        "FAST",
      );
    });

    await pdf.save(options.fileName ?? buildAnswerPdfFileName());
  } finally {
    wrapper.remove();
  }
}
