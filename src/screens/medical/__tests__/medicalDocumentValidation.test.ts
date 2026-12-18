import { MEDICAL_DOCUMENT_MAX_BYTES, validateMedicalDocumentFile } from "../medicalDocumentValidation";

describe("medical document file validation", () => {
  it.each([
    ["application/pdf", "record.pdf"],
    ["image/jpeg", "record.jpg"],
    ["image/jpeg", "record.jpeg"],
    ["image/png", "record.png"],
  ])("accepts %s %s", (type, name) => {
    expect(() => validateMedicalDocumentFile({ uri: "content://document", name, type, size: 1024 })).not.toThrow();
  });

  it("rejects unsupported formats", () => {
    expect(() => validateMedicalDocumentFile({ uri: "content://document", name: "record.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 1024 })).toThrow("Choose a PDF, JPEG, or PNG file.");
  });

  it("rejects a MIME and extension mismatch", () => {
    expect(() => validateMedicalDocumentFile({ uri: "content://document", name: "record.png", type: "image/jpeg", size: 1024 })).toThrow("Choose a PDF, JPEG, or PNG file.");
  });

  it("rejects supported MIME types with unsupported or missing extensions", () => {
    expect(() => validateMedicalDocumentFile({ uri: "content://document", name: "record.txt", type: "application/pdf", size: 1024 })).toThrow("Choose a PDF, JPEG, or PNG file.");
  });

  it("rejects empty and oversized files", () => {
    expect(() => validateMedicalDocumentFile({ uri: "content://document", name: "record.pdf", type: "application/pdf", size: 0 })).toThrow("smaller than 20 MB");
    expect(() => validateMedicalDocumentFile({ uri: "content://document", name: "record.pdf", type: "application/pdf", size: MEDICAL_DOCUMENT_MAX_BYTES + 1 })).toThrow("smaller than 20 MB");
  });
});
