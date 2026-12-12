const assert = require("node:assert/strict");
const { once } = require("node:events");

const productionOrigin = "https://smriti-care-pi.vercel.app";
process.env.CORS_ORIGINS = productionOrigin;

const app = require("../dist/app.js").default;

async function main() {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const endpoint = `http://127.0.0.1:${address.port}/api/auth/profile-image`;
  const headers = {
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "authorization,content-type",
  };

  try {
    const allowed = await fetch(endpoint, {
      method: "OPTIONS",
      headers: { ...headers, Origin: productionOrigin },
    });
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get("access-control-allow-origin"), productionOrigin);
    assert.match(allowed.headers.get("access-control-allow-methods") || "", /POST/);
    const allowedHeaders = (allowed.headers.get("access-control-allow-headers") || "").toLowerCase();
    assert.match(allowedHeaders, /authorization/);
    assert.match(allowedHeaders, /content-type/);

    const rejected = await fetch(endpoint, {
      method: "OPTIONS",
      headers: { ...headers, Origin: "https://not-approved.example" },
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.headers.get("access-control-allow-origin"), null);

    console.log("PASS profile-image CORS preflight allows the exact Vercel origin and rejects other origins");
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
