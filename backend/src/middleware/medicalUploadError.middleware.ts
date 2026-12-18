import type { NextFunction, Request, Response } from "express";
import multer from "multer";

export class UnsupportedMedicalDocumentTypeError extends Error {
  constructor() {
    super("Unsupported medical document type.");
    this.name = "UnsupportedMedicalDocumentTypeError";
  }
}

/** Converts multipart parser failures into stable JSON responses without leaking internals. */
export function handleMedicalUploadError(error: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (error instanceof UnsupportedMedicalDocumentTypeError) {
    res.status(415).json({ success: false, code: "UNSUPPORTED_MEDIA_TYPE", message: "Only PDF, JPEG, and PNG medical documents are supported." });
    return;
  }
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ success: false, code: "UPLOAD_TOO_LARGE", message: "Medical documents must not exceed 20 MB." });
    return;
  }
  if (error instanceof multer.MulterError) {
    res.status(400).json({ success: false, code: "INVALID_UPLOAD", message: "The medical document upload could not be processed." });
    return;
  }
  next(error);
}
