import path from "path";
import { mkdir, writeFile } from "fs/promises";
import { randomUUID } from "crypto";
import { getReportFileExtension, isAllowedReportFile } from "./attachmentAccept";

export function getReportUploadDir(): string {
  const dir = process.env.REPORT_UPLOAD_DIR;

  if (!dir) {
    throw new Error("REPORT_UPLOAD_DIR environment variable is not configured.");
  }

  // Upload root comes from env and may sit outside the repo.
  return path.resolve(/* turbopackIgnore: true */ dir);
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^\w.\-()\s\u4e00-\u9fff]+/g, "_").slice(0, 180);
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

function resolveUnderReportUploadDir(...relativeParts: string[]): string | null {
  if (relativeParts.length === 0 || relativeParts.some((part) => !isSafePathSegment(part))) {
    return null;
  }

  const root = getReportUploadDir();
  const absolute = path.resolve(/* turbopackIgnore: true */ root, ...relativeParts);

  if (!isInsideUploadRoot(root, absolute)) {
    return null;
  }

  return absolute;
}

export function resolveReportStoredFilePath(fileUrl: string): string | null {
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

  return resolveUnderReportUploadDir(...relativeParts);
}

export async function saveReportUploadedFile(
  file: File,
  year: number,
  weekNumber: number,
  subdir?: string
) {
  const originalName = sanitizeFileName(file.name || "attachment.pdf");
  const ext = getReportFileExtension(originalName) || path.extname(originalName).toLowerCase();

  if (!isAllowedReportFile(originalName)) {
    throw new Error("Unsupported file type. Allowed: PPT, Excel, PDF, PNG, JPEG.");
  }

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error("Invalid report year.");
  }
  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 53) {
    throw new Error("Invalid report week.");
  }

  const weekFolder = `w${String(weekNumber).padStart(2, "0")}`;
  const folderParts = subdir
    ? [subdir, String(year), weekFolder]
    : [String(year), weekFolder];
  const dir = resolveUnderReportUploadDir(...folderParts);

  if (!dir) {
    throw new Error("Invalid upload path.");
  }

  await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });

  const storedName = `${randomUUID()}${ext || ".bin"}`;
  const absolute = resolveUnderReportUploadDir(...folderParts, storedName);

  if (!absolute) {
    throw new Error("Invalid upload path.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  await writeFile(/* turbopackIgnore: true */ absolute, buffer);

  const urlParts = subdir
    ? [subdir, String(year), weekFolder, encodeURIComponent(storedName)]
    : [String(year), weekFolder, encodeURIComponent(storedName)];

  return {
    originalName,
    storedName,
    url: `/api/report/files/${urlParts.join("/")}`,
    mimeType: file.type || null,
    size: buffer.byteLength,
  };
}

export function contentTypeFromName(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (/\.(jpg|jpeg)$/.test(lower)) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".ppt")) return "application/vnd.ms-powerpoint";
  if (lower.endsWith(".pptx")) {
    return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  if (lower.endsWith(".xlsx")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  return "application/octet-stream";
}
