const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
process.env.S3_BUCKET_NAME = process.env.S3_BUCKET_NAME || "smriticare-unit-test-bucket";
const {
  createMemoryObjectKey,
  isOwnedMemoryObjectKey,
  isLegacyMediaUrl,
  resolveMemoryMedia,
  uploadMemoryObject,
  MemoryMediaSerializationError,
} = require("../dist/services/storage.service.js");

async function main() {
  const photo = createMemoryObjectKey("patient_123", "image/jpeg");
  const voice = createMemoryObjectKey("patient_123", "audio/mp4");
  assert.match(photo, /^memories\/patient_123\/[0-9a-f-]{36}\.jpg$/i);
  assert.match(voice, /^memories\/patient_123\/[0-9a-f-]{36}\.m4a$/i);
  assert.notEqual(photo, voice);
  console.log("PASS photo and voice keys use owner-scoped UUIDs and MIME-derived extensions");

  const valid = "memories/patient_123/550e8400-e29b-41d4-a716-446655440000.webp";
  assert.equal(isOwnedMemoryObjectKey(valid, "patient_123"), true);
  assert.equal(isOwnedMemoryObjectKey(valid, "patient_other"), false);
  assert.equal(isOwnedMemoryObjectKey("memories/patient_123/../private.jpg", "patient_123"), false);
  assert.equal(isOwnedMemoryObjectKey("memories/patient_123/550e8400-e29b-11d4-a716-446655440000.jpg", "patient_123"), false);
  console.log("PASS only valid media keys for the matching owner are accepted");

  const uploadedCommands = [];
  const fakeS3 = { async send(command) { uploadedCommands.push(command); return {}; } };
  await uploadMemoryObject(valid, Buffer.from("test-media"), "image/webp", "patient_123", fakeS3);
  assert.equal(uploadedCommands.length, 1);
  assert.equal(uploadedCommands[0].input.Key, valid);
  assert.equal(uploadedCommands[0].input.ContentType, "image/webp");
  for (const invalid of [
    "memories/patient_other/550e8400-e29b-41d4-a716-446655440000.webp",
    "memories/patient_123/../private.jpg",
    "memories/patient_123/not-a-uuid.jpg",
  ]) {
    await assert.rejects(uploadMemoryObject(invalid, Buffer.from("x"), "image/jpeg", "patient_123", fakeS3), /Invalid memory storage key/);
  }
  assert.equal(uploadedCommands.length, 1, "invalid keys must be rejected before S3 is called");
  console.log("PASS memory upload accepts only owner-scoped managed keys before issuing PutObject");

  const childEnv = { ...process.env };
  delete childEnv.S3_BUCKET_NAME;
  const missingBucket = spawnSync(process.execPath, ["-e", "require('./dist/services/storage.service.js')"], {
    cwd: path.resolve(__dirname, ".."),
    env: childEnv,
    encoding: "utf8",
  });
  assert.notEqual(missingBucket.status, 0);
  assert.match(missingBucket.stderr, /S3_BUCKET_NAME must be configured/);
  console.log("PASS missing S3 bucket configuration fails closed instead of falling back to production storage");

  const legacy = "https://api.example.test/uploads/memories/old-photo.jpg";
  assert.equal(isLegacyMediaUrl(legacy), true);
  assert.equal(isLegacyMediaUrl("/uploads/memories/old-photo.jpg"), true);
  assert.equal(await resolveMemoryMedia(legacy, "patient_123"), legacy);
  assert.equal(await resolveMemoryMedia("memories/another-user/550e8400-e29b-41d4-a716-446655440000.jpg", "patient_123"), null);
  assert.equal(await resolveMemoryMedia("s3://bucket/private.jpg", "patient_123"), null);
  console.log("PASS legacy media URLs remain unchanged and arbitrary S3 keys are not exposed");

  const bucket = process.env.S3_BUCKET_NAME || "smriticcare-private-files-kashif-2026-2";
  const expired = `https://${bucket}.s3.ap-south-1.amazonaws.com/${valid}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=300&X-Amz-Signature=expired`;
  const pathStyle = `https://s3.ap-south-1.amazonaws.com/${bucket}/${valid}?X-Amz-Signature=expired`;
  const signCalls = [];
  const fakeSigner = async (_client, command, options) => {
    signCalls.push({ bucket: command.input.Bucket, key: command.input.Key, options });
    return `https://signed.example/${encodeURIComponent(command.input.Key)}?fresh=1`;
  };

  assert.equal(await resolveMemoryMedia(expired, "patient_123", fakeSigner, {}), `https://signed.example/${encodeURIComponent(valid)}?fresh=1`);
  assert.equal(await resolveMemoryMedia(pathStyle, "patient_123", fakeSigner, {}), `https://signed.example/${encodeURIComponent(valid)}?fresh=1`);
  assert.equal(signCalls.length, 2);
  await assert.rejects(
    resolveMemoryMedia(valid, "patient_123", async () => { throw new Error("sensitive AWS request detail"); }, {}),
    (error) => error instanceof MemoryMediaSerializationError && error.message === "Unable to prepare memory media.",
  );
  assert.equal(signCalls[0].bucket, bucket);
  assert.equal(signCalls[0].key, valid);
  assert.equal(signCalls[0].options.expiresIn, 300);
  assert.equal(await resolveMemoryMedia(`https://other-bucket.s3.ap-south-1.amazonaws.com/${valid}?X-Amz-Signature=x`, "patient_123", fakeSigner, {}), null);
  assert.equal(await resolveMemoryMedia(`https://${bucket}.s3.ap-south-1.amazonaws.com/memories/patient_other/550e8400-e29b-41d4-a716-446655440000.jpg?X-Amz-Signature=x`, "patient_123", fakeSigner, {}), null);
  assert.equal(signCalls.length, 2);
  console.log("PASS expired managed S3 media links are re-signed only for the configured bucket and matching owner");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
