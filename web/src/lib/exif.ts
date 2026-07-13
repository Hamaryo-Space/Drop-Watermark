import exifr from "exifr";

/** フッター描画に使う Exif 情報（Python 版 exif_utils.py の対応項目） */
export interface ExifInfo {
  make: string;
  model: string;
  lensModel: string;
  focalLength: number | null;
  focalLength35mm: number | null;
  fNumber: number | null;
  exposureTime: number | null;
  iso: number | null;
  dateTimeOriginal: Date | null;
}

/** ファイルから Exif を読み取り、必要な項目だけ取り出す */
export async function readExif(file: File): Promise<ExifInfo> {
  let raw: Record<string, unknown> | null = null;
  try {
    raw = await exifr.parse(file, {
      pick: [
        "Make",
        "Model",
        "LensModel",
        "FocalLength",
        "FocalLengthIn35mmFormat",
        "FocalLengthIn35mmFilm",
        "FNumber",
        "ExposureTime",
        "ISO",
        "ISOSpeedRatings",
        "DateTimeOriginal",
      ],
    });
  } catch {
    raw = null;
  }

  const r = raw ?? {};
  const num = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? v : null;
  const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

  return {
    make: str(r.Make),
    model: str(r.Model),
    lensModel: str(r.LensModel),
    focalLength: num(r.FocalLength),
    focalLength35mm:
      num(r.FocalLengthIn35mmFormat) ?? num(r.FocalLengthIn35mmFilm),
    fNumber: num(r.FNumber),
    exposureTime: num(r.ExposureTime),
    iso: num(r.ISO) ?? num(r.ISOSpeedRatings),
    dateTimeOriginal:
      r.DateTimeOriginal instanceof Date ? r.DateTimeOriginal : null,
  };
}

/** 焦点距離 → "26mm" */
export function formatFocalLength(v: number | null): string {
  return v === null ? "" : `${Math.trunc(v)}mm`;
}

/** F値 → "f/1.8" */
export function formatFNumber(v: number | null): string {
  return v === null ? "" : `f/${v.toFixed(1)}`;
}

/** シャッタースピード → "1/120s" または "2s" */
export function formatExposureTime(v: number | null): string {
  if (v === null) return "";
  return v < 1 ? `1/${Math.round(1 / v)}s` : `${v}s`;
}

/** ISO → "ISO 100" */
export function formatIso(v: number | null): string {
  return v === null ? "" : `ISO ${v}`;
}

/** 撮影日時 → "2025/07/13 12:34:56"（Python 版 format_date_time と同じ書式） */
export function formatDateTime(d: Date | null): string {
  if (!d) return "Unknown";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
