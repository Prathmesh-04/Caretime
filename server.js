process.chdir(__dirname);
if (require("fs").existsSync(".env")) process.loadEnvFile(".env");
process.env.TZ = "Asia/Kolkata";
const express = require("express"),
  crypto = require("crypto"),
  bcrypt = require("bcryptjs"),
  jwt = require("jsonwebtoken");
const { init, one, query: q } = require("./db");
const {
  slots,
  dayKey,
  checkAvailability,
  bookAppointment,
} = require("./booking");
const app = express(),
  env = process.env,
  secret = env.JWT_SECRET || crypto.randomBytes(40).toString("hex");
const smtp = env.SMTP_URL
  ? require("nodemailer").createTransport(env.SMTP_URL)
  : null;
const clean = (x) => String(x ?? "").trim(),
  hash = (x) => crypto.createHash("sha256").update(x).digest("hex");
function need(ok, msg = "Access denied", status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status });
}
const days = () =>
  Array.from({ length: 7 }, (_, i) => {
    let d = new Date();
    d.setDate(d.getDate() + i);
    return dayKey(d);
  });
const start = (a) => new Date(a.daystr + "T" + a.tm + ":00");
const fields = "id,name,email,role,active,field,city,fee,years,degree";
const join =
  "SELECT v.*,p.name AS patientName,d.name AS doctorName FROM visits v JOIN users p ON p.id=v.patient JOIN users d ON d.id=v.doctor ";
let tail = Promise.resolve();
function serial(job) {
  const run = tail.then(job);
  tail = run.catch(() => {});
  return run;
}
async function notify(uid, body) {
  const row = await q(
    "INSERT INTO messages(uid,body,sent,stamp) VALUES(?,?,?,?)",
    uid,
    body,
    "In app",
    new Date().toISOString(),
  );
  if (!smtp) return;
  const recipient = await one("SELECT email FROM users WHERE id=?", uid);
  if (recipient?.email?.includes("@"))
    smtp
      .sendMail({
        from: env.MAIL_FROM,
        to: recipient.email,
        subject: "Caretime update",
        text: body,
      })
      .then(
        () => "Emailed",
        () => "Mail failed",
      )
      .then((s) =>
        serial(() =>
          q("UPDATE messages SET sent=? WHERE id=?", s, row.insertId),
        ),
      )
      .catch(console.error);
}
async function alertVisit(id, label) {
  const a = await one(join + "WHERE v.id=?", id);
  const text = label + " • " + a.daystr + " at " + a.tm + " IST";
  await notify(a.patient, a.doctorName + " — " + text);
  await notify(a.doctor, a.patientName + " — " + text);
}
async function reminders() {
  const { reminder } = await one("SELECT * FROM settings");
  if (!reminder || reminder <= 0) return;
  for (const a of await q(
    "SELECT * FROM visits WHERE status='Booked' AND reminded=0",
  )) {
    const left = start(a) - Date.now();
    if (left > 0 && left <= reminder * 3600000) {
      await q("UPDATE visits SET reminded=1 WHERE id=?", a.id);
      await alertVisit(a.id, "Appointment reminder");
    }
  }
}
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});
app.use(express.json({ limit: "16kb" }));
app.use((err, req, res, next) => {
  if (err?.type === "entity.too.large")
    return res.status(413).json({ error: "Request payload is too large." });
  if (err?.type === "entity.parse.failed" || err?.status === 400)
    return res.status(400).json({ error: "Invalid JSON request body." });
  next(err);
});
app.get("/", (req, res) => res.redirect("/index.html"));
app.use(express.static("public"));
for (const file of [
  "booking.js",
  "tests.js",
  "node_modules/react/umd/react.production.min.js",
  "node_modules/react-dom/umd/react-dom.production.min.js",
  "node_modules/htm/dist/htm.umd.js",
  "node_modules/bootstrap/dist/css/bootstrap.min.css",
])
  app.get("/" + file.split("/").pop(), (req, res) =>
    res.sendFile(__dirname + "/" + file),
  );
function token(u) {
  return jwt.sign({ id: u.id, ver: u.ver }, secret, { expiresIn: "6h" });
}
// Patient registration rules; each message matches the black box test document.
function checkRegistration({ name, age, phone, mail, pw }) {
  need(name, "Error: name is required");
  need(/^[A-Za-z ]+$/.test(name), "Error: only letters and spaces allowed");
  need(name.length <= 60, "Error: name must be 60 characters or fewer");
  need(age, "Error: age is required");
  need(/^-?\d+$/.test(age), "Error: age must be a whole number");
  need(+age >= 1 && +age <= 120, "Error: age must be 1 to 120");
  need(phone, "Error: phone number is required");
  need(/^\d+$/.test(phone), "Error: only digits allowed");
  need(phone.length === 10, "Error: phone must have 10 digits");
  need(mail, "Error: email is required");
  need(
    mail.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail),
    "Error: invalid email",
  );
  checkPassword(pw);
}
function checkPassword(pw) {
  need(
    pw.length >= 8 && pw.length <= 16 && pw.trim().length > 0,
    "Error: password must be 8 to 16 characters",
  );
}
const validContact = (x) =>
  x.length <= 120 && /^(?:[^\s@]+@[^\s@]+\.[^\s@]+|\d{10})$/.test(x);
async function api(req) {
  const b = req.body || {},
    op = req.params.op,
    mail = clean(b.email).toLowerCase(),
    pw = typeof b.password === "string" ? b.password : "",
    name = clean(b.name);
  if (op === "register") {
    const age = clean(b.age),
      phone = clean(b.phone);
    checkRegistration({ name, age, phone, mail, pw });
    need(b.accept, "Error: accept the demo terms");
    need(
      !(await one("SELECT id FROM users WHERE email=?", mail)),
      "This contact is registered",
    );
    await q(
      "INSERT INTO users(name,email,pw,role,phone,age) VALUES(?,?,?,'patient',?,?)",
      name,
      mail,
      await bcrypt.hash(pw, 10),
      phone,
      Number(age),
    );
    const u = await one("SELECT * FROM users WHERE email=?", mail);
    await notify(u.id, "Your patient account is ready.");
    return { token: token(u) };
  }
  if (op === "login") {
    need(validContact(mail), "Enter a valid email or 10-digit phone");
    let u = await one("SELECT * FROM users WHERE email=?", mail);
    if (!u) {
      // Phone sign-in works only when exactly one account has that number.
      const owners = await q("SELECT * FROM users WHERE phone=?", mail);
      if (owners.length === 1) u = owners[0];
    }
    need(u?.active && (await bcrypt.compare(pw, u.pw)), "Invalid login");
    return { token: token(u) };
  }
  if (op === "forgot") {
    need(
      smtp,
      "Email reset requires SMTP. For the local demo use a demo login.",
    );
    const u = await one("SELECT * FROM users WHERE email=?", mail);
    if (u && mail.includes("@")) {
      const key = crypto.randomBytes(32).toString("hex");
      await q(
        "UPDATE users SET resetHash=?,expires=? WHERE id=?",
        hash(key),
        Date.now() + 900000,
        u.id,
      );
      smtp
        .sendMail({
          from: env.MAIL_FROM,
          to: mail,
          subject: "Reset password",
          text:
            (env.BASE_URL || "http://127.0.0.1:" + (env.PORT || 3000)) +
            "/#reset=" +
            key,
        })
        .catch(console.error);
    }
    return {};
  }
  if (op === "reset") {
    checkPassword(pw);
    const key = clean(b.key);
    need(key.length >= 32, "Invalid or expired link");
    const target = await one(
      "SELECT id FROM users WHERE resetHash=? AND expires>?",
      hash(key),
      Date.now(),
    );
    need(target, "Invalid or expired link");
    await q(
      "UPDATE users SET pw=?,ver=ver+1,resetHash=NULL,expires=NULL WHERE id=?",
      await bcrypt.hash(pw, 10),
      target.id,
    );
    return {};
  }
  let auth;
  try {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) throw new Error("Missing bearer token");
    auth = jwt.verify(header.slice(7), secret, { algorithms: ["HS256"] });
  } catch {
    need(false, "Please sign in", 401);
  }
  const u = await one(
    "SELECT * FROM users WHERE id=? AND active=1 AND ver=?",
    auth.id,
    auth.ver,
  );
  need(u, "Session expired", 401);
  const admin = u.role === "admin",
    doctor = u.role === "doctor",
    patient = u.role === "patient",
    id = Number(b.id) || 0;
  const config = await one("SELECT * FROM settings");
  if (op === "logout") {
    await q("UPDATE users SET ver=ver+1 WHERE id=?", u.id);
    return {};
  }
  if (op === "state") {
    const ds = days(),
      docs = await q(
        "SELECT id,name,field,city,degree,years,fee FROM users WHERE role='doctor' AND active=1",
      );
    const calendar = await q(
      "SELECT doctor,daystr AS date,tm AS time FROM visits WHERE status='Booked' AND daystr>=?",
      ds[0],
    );
    const blocks = await q("SELECT * FROM blocks WHERE daystr>=?", ds[0]);
    return {
      me: await one("SELECT " + fields + " FROM users WHERE id=?", u.id),
      days: ds,
      docs,
      calendar,
      blocks,
      config,
      now: Date.now(),
      users: admin ? await q("SELECT " + fields + " FROM users") : [],
      visits: await q(
        join +
          (admin ? "" : doctor ? "WHERE v.doctor=? " : "WHERE v.patient=? ") +
          "ORDER BY v.daystr,v.tm",
        ...(admin ? [] : [u.id]),
      ),
      messages: await q(
        "SELECT * FROM messages WHERE uid=? ORDER BY id DESC LIMIT 100",
        u.id,
      ),
    };
  }
  if (op === "profile") {
    need(name && name.length <= 60, "Enter a name");
    await q("UPDATE users SET name=? WHERE id=?", name, u.id);
    return {};
  }
  if (op === "block") {
    need(
      doctor &&
        typeof b.closed === "boolean" &&
        days().includes(b.date) &&
        slots.includes(b.time),
      "Select a valid slot",
    );
    need(
      new Date(b.date + "T" + b.time + ":00") > new Date(),
      "Cannot modify a past slot",
    );
    const args = [u.id, b.date, b.time];
    need(
      !(await one("SELECT id FROM visits WHERE livekey=?", args.join("/"))),
      "Already booked",
    );
    if (b.closed) {
      if (
        !(await one(
          "SELECT doctor FROM blocks WHERE doctor=? AND daystr=? AND tm=?",
          ...args,
        ))
      )
        await q("INSERT INTO blocks VALUES(?,?,?)", ...args);
    } else
      await q(
        "DELETE FROM blocks WHERE doctor=? AND daystr=? AND tm=?",
        ...args,
      );
    return {};
  }
  if (["book", "move", "cancel", "complete"].includes(op)) {
    const a =
      op === "book" ? null : await one("SELECT * FROM visits WHERE id=?", id);
    if (op !== "book")
      need(a?.status === "Booked", "Appointment is no longer active");
    if (op === "complete") {
      need(
        doctor && a.doctor === u.id && start(a) <= new Date(),
        "Only the assigned doctor can complete a started visit",
      );
      await q("UPDATE visits SET status='Completed' WHERE id=?", id);
      await alertVisit(id, "Completed");
      return {};
    }
    need(a ? admin || (patient && a.patient === u.id) : patient);
    if (op === "cancel") {
      need(
        admin || start(a) - Date.now() >= config.cutoff * 60000,
        "Too late to cancel online. Contact the administrator.",
      );
      await q(
        "UPDATE visits SET status='Cancelled',livekey=NULL WHERE id=?",
        id,
      );
      await alertVisit(id, "Cancelled");
      return {};
    }
    const d = a ? a.doctor : Number(b.doctor) || 0;
    need(
      await one(
        "SELECT id FROM users WHERE role='doctor' AND active=1 AND id=?",
        d,
      ),
      "Doctor unavailable",
    );
    const cal = await q(
      "SELECT doctor,daystr AS date,tm AS time FROM visits WHERE doctor=? AND status='Booked' UNION ALL SELECT doctor,daystr,tm FROM blocks WHERE doctor=?",
      d,
      d,
    );
    const available = (db, x, date, time, now) =>
      checkAvailability(db, x, date, time, now, (n) => n === d);
    const result = bookAppointment(
      cal,
      { patient: u.name, doctor: d, date: b.date, time: b.time },
      available,
    );
    need(result === "Booked", result);
    const key = [d, b.date, b.time].join("/");
    let visit = id;
    if (a)
      await q(
        "UPDATE visits SET daystr=?,tm=?,livekey=?,reminded=0 WHERE id=?",
        b.date,
        b.time,
        key,
        id,
      );
    else
      visit = (
        await q(
          "INSERT INTO visits(patient,doctor,daystr,tm,status,livekey) VALUES(?,?,?,?,'Booked',?)",
          u.id,
          d,
          b.date,
          b.time,
          key,
        )
      ).insertId;
    await alertVisit(visit, a ? "Rescheduled" : "Booked");
    return { id: visit };
  }
  need(admin);
  if (op === "settings") {
    need(
      [b.cutoff, b.reminder].every(
        (n) => Number.isInteger(n) && n >= 0 && n <= 10080,
      ),
      "Invalid setting",
    );
    await q("UPDATE settings SET cutoff=?,reminder=?", b.cutoff, b.reminder);
    return {};
  }
  if (op === "user") {
    const old = id ? await one("SELECT * FROM users WHERE id=?", id) : null;
    if (id) {
      need(old, "User not found", 404);
      need(old.id !== u.id, "Cannot change own role");
    }
    need(
      name &&
        name.length <= 60 &&
        validContact(mail) &&
        ["doctor", "admin", "patient"].includes(b.role),
      "Check user details",
    );
    if (old && (old.role !== b.role || !b.active))
      need(
        !(await one(
          "SELECT id FROM visits WHERE status='Booked' AND (patient=? OR doctor=?)",
          id,
          id,
        )),
        "Resolve active bookings first",
      );
    const parseIntOrZero = (v) => {
      if (v === undefined || v === null || clean(v) === "") return 0;
      const n = Number(v);
      return Number.isInteger(n) && n >= 0 ? n : NaN;
    };
    const vals = [
      name,
      mail,
      b.role,
      Number(!!b.active),
      clean(b.field),
      clean(b.city),
      parseIntOrZero(b.fee),
      parseIntOrZero(b.years),
      clean(b.degree),
    ];
    need(
      !Number.isNaN(vals[6]) &&
        !Number.isNaN(vals[7]) &&
        vals[4].length <= 60 &&
        vals[5].length <= 70 &&
        vals[8].length <= 80 &&
        (b.role !== "doctor" || (vals[4] && vals[5])),
      "Check doctor details",
    );
    if (id) {
      const revoke =
        old.role !== b.role || old.active !== vals[3] || old.email !== mail;
      await q(
        "UPDATE users SET name=?,email=?,role=?,active=?,field=?,city=?,fee=?,years=?,degree=?" +
          (revoke ? ",ver=ver+1" : "") +
          " WHERE id=?",
        ...vals,
        id,
      );
    } else {
      checkPassword(pw);
      await q(
        "INSERT INTO users(name,email,role,active,field,city,fee,years,degree,pw) VALUES(?,?,?,?,?,?,?,?,?,?)",
        ...vals,
        await bcrypt.hash(pw, 10),
      );
    }
    return {};
  }
  need(false, "Unknown request");
}
app.post("/api/:op", async (req, res) => {
  try {
    res.json(await serial(() => api(req)));
  } catch (e) {
    const duplicate = /unique constraint|duplicate entry/i.test(e.message);
    if (!e.status && !duplicate) console.error(e);
    res
      .status(e.status || (duplicate ? 409 : 500))
      .json({
        error: e.status
          ? e.message
          : duplicate
            ? "Already taken. Refresh and retry."
            : "Could not save change.",
      });
  }
});
init()
  .then(() => {
    const port = env.PORT || 3000;
    const server = app.listen(port, "127.0.0.1", () =>
      console.log("Caretime ready at http://127.0.0.1:" + port),
    );
    const ticker = setInterval(
      () => serial(reminders).catch(console.error),
      60000,
    ).unref();
    const shutdown = () => {
      clearInterval(ticker);
      server.close(() =>
        Promise.resolve(require("./db").close?.())
          .catch(console.error)
          .finally(() => process.exit(0)),
      );
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
