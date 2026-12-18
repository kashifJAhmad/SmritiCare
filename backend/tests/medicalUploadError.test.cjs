const assert = require("node:assert/strict");
const multer = require("multer");
const { handleMedicalUploadError, UnsupportedMedicalDocumentTypeError } = require("../dist/middleware/medicalUploadError.middleware");

let assertions = 0;
function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}
function run(error) {
  const res = responseRecorder();
  let forwarded;
  handleMedicalUploadError(error, {}, res, (value) => { forwarded = value; });
  return { res, forwarded };
}

let result = run(new multer.MulterError("LIMIT_FILE_SIZE", "file"));
assert.equal(result.res.statusCode, 413); assertions++;
assert.deepEqual(result.res.body, { success: false, code: "UPLOAD_TOO_LARGE", message: "Medical documents must not exceed 20 MB." }); assertions++;

result = run(new UnsupportedMedicalDocumentTypeError());
assert.equal(result.res.statusCode, 415); assertions++;
assert.equal(result.res.body.code, "UNSUPPORTED_MEDIA_TYPE"); assertions++;

result = run(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "other"));
assert.equal(result.res.statusCode, 400); assertions++;
assert.equal(result.res.body.code, "INVALID_UPLOAD"); assertions++;

const unexpected = new Error("unexpected");
result = run(unexpected);
assert.equal(result.forwarded, unexpected); assertions++;

console.log(`PASS medical upload parser errors (${assertions} assertions; mocked middleware only)`);
