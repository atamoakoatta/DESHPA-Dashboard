/**
 * DESHPA — Tebra API Connection Test
 * Run: node server/test-connection.js
 *
 * Verifies your credentials work before launching the full dashboard.
 */

require("dotenv").config();
const soap = require("soap");

const WSDL = "https://webservice.kareo.com/services/soap/2.1/KareoServices.svc?wsdl";

async function testConnection() {
  console.log("🔌 Connecting to Tebra SOAP API...");

  if (!process.env.TEBRA_USERNAME) {
    console.error("❌  No credentials found. Copy .env.example → .env and fill in your Tebra credentials.");
    process.exit(1);
  }

  try {
    const client = await soap.createClientAsync(WSDL);
    console.log("✅  WSDL loaded successfully.");

    // Lightweight call: GetPractices (returns practice info only)
    const result = await client.GetPracticesAsync({
      request: {
        RequestHeader: {
          User: process.env.TEBRA_USERNAME,
          Password: process.env.TEBRA_PASSWORD,
          CustomerKey: process.env.TEBRA_CUSTOMER_KEY,
        },
        Filter: {},
        Fields: { PracticeName: true, PracticeId: true },
      },
    });

    const practices = result[0]?.GetPracticesResult?.Practices?.PracticeData ?? [];
    if (practices.length === 0) {
      console.warn("⚠️  Auth succeeded but no practices returned. Check permissions.");
    } else {
      console.log(`✅  Auth OK! Found ${practices.length} practice(s):`);
      practices.forEach((p) => console.log(`   - [${p.PracticeId}] ${p.PracticeName}`));
    }

    console.log("\n🚀  Ready to start the dashboard:  npm start");
  } catch (err) {
    console.error("❌  Connection failed:", err.message);
    if (err.message?.includes("401") || err.message?.includes("Invalid")) {
      console.error("   → Check your TEBRA_USERNAME, TEBRA_PASSWORD, and TEBRA_CUSTOMER_KEY.");
    }
    process.exit(1);
  }
}

testConnection();
