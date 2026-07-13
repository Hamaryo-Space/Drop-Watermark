import piexif from "piexifjs";

import fontUrl from "../assets/SFProDisplayBold.otf";
import {
  readExif,
  formatFocalLength,
  formatFNumber,
  formatExposureTime,
  formatIso,
  formatDateTime,
  type ExifInfo,
} from "./exif";
import { footerImageFor } from "./footers";

export type FooterMode = "standard" | "specific";

export interface ProcessedImage {
  blob: Blob;
  exif: ExifInfo;
  width: number;
  height: number;
}

const FONT_FAMILY = "SF Pro Display Bold";
// Python 版と同じ基準幅。座標はすべてこの幅に対する比率でスケーリングする
const STANDARD_WIDTH = 3000;

let fontLoaded: Promise<void> | null = null;

/** フッター描画に使うフォントを一度だけ読み込む */
function ensureFont(): Promise<void> {
  if (!fontLoaded) {
    fontLoaded = (async () => {
      const face = new FontFace(FONT_FAMILY, `url(${fontUrl})`);
      await face.load();
      document.fonts.add(face);
    })();
  }
  return fontLoaded;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`画像を読み込めませんでした: ${src}`));
    img.src = src;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("JPEG の生成に失敗しました")),
      "image/jpeg",
      0.95,
    );
  });
}

/** 標準フッター: モデル名・焦点距離・F値・シャッタースピード・ISO を1行で描画 */
function drawStandardFooter(
  ctx: CanvasRenderingContext2D,
  exif: ExifInfo,
  imageWidth: number,
  imageHeight: number,
): void {
  const ratio = imageWidth / STANDARD_WIDTH;
  const text = [
    exif.model || "Unknown",
    formatFocalLength(exif.focalLength),
    formatFNumber(exif.fNumber),
    formatExposureTime(exif.exposureTime),
    formatIso(exif.iso),
  ].join("  ");

  ctx.font = `${Math.trunc(imageWidth * 0.03)}px "${FONT_FAMILY}"`;
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "top";
  ctx.fillText(text, Math.trunc(20 * ratio), imageHeight + Math.trunc(25 * ratio));
}

/** 詳細フッター: 左にモデル名（Apple のみ）、右に撮影情報と日付を描画 */
function drawSpecificFooter(
  ctx: CanvasRenderingContext2D,
  exif: ExifInfo,
  imageWidth: number,
  imageHeight: number,
): void {
  const ratio = imageWidth / STANDARD_WIDTH;

  const cameraText = [
    formatFocalLength(exif.focalLength35mm),
    formatFNumber(exif.fNumber),
    formatExposureTime(exif.exposureTime),
    formatIso(exif.iso),
  ].join("   ");

  const textX = Math.trunc(80 * ratio);
  const textY = imageHeight + Math.trunc(110 * ratio);

  ctx.textBaseline = "top";

  // モデル名は Apple の場合のみ表示（フッター画像側にロゴがあるため）
  if (exif.make.includes("Apple")) {
    ctx.font = `${Math.trunc(imageWidth * 0.03)}px "${FONT_FAMILY}"`;
    ctx.fillStyle = "#000000";
    ctx.fillText(exif.model || "Unknown", textX, textY);
  }

  const cameraX = textX + Math.trunc(1900 * ratio);
  const cameraY = textY - Math.trunc(12 * ratio);
  ctx.font = `${Math.trunc(imageWidth * 0.022)}px "${FONT_FAMILY}"`;
  ctx.fillStyle = "#000000";
  ctx.fillText(cameraText, cameraX, cameraY);

  const dateY = textY + Math.trunc(85 * ratio);
  ctx.font = `${Math.trunc(imageWidth * 0.015)}px "${FONT_FAMILY}"`;
  ctx.fillStyle = "#9f9f9f";
  ctx.fillText(formatDateTime(exif.dateTimeOriginal), cameraX, dateY);
}

/**
 * 画像の下部にフッターと Exif 情報を描き込んだ JPEG を生成する。
 * すべてブラウザ内（Canvas）で処理され、画像が外部に送信されることはない。
 */
export async function processImage(
  file: File,
  mode: FooterMode,
): Promise<ProcessedImage> {
  await ensureFont();

  const exif = await readExif(file);

  const objectUrl = URL.createObjectURL(file);
  let source: HTMLImageElement;
  try {
    // <img> 経由の drawImage は Exif の Orientation を自動で反映する
    source = await loadImage(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const footer = await loadImage(footerImageFor(exif.make));

  const width = source.naturalWidth;
  const height = source.naturalHeight;
  const footerHeight = Math.trunc((footer.naturalHeight * width) / footer.naturalWidth);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height + footerHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas を初期化できませんでした");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, width, height);
  ctx.drawImage(footer, 0, height, width, footerHeight);

  if (mode === "specific") {
    drawSpecificFooter(ctx, exif, width, height);
  } else {
    drawStandardFooter(ctx, exif, width, height);
  }

  const jpeg = await canvasToJpegBlob(canvas);
  const blob = await copyExifInto(file, jpeg);

  return { blob, exif, width: canvas.width, height: canvas.height };
}

/** 元ファイルが JPEG なら、その Exif を出力 JPEG に引き継ぐ（Python 版と同じ挙動） */
async function copyExifInto(original: File, output: Blob): Promise<Blob> {
  const isJpeg =
    original.type === "image/jpeg" || /\.jpe?g$/i.test(original.name);
  if (!isJpeg) return output;

  try {
    const exifObj = piexif.load(await blobToBinaryString(original));
    // 回転は Canvas 描画時に反映済みなので Orientation はリセットする
    if (exifObj["0th"]) {
      exifObj["0th"][piexif.ImageIFD.Orientation] = 1;
    }
    const inserted = piexif.insert(
      piexif.dump(exifObj),
      await blobToBinaryString(output),
    );
    return binaryStringToBlob(inserted, "image/jpeg");
  } catch {
    // Exif の引き継ぎに失敗しても画像自体は生成できているのでそのまま返す
    return output;
  }
}

async function blobToBinaryString(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let result = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    result += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return result;
}

function binaryStringToBlob(binary: string, type: string): Blob {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type });
}
