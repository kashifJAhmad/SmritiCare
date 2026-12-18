export type MedicalPickerFile = { uri: string; name: string; type: string; size: number };
export const MEDICAL_DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
const supportedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export function validateMedicalDocumentFile(file: MedicalPickerFile): void {
  const mime = file.type.toLowerCase();
  const extension = file.name.toLowerCase().split(".").pop();
  const extensionMime = extension === "pdf" ? "application/pdf" : extension === "jpg" || extension === "jpeg" ? "image/jpeg" : extension === "png" ? "image/png" : "";
  if (!supportedMimeTypes.has(mime) || !extensionMime || extensionMime !== mime) {
    throw new Error("Choose a PDF, JPEG, or PNG file.");
  }
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MEDICAL_DOCUMENT_MAX_BYTES) {
    throw new Error("The document must be smaller than 20 MB.");
  }
}
