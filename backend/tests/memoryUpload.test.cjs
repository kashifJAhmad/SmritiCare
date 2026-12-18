const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const storage = require("../dist/services/storage.service.js");
const { uploadMemoryMediaController } = require("../dist/controllers/memoryUpload.controller.js");

async function invoke(memoryId = "media_abc12345", overrides = {}) {
  const req = {
    userId: "patient-1",
    params: {},
    body: {
      memoryId,
      title: "Family photo",
      description: "A day together",
      category: "Family",
      type: "photo",
    },
    file: {
      buffer: Buffer.from("isolated test image"),
      size: 20,
      mimetype: "image/jpeg",
    },
    ...overrides,
  };
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await uploadMemoryMediaController(req, res);
  return res;
}

async function main() {
  const saved = {
    userFindUnique: prisma.user.findUnique,
    memoryFindUnique: prisma.memory.findUnique,
    memoryCreate: prisma.memory.create,
    upload: storage.uploadMemoryObject,
    delete: storage.deleteMemoryObject,
    serialize: storage.serializeMemoryMedia,
  };
  let uploads = 0;
  let deletes = 0;
  let creates = 0;
  const createdMemory = {
    id: "media_abc12345",
    userId: "patient-1",
    createdById: "patient-1",
    createdByRole: "PATIENT",
    title: "Family photo",
    description: "A day together",
    category: "Family",
    type: "photo",
    imageUrl: "memories/patient-1/550e8400-e29b-41d4-a716-446655440000.jpg",
    audioUrl: null,
  };

  try {
    prisma.user.findUnique = async () => ({ role: "PATIENT" });
    prisma.memory.findUnique = async () => null;
    prisma.memory.create = async ({ data }) => { creates++; return { ...createdMemory, ...data }; };
    storage.uploadMemoryObject = async () => { uploads++; };
    storage.deleteMemoryObject = async () => { deletes++; };
    storage.serializeMemoryMedia = async (memory) => memory;

    const first = await invoke();
    assert.equal(first.statusCode, 201);
    assert.equal(first.body.success, true);
    assert.equal(first.body.memory.id, "media_abc12345");
    assert.equal(uploads, 1);
    assert.equal(creates, 1);
    console.log("PASS media upload persists the client operation ID with the patient-owned memory");

    prisma.memory.findUnique = async () => createdMemory;
    const retry = await invoke();
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.body.memory.id, createdMemory.id);
    assert.equal(uploads, 1, "a committed retry must not upload another object");
    assert.equal(creates, 1, "a committed retry must not create another row");
    console.log("PASS retry of a committed media upload returns the existing memory without duplicate S3 or database writes");

    const changedPayload = await invoke("media_abc12345", { body: { memoryId: "media_abc12345", title: "Different title", description: "A day together", category: "Family", type: "photo" } });
    assert.equal(changedPayload.statusCode, 409);
    assert.equal(uploads, 1);
    console.log("PASS a reused upload ID with different memory metadata is rejected");

    const invalidId = await invoke("../foreign");
    assert.equal(invalidId.statusCode, 400);
    assert.equal(uploads, 1);
    console.log("PASS malformed media idempotency keys are rejected before storage");

    let lookupCount = 0;
    prisma.memory.findUnique = async () => (++lookupCount === 1 ? null : createdMemory);
    prisma.memory.create = async () => { const error = new Error("unique collision"); error.code = "P2002"; throw error; };
    const concurrentRetry = await invoke("media_abc12345");
    assert.equal(concurrentRetry.statusCode, 200);
    assert.equal(concurrentRetry.body.memory.id, createdMemory.id);
    assert.equal(deletes, 1, "the losing concurrent request must clean only its own newly generated object");
    console.log("PASS concurrent duplicate upload resolves to the winning record and cleans up only the losing request object");
  } finally {
    prisma.user.findUnique = saved.userFindUnique;
    prisma.memory.findUnique = saved.memoryFindUnique;
    prisma.memory.create = saved.memoryCreate;
    storage.uploadMemoryObject = saved.upload;
    storage.deleteMemoryObject = saved.delete;
    storage.serializeMemoryMedia = saved.serialize;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
