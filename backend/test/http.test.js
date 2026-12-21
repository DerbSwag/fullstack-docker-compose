const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/app");

async function withApp(t, query) {
  const server = createApp({ pool: { query } }).listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  await once(server, "listening");
  return async (path, options) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
    return { status: response.status, body: await response.json() };
  };
}

test("GET /health reports a connected database", async (t) => {
  const request = await withApp(t, async () => [[{ result: 1 }]]);
  assert.deepEqual(await request("/health"), {
    status: 200, body: { status: "ok", database: "connected" },
  });
});

test("GET /health hides database exception details", async (t) => {
  const request = await withApp(t, async () => {
    throw new Error("Access denied for private-user at private-db:3306");
  });
  assert.deepEqual(await request("/health"), {
    status: 500,
    body: { status: "error", database: "disconnected", message: "dependency unavailable" },
  });
});

for (const method of ["POST", "PUT"]) {
  test(`${method} rejects invalid input before querying the database`, async (t) => {
    let queries = 0;
    const request = await withApp(t, async () => { queries++; return []; });
    for (const body of [{}, { name: "Ada" }, { name: "", email: "a@example.com" },
      { name: "  ", email: "a@example.com" }, { name: 42, email: "a@example.com" },
      { name: "Ada", email: {} }, { name: "x".repeat(256), email: "a@example.com" }]) {
      const response = await request(method === "POST" ? "/users" : "/users/999", {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      assert.equal(response.status, 400);
      assert.equal(typeof response.body.error, "string");
    }
    assert.equal(queries, 0);
  });
}

for (const method of ["PUT", "DELETE"]) {
  test(`${method} returns 404 for a missing user`, async (t) => {
    const request = await withApp(t, async () => [{ affectedRows: 0 }]);
    assert.deepEqual(await request("/users/999", {
      method, headers: { "Content-Type": "application/json" },
      ...(method === "PUT" ? { body: JSON.stringify({ name: "Ada", email: "ada@example.com" }) } : {}),
    }), { status: 404, body: { error: "User not found" } });
  });
}

for (const method of ["GET", "POST", "PUT", "DELETE"]) {
  test(`${method} /users hides database failures`, async (t) => {
    const request = await withApp(t, async () => { throw new Error("private-db-error"); });
    assert.deepEqual(await request(["GET", "POST"].includes(method) ? "/users" : "/users/999", {
      method, headers: { "Content-Type": "application/json" },
      ...(["POST", "PUT"].includes(method) ? { body: JSON.stringify({ name: "Ada", email: "ada@example.com" }) } : {}),
    }), { status: 500, body: { error: "Unable to process request" } });
  });
}
