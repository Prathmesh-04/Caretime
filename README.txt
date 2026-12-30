CARETIME | Online Doctor Appointment System
Local academic demo. Use fictional data only. Keep this server on your own laptop.

1. Extract the complete ZIP to a short path, e.g. C:\Caretime.
2. Install Node.js 24 LTS if needed. Dependencies are included.
3. Windows: double-click START.bat. Or open Terminal in this folder and run node server.js
4. Open http://127.0.0.1:3000 and keep the terminal open. Ctrl+C stops it.
Do not open index.html directly. If port 3000 is busy, stop the other process.
If dependencies are missing, run npm ci from this folder with internet access.

VIVA DEMO
Choose Patient, Doctor or Admin directly on the sign-in page.
Accounts: patient@demo.test, doctor@demo.test (Meera), doctor1@demo.test (Arjun),
doctor2@demo.test (Riya), admin@demo.test. All use Demo@123 on first run.
Patient: search Meera, pick tomorrow, confirm and check Appointments and Inbox.
Doctor: sign in, inspect appointment, block a different slot in Schedule. Click again to open.
Only started appointments can be marked completed. Refresh to see another user's changes.
Admin: People manages users, roles, doctors and deactivation. Resolve active appointments
before deactivation. Use Appointments to resolve conflicts. Reports has dates, CSV and print.
Patient: reschedule to another slot or cancel. Default patient cancellation cutoff is 120 minutes.
Slot times are fixed 30-minute intervals, India time. The calendar covers today and six more days.

SET 5
Open Set 5 > Run tests. Print to PDF or download CSV. TC01-05 are isolated unit tests.
TC06-08 integrate the actual availability and booking functions. The five unit tests use
fixtures and stubs. The tests do not touch your bookings. See Set-5-Results.csv.
Terminal: npm test also checks the HTTP API with a separate temporary SQLite database.
booking.js contains checkAvailability and bookAppointment. tests.js contains the cases.
server.js handles Express routes and JWT sessions. db.js creates tables and seed users.
public/app.js contains the React UI with HTM. Bootstrap and other dependencies run locally.

DATABASE AND NOTIFICATIONS
SQLite is automatic with Node 24. Data remains in clinic.sqlite. To reset demo data,
stop the server and move that file to a backup folder, then restart. Sessions expire after
six hours or a server restart unless a stable JWT_SECRET is provided.
Optional MySQL 8: create a separate empty database named caretime, give a dedicated user
access to that database and create a .env file in this folder with:
MYSQL_URL=mysql://username:password@127.0.0.1:3306/caretime
The tables are created on startup. SQLite data is not transferred. Use one server instance.
Optional email and reset links require SMTP. Add these settings to .env with your own values:
SMTP_URL=smtps://username:password@smtp.example.com:465
MAIL_FROM=clinic@example.com
BASE_URL=http://127.0.0.1:3000
URL-encode special characters in connection strings. Never submit .env or patient databases.
Without SMTP, messages appear only in Inbox. Phone-only accounts have no email recovery.
Reminder checks run every minute while the server runs. Default lead time is 24 hours.
No SMS provider, payments, video consultations or external EHR connections are included.
This local demo has known credentials and HTTP loopback. It is not a production medical system.
