import appleFooter from "../assets/footers/apple.jpeg";
import canonFooter from "../assets/footers/canon.jpeg";
import nikonFooter from "../assets/footers/nikon.jpeg";
import ricohFooter from "../assets/footers/ricoh.jpeg";
import sonyFooter from "../assets/footers/sony.jpeg";

/** カメラメーカーに応じたフッター画像を返す（Python 版 exif_footer.py と同じ振り分け） */
export function footerImageFor(make: string): string {
  const m = make.toUpperCase();
  if (m.includes("SONY")) return sonyFooter;
  if (m.includes("CANON")) return canonFooter;
  if (m.includes("NIKON")) return nikonFooter;
  if (m.includes("RICOH")) return ricohFooter;
  return appleFooter; // Apple または他のメーカー（デフォルト）
}
