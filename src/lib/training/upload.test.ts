import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { getTrainingUploadDir, resolveTrainingStoredFilePath } from "./upload";

const originalUploadDir = process.env.TRAINING_UPLOAD_DIR;
const uploadRoot = path.resolve("tmp-training-upload-root");

afterEach(() => {
  if (originalUploadDir === undefined) {
    delete process.env.TRAINING_UPLOAD_DIR;
  } else {
    process.env.TRAINING_UPLOAD_DIR = originalUploadDir;
  }
});

describe("training upload paths", () => {
  it("resolves TRAINING_UPLOAD_DIR to an absolute root", () => {
    process.env.TRAINING_UPLOAD_DIR = "tmp-training-upload-root";
    expect(getTrainingUploadDir()).toBe(uploadRoot);
  });

  it("keeps a stored file under the upload root", () => {
    process.env.TRAINING_UPLOAD_DIR = uploadRoot;
    const resolved = resolveTrainingStoredFilePath("/api/training/files/2026/08/note.pdf");

    expect(resolved).toBe(path.join(uploadRoot, "2026", "08", "note.pdf"));
  });

  it("rejects parent-directory and absolute path segments", () => {
    process.env.TRAINING_UPLOAD_DIR = uploadRoot;

    expect(resolveTrainingStoredFilePath("/api/training/files/2026/../secret.pdf")).toBeNull();
    expect(resolveTrainingStoredFilePath("/api/training/files/2026/08/%2e%2e/secret.pdf")).toBeNull();
    expect(
      resolveTrainingStoredFilePath(`/api/training/files/${encodeURIComponent(uploadRoot)}/note.pdf`)
    ).toBeNull();
  });
});
