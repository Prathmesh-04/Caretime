const h = htm.bind(React.createElement),
  root = ReactDOM.createRoot(document.querySelector("#app"));
let data,
  tab = "",
  mode = location.hash.startsWith("#reset=") ? "reset" : "login",
  session = sessionStorage.token || "",
  msg = "",
  timer,
  selected,
  day,
  time,
  moving,
  editor,
  rows,
  filters = {},
  range = ["", ""],
  busy = false;
const brand = h`<div className="brand"><span>✚</span>Caretime</div>`;
const fmt = (d) =>
  new Date(d + "T12:00:00+05:30").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
const button = (text, click, cls = "", off = false) =>
  h`<button type="button" className=${cls} onClick=${click} disabled=${off}>${text}</button>`;
const input = (label, name, type = "text", value = "", required = true) =>
  h`<label>${label}<input name=${name} type=${type} defaultValue=${value ?? ""} required=${required} min=${type === "number" ? 0 : undefined} /></label>`;
const form = (fn) => (e) => {
  e.preventDefault();
  fn(Object.fromEntries(new FormData(e.currentTarget)));
};
const tbl = (heads, rr) =>
  h`<div className="scroll"><table><thead><tr>${heads.map((x, i) => h`<th key=${i}>${x}</th>`)}</tr></thead><tbody>${rr.map((r, i) => h`<tr key=${i}>${r.map((v, j) => h`<td key=${j}>${v}</td>`)}</tr>`)}</tbody></table></div>`;
function toast(s) {
  msg = s;
  clearTimeout(timer);
  timer = setTimeout(() => {
    msg = "";
    render();
  }, 3800);
  render();
}
function go(t) {
  tab = t;
  selected = moving = editor = time = null;
  filters = {};
  render();
  scrollTo(0, 0);
}
function logout() {
  session = "";
  sessionStorage.removeItem("token");
  data = null;
  mode = "login";
  go("");
}
async function api(op, body = {}) {
  const response = await fetch("/api/" + op, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session,
    },
    body: JSON.stringify(body),
  });
  let result = {};
  try {
    result = await response.json();
  } catch {}
  if (response.status === 401) logout();
  if (!response.ok) throw Error(result.error || "Request failed");
  return result;
}
function pages() {
  return {
    patient: ["Find doctors", "Appointments"],
    doctor: ["Appointments", "Schedule"],
    admin: ["Overview", "People", "Appointments", "Reports"],
  }[data.me.role].concat(["Inbox", "Account", "Set 5"]);
}
async function act(op, b = {}, s = "", next) {
  if (busy) return;
  busy = true;
  try {
    if (op !== "state") {
      const r = await api(op, b);
      if (op === "logout") {
        logout();
        return;
      }
      if (op === "forgot" || op === "reset") {
        mode = "login";
        location.hash = "";
        toast(s);
        return;
      }
      if (r.token) {
        session = sessionStorage.token = r.token;
        tab = "";
      }
    }
    data = await api("state");
    if (next || !tab) go(next || pages()[0]);
    else render();
    if (s) toast(s);
  } catch (e) {
    if (data && op !== "state")
      try {
        data = await api("state");
      } catch {}
    toast(e.message);
  } finally {
    busy = false;
  }
}
function login() {
  const reg = mode === "register",
    reset = mode === "reset",
    forgot = mode === "forgot";
  return h`<div className="split auth"><div className="hero">${brand}<div><h1>Find a doctor.<br/>Pick a time.</h1><p>Book a visit, check your schedule or change an appointment in one place.</p></div>
 <svg viewBox="0 0 320 136" aria-hidden="true"><circle cx="241" cy="70" r="64" fill="#ffffff12"/><path d="M0 79 H69 Q76 79 80 68 L93 43 L110 109 L134 12 L155 85 L169 61 L179 79 H267" fill="none" stroke="#a5efdc" strokeWidth="4" strokeLinejoin="round"/><circle cx="268" cy="79" r="7" fill="#a5efdc"/></svg>
 <small>Local clinic demo · Use fictional details only</small></div>
 <div className="login" key=${mode}><h2>${reg ? "Create patient account" : reset ? "Set a new password" : forgot ? "Reset password" : "Welcome back"}</h2>
 <form noValidate=${reg} onSubmit=${form((b) => act(mode, { ...b, key: location.hash.slice(7) }, forgot ? "If eligible, check your email." : reset ? "Password updated" : reg ? "Registration accepted" : ""))}>
 ${reg && input("Full name", "name")}${reg && input("Age", "age")}${reg && input("Phone number", "phone", "tel")}${!reset && input(forgot ? "Registered email" : reg ? "Email" : "Email or phone", "email")}${!forgot && input(reg || reset ? "Password (8 to 16 characters)" : "Password", "password", "password")}
 ${reg && h`<label><input type="checkbox" name="accept" required/> I agree to use fictional data. This local demo stores account and booking details for clinic management.</label>`}
 <button className="primary">${reg ? "Create account" : forgot ? "Send reset link" : reset ? "Update password" : "Sign in →"}</button></form>
 <div className="rowx spread">${button(
   mode === "login" ? "Register as patient" : "Back to login",
   () => {
     mode = mode === "login" ? "register" : "login";
     render();
   },
   "link",
 )}${
   mode === "login" &&
   button(
     "Forgot password?",
     () => {
       mode = "forgot";
       render();
     },
     "link",
   )
 }</div>
 <hr/><h3>Try a demo account</h3><p>Choose a role to sign in instantly.</p><div className="rowx">${["Patient", "Doctor", "Admin"].map((r) => button(r, () => act("login", { email: r.toLowerCase() + "@demo.test", password: "Demo@123" })))}</div></div></div>`;
}
function stateOf(id, date, t) {
  if (
    data.calendar.some(
      (a) => a.doctor === id && a.date === date && a.time === t,
    )
  )
    return "Booked";
  if (new Date(date + "T" + t + ":00+05:30").getTime() <= data.now)
    return "Past";
  if (
    data.blocks.some((a) => a.doctor === id && a.daystr === date && a.tm === t)
  )
    return "Blocked";
  return "Open";
}
const free = (id, d) => slots.filter((t) => stateOf(id, d, t) === "Open");
function selectDoc(d, a = null) {
  selected = d;
  moving = a;
  day =
    (a && data.days.includes(a.daystr) && a.daystr) ||
    data.days.find((k) => free(d.id, k).length) ||
    data.days[0];
  time = null;
  render();
  scrollTo(0, 0);
}
function identity(d) {
  return h`<div className="rowx"><div className="avatar" style=${{ background: ["#d8f3e9", "#e5e6ff", "#ffead9"][d.id % 3] }}>${d.name
    .replace(/^Dr\. /, "")
    .split(" ")
    .map((x) => x[0])
    .join("")
    .slice(
      0,
      2,
    )}</div><div><h3>${d.name}</h3><small>${d.field} · ${d.city}</small></div></div>`;
}
function finder() {
  const f = filters;
  const docs = data.docs.filter(
    (d) =>
      [d.name, d.field, d.city]
        .join(" ")
        .toLowerCase()
        .includes((f.q || "").toLowerCase()) &&
      (!f.fee || d.fee <= +f.fee) &&
      (!f.years || d.years >= +f.years) &&
      ((!f.date && !f.time) ||
        data.days.some(
          (k) =>
            (!f.date || k === f.date) &&
            free(d.id, k).some((t) => !f.time || t === f.time),
        )),
  );
  return h`<h1>Find a doctor</h1><div className="filters">${[
    ["q", "Name, specialty, city"],
    ["fee", "Max fee (₹)"],
    ["years", "Min. experience"],
  ].map(
    ([k, p]) =>
      h`<input key=${k} aria-label=${p} placeholder=${p} type=${k === "q" ? "search" : "number"} min=${k === "q" ? undefined : 0} value=${f[k] || ""} onChange=${(
        e,
      ) => {
        f[k] = e.target.value;
        render();
      }}/>`,
  )}
 ${["date", "time"].map(
   (k) =>
     h`<select key=${k} aria-label=${k} value=${f[k] || ""} onChange=${(e) => {
       f[k] = e.target.value;
       render();
     }}><option value="">Any ${k}</option>${(k === "date" ? data.days : slots).map((t) => h`<option key=${t} value=${t}>${k === "date" ? fmt(t) : t}</option>`)}</select>`,
 )}</div>
 <div className="cards">${docs.map((d) => {
   const k = data.days.find(
     (x) =>
       (!f.date || x === f.date) &&
       free(d.id, x).some((t) => !f.time || t === f.time),
   );
   return h`<div key=${d.id} className="item">${identity(d)}<p>${d.degree} · ${d.years} years of experience</p><b>₹${d.fee} consultation</b><div className="sp"><small>${k ? "Next slot · " + fmt(k) + " at " + (f.time || free(d.id, k)[0]) : "No slots this week"}</small></div>${button(
     "View slots →",
     () => {
       selected = d;
       moving = null;
       day = k;
       time = f.time || null;
       render();
       scrollTo(0, 0);
     },
     "primary",
     !k,
   )}</div>`;
 })}</div>${!docs.length && "No doctors match. Try different filters."}`;
}
function schedule() {
  const own = data.me.role === "doctor",
    d = own ? data.me : selected;
  if (!data.days.includes(day)) day = data.days[0];
  return h`<h1>${own ? "Manage availability" : moving ? "Reschedule visit" : "Book an appointment"}</h1><div className="panel">${identity(d)}<p className="sp">${own ? "Select a time to block or reopen it. Booked slots are locked." : d.degree + " · ₹" + d.fee + " consultation · " + d.years + " years of experience"}</p>
 <div className="dates">${data.days.map((k) =>
   button(
     fmt(k),
     () => {
       day = k;
       time = null;
       render();
     },
     day === k ? "primary" : "",
   ),
 )}</div>
 <div className="times">${slots.map((t) => {
   const st = stateOf(d.id, day, t);
   return button(
     t + (st === "Open" ? "" : " · " + st),
     () => {
       if (own)
         act(
           "block",
           { date: day, time: t, closed: st === "Open" },
           "Schedule updated",
         );
       else {
         time = t;
         render();
       }
     },
     time === t ? "primary" : st === "Blocked" ? "blocked" : "",
     st !== "Open" && !(own && st === "Blocked"),
   );
 })}</div>
 <p className="sp">All times in IST · 30-minute visits</p>
 ${!own && h`<div className="rowx spread">${button("Back", () => go(tab))}${button(moving ? "Confirm change" : "Confirm booking", () => act(moving ? "move" : "book", { id: moving?.id, doctor: d.id, date: day, time }, moving ? "Appointment rescheduled" : "Appointment confirmed", "Appointments"), "primary", !time || stateOf(d.id, day, time) !== "Open")}</div>`}</div>`;
}
function visits() {
  const doc = data.me.role === "doctor",
    patient = data.me.role === "patient",
    list = data.visits.filter((a) => !filters.day || a.daystr === filters.day);
  return h`<h1>Appointments</h1><div className="rowx sp"><input aria-label="Filter appointment date" type="date" value=${filters.day || ""} onChange=${(
    e,
  ) => {
    filters.day = e.target.value;
    render();
  }}/>${button("All dates", () => go(tab))}</div>
 ${!list.length && h`<div className="panel">No appointments to show.</div>`}
 ${list.map((a) => {
   const assigned = data.docs.find((d) => d.id === a.doctor);
   return h`<div key=${a.id} className="panel rowx spread"><div><h3>${fmt(a.daystr)} · ${a.tm} IST</h3><small>#${a.id} · ${a.patientName} with ${a.doctorName}</small></div><span className="pill">${a.status}</span>
 ${
   a.status === "Booked" &&
   (doc
     ? button(
         "Mark completed",
         () => act("complete", { id: a.id }, "Visit completed"),
         "primary",
         new Date(a.daystr + "T" + a.tm + ":00+05:30").getTime() > data.now,
       )
     : h`<div className="rowx">${button(
         "Reschedule",
         () =>
           assigned
             ? selectDoc(assigned, a)
             : toast("Assigned doctor is currently unavailable."),
         "",
         !assigned,
       )}${button("Cancel", () => confirm("Cancel this appointment?") && act("cancel", { id: a.id }, "Appointment cancelled"), "muted")}</div>`)
 }</div>`;
 })}
 ${patient && h`<p>Online cancellation closes ${data.config.cutoff} minutes before the appointment. Contact the administrator for late changes.</p>`}
 ${!doc && !patient && h`<p>Patient cancellation cutoff is ${data.config.cutoff} minutes. Administrators may cancel or reschedule booked visits to resolve conflicts.</p>`}`;
}
function people() {
  const e = editor;
  return h`<div className="rowx spread"><h1>People</h1>${button(
    "+ Add user",
    () => {
      editor = { role: "doctor", active: 1 };
      render();
    },
    "primary",
  )}</div>
 ${
   e &&
   h`<form key=${e.id || "new"} className="panel" onSubmit=${form((b) => act("user", { ...b, id: e.id }, "User saved", "People"))}><h2>${e.id ? "Edit user" : "Add user"}</h2><div className="filters">
 ${input("Name", "name", "text", e.name)}${input("Email or phone", "email", "text", e.email)}
 <label>Role<select name="role" defaultValue=${e.role}>${["doctor", "patient", "admin"].map((r) => h`<option>${r}</option>`)}</select></label>
 ${!e.id && input("Initial password", "password", "password")}</div>
 <b>Doctor details</b> <small>(Specialty and location required for doctors)</small><div className="filters">${[
   ["Specialty", "field"],
   ["Location", "city"],
   ["Degree", "degree"],
   ["Fee", "fee"],
   ["Years", "years"],
 ].map(([k, n], i) =>
   h`<label key=${n}>${k}<input name=${n} type=${i > 2 ? "number" : "text"} defaultValue=${e[n] ?? ""} min=${i > 2 ? 0 : undefined} step=${i > 2 ? 1 : undefined} /></label>`,
 )}</div>
 <label><input name="active" type="checkbox" defaultChecked=${!!e.active}/> Active</label><div className="rowx form-actions"><button className="primary">Save user</button>${button("Close", () => go(tab))}</div></form>`
 }
 <div className="panel">${tbl(
   ["Name", "Contact", "Role", "Access", ""],
   data.users.map((u) => [
     u.name,
     u.email,
     u.role,
     u.active ? "Active" : "Inactive",
     u.id === data.me.id
       ? "You"
       : button("Edit", () => {
           editor = u;
           render();
           scrollTo(0, 0);
         }),
   ]),
 )}</div>`;
}
function download(name, txt) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF", txt], { type: "text/csv;charset=utf-8" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function reports() {
  const all = tab === "Overview",
    invalidRange = !all && range[0] && range[1] && range[0] > range[1],
    list = invalidRange
      ? []
      : data.visits.filter(
          (a) =>
            all ||
            ((!range[0] || a.daystr >= range[0]) &&
              (!range[1] || a.daystr <= range[1])),
        );
  const sanitize = (x) => (/^[\t\r=+@-]/.test(String(x ?? "")) ? "'" + x : x);
  const counts = (ls) =>
    ["Booked", "Completed", "Cancelled"].map((s) =>
      String(ls.filter((a) => a.status === s).length),
    );
  const rr = data.users
    .filter((u) => u.role === "doctor" || list.some((a) => a.doctor === u.id))
    .map((d) => {
      const v = list.filter((a) => a.doctor === d.id);
      const days = data.days.filter(
        (k) =>
          all || ((!range[0] || k >= range[0]) && (!range[1] || k <= range[1])),
      );
      const capacity =
        days.length * slots.length -
        data.blocks.filter((a) => a.doctor === d.id && days.includes(a.daystr))
          .length;
      return [
        d.name,
        ...counts(v),
        capacity
          ? Math.round(
              (v.filter(
                (a) => days.includes(a.daystr) && a.status !== "Cancelled",
              ).length /
                capacity) *
                100,
            ) + "%"
          : "—",
      ];
    });
  const cols = [
    "Doctor",
    "Booked",
    "Completed",
    "Cancelled",
    "Utilization (7 days)",
  ];
  return h`<h1>${all ? "Clinic overview" : "Reports"}</h1>
 ${
   !all &&
   h`<div className="rowx sp">${["From", "Through"].map(
     (s, i) =>
       h`<label key=${s}>${s}<input type="date" value=${range[i]} onChange=${(e) => {
         range[i] = e.target.value;
         render();
       }}/></label>`,
   )}
 ${button("Export CSV", () => download("Clinic-report.csv", csv([...rr, ["All", ...counts(list), ""]].map((row) => row.map(sanitize)), cols)), "", invalidRange)}${button("Print / PDF", () => window.print())}</div>`
 }
 ${invalidRange && h`<p className="warn" role="alert">Start date must be on or before end date.</p>`}
 <div className="cards">${counts(list).map((n, i) => h`<div key=${cols[i + 1]} className="item"><p>${cols[i + 1]}</p><h2>${n}</h2></div>`)}</div>
 <div className="panel"><h2>Doctor workload</h2>${tbl(cols, rr)}<small>Utilization counts reserved or completed slots out of unblocked slots for the next seven calendar days within your filter.</small></div>
 ${all && h`<form className="panel" onSubmit=${form((b) => act("settings", { cutoff: +b.cutoff, reminder: +b.reminder }, "Rules saved"))}><h2>Booking rules</h2><div className="split"><label>Minimum cancellation notice (minutes)<input name="cutoff" type="number" defaultValue=${data.config.cutoff} required min="0" max="10080" step="1" /></label><label>Reminder lead time (hours)<input name="reminder" type="number" defaultValue=${data.config.reminder} required min="0" max="10080" step="1" /></label></div><button className="primary">Save rules</button></form>`}`;
}
function testing() {
  return h`<h1>Unit & integration testing</h1><p>Set 5 · checkAvailability() and bookAppointment() · Isolated test data</p>
 <div className="rowx sp">${button(
   "Run tests",
   () => {
     rows = runTests();
     render();
   },
   "primary",
 )}${rows && button("Download CSV", () => download("Set-5-Results.csv", csv(rows)))}${rows && button("Print / PDF", () => window.print())}</div>
 ${rows && h`<h2>${rows.filter((r) => r[5] === "Pass").length} / 8 passed</h2>${["Unit tests", "Integration tests"].map((s, i) => h`<div className="panel"><h3>${s}</h3>${tbl(headers, i ? rows.slice(5) : rows.slice(0, 5))}</div>`)}`}`;
}
function content() {
  if (selected || tab === "Schedule") return schedule();
  if (tab === "Find doctors") return finder();
  if (tab === "Appointments") return visits();
  if (tab === "People") return people();
  if (tab === "Set 5") return testing();
  if (tab === "Inbox")
    return h`<h1>Inbox</h1>${!data.messages.length && "No updates yet."}${data.messages.map((a) => h`<div key=${a.id} className="item">${a.body}<br/><small>${new Date(a.stamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · ${a.sent}</small></div>`)}`;
  if (tab === "Account")
    return h`<h1>Account</h1><form className="panel" onSubmit=${form((b) => act("profile", b, "Profile updated"))}>${data.me.email} · ${data.me.role}${input("Display name", "name", "text", data.me.name)}<button className="primary">Update name</button></form>`;
  return reports();
}
function render() {
  root.render(h`<div>${data && h`<div className="bar"><header>${brand}<nav>${pages().map((t) => h`<button key=${t} type="button" className=${tab === t ? "sel" : ""} onClick=${() => go(t)}>${t}</button>`)}</nav>${button("Sign out", () => act("logout"))}</header></div>`}<main>${data ? h`<div key=${tab}><div className="rowx spread sp"><small>${data.me.name} · ${data.me.role}</small>${button("Refresh", () => act("state"), "link noprint")}</div>${content()}</div>` : login()}</main>
 <footer>Caretime · Online Doctor Appointment System · Local demo only · Use fictional data</footer>${msg && h`<div role="status" className="notice">${msg}</div>`}</div>`);
}
if (session && mode !== "reset") act("state");
else render();
