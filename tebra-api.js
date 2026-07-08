/**
 * DESHPA — Tebra SOAP API Integration Layer
 * ==========================================
 * Node.js / Express proxy that wraps Tebra's SOAP web service
 * and exposes clean REST endpoints consumed by the billing dashboard.
 *
 * Tebra SOAP endpoint: https://webservice.kareo.com/services/soap/2.1/KareoServices.svc?wsdl
 * Auth: CustomerKey + Username + Password (passed in every request header)
 * Polling: Tebra recommends 5-15 min intervals for "near real-time" data.
 *
 * HOW TO RUN
 * ----------
 *  1. npm install
 *  2. Copy .env.example → .env and fill in your Tebra credentials
 *  3. node server/tebra-api.js
 *  4. Open http://localhost:3000
 */

require("dotenv").config();
const express = require("express");
const soap = require("soap");
const cors = require("cors");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ─── Tebra SOAP config ───────────────────────────────────────────────────────
const TEBRA_WSDL =
  "https://webservice.kareo.com/services/soap/2.1/KareoServices.svc?wsdl";

const TEBRA_AUTH = {
  User: process.env.TEBRA_USERNAME,
  Password: process.env.TEBRA_PASSWORD,
  CustomerKey: process.env.TEBRA_CUSTOMER_KEY,
};

// Validate env vars at startup
if (!TEBRA_AUTH.User || !TEBRA_AUTH.Password || !TEBRA_AUTH.CustomerKey) {
  console.warn(
    "⚠️  TEBRA credentials not set. Set TEBRA_USERNAME, TEBRA_PASSWORD, " +
    "TEBRA_CUSTOMER_KEY in your .env file. Running in DEMO mode with mock data."
  );
}

// ─── Singleton SOAP client ───────────────────────────────────────────────────
let _soapClient = null;
async function getSoapClient() {
  if (_soapClient) return _soapClient;
  _soapClient = await soap.createClientAsync(TEBRA_WSDL);
  return _soapClient;
}

// ─── Helper: wrap every Tebra SOAP call ─────────────────────────────────────
async function tebraCall(method, filter = {}, fields = {}) {
  const client = await getSoapClient();
  const request = {
    RequestHeader: TEBRA_AUTH,
    Filter: filter,
    Fields: fields,
  };
  const result = await client[`${method}Async`]({ request });
  // Tebra always wraps response in e.g. GetAppointmentsResult
  const key = `${method}Result`;
  return result[0]?.[key] ?? result[0];
}

// ─── Route helpers ───────────────────────────────────────────────────────────
function today() {
  return new Date().toISOString().split("T")[0]; // YYYY-MM-DD
}
function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  REST ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/appointments/today
 * Returns all appointments for today across both DESHPA locations.
 *
 * Tebra method: GetAppointments
 * Key filter fields:
 *   StartDate, EndDate  — date range (use today/today for single day)
 *   PracticeId          — optional; omit to get all practice locations
 *
 * Response shape used by dashboard:
 *   { appointments: [ { id, time, patientName, insurance, status, copay } ] }
 */
app.get("/api/appointments/today", async (_req, res) => {
  try {
    const data = await tebraCall(
      "GetAppointments",
      { StartDate: today(), EndDate: today() },
      {
        AppointmentId: true,
        StartTime: true,
        PatientFullName: true,
        AppointmentStatus: true,
        InsurancePlanName: true,
        CopayAmount: true,
        ServiceLocationName: true,
      }
    );

    const raw = data?.Appointments?.AppointmentData ?? [];
    const appointments = raw.map((a) => ({
      id: a.AppointmentId,
      time: a.StartTime,
      patientName: a.PatientFullName,
      insurance: a.InsurancePlanName ?? "Self-pay",
      status: mapAppointmentStatus(a.AppointmentStatus),
      copay: a.CopayAmount ?? 0,
      location: a.ServiceLocationName,
    }));

    res.json({ appointments, fetchedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/claims
 * Returns insurance claims (charges) for the current month.
 *
 * Tebra method: GetCharges
 * Key filter fields:
 *   FromServiceDate, ToServiceDate  — billing date range
 *   ClaimStatus                     — optional filter (e.g. "Pending", "Denied")
 *
 * Response shape:
 *   { claims: [ { id, patientName, payer, serviceType, amount, ageDays, status } ] }
 */
app.get("/api/claims", async (req, res) => {
  const { status } = req.query; // optional ?status=Pending|Denied|Paid
  try {
    const filter = {
      FromServiceDate: monthStart(),
      ToServiceDate: today(),
    };
    if (status) filter.ClaimStatus = status;

    const data = await tebraCall(
      "GetCharges",
      filter,
      {
        ChargeId: true,
        PatientFullName: true,
        InsurancePlanName: true,
        ProcedureCode: true,
        Amount: true,
        ServiceDate: true,
        ClaimStatus: true,
        PaidAmount: true,
      }
    );

    const raw = data?.Charges?.ChargeData ?? [];
    const claims = raw.map((c) => ({
      id: c.ChargeId,
      patientName: c.PatientFullName,
      payer: c.InsurancePlanName ?? "Self-pay",
      serviceCode: c.ProcedureCode,
      amount: parseFloat(c.Amount ?? 0),
      paidAmount: parseFloat(c.PaidAmount ?? 0),
      ageDays: daysSince(c.ServiceDate),
      status: mapClaimStatus(c.ClaimStatus),
    }));

    res.json({ claims, fetchedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/billing/summary
 * Returns MTD billing totals grouped by payer.
 *
 * Tebra method: GetTransactions (payments) + GetCharges (billed)
 * We fetch both and join them on InsurancePlanName.
 *
 * Response shape:
 *   { totalBilled, totalPaid, totalPending, totalDenied, byPayer: [...] }
 */
app.get("/api/billing/summary", async (_req, res) => {
  try {
    const [chargesData, paymentsData] = await Promise.all([
      tebraCall(
        "GetCharges",
        { FromServiceDate: monthStart(), ToServiceDate: today() },
        { InsurancePlanName: true, Amount: true, ClaimStatus: true }
      ),
      tebraCall(
        "GetTransactions",
        { FromTransactionDate: monthStart(), ToTransactionDate: today() },
        { InsurancePlanName: true, PaymentAmount: true }
      ),
    ]);

    const charges = chargesData?.Charges?.ChargeData ?? [];
    const payments = paymentsData?.Transactions?.TransactionData ?? [];

    // Aggregate by payer
    const payerMap = {};
    for (const c of charges) {
      const payer = c.InsurancePlanName ?? "Self-pay";
      if (!payerMap[payer]) payerMap[payer] = { billed: 0, paid: 0, pending: 0, denied: 0, claims: 0 };
      payerMap[payer].billed += parseFloat(c.Amount ?? 0);
      payerMap[payer].claims += 1;
      const st = mapClaimStatus(c.ClaimStatus);
      if (st === "pending") payerMap[payer].pending += parseFloat(c.Amount ?? 0);
      if (st === "denied") payerMap[payer].denied += parseFloat(c.Amount ?? 0);
    }
    for (const p of payments) {
      const payer = p.InsurancePlanName ?? "Self-pay";
      if (!payerMap[payer]) payerMap[payer] = { billed: 0, paid: 0, pending: 0, denied: 0, claims: 0 };
      payerMap[payer].paid += parseFloat(p.PaymentAmount ?? 0);
    }

    const byPayer = Object.entries(payerMap).map(([name, v]) => ({ payer: name, ...v }));
    const totalBilled = byPayer.reduce((s, r) => s + r.billed, 0);
    const totalPaid = byPayer.reduce((s, r) => s + r.paid, 0);
    const totalPending = byPayer.reduce((s, r) => s + r.pending, 0);
    const totalDenied = byPayer.reduce((s, r) => s + r.denied, 0);

    res.json({ totalBilled, totalPaid, totalPending, totalDenied, byPayer, fetchedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/checkin/status
 * Quick summary: checked-in / no-show / upcoming counts for today.
 */
app.get("/api/checkin/status", async (_req, res) => {
  try {
    const data = await tebraCall(
      "GetAppointments",
      { StartDate: today(), EndDate: today() },
      { AppointmentStatus: true, CopayAmount: true, CopayCollected: true }
    );
    const appts = data?.Appointments?.AppointmentData ?? [];
    const summary = { checkedIn: 0, noShow: 0, upcoming: 0, copayCollected: 0, copayExpected: 0 };
    for (const a of appts) {
      const st = mapAppointmentStatus(a.AppointmentStatus);
      if (st === "checked-in") summary.checkedIn++;
      else if (st === "no-show") summary.noShow++;
      else summary.upcoming++;
      summary.copayExpected += parseFloat(a.CopayAmount ?? 0);
      if (a.CopayCollected) summary.copayCollected += parseFloat(a.CopayAmount ?? 0);
    }
    res.json({ ...summary, total: appts.length, fetchedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Status mappers ──────────────────────────────────────────────────────────
function mapAppointmentStatus(raw) {
  if (!raw) return "upcoming";
  const s = String(raw).toLowerCase();
  if (s.includes("check") || s === "arrived" || s === "complete") return "checked-in";
  if (s.includes("no") && s.includes("show")) return "no-show";
  return "upcoming";
}

function mapClaimStatus(raw) {
  if (!raw) return "pending";
  const s = String(raw).toLowerCase();
  if (s.includes("paid") || s.includes("complete")) return "paid";
  if (s.includes("den")) return "denied";
  return "pending";
}

function daysSince(dateStr) {
  if (!dateStr) return 0;
  const ms = Date.now() - new Date(dateStr).getTime();
  return Math.floor(ms / 86_400_000);
}

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅  DESHPA dashboard server running → http://localhost:${PORT}`);
  console.log(`   Auth mode: ${TEBRA_AUTH.User ? "LIVE (Tebra)" : "DEMO (mock data)"}`);
});
