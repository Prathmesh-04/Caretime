const { spawn } = require("node:child_process"),
  assert = require("node:assert/strict");
const server = spawn(process.execPath, ["server.js"], {
  cwd: __dirname,
  env: {
    ...process.env,
    DB_FILE: ":memory:",
    PORT: "39752",
    MYSQL_URL: "",
    SMTP_URL: "",
    SEED_PASSWORD: "Demo@123",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const timeout = setTimeout(() => {
  server.kill();
  process.exitCode = 1;
}, 15000);
async function request(token, op, body = {}, reject = false) {
  const res = await fetch("http://127.0.0.1:39752/api/" + op, {
    method: "POST",
    body: JSON.stringify(body),
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
  });
  const r = await res.json();
  assert.equal(res.ok, !reject, op + ": " + (r.error || "unexpected response"));
  return r;
}
server.once("exit", (code) => {
  if (code) process.exitCode = 1;
});
server.stdout.once("data", async () => {
  try {
    const homepage = await fetch("http://127.0.0.1:39752/", {
      redirect: "manual",
    });
    assert.equal(homepage.status, 302);
    assert.equal(homepage.headers.get("location"), "/index.html");
    const index = await fetch("http://127.0.0.1:39752/index.html");
    assert.equal(index.status, 200);
    for (const [, asset] of (await index.text()).matchAll(/(?:src|href)="([^"]+)"/g))
      assert.equal(
        (await fetch("http://127.0.0.1:39752" + asset)).status,
        200,
        asset,
      );

    const login = async (role) =>
      (
        await request("", "login", {
          email: role + "@demo.test",
          password: "Demo@123",
        })
      ).token;
    const p = await login("patient"),
      d = await login("doctor"),
      a = await login("admin");
    const second = (
      await request("", "register", {
        name: "Second",
        age: "30",
        phone: "9876543210",
        email: "second@example.test",
        password: "Demo@123",
        accept: true,
      })
    ).token;
    const info = await request(p, "state"),
      slot = {
        date: info.days[1],
        doctor: info.docs.find((x) => x.name === "Dr. Meera Kapoor").id,
        time: "09:30",
      };
    await request(p, "settings", {}, true);
    await request(d, "block", { ...slot, closed: true });
    await request(p, "book", slot, true);
    await request(d, "block", { ...slot, closed: false });
    const results = await Promise.allSettled([
      request(p, "book", slot),
      request(second, "book", slot),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const [v] = (await request(d, "state")).visits;
    assert.ok(v);
    const owner = (await request(p, "state")).visits.length ? p : second;
    await request(owner === p ? second : p, "cancel", { id: v.id }, true);
    await request(owner, "move", { ...slot, id: v.id, time: "11:00" });
    assert.equal((await request(a, "state")).visits[0].tm, "11:00");
    await request(owner, "cancel", { id: v.id });
    assert.equal((await request(d, "state")).calendar.length, 0);
    await request(second, "book", { ...slot, time: "11:00" });
    assert.ok((await request(owner, "state")).messages.length >= 3);
    await request(a, "user", {
      name: "Test",
      email: "new@demo.test",
      role: "doctor",
      field: "ENT",
      city: "Delhi",
      password: "Demo@123",
      active: true,
    });
    assert.equal((await request(p, "state")).docs.length, 4);

    await request(d, "block", { ...slot, closed: true });
    await request(d, "block", { ...slot, closed: true });
    await request(d, "block", { ...slot, closed: "false" }, true);
    await request(d, "block", { ...slot, closed: false });

    const badJson = await fetch("http://127.0.0.1:39752/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad",
    });
    assert.equal(badJson.status, 400);
    assert.ok((await badJson.json()).error);
    assert.equal(badJson.headers.get("x-content-type-options"), "nosniff");
    assert.equal(badJson.headers.get("x-frame-options"), "DENY");
    assert.equal(badJson.headers.get("referrer-policy"), "no-referrer");

    const badAuth = await fetch("http://127.0.0.1:39752/api/state", {
      method: "POST",
      headers: {
        Authorization: "Token " + p,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    assert.equal(badAuth.status, 401);

    const missingRes = await fetch("http://127.0.0.1:39752/api/user", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + a,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: 99999,
        name: "Ghost",
        email: "ghost@demo.test",
        role: "patient",
        active: true,
      }),
    });
    assert.equal(missingRes.status, 404);

    await request(
      a,
      "user",
      {
        name: "BadFee",
        email: "badfee@demo.test",
        role: "doctor",
        field: "ENT",
        city: "Delhi",
        fee: "abc",
        password: "Demo@123",
        active: true,
      },
      true,
    );
    await request(
      a,
      "user",
      {
        name: "LongField",
        email: "long@demo.test",
        role: "doctor",
        field: "X".repeat(61),
        city: "Delhi",
        password: "Demo@123",
        active: true,
      },
      true,
    );
    const docUser = (await request(a, "state")).users.find(
      (u) => u.email === "doctor@demo.test",
    );
    await request(a, "user", { ...docUser, fee: 550 });
    await request(d, "state");

    const spaced = (
      await request("", "register", {
        name: "Spaced",
        age: "30",
        phone: "9876501234",
        email: "spaced@example.test",
        password: "  Demo@123  ",
        accept: true,
      })
    ).token;
    await request(
      "",
      "login",
      { email: "spaced@example.test", password: "Demo@123" },
      true,
    );
    await request("", "login", {
      email: "spaced@example.test",
      password: "  Demo@123  ",
    });

    await request("", "reset", { key: "bad", password: "NewPass1" }, true);
    await request(spaced, "logout");
    const afterLogout = await fetch("http://127.0.0.1:39752/api/state", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + spaced,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    assert.equal(afterLogout.status, 401);

    const valid = {
      name: "Rahul Sharma",
      age: "30",
      phone: "9123456780",
      email: "rules@example.test",
      password: "Pass@1234",
      accept: true,
    };
    for (const bad of [
      { name: "Anita123" },
      { age: "" },
      { age: "abc" },
      { age: "0" },
      { age: "121" },
      { phone: "987654321" },
      { phone: "98765abcde" },
      { email: "9123456780" },
      { password: "Abcd@12" },
      { password: "Abcd@1234567890XY" },
    ])
      await request("", "register", { ...valid, ...bad }, true);
    await request("", "register", valid);
    await request("", "login", { email: valid.phone, password: valid.password });

    console.log("API checks passed.");
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
    server.kill();
  }
});
