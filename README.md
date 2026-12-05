# AM Motors PDI Yard dashboard

This is the PDI yard dashboard for Calicut and Malappuram (stock, IBND, PDI plan, labour, deliveries, bookings, TVP and accessories), as a Cloudflare Pages website.
The page reads the reports straight from Google Drive through `_worker.js`, and it **refreshes by itself every 5 minutes**.

| File | What it is |
|---|---|
| `index.html` | The dashboard |
| `accessories.html` | A spare copy of the ACSRS accessories dashboard. It is used only when the Drive copy can't be read. |
| `_worker.js` | The server part. It serves the page and reads Google Drive at `/api/drive`. |
| `_headers` | Security and no-cache headers |

## Put it online (GitHub → Cloudflare Pages)

1. Create a GitHub repository, for example `pdi-yard`. Upload **all files from this zip** to the root of the repository. Do not put them in a sub-folder.
2. In Cloudflare, go to **Workers & Pages → Create → Pages → Connect to Git**, and pick the repository.
3. Set up the build:
   - **Framework preset:** None
   - **Build command:** leave it empty
   - **Build output directory:** `/`
4. Click **Save and Deploy**. The site opens at `https://<project>.pages.dev`.
5. Each later change you push to GitHub deploys again on its own.

## Getting the data from Google Drive

Choose **one** of the three ways below. The worker uses the first one that is set up.

### A. Public links (default, nothing to set)

1. In Google Drive, set every report to **Share → General access → Anyone with the link → Viewer**. This includes `ACSRS Accessories Dashboard.html`, the Delivery report Google Sheet, **TVP status** and **TVP stock**.
2. When you update a report, use **right-click → File information → Manage versions → Upload new version**. This keeps the same file ID.
3. If you upload a report as a new file instead, its ID changes. Then add a variable in Cloudflare (Settings → Variables) with the new ID or link:

| Variable | Report |
|---|---|
| `STOCK_FILE` | Stock report |
| `IBND_FILE` | IBND report |
| `PLAN_FILE` | Final plan report |
| `JOBCARD_FILE` | Job card work report |
| `DELIVERY_SHEET` | Delivery report (Google Sheet) |
| `DELIVERY_FILE` | Delivery report (Excel) |
| `HSRP_FILE` | HSRP report |
| `BOOKING_FILE` | Pending bookings |
| `INVOICE_FILE` | Sales invoices |
| `TVP_STATUS_FILE` | TVP status |
| `TVP_STOCK_FILE` | TVP stock |
| `ACC_FILE` | ACSRS Accessories Dashboard.html |

### B. Google API key (always finds the newest file in the folders)

1. In Google Cloud Console, enable the **Google Drive API** and create an **API key**. Restrict the key to the Drive API.
2. Share both Drive folders as **Anyone with the link → Viewer**.
3. In Cloudflare, add a secret variable `GOOGLE_API_KEY`.

### C. Service account (recommended: the files stay private)

1. In Google Cloud Console, enable the **Google Drive API**. Then create a **service account** and download its JSON key.
2. Share both Drive folders, the Delivery Google Sheet and the ACSRS file with the service account's e-mail address, as **Viewer**.
3. In Cloudflare, add a secret variable `GOOGLE_SERVICE_ACCOUNT` and paste the whole JSON key as its value.

With B or C, the newest file in each folder is picked by its name. You can upload new files as you like, with no IDs to update.

Optional folder variables:

| Variable | Default |
|---|---|
| `DRIVE_FOLDER_ID` | PDI reports folder |
| `DRIVE_FOLDER2_ID` | Bookings / invoices / TVP folder |
| `DRIVE_EXTRA_IDS` | Delivery Google Sheet and ACSRS file |

## Keep it private

The reports include customer names and phone numbers, so protect the site in one of these ways:

- **Cloudflare Access (best):** Zero Trust → Access → Applications → add `<project>.pages.dev`, and allow only your team's e-mails.
- **Simple password:** add a secret variable `SITE_PASSWORD`. The browser then asks for it; any user name works.

## Check it

- `https://<project>.pages.dev/api/health` shows which way of reading Drive is in use.
- `https://<project>.pages.dev/api/drive?list=1` lists the files the site can see.
- A message that a report "is not shared Anyone with the link" means that file needs the Viewer link sharing from way A.
