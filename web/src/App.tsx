import { useCallback, useEffect, useRef, useState } from "react";
import {
  processImage,
  type FooterMode,
  type ProcessedImage,
} from "./lib/render";
import {
  formatDateTime,
  formatExposureTime,
  formatFNumber,
  formatFocalLength,
  formatIso,
} from "./lib/exif";

interface ResultItem {
  id: string;
  fileName: string;
  downloadName: string;
  url: string;
  result: ProcessedImage;
}

function downloadNameFor(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  return `${base}_with_exif.jpg`;
}

export default function App() {
  const [mode, setMode] = useState<FooterMode>("specific");
  const [results, setResults] = useState<ResultItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<ResultItem[]>([]);
  resultsRef.current = results;

  // アンマウント時に生成した object URL を解放する
  useEffect(
    () => () => {
      resultsRef.current.forEach((r) => URL.revokeObjectURL(r.url));
    },
    [],
  );

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const imageFiles = Array.from(files).filter(
        (f) => f.type.startsWith("image/") || /\.(jpe?g|png|heic)$/i.test(f.name),
      );
      if (imageFiles.length === 0) {
        setErrors(["画像ファイルを選択してください"]);
        return;
      }

      setProcessing(true);
      setErrors([]);

      const newResults: ResultItem[] = [];
      const newErrors: string[] = [];
      for (const file of imageFiles) {
        try {
          const result = await processImage(file, mode);
          newResults.push({
            id: crypto.randomUUID(),
            fileName: file.name,
            downloadName: downloadNameFor(file.name),
            url: URL.createObjectURL(result.blob),
            result,
          });
        } catch (e) {
          newErrors.push(
            `${file.name}: ${e instanceof Error ? e.message : "処理に失敗しました"}`,
          );
        }
      }

      setResults((prev) => [...newResults, ...prev]);
      setErrors(newErrors);
      setProcessing(false);
    },
    [mode],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      void handleFiles(e.dataTransfer.files);
    },
    [handleFiles],
  );

  const removeResult = useCallback((id: string) => {
    setResults((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((r) => r.id !== id);
    });
  }, []);

  const clearAll = useCallback(() => {
    setResults((prev) => {
      prev.forEach((r) => URL.revokeObjectURL(r.url));
      return [];
    });
    setErrors([]);
  }, []);

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">
          Drop <span className="accent">Watermark</span>
        </h1>
        <p className="subtitle">
          写真に Apple スタイルの Exif フッターを追加します。処理はすべてブラウザ内で完結し、画像がアップロードされることはありません。
        </p>
      </header>

      <section className="controls">
        <div className="mode-toggle" role="radiogroup" aria-label="フッターの種類">
          <button
            type="button"
            role="radio"
            aria-checked={mode === "specific"}
            className={mode === "specific" ? "mode active" : "mode"}
            onClick={() => setMode("specific")}
          >
            詳細フッター
            <small>機種名 + 撮影情報 + 日時</small>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "standard"}
            className={mode === "standard" ? "mode active" : "mode"}
            onClick={() => setMode("standard")}
          >
            標準フッター
            <small>撮影情報を 1 行で表示</small>
          </button>
        </div>
      </section>

      <section
        className={dragging ? "dropzone dragging" : "dropzone"}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        role="button"
        tabIndex={0}
        aria-label="画像を選択またはドラッグ＆ドロップ"
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="dropzone-inner">
          {processing ? (
            <>
              <div className="spinner" aria-hidden="true" />
              <p>処理中…</p>
            </>
          ) : (
            <>
              <svg
                className="drop-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
                />
              </svg>
              <p>
                <strong>写真をドラッグ＆ドロップ</strong>
                <br />
                またはクリックして選択（複数可 / JPEG 推奨）
              </p>
            </>
          )}
        </div>
      </section>

      {errors.length > 0 && (
        <div className="errors" role="alert">
          {errors.map((msg) => (
            <p key={msg}>{msg}</p>
          ))}
        </div>
      )}

      {results.length > 0 && (
        <section className="results">
          <div className="results-header">
            <h2>処理結果（{results.length} 件）</h2>
            <button type="button" className="ghost" onClick={clearAll}>
              すべてクリア
            </button>
          </div>
          <div className="grid">
            {results.map((item) => {
              const exif = item.result.exif;
              const summary = [
                formatFocalLength(exif.focalLength35mm ?? exif.focalLength),
                formatFNumber(exif.fNumber),
                formatExposureTime(exif.exposureTime),
                formatIso(exif.iso),
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <article key={item.id} className="card">
                  <img src={item.url} alt={item.fileName} loading="lazy" />
                  <div className="card-body">
                    <p className="card-title" title={item.fileName}>
                      {item.fileName}
                    </p>
                    <p className="card-meta">
                      {exif.model || "機種不明"}
                      {summary && <span> — {summary}</span>}
                    </p>
                    <p className="card-meta dim">
                      {formatDateTime(exif.dateTimeOriginal)}
                    </p>
                    <div className="card-actions">
                      <a
                        className="button"
                        href={item.url}
                        download={item.downloadName}
                      >
                        ダウンロード
                      </a>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => removeResult(item.id)}
                      >
                        削除
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <footer className="footer">
        <p>
          対応メーカー: Apple / Sony / Canon / Nikon / Ricoh（その他は Apple
          スタイルで出力）。元画像の Exif は出力 JPEG に引き継がれます。
        </p>
      </footer>
    </div>
  );
}
