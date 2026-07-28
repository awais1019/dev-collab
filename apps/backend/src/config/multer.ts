import multer from "multer";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { AppError } from "../utils/AppError.js";

const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2MB
const TASK_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024; // 10MB

const ALLOWED_AVATAR_MIMETYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

// small safelist — images, PDFs, Word docs, plain text. Real enforcement is
// this fileFilter, not the client's <input accept> hint.
const ALLOWED_ATTACHMENT_MIMETYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
]);

const avatarStorage = multer.diskStorage({
  destination: path.join(process.cwd(), "uploads", "avatars"),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const random = crypto.randomBytes(8).toString("hex");
    // req.user is set by authMiddleware, which always runs before this upload middleware
    cb(null, `${req.user!.userId}-${random}${ext}`);
  },
});

export const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: AVATAR_MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_AVATAR_MIMETYPES.has(file.mimetype)) {
      return cb(new AppError("Avatar must be a JPEG, PNG, or WebP image", 400));
    }
    cb(null, true);
  },
});

const taskAttachmentStorage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const dir = path.join(
      process.cwd(),
      "uploads",
      "tasks",
      req.params.id as string,
    );
    // multer only auto-creates the destination directory when it's given as
    // a plain string (see multer/storage/disk.js) — since this destination
    // is a function (per-task, dynamic), we have to mkdir it ourselves or
    // the first upload for any given task throws ENOENT.
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const random = crypto.randomBytes(8).toString("hex");
    // kept human-readable (unlike the avatar's opaque name) — the original
    // filename matters for download UX
    cb(null, `${random}-${file.originalname}`);
  },
});

export const taskAttachmentUpload = multer({
  storage: taskAttachmentStorage,
  limits: { fileSize: TASK_ATTACHMENT_MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_ATTACHMENT_MIMETYPES.has(file.mimetype)) {
      return cb(new AppError("File type not allowed", 400));
    }
    cb(null, true);
  },
});
