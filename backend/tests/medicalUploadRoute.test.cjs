const assert = require("node:assert/strict");
const http = require("node:http");
const Module = require("node:module");
const express = require("express");

let uploadCalls = [];
const authenticated = (req, res, next) => {
  if (req.headers.authorization !== "Bearer route-test-token") {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.userId = "synthetic-patient";
  next();
};
const noOp = (_req, res) => res.json({ success: true });
const docs = {
  upload: async (req, res) => {
    uploadCalls.push({ file: req.file && { mimetype: req.file.mimetype, originalname: req.file.originalname }, body: req.body });
    if (!req.file) return res.status(400).json({ success: false, code: "INVALID_FILE" });
    return res.status(201).json({ success: true, document: { id: "synthetic-document", mimeType: req.file.mimetype } });
  },
  list: noOp, get: noOp, download: noOp, update: noOp, archive: noOp,
};
const appointments = { create: noOp, list: noOp, get: noOp, update: noOp, archive: noOp };
const access = { list: noOp, caregiverAccess: noOp, grant: noOp, update: noOp, revoke: noOp };

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  const parentPath = parent?.filename?.replace(/\\/g, "/") || "";
  if (parentPath.endsWith("/routes/medical.routes.js")) {
    if (request === "../middleware/auth.middleware") return { authenticate: authenticated };
    if (request === "../controllers/medicalAccess.controller") return access;
    if (request === "../controllers/medicalDocument.controller") return docs;
    if (request === "../controllers/doctorAppointment.controller") return appointments;
  }
  return originalLoad.call(this, request, parent, isMain);
};
let router;
try {
  router = require("../dist/routes/medical.routes.js").default;
} finally {
  Module._load = originalLoad;
}

function fileForm(mimeType, name, contents = "synthetic medical file") {
  const form = new FormData();
  form.append("title", "Synthetic test document");
  form.append("documentType", "OTHER");
  form.append("file", new Blob([contents], { type: mimeType }), name);
  return form;
}

async function main() {
  const app = express();
  app.use("/api/medical", router);
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const endpoint = `http://127.0.0.1:${address.port}/api/medical/documents/upload`;
  const authHeaders = { Authorization: "Bearer route-test-token" };

  try {
    for (const [mime, name] of [
      ["application/pdf", "synthetic.pdf"],
      ["image/jpeg", "synthetic.jpg"],
      ["image/png", "synthetic.png"],
    ]) {
      const response = await fetch(endpoint, { method: "POST", headers: authHeaders, body: fileForm(mime, name) });
      const body = await response.json();
      assert.equal(response.status, 201, `${mime} should reach docs.upload and return 201`);
      assert.equal(body.success, true);
      assert.equal(body.document.mimeType, mime);
      assert.equal(uploadCalls.at(-1).file.mimetype, mime);
    }
    console.log("PASS route dispatch sends PDF, JPEG, and PNG through Multer to docs.upload with HTTP 201");

    let response = await fetch(endpoint, { method: "POST", headers: authHeaders, body: new FormData() });
    assert.equal(response.status, 400, "successful parser with missing file must reach controller, not Express 404");
    assert.equal((await response.json()).code, "INVALID_FILE");
    console.log("PASS missing file continues to docs.upload validation");

    const beforeUnsupported = uploadCalls.length;
    response = await fetch(endpoint, { method: "POST", headers: authHeaders, body: fileForm("text/plain", "unsupported.txt") });
    assert.equal(response.status, 415);
    assert.equal((await response.json()).code, "UNSUPPORTED_MEDIA_TYPE");
    assert.equal(uploadCalls.length, beforeUnsupported, "unsupported MIME must be rejected by Multer before controller");
    console.log("PASS unsupported MIME is rejected by the upload middleware");

    const beforeOversized = uploadCalls.length;
    const oversized = new Blob([Buffer.alloc(20 * 1024 * 1024 + 1)], { type: "application/pdf" });
    const largeForm = new FormData();
    largeForm.append("title", "Oversized test");
    largeForm.append("documentType", "OTHER");
    largeForm.append("file", oversized, "oversized.pdf");
    response = await fetch(endpoint, { method: "POST", headers: authHeaders, body: largeForm });
    assert.equal(response.status, 413);
    assert.equal((await response.json()).code, "UPLOAD_TOO_LARGE");
    assert.equal(uploadCalls.length, beforeOversized, "oversized upload must not reach controller");
    console.log("PASS file larger than 20 MiB is rejected before docs.upload");

    const beforeUnauthorized = uploadCalls.length;
    response = await fetch(endpoint, { method: "POST", body: fileForm("application/pdf", "unauthorized.pdf") });
    assert.equal(response.status, 401);
    assert.equal(uploadCalls.length, beforeUnauthorized, "authentication must run before Multer/controller");
    console.log("PASS authentication rejects upload before Multer/controller");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
