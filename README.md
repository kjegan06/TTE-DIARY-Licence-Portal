# TTE DIARY Licence Management Portal

A professional, responsive **GitHub Pages-ready prototype** for managing TTE DIARY customer licence records.

## Included

- Admin dashboard with total customers, active, expired and revoked metrics.
- Licence expiry report with upcoming renewal visibility.
- Customer registration for USER NAME, PF NUMBER, mobile number, licence type, activation date and expiry date.
- Browser-generated unique demo licence codes for 30 days, 6 months, 1 year and Lifetime.
- Search by customer name, PF number, mobile number or licence code.
- Status filters, detail view, renewal and revoke actions.
- Browser print dialog for print-friendly licence receipts.
- CSV export.
- Responsive orange-and-white TTE DIARY interface.
- Honest security boundary notes throughout the UI.

## Run locally

No build tool or backend is required. Open `index.html` in a browser, or serve the folder with any static server:

```bash
python3 -m http.server 3000
```

Then open `http://localhost:3000`.

## Publish on GitHub Pages

1. Create a new GitHub repository. Keep it **Private** unless you intentionally want the portal publicly visible.
2. Upload `index.html`, `styles.css`, `app.js`, `manus-routes.json`, and this README to the repository root.
3. Commit to the `main` branch.
4. In GitHub, open **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Choose branch **main** and folder **/ (root)**, then press **Save**.
7. Wait for the Pages deployment to complete. GitHub will show the site URL in the Pages settings.

GitHub Pages serves this project as static files only. Do not add secrets, API keys or admin passwords to this repository.

## Demo data and storage

The initial dashboard uses sample records so the prototype is immediately useful. New records and changes are stored in the browser's `localStorage` under `tte-diary-licence-records-v1`. This means data is device/browser-specific and can be cleared by the user. Use **Export CSV** before clearing browser data.

## Security boundary — important

This prototype does **not** claim to provide:

- Secure administrator authentication or authorization.
- Server-side licence-code generation or uniqueness guarantees.
- Permanent PF number locking.
- One-device activation or device binding.
- Secure offline licence enforcement.
- Tamper-proof licence codes.
- Trusted revocation that an Android app must obey.
- Audit logs or multi-admin concurrency control.

For production, keep the GitHub Pages front end as a UI layer and add a trusted API/database plus Android integration. The production design should include authenticated admin endpoints, server-side code generation, audit history, revocation checks, rate limiting, TLS, secure Android token handling and a clear offline policy.

## Android source preservation

The uploaded Android source archive was inspected before this portal was created. The original archive and Android project were not modified and are not included in this portal repository.
