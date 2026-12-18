const assert = require("node:assert/strict");
const service = require("../dist/services/medicalDocument.service.js");
const controller = require("../dist/controllers/medicalDocument.controller.js");

async function main() {
  const original = service.uploadDocument;
  try {
    const responseFor = async (error) => {
      service.uploadDocument = async () => { throw error; };
      const res = {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
      };
      await controller.upload({ userId: "synthetic-patient" }, res);
      return res;
    };

    const s3NotFound = await responseFor(new Error("NoSuchBucket: configured storage resource not found"));
    assert.equal(s3NotFound.statusCode, 500);
    assert.equal(s3NotFound.body.code, "MEDICAL_DOCUMENT_ERROR");
    assert.doesNotMatch(s3NotFound.body.message, /NoSuchBucket|resource not found/);

    const expectedStorageError = await responseFor(new service.MedicalDocumentServiceError(502, "STORAGE_UNAVAILABLE", "Private document storage is temporarily unavailable. Please retry."));
    assert.equal(expectedStorageError.statusCode, 502);
    assert.equal(expectedStorageError.body.code, "STORAGE_UNAVAILABLE");

    const missingDocument = await responseFor(new service.MedicalDocumentServiceError(404, "DOCUMENT_NOT_FOUND", "Medical document not found."));
    assert.equal(missingDocument.statusCode, 404);
    assert.equal(missingDocument.body.code, "DOCUMENT_NOT_FOUND");

    console.log("PASS unexpected AWS/Prisma text cannot be misclassified as HTTP 404; typed document errors keep their status");
  } finally {
    service.uploadDocument = original;
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
