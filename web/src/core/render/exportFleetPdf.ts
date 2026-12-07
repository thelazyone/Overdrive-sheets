import { jsPDF } from "jspdf";

import { SHEET_HEIGHT, SHEET_WIDTH } from "./constants";

export type FleetPdfPageFormat = "a4" | "letter";

/** Landscape paper leaves printer clearance around an unchanged A5 console. */
const FORMAT_MM: Record<FleetPdfPageFormat, [number, number]> = {
  a4: [297, 210],
  letter: [279.4, 215.9],
};

function shipsPerPageForFormat(_format: FleetPdfPageFormat): number {
  return 1;
}

export interface FleetPdfPageOptions {
  cropPage?: boolean;
  pageScalePercent?: number;
}

/** Crop blank paper only; never scale the console artwork. */
export function fleetPdfPageGeometry(format: FleetPdfPageFormat, options: FleetPdfPageOptions = {}) {
  const scale = options.cropPage ? (options.pageScalePercent ?? 91)/100 : 1;
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1) throw new Error("Page size must be greater than 0% and at most 100%.");
  const [paperW, paperH] = FORMAT_MM[format];
  const width = paperW*scale, height = paperH*scale;
  const {drawW, drawH} = fitSizeInBox(width,height);
  return {width,height,drawW,drawH,x:(width-drawW)/2,y:(height-drawH)/2};
}

/** Print resolution for embedded sheet images. */
export const PDF_IMAGE_DPI = 300;

const MM_PER_INCH = 25.4;

/**
 * Pixel width a sheet raster needs to hit {@link PDF_IMAGE_DPI} once placed in
 * this format's print box. Rasterizing larger just inflates the file: the extra
 * pixels are thrown away by the printer.
 *
 * Must mirror the geometry in {@link buildFleetPdfFromJpegs}.
 */
export function sheetRasterWidthPxForFormat(
  format: FleetPdfPageFormat,
  marginMm = 0,
  gapBetweenShipsMm = 1,
  dpi = PDF_IMAGE_DPI,
): number {
  const [pageW, pageH] = FORMAT_MM[format];
  const maxW = pageW - 2 * marginMm;
  const maxH = pageH - 2 * marginMm;
  const boxH =
    shipsPerPageForFormat(format) === 2
      ? (maxH - gapBetweenShipsMm) / 2
      : maxH;
  const { drawW } = fitSizeInBox(maxW, boxH);
  return Math.round((drawW / MM_PER_INCH) * dpi);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error ?? new Error("Failed to read image blob."));
    r.readAsDataURL(blob);
  });
}

/** Keep the physical mask dimensions at 300 DPI; never shrink to fit. */
export function fitSizeInBox(boxW: number, boxH: number): { drawW: number; drawH: number } {
  const drawW = SHEET_WIDTH / PDF_IMAGE_DPI * MM_PER_INCH;
  const drawH = SHEET_HEIGHT / PDF_IMAGE_DPI * MM_PER_INCH;
  if (drawW > boxW + 0.001 || drawH > boxH + 0.001) {
    throw new Error("The sheet does not fit at actual size. Reduce page margins or use larger paper.");
  }
  return { drawW, drawH };
}

function addImageCentered(
  doc: jsPDF,
  dataUrl: string,
  originX: number,
  originY: number,
  regionW: number,
  regionH: number,
): void {
  const { drawW, drawH } = fitSizeInBox(regionW, regionH);
  const x = originX + (regionW - drawW) / 2;
  const y = originY + (regionH - drawH) / 2;
  doc.addImage(dataUrl, "JPEG", x, y, drawW, drawH);
}

/**
 * One unchanged A5 console or tile sheet per landscape page. Optional page
 * cropping removes blank paper without scaling the image.
 */
export async function buildFleetPdfFromJpegs(
  jpegBlobs: Blob[],
  format: FleetPdfPageFormat,
  marginMm = 0,
  _gapBetweenShipsMm = 1,
  options: FleetPdfPageOptions = {},
): Promise<Blob> {
  if (jpegBlobs.length === 0) {
    throw new Error("No ship images to put in the PDF.");
  }

  const shipsPerPage = shipsPerPageForFormat(format);

  const {width: pageW, height: pageH} = fleetPdfPageGeometry(format, options);
  const doc = new jsPDF({
    unit: "mm",
    format: [pageW, pageH],
    orientation: "landscape",
    compress: true,
  });

  const maxW = pageW - 2 * marginMm;
  const maxH = pageH - 2 * marginMm;

  for (let i = 0; i < jpegBlobs.length; i += shipsPerPage) {
    if (i > 0) {
      doc.addPage();
    }

    const slice = jpegBlobs.slice(i, i + shipsPerPage);

    const dataUrl = await blobToDataUrl(slice[0]!);
    addImageCentered(doc, dataUrl, marginMm, marginMm, maxW, maxH);
  }

  return doc.output("blob");
}
