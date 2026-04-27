import { existsSync } from "node:fs";
import { join } from "node:path";

// Keep longer suffixes first so .tar.gz wins over .gz.
export const UPLOAD_EXTENSIONS = [".tar.gz", ".tgz", ".zip"] as const;

export type UploadExtension = (typeof UPLOAD_EXTENSIONS)[number];

export const isTarExtension = (ext: UploadExtension): boolean =>
  ext === ".tar.gz" || ext === ".tgz";

export const extensionFromName = (name: string): UploadExtension | null => {
  const lower = name.toLowerCase();
  for (const ext of UPLOAD_EXTENSIONS) {
    if (lower.endsWith(ext)) return ext;
  }
  return null;
};

export const uploadPath = (
  uploadsDir: string,
  uploadId: string,
  ext: UploadExtension,
): string => join(uploadsDir, `${uploadId}${ext}`);

export const findUpload = (
  uploadsDir: string,
  uploadId: string,
): { path: string; ext: UploadExtension } | null => {
  for (const ext of UPLOAD_EXTENSIONS) {
    const path = uploadPath(uploadsDir, uploadId, ext);
    if (existsSync(path)) return { path, ext };
  }
  return null;
};
