const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { authenticate } = require("../dist/middleware/auth.middleware");

const previousSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = "isolated-medical-upload-test-secret";
let assertions = 0;
function invoke(authorization) {
  const req = { headers: authorization === undefined ? {} : { authorization } };
  const res = {
    statusCode: 200, body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  authenticate(req, res, () => { nextCalled = true; });
  return { req, res, nextCalled };
}

try {
  let result = invoke(undefined);
  assert.equal(result.res.statusCode, 401); assertions++;
  assert.equal(result.nextCalled, false); assertions++;

  result = invoke("Bearer not-a-valid-token");
  assert.equal(result.res.statusCode, 401); assertions++;
  assert.equal(result.nextCalled, false); assertions++;

  const expired = jwt.sign({ userId: "synthetic-user" }, process.env.JWT_SECRET, { expiresIn: "-1s" });
  result = invoke(`Bearer ${expired}`);
  assert.equal(result.res.statusCode, 401); assertions++;
  assert.equal(result.nextCalled, false); assertions++;

  const valid = jwt.sign({ userId: "synthetic-user" }, process.env.JWT_SECRET, { expiresIn: "1m" });
  result = invoke(`Bearer ${valid}`);
  assert.equal(result.nextCalled, true); assertions++;
  assert.equal(result.req.userId, "synthetic-user"); assertions++;

  console.log(`PASS medical upload authentication middleware (${assertions} assertions; synthetic JWTs only)`);
} finally {
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
}
