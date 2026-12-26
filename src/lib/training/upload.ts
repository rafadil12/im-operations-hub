import path from "path";
import { mkdir, writeFile } from "fs/promises";
import { randomUUID } from "crypto";

export function getTrainingUploadDir(): string {
  const dir = process.env.TRAINING_UPLOAD_DIR;

  if (!dir) {
    throw new Error("TRAINING_UPLOAD_DIR environment variable is not configured.");
  }

  // Upload root comes from env and may sit outside the repo. Resolve it once
  // so later joins stay under that directory instead of the project tree.
  return path.resolve(/* turbopackIgnore: true */ dir);
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^\w.\-()\s\u4e00-\u9fff]+/g, "_").slice(0, 180);
}

export function getExtension(fileName: string): string {
  const ext = path.extname(fileName);
  return ext && ext.length <= 12 ? ext.toLowerCase() : "";
}

function isSafePathSegment(part: string): boolean {
  return (
    part.length > 0 &&
    part !== "." &&
    part !== ".." &&
    !part.includes("\0") &&
    !part.includes("/") &&
    !part.includes("\\") &&
    !path.isAbsolute(part)
  );
}

function isInsideUploadRoot(root: string, absolute: string): boolean {
  const rootWithSeparator = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  return absolute === root || absolute.startsWith(rootWithSeparator);
}

function resolveUnderTrainingUploadDir(...relativeParts: string[]): string | null {
  if (relativeParts.length === 0 || relativeParts.some((part) => !isSafePathSegment(part))) {
    return null;
  }

  const root = getTrainingUploadDir();
  const absolute = path.resolve(/* turbopackIgnore: true */ root, ...relativeParts);

  if (!isInsideUploadRoot(root, absolute)) {
    return null;
  }

  return absolute;
}

/**
 * Resolves a stored file URL to an absolute path under TRAINING_UPLOAD_DIR.
 * Supports: /api/training/files/2026/08/...
 */
export function resolveTrainingStoredFilePath(fileUrl: string): string | null {
  const cleanUrl = fileUrl.replace(/^\/+/, "").replace(/\\/g, "/");
  const parts = cleanUrl.split("/").filter(Boolean);

  const filesIndex = parts.findIndex((part) => part === "files");
  if (filesIndex < 0 || filesIndex >= parts.length - 1) {
    return null;
  }

  const relativeParts = parts.slice(filesIndex + 1).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });

  return resolveUnderTrainingUploadDir(...relativeParts);
}

const MAX_FILE_BYTES = 100 * 1024 * 1024;

export async function saveTrainingUploadedFile(file: File, sessionDate: string) {
  const year = sessionDate.slice(0, 4);
  const month = sessionDate.slice(5, 7);
  const dir = resolveUnderTrainingUploadDir(year, month);

  if (!dir) {
    throw new Error("Invalid session date.");
  }

  await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });

  const originalName = sanitizeFileName(file.name || "attachment.pdf");
  const storedName = `${randomUUID()}${getExtension(originalName) || ".pdf"}`;
  const absolute = resolveUnderTrainingUploadDir(year, month, storedName);

  if (!absolute) {
    throw new Error("Invalid upload path.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new Error("File too large (max 100MB).");
  }

  await writeFile(/* turbopackIgnore: true */ absolute, buffer);

  return {
    originalName,
    storedName,
    url: `/api/training/files/${year}/${month}/${encodeURIComponent(storedName)}`,
    mimeType: file.type || null,
    size: buffer.byteLength,
  };
}
