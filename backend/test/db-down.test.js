const { test } = require("node:test");
const assert = require("node:assert/strict");

test("stopped MySQL: health and every CRUD route return sanitized failures", async () => {
  for (const [method, path, expected] of [
    ["GET", "/health", { status: "error", database: "disconnected", message: "dependency unavailable" }],
    ...["GET", "POST", "PUT", "DELETE"].map((method) => [
      method, ["GET", "POST"].includes(method) ? "/users" : "/users/1",
      { error: "Unable to process request" },
    ]),
  ]) {
    const response = await fetch(`http://127.0.0.1:3001${path}`, {
      method, headers: { "Content-Type": "application/json" },
      ...(["POST", "PUT"].includes(method) ? {
        body: JSON.stringify({ name: "DB down", email: "db-down@example.com" }),
      } : {}),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, 500, `${method} ${path}`);
    assert.deepEqual(await response.json(), expected);
  }
});
