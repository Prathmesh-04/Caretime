function runTests() {
  const now = new Date(2030, 0, 1, 8);
  const req = { patient: "Asha", doctor: 0, date: "2030-01-02", time: "10:00" };
  const check = (db, time = req.time) =>
    checkAvailability(db, 0, req.date, time, now);
  const book = (db, r = req) => bookAppointment(db, r, checkAvailability, now);
  const details = "Meera, 02 Jan 2030, 10:00";
  const cases = [
    ["checkAvailability", details + " free", "true", () => check([])],
    ["checkAvailability", details + " booked", "false", () => check([req])],
    [
      "checkAvailability",
      "Invalid time 25:00",
      "false",
      () => check([], "25:00"),
    ],
    [
      "bookAppointment",
      "Asha, available stub",
      "Booked / 1 record",
      () => {
        const db = [];
        return (
          bookAppointment(db, req, () => true, now) +
          " / " +
          db.length +
          " record"
        );
      },
    ],
    [
      "bookAppointment",
      "Blank patient name",
      "Invalid patient name",
      () => bookAppointment([], { ...req, patient: " " }, () => true, now),
    ],
    [
      "Check + book",
      details + ", Asha",
      "true → Booked",
      () => {
        const db = [];
        return check(db) + " → " + book(db);
      },
    ],
    [
      "Duplicate booking",
      "Asha then Ravi, same slot",
      "Booked → Slot unavailable / 1 record",
      () => {
        const db = [];
        return (
          book(db) +
          " → " +
          book(db, { ...req, patient: "Ravi" }) +
          " / " +
          db.length +
          " record"
        );
      },
    ],
    [
      "Book + recheck",
      "Asha, then check same slot",
      "Booked → false",
      () => {
        const db = [];
        return book(db) + " → " + check(db);
      },
    ],
  ];
  return cases.map(([fn, input, expected, execute], i) => {
    let actual;
    try {
      actual = String(execute());
    } catch (error) {
      actual = error.message;
    }
    return [
      "TC0" + (i + 1),
      fn,
      input,
      expected,
      actual,
      expected === actual ? "Pass" : "Fail",
    ];
  });
}
const headers = [
  "Test ID",
  "Function",
  "Input",
  "Expected output",
  "Actual output",
  "Status",
];
function csv(rows, head = headers) {
  return [head, ...rows]
    .map((row) =>
      row.map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
}
