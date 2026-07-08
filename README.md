# DESHPA Billing Dashboard — Tebra Integration

Real-time billing dashboard for DESHPA (Destiny Helpers Psychiatric Associates) powered by the Tebra SOAP API.

---

## Architecture

```
Browser (index.html)
     ↕  REST (JSON)
Node.js Server (tebra-api.js)   ← runs on your machine or a server
     ↕  SOAP/XML
Tebra API  (webservice.kareo.com)
```

Tebra's API is **SOAP-only** and requires authentication on every call, so it cannot be called directly from a browser. The Node.js layer acts as a secure proxy and converts SOAP responses to clean JSON.

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | ≥ 18 | Runtime for the proxy server |
| npm | ≥ 9 | Package manager |
| Tebra account | — | System Administrator access required |

---

## Setup

### 1. Get your Tebra credentials
Inside the Tebra desktop app:
- Go to **Help → Get Customer Key**
- Copy the **Customer Key** (account-level, same for all users)
- You'll also need a **System Administrator** username + password

### 2. Install dependencies
```bash
cd deshpa-dashboard
npm install
```

### 3. Configure credentials
```bash
cp .env.example .env
# Edit .env with your actual Tebra credentials
```

### 4. Test the connection
```bash
npm run test:api
# Should print: ✅ Auth OK! Found 1 practice(s): DESHPA
```

### 5. Start the dashboard
```bash
npm start
# Open: http://localhost:3000
```

---

## API Endpoints

| Endpoint | Tebra Method | Data |
|----------|-------------|------|
| `GET /api/appointments/today` | `GetAppointments` | Today's schedule, status, copay |
| `GET /api/claims?status=Pending` | `GetCharges` | MTD claims with optional status filter |
| `GET /api/billing/summary` | `GetCharges` + `GetTransactions` | MTD totals, payer breakdown |
| `GET /api/checkin/status` | `GetAppointments` | Check-in counts, copay collected |

---

## Refresh Rate

The dashboard auto-refreshes every **10 minutes**. Tebra recommends polling at 5–15 minute intervals. You can change this in `public/index.html`:

```js
setInterval(loadAll, 10 * 60 * 1000); // change 10 to 5 for 5-minute refresh
```

---

## Deployment Options (see below for details)

| Option | Best for | Cost |
|--------|----------|------|
| **Local machine** | Internal use, single office | Free |
| **Railway** | Easy cloud hosting | ~$5/mo |
| **Render** | Free tier available | Free–$7/mo |
| **AWS EC2 / DigitalOcean** | Full control, HIPAA eligible | $6–$20/mo |
| **Azure App Service** | HIPAA BAA available | $13+/mo |

> ⚠️ **HIPAA Note**: If this dashboard displays PHI (patient names, dates of service), the hosting provider must sign a **Business Associate Agreement (BAA)**. AWS, Azure, and Google Cloud all offer BAAs. Railway and Render do not.

---

## Deployment: Railway (Quickest)

```bash
npm install -g @railway/cli
railway login
railway init
railway up
railway variables set TEBRA_USERNAME=... TEBRA_PASSWORD=... TEBRA_CUSTOMER_KEY=...
```

## Deployment: Render

1. Push this repo to GitHub
2. New Web Service → connect repo
3. Build command: `npm install`
4. Start command: `node server/tebra-api.js`
5. Add environment variables in the Render dashboard

## Deployment: Local network (simplest for internal use)

```bash
# Change PORT in .env to 80 (or use a reverse proxy like nginx)
PORT=3000 npm start
# Share http://YOUR-MACHINE-IP:3000 with staff on the same network
```

---

## Tebra Resources

- [Get Customer Key](https://helpme.tebra.com/Tebra_PM/01_Configure_System/Customer_Key/Get_Customer_Key)
- [SOAP API User Guide](https://helpme.tebra.com/Tebra_PM/12_API_and_Integration/01_Get_Started_with_Tebra_API_Integration/Tebra_API_Integration_User_Guide)
- [API Technical Guide PDF](https://kareocustomertraining.s3.amazonaws.com/Help%20Center/Guides/Tebra%20API%20Integration%20Technical%20Guide.pdf)
- [API FAQs](https://helpme.tebra.com/Tebra_PM/12_API_and_Integration)
- [Customer Care Center](https://helpme.tebra.com/Contact_Us/Customer_Care_Center) — for SOAP-side API support
