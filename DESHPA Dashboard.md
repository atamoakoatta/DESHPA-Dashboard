# DESHPA Billing Dashboard

A near real-time billing dashboard for **Destiny Helpers Psychiatric Associates (DESHPA)**, powered by the **Tebra SOAP API**. Built with Node.js and Express, it gives the billing team live visibility into appointments, insurance claims, check-in status, and payment summaries across both Newport News and Norfolk locations.

---

## What It Does

- Shows today's appointment schedule with check-in and no-show status
- Tracks insurance claim status (paid, pending, denied) by payer
- Displays month-to-date billing totals and copay collected
- Breaks down claim performance per insurance provider
- Auto-refreshes every 10 minutes from Tebra

---

## Architecture

```
Browser (public/index.html)
        ↕  REST/JSON
Node.js Server (tebra-api.js)
        ↕  SOAP/XML
Tebra API (webservice.kareo.com)
```

Tebra's API is SOAP-only and requires server-side authentication, so the Node.js layer acts as a secure proxy and converts SOAP responses into clean JSON for the dashboard.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, Chart.js |
| Backend | Node.js, Express |
| EHR Integration | Tebra SOAP API (via `soap` npm package) |
| Auth | Tebra Customer Key + Username + Password |
| Environment config | dotenv |

---

## Prerequisites

| Tool | Version | Purpose |
|---|---|---|
| Node.js | ≥ 18 | Runtime for the proxy server |
| npm | ≥ 9 | Package manager (comes with Node.js) |
| Tebra account | — | System Administrator access required |

---

## Project Structure

```
Dash_files/
├── public/
│   └── index.html          # Dashboard UI (served to browser)
├── tebra-api.js            # Node.js server + Tebra SOAP integration
├── test-connection.js      # Script to verify Tebra credentials
├── package.json            # Project config and npm scripts
├── .env.example            # Credential template
├── .env                    # Your actual credentials (never commit this)
└── README.md               # This file
```

---

## Setup & Installation

### Step 1 — Clone or download the project

If using Git:
```bash
git clone https://github.com/YOUR_USERNAME/deshpa-dashboard.git
cd deshpa-dashboard
```

Or navigate to your downloaded folder:
```bash
cd "/Users/yourname/Documents/DESHPA_Dashboard /Dash_files"
```

> **Mac tip:** If the path has spaces, wrap the whole path in quotes.

---

### Step 2 — Install dependencies

```bash
npm install
```

**What this does:** Downloads all required Node.js packages (`express`, `soap`, `dotenv`, `cors`) listed in `package.json` into a `node_modules` folder. Only needs to run once.

---

### Step 3 — Configure your Tebra credentials

Copy the credentials template:
```bash
cp .env.example .env
```

Open and fill in your credentials:
```bash
open -e .env
```

Add your values:
```
TEBRA_USERNAME=your_login_email@deshpa.org
TEBRA_PASSWORD=your_tebra_password
TEBRA_CUSTOMER_KEY=your_customer_key_here
PORT=3000
```

**What this does:** Creates a `.env` file that stores your Tebra credentials securely on your machine. The server reads these at startup. Never commit this file to GitHub.

> **Where to get the Customer Key:** Log into Tebra → Help → Get Customer Key

---

### Step 4 — Enable API permissions in Tebra

Before the API will accept requests, a System Administrator must enable web services access:

1. Log into Tebra
2. Go to **Settings → User Accounts**
3. Click the user account that will run the API
4. Under **Permissions**, check **Full Control** for **EHRs and API**
5. Save

**What this does:** Tebra blocks API access by default. This permission grants your account the ability to read and query practice data via the SOAP API.

---

### Step 5 — Test the Tebra connection

```bash
npm run test:api
```

**What this does:** Makes a lightweight call to Tebra's SOAP API (`GetPractices`) using your credentials to confirm authentication works before starting the full server.

**Expected output:**
```
🔌 Connecting to Tebra SOAP API...
✅  WSDL loaded successfully.
✅  Auth OK! Found 1 practice(s):
   - Destiny Helpers Psychiatric Associates
```

**If you see an error:**
- `InternalServiceFault` → API permission not yet enabled in Tebra (see Step 4)
- `401` or `Invalid` → Check username, password, and customer key in `.env`
- `ENOTFOUND` → Check your internet connection

---

### Step 6 — Start the dashboard server

```bash
npm start
```

**What this does:** Starts the Express server which connects to Tebra, exposes REST endpoints, and serves the dashboard HTML to your browser.

**Expected output:**
```
✅  DESHPA dashboard server running → http://localhost:3000
   Auth mode: LIVE (Tebra)
```

---

### Step 7 — Open the dashboard

Open your browser and go to:
```
http://localhost:3000
```

The dashboard loads and pulls live data from Tebra. It auto-refreshes every 10 minutes.

> If you see a yellow **Demo mode** banner, your Tebra credentials are not yet active. Complete Steps 4 and 5 first.

---

## API Endpoints

These are the REST endpoints the dashboard calls internally:

| Endpoint | Tebra SOAP Method | What it returns |
|---|---|---|
| `GET /api/appointments/today` | `GetAppointments` | Today's schedule, check-in status, copay |
| `GET /api/claims` | `GetCharges` | Month-to-date claims, filterable by status |
| `GET /api/billing/summary` | `GetCharges` + `GetTransactions` | MTD totals and payer breakdown |
| `GET /api/checkin/status` | `GetAppointments` | Check-in counts and copay collected |

---

## Sharing With Your Team (Same Office Network)

Find your machine's local IP address:
```bash
ipconfig getifaddr en0
```

Share this URL with billing staff on the same Wi-Fi (replace with your actual IP):
```
http://192.168.1.XX:3000
```

> Keep your terminal window open — closing it stops the server.

---

## Keeping the Server Running After Restart

By default the server stops when you close Terminal. To run it permanently in the background:

```bash
npm install -g pm2
pm2 start tebra-api.js --name deshpa-dashboard
pm2 save
pm2 startup
```

**What this does:** `pm2` is a process manager that runs Node.js apps in the background and automatically restarts them after a reboot. After running these commands, the dashboard will be available at `http://localhost:3000` whenever your Mac is on, with no terminal needed.

---

## After Every Restart (Without pm2)

If you're not using pm2, run these three commands after each restart:

```bash
# 1. Navigate to project folder
cd "/Users/yourname/Documents/DESHPA_Dashboard /Dash_files"

# 2. Start the server
npm start

# 3. Open browser
# http://localhost:3000
```

---

## Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `Cannot GET /` | `index.html` not in `public/` folder | Run `mkdir public && mv index.html public/` |
| `EADDRINUSE: port 3000` | Server already running in background | Run `lsof -ti:3000 \| xargs kill -9` then `npm start` |
| `ENOENT: package.json not found` | Terminal not in project folder | Run `cd` with the correct project path |
| `InternalServiceFault` | API permission not enabled in Tebra | Settings → User Accounts → Full Control for EHRs and API |
| `401 Unauthorized` | Wrong credentials in `.env` | Double-check username, password, and customer key |
| Dashboard shows Demo mode | Tebra auth failing | Run `npm run test:api` to diagnose |

---

## Security Notes

- **Never commit `.env`** to GitHub — it contains your Tebra credentials
- The `.gitignore` file excludes `.env` and `node_modules` automatically
- If your Customer Key is ever exposed, contact Tebra support immediately to regenerate it
- For cloud deployment with patient data (PHI), use a HIPAA-eligible host (AWS or Azure) that will sign a Business Associate Agreement (BAA)

---

## Deployment Options

| Option | HIPAA BAA | Cost | Best For |
|---|---|---|---|
| Local machine | N/A (stays internal) | Free | Single office, internal use |
| Railway | ❌ No | ~$5/mo | Quick cloud access |
| Render | ❌ No | Free–$7/mo | Easy cloud hosting |
| AWS / Azure | ✅ Yes | $13+/mo | Production with PHI |

---

## Tebra Resources

- [Get Customer Key](https://helpme.tebra.com/Tebra_PM/01_Configure_System/Customer_Key/Get_Customer_Key)
- [SOAP API User Guide](https://helpme.tebra.com/Tebra_PM/12_API_and_Integration/01_Get_Started_with_Tebra_API_Integration/Tebra_API_Integration_User_Guide)
- [API & Integration Help Center](https://helpme.tebra.com/Tebra_PM/12_API_and_Integration)
- [Tebra Customer Care](https://helpme.tebra.com/Contact_Us/Customer_Care_Center)

---

## License

Internal use only — DESHPA / Destiny Helpers Psychiatric Associates.