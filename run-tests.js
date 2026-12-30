const fs = require("node:fs"),
  path = require("node:path");
const source = ["booking.js", "tests.js"]
  .map((f) => fs.readFileSync(path.join(__dirname, f), "utf8"))
  .join("\n");
const { rows, report } = require("node:vm").runInNewContext(
  source + "\nconst rows=runTests();({rows,report:csv(rows)})",
);
console.table(rows);
fs.writeFileSync(path.join(__dirname, "Set-5-Results.csv"), "\ufeff" + report);
if (rows.some((r) => r[5] !== "Pass")) process.exitCode = 1;
