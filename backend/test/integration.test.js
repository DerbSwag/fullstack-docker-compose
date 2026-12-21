const { test } = require("node:test");
const assert = require("node:assert/strict");

const base = "http://127.0.0.1:3001";
async function request(path, method = "GET", body) {
  const response = await fetch(`${base}${path}`, {
    method, headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}

test("real MySQL: health, CRUD, invalid input, missing user and duplicate key", async (t) => {
  assert.deepEqual(await request("/health"), {
    status: 200, body: { status: "ok", database: "connected" },
  });
  const user = { name: "HTTP integration", email: `http-${crypto.randomUUID()}@example.com` };
  const created = await request("/users", "POST", user);
  assert.equal(created.status, 201);
  const id = created.body.id;
  t.after(async () => { await request(`/users/${id}`, "DELETE"); });
  assert.deepEqual(created.body, { id, ...user });
  const listed = await request("/users");
  assert.equal(listed.status, 200);
  assert.ok(listed.body.some((row) => row.id === id && row.email === user.email));
  assert.deepEqual(await request("/users", "POST", user), {
    status: 500, body: { error: "Unable to process request" },
  });
  const updated = { ...user, name: "Updated integration" };
  assert.deepEqual(await request(`/users/${id}`, "PUT", updated), {
    status: 200, body: { id, ...updated },
  });
  for (const method of ["POST", "PUT"]) {
    const invalid = await request(method === "POST" ? "/users" : `/users/${id}`, method, {});
    assert.equal(invalid.status, 400);
  }
  assert.deepEqual(await request(`/users/${id}`, "DELETE"), {
    status: 200, body: { message: "User deleted", id },
  });
  for (const method of ["PUT", "DELETE"]) {
    assert.deepEqual(await request(`/users/${id}`, method, method === "PUT" ? user : undefined), {
      status: 404, body: { error: "User not found" },
    });
  }
});
