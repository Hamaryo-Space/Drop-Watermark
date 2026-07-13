declare module "piexifjs" {
  type IfdDict = Record<number, unknown>;

  interface ExifObject {
    "0th"?: IfdDict;
    Exif?: IfdDict;
    GPS?: IfdDict;
    Interop?: IfdDict;
    "1st"?: IfdDict;
    thumbnail?: string | null;
  }

  const piexif: {
    load(jpegBinaryOrDataUrl: string): ExifObject;
    dump(exifObj: ExifObject): string;
    insert(exifStr: string, jpegBinaryOrDataUrl: string): string;
    remove(jpegBinaryOrDataUrl: string): string;
    ImageIFD: Record<string, number>;
    ExifIFD: Record<string, number>;
    GPSIFD: Record<string, number>;
  };

  export default piexif;
}
