# Deploying Audio Transcript Generator to Cloudflare

This guide explains how to deploy this full-stack application (Vite + Express + Gemini API) to **Cloudflare** using **Cloudflare Pages** and **Cloudflare Workers**.

---

## Prerequisite: Exporting from Google AI Studio

To get your code onto GitHub or your local machine:
1. Open the **Settings Menu** in the Google AI Studio sidebar.
2. Select **Export to GitHub** or **Download as ZIP**.
3. If exporting to GitHub, create a new repository and push this codebase to it.

---

## Deployment Architecture

Since Cloudflare Workers run on a serverless V8 isolate rather than a full Node.js container, we have two deployment strategies depending on your preference:

### Option A: Cloudflare Pages + Cloudflare Worker (Recommended)
1. **Frontend (Vite SPA):** Hosted on **Cloudflare Pages** (perfect for lightning-fast global static delivery).
2. **Backend (Express API):** Run as a serverless **Cloudflare Worker** using `wrangler`, or converted to a lightweight Cloudflare-compatible server (like **Hono**).

### Option B: Unified Cloudflare Pages with Functions (Full-Stack)
You can build the Vite app and place API endpoints directly under the `/functions/api/` directory using Cloudflare Pages Functions.

---

## Step-by-Step Guide: Cloudflare Pages + Workers

### 1. Preparing the Backend for Cloudflare Workers
Because standard Node.js Express servers require container layers (like Docker/Cloud Run), deploying Node Express to Cloudflare Workers requires a adapter like `@fastly/js-compute` or converting the server to use a Cloudflare-native framework like **Hono**.

To adapt the existing `server.ts` to Cloudflare Workers natively:
1. Install wrangler CLI:
   ```bash
   npm install -g wrangler
   ```
2. Create a `wrangler.toml` file in your project root:
   ```toml
   name = "transcript-backend"
   main = "server.ts"
   compatibility_date = "2026-07-20"
   node_compat = true

   [vars]
   # Add non-sensitive config variables here
   ```

3. Set your Gemini API key securely in Cloudflare:
   ```bash
   wrangler secret put GEMINI_API_KEY
   ```
   *(Paste your actual Gemini API key when prompted)*

4. Deploy the backend worker:
   ```bash
   wrangler deploy
   ```
   This will output a Worker URL, for example: `https://transcript-backend.cloudage.workers.dev`

### 2. Preparing the Frontend for Cloudflare Pages
1. Build the Vite production bundle locally or in CI:
   ```bash
   npm run build
   ```
2. Log in to your Cloudflare Dashboard.
3. Navigate to **Workers & Pages** > **Create application** > **Pages** > **Connect to Git**.
4. Select your GitHub repository.
5. Configure the Build settings:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
6. Add an environment variable in the Pages settings:
   - `VITE_API_URL` pointing to your deployed Worker URL: `https://transcript-backend.cloudage.workers.dev`
7. Click **Save and Deploy**.

---

## Native Alternative: Cloud Run Deployment (Single-Click)
Google AI Studio offers a **direct, single-click deployment to Google Cloud Run** which natively hosts containerized full-stack Node.js servers (such as this Express backend + Vite app). 

If you prefer to keep server environments simple and containerized without needing to refactor Node.js dependencies for serverless V8 isolates:
1. Click **Deploy** in the top-right corner of Google AI Studio.
2. Select your Google Cloud Billing account.
3. The platform will automatically containerize and deploy your application to a production-ready Cloud Run URL instantly.
