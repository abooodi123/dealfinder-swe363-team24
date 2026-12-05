/**
 * Ownership evidence files and checks (Member 3, FR10-FR11).
 *
 * Files are stored in MongoDB GridFS (bucket "evidence"), not on the server disk,
 * because Vercel deletes local files. Each file records who uploaded it, and only
 * that owner and administrators can download it.
 */
import { createHash } from "node:crypto";
import { promises as dns } from "node:dns";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";

/** Vercel functions accept request bodies up to 4.5 MB, so uploads stay below that. */
export const MAX_EVIDENCE_BYTES = 4 * 1024 * 1024;

/** Allowed types, recognised from the first bytes of the file (the browser's type is not trusted). */
const SIGNATURES = [
  { type: "application/pdf", ext: ".pdf", magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  { type: "image/png", ext: ".png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { type: "image/jpeg", ext: ".jpg", magic: [0xff, 0xd8, 0xff] },
];

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "evidence" });

function detectType(buffer) {
  return SIGNATURES.find((s) => s.magic.every((byte, i) => buffer[i] === byte));
}

/** "../My CR (1).PDF" -> "My-CR-1.PDF"; keeps names safe in headers and on screen. */
export function safeFileName(name, ext) {
  const base = String(name ?? "")
    .split(/[\\/]/)
    .pop()
    .replace(/[^\w.-]+/g, "-")
    .replace(/^[-.]+/, "")
    .slice(0, 80);
  if (!base) return `evidence${ext}`;
  return /\.(pdf|png|jpe?g)$/i.test(base) ? base : `${base}${ext}`;
}

/**
 * Saves an uploaded certificate. `buffer` is the raw request body.
 * @returns {{ id: string, fileName: string, fileSize: number, contentType: string }}
 */
export async function saveEvidenceFile(user, buffer, originalName) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, "FILE_REQUIRED", "Choose a file to upload (PDF, PNG or JPG).");
  }
  if (buffer.length > MAX_EVIDENCE_BYTES) {
    throw new ApiError(413, "FILE_TOO_LARGE", "The file is larger than 4 MB. Upload a smaller scan or photo.");
  }
  const kind = detectType(buffer);
  if (!kind) throw new ApiError(415, "UNSUPPORTED_FILE", "Upload a PDF, PNG or JPG file.");

  const fileName = safeFileName(originalName, kind.ext);
  const upload = bucket().openUploadStream(fileName, {
    metadata: { ownerId: user.id, contentType: kind.type, size: buffer.length },
  });
  await new Promise((resolve, reject) => {
    upload.once("finish", resolve);
    upload.once("error", reject);
    upload.end(buffer);
  });
  return { id: String(upload.id), fileName, fileSize: buffer.length, contentType: kind.type };
}

async function findFile(fileId) {
  if (!mongoose.isValidObjectId(fileId)) return null;
  const [file] = await bucket()
    .find({ _id: new mongoose.Types.ObjectId(fileId) })
    .limit(1)
    .toArray();
  return file ?? null;
}

/** The file's details, if it exists and belongs to this owner (used when an application is sent). */
export async function getOwnEvidenceFile(user, fileId) {
  const file = await findFile(fileId);
  if (!file || file.metadata?.ownerId !== user.id) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", [
      { field: "evidence.fileId", message: "Upload the registration certificate again." },
    ]);
  }
  return { id: String(file._id), fileName: file.filename, fileSize: file.length, contentType: file.metadata.contentType };
}

/**
 * Opens a file for download. Owners may only open their own files; administrators may open any.
 * Answers 404 (not 403) for other owners' files, so file ids cannot be probed.
 */
export async function openEvidenceFile(user, fileId) {
  const file = await findFile(fileId);
  if (!file || (user.role !== "admin" && file.metadata?.ownerId !== user.id)) {
    throw ApiError.notFound("File not found.", "FILE_NOT_FOUND");
  }
  return {
    fileName: file.filename,
    contentType: file.metadata?.contentType ?? "application/octet-stream",
    size: file.length,
    stream: bucket().openDownloadStream(file._id),
  };
}

/* ------------------------------------------------------------------ */
/* DNS check                                                            */
/* ------------------------------------------------------------------ */

/** The TXT value an owner adds to prove they control the domain. Stable per owner and domain. */
export function dnsToken(ownerId, host) {
  const digest = createHash("sha256").update(`${ownerId}:${host}`).digest("hex").slice(0, 16);
  return `dealfinder-verify=${digest}`;
}

let resolveTxt = (host) => dns.resolveTxt(host);

/** Tests replace the DNS lookup so they do not depend on the network. */
export function setTxtResolver(fn) {
  resolveTxt = fn ?? ((host) => dns.resolveTxt(host));
}

/** True when the domain (or www.domain) has the owner's TXT record. */
export async function checkDnsRecord(ownerId, host) {
  const token = dnsToken(ownerId, host);
  for (const name of [host, `www.${host}`]) {
    try {
      const records = await resolveTxt(name);
      if (records.some((parts) => parts.join("").trim() === token)) return true;
    } catch {
      // No record or unknown domain: try the next name.
    }
  }
  return false;
}
