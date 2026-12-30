const doctors = [
  {
    name: "Dr. Meera Kapoor",
    field: "General Physician",
    fee: 500,
    initials: "MK",
    color: "#d2ede7",
  },
  {
    name: "Dr. Arjun Verma",
    field: "Cardiologist",
    fee: 800,
    initials: "AV",
    color: "#e2e6fb",
  },
  {
    name: "Dr. Riya Sen",
    field: "Dermatologist",
    fee: 650,
    initials: "RS",
    color: "#ffe6cf",
  },
];
const slots = [
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
];
function dayKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
function checkAvailability(
  calendar,
  doctor,
  date,
  time,
  now = new Date(),
  validDoctor = (id) => !!doctors[id],
) {
  if (
    !Array.isArray(calendar) ||
    !Number.isInteger(doctor) ||
    typeof validDoctor !== "function" ||
    !validDoctor(doctor) ||
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof time !== "string" ||
    !slots.includes(time) ||
    !(now instanceof Date) ||
    Number.isNaN(now.getTime())
  )
    return false;
  const start = new Date(date + "T" + time + ":00");
  const last = new Date(now);
  last.setDate(last.getDate() + 6);
  if (!(start > now) || dayKey(start) !== date || date > dayKey(last))
    return false;
  return !calendar.some(
    (a) => a.doctor === doctor && a.date === date && a.time === time,
  );
}
function bookAppointment(
  calendar,
  request,
  available = checkAvailability,
  now = new Date(),
) {
  if (!Array.isArray(calendar) || !request || typeof request !== "object")
    return "Invalid request";
  const { patient, doctor, date, time } = request;
  if (
    typeof patient !== "string" ||
    !patient.trim() ||
    patient.trim().length > 60
  )
    return "Invalid patient name";
  if (!available(calendar, doctor, date, time, now)) return "Slot unavailable";
  calendar.push({ patient: patient.trim(), doctor, date, time });
  return "Booked";
}
if (typeof module !== "undefined")
  module.exports = {
    doctors,
    slots,
    dayKey,
    checkAvailability,
    bookAppointment,
  };
