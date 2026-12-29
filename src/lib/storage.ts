import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { sanitizeFilename } from "@/lib/utils";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".doc"]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function getStorageRoot(): string {
  const configured = process.env.LOCAL_STORAGE_DIR || "./storage";
  return path.resolve(process.cwd(), configured);
}

export function getUserStorageDir(userId: string, subDir: "resumes" | "documents"): string {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId) throw new Error("Invalid userId");
  const root = getStorageRoot();
  const target = path.resolve(root, "users", safeUserId, subDir);
  if (!target.startsWith(root)) {
    throw new Error("Path traversal detected");
  }
  return target;
}

export interface ValidatedUpload {
  extension: "pdf" | "docx" | "doc";
  safeOriginalName: string;
  buffer: Buffer;
}

export async function validateResumeFile(file: File): Promise<ValidatedUpload> {
  if (!file || file.size === 0) {
    throw new Error("Uploaded file is empty");
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("File exceeds the 10 MB limit");
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error("Unsupported file type. Only PDF, DOCX, and DOC files are allowed.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Basic magic-byte validation to prevent disguised executables
  if (ext === ".pdf") {
    const header = buffer.subarray(0, 5).toString("ascii");
    if (header !== "%PDF-") {
      throw new Error("Invalid PDF file signature");
    }
  } else if (ext === ".docx") {
    // DOCX is a ZIP archive (PK\x03\x04)
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new Error("Invalid DOCX file signature");
    }
  } else if (ext === ".doc") {
    // Legacy DOC OLE2 compound file (D0 CF 11 E0)
    if (buffer[0] !== 0xd0 || buffer[1] !== 0xcf || buffer[2] !== 0x11 || buffer[3] !== 0xe0) {
      throw new Error("Invalid DOC file signature");
    }
  }

  return {
    extension: ext.slice(1) as "pdf" | "docx" | "doc",
    safeOriginalName: sanitizeFilename(file.name),
    buffer,
  };
}

export async function saveUserFile(
  userId: string,
  subDir: "resumes" | "documents",
  filename: string,
  content: Buffer | string
): Promise<string> {
  const dir = getUserStorageDir(userId, subDir);
  await fs.mkdir(dir, { recursive: true });
  const uniquePrefix = crypto.randomUUID().slice(0, 8);
  const fullPath = path.resolve(dir, `${uniquePrefix}-${sanitizeFilename(filename)}`);
  if (!fullPath.startsWith(dir)) {
    throw new Error("Invalid file destination");
  }
  await fs.writeFile(fullPath, content);
  return fullPath;
}

export async function deleteLocalFile(filePath: string | null | undefined): Promise<void> {
  if (!filePath) return;
  const root = getStorageRoot();
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(root)) return;
  try {
    await fs.unlink(resolved);
  } catch {
    // Ignore if already deleted
  }
}

export async function deleteUserStorageDirectory(userId: string): Promise<void> {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId) return;
  const root = getStorageRoot();
  const userDir = path.resolve(root, "users", safeUserId);
  if (!userDir.startsWith(root)) return;
  try {
    await fs.rm(userDir, { recursive: true, force: true });
  } catch {
    // Ignore
  }
}
