const STORAGE_KEY = "tte-diary-licence-records-v1";
const PAGE_LABELS = { dashboard: "Dashboard", licences: "Licence register", customers: "Customers" };
const DAY_MS = 24 * 60 * 60 * 1000;
const SUPABASE_URL = "https://uuuxyirpwoeuydwhtwdt.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_6o9VI_2A6L-QZN58ch2xog_25A7FE_g";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const state = {
  records: [],
  currentRecordId: null,
  toastTimer: null,
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function pad(value) { return String(value).padStart(2, "0"); }
function localDateString(date = new Date()) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
function parseDate(value) { return value ? new Date(`${value}T12:00:00`) : null; }
function formatDate(value, options = { day: "2-digit", month: "short", year: "numeric" }) { const date = parseDate(value); return date ? date.toLocaleDateString("en-IN", options) : "—"; }
function formatShortDate(value) { return formatDate(value, { day: "2-digit", month: "short" }); }
function todayStart() { const date = parseDate(localDateString()); return date.getTime(); }
function daysUntil(value) { const date = parseDate(value); return date ? Math.round((date.getTime() - todayStart()) / DAY_MS) : null; }
function getInitials(name) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "TD"; }
function escapeHtml(value = "") { return String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char])); }
function uid() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }

function addPeriod(date, type) {
  const next = new Date(date);
  if (type === "30 days") next.setDate(next.getDate() + 30);
  if (type === "6 months") next.setMonth(next.getMonth() + 6);
  if (type === "1 year") next.setFullYear(next.getFullYear() + 1);
  return next;
}
function expiryFor(activationDate, type) { return type === "Lifetime" ? "" : localDateString(addPeriod(parseDate(activationDate), type)); }
function uniqueLicenceCode() {
  let code = "";
  do {
    const block = Math.random().toString(36).slice(2, 8).toUpperCase();
    code = `TTE-${new Date().getFullYear()}-${block}`;
  } while (state.records.some((record) => record.licenceCode === code));
  return code;
}
function statusFor(record) {
  if (record.status === "revoked") return "revoked";
  if (record.licenceType === "Lifetime" || !record.expiryDate) return "active";
  return daysUntil(record.expiryDate) < 0 ? "expired" : "active";
}
function statusLabel(status) { return status.charAt(0).toUpperCase() + status.slice(1); }
function statusBadge(record) { const status = statusFor(record); return `<span class="status-badge ${status}">${statusLabel(status)}</span>`; }
function seedRecords() {
  const now = new Date();
  const makeDate = (offset) => localDateString(new Date(now.getTime() + offset * DAY_MS));
  return [
    { id: uid(), customerName: "S. Aravind", pfNumber: "PF-20481", mobileNumber: "98765 43210", licenceType: "1 year", activationDate: makeDate(-72), expiryDate: makeDate(293), licenceCode: "TTE-2026-ARV4K2", createdAt: Date.now() - 1000 * 60 * 26, status: "active" },
    { id: uid(), customerName: "M. Priyanka", pfNumber: "PF-18720", mobileNumber: "98472 19843", licenceType: "30 days", activationDate: makeDate(-18), expiryDate: makeDate(12), licenceCode: "TTE-2026-PRY8M1", createdAt: Date.now() - 1000 * 60 * 72, status: "active" },
    { id: uid(), customerName: "K. Dinesh", pfNumber: "PF-16304", mobileNumber: "90031 77218", licenceType: "6 months", activationDate: makeDate(-220), expiryDate: makeDate(-36), licenceCode: "TTE-2026-DNS2Q8", createdAt: Date.now() - 1000 * 60 * 60 * 22, status: "active" },
    { id: uid(), customerName: "V. Meena", pfNumber: "PF-15290", mobileNumber: "97861 44207", licenceType: "Lifetime", activationDate: makeDate(-410), expiryDate: "", licenceCode: "TTE-2026-MNA6L0", createdAt: Date.now() - 1000 * 60 * 60 * 49, status: "active" },
    { id: uid(), customerName: "R. Selvam", pfNumber: "PF-13922", mobileNumber: "99623 11608", licenceType: "30 days", activationDate: makeDate(-86), expiryDate: makeDate(-56), licenceCode: "TTE-2026-SLV1P6", createdAt: Date.now() - 1000 * 60 * 60 * 76, status: "revoked" },
  ];
}
function loadRecords() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    state.records = Array.isArray(stored) && stored.length ? stored : seedRecords();
  } catch (error) { state.records = seedRecords(); }
  saveRecords();
}
function saveRecords() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records)); }
function recordById(id) { return state.records.find((record) => record.id === id); }

function renderMetrics() {
  const stats = state.records.reduce((result, record) => { result.total += 1; result[statusFor(record)] += 1; return result; }, { total: 0, active: 0, expired: 0, revoked: 0 });
  $("#totalCustomers").textContent = stats.total;
  $("#activeLicences").textContent = stats.active;
  $("#expiredLicences").textContent = stats.expired;
  $("#revokedLicences").textContent = stats.revoked;
  $("#customerTrend").textContent = stats.total;
}

function renderExpiryReport() {
  const expiring = state.records.filter((record) => statusFor(record) !== "revoked" && record.expiryDate && daysUntil(record.expiryDate) <= 90).sort((a, b) => parseDate(a.expiryDate) - parseDate(b.expiryDate));
  const expired = state.records.filter((record) => statusFor(record) === "expired").length;
  const next7 = expiring.filter((record) => daysUntil(record.expiryDate) >= 0 && daysUntil(record.expiryDate) <= 7).length;
  const next30 = expiring.filter((record) => daysUntil(record.expiryDate) > 7 && daysUntil(record.expiryDate) <= 30).length;
  $("#expirySummary").innerHTML = `<div class="summary-chip red"><strong>${expired}</strong><span>Already expired</span></div><div class="summary-chip orange"><strong>${next7}</strong><span>Next 7 days</span></div><div class="summary-chip"><strong>${next30}</strong><span>Next 30 days</span></div>`;
  if (!expiring.length) {
    $("#expiryList").innerHTML = `<div class="empty-state"><div class="empty-icon">✓</div><h3>Clear runway</h3><p>No non-revoked licences expire in the next 90 days.</p></div>`;
    return;
  }
  $("#expiryList").innerHTML = expiring.slice(0, 5).map((record) => {
    const remaining = daysUntil(record.expiryDate);
    const timing = remaining < 0 ? `${Math.abs(remaining)} days ago` : remaining === 0 ? "Today" : `${remaining} days left`;
    return `<div class="expiry-row"><div class="person-cell"><span class="person-initial">${escapeHtml(getInitials(record.customerName))}</span><div><div class="person-name">${escapeHtml(record.customerName)}</div><div class="person-meta">${escapeHtml(record.pfNumber)} · ${escapeHtml(record.licenceType)}</div></div></div><div class="expiry-date"><strong>${formatShortDate(record.expiryDate)}</strong><small>${timing}</small></div>${statusBadge(record)}</div>`;
  }).join("");
}

function relativeTime(timestamp) {
  const minutes = Math.max(1, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
function renderActivity() {
  const recent = [...state.records].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4);
  $("#activityList").innerHTML = recent.map((record) => {
    const status = statusFor(record);
    const action = status === "revoked" ? "Revoked access for" : "Registered licence for";
    return `<div class="activity-item"><div class="activity-icon ${status === "revoked" ? "revoked" : ""}">${status === "revoked" ? "×" : "+"}</div><div class="activity-copy"><strong>${action}</strong> ${escapeHtml(record.customerName)}<span class="activity-time">${relativeTime(record.createdAt)} · ${escapeHtml(record.licenceCode)}</span></div></div>`;
  }).join("");
  $("#currentDateLabel").textContent = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function matchesFilter(record) {
  const query = $("#searchInput").value.trim().toLowerCase();
  const selectedStatus = $("#statusFilter").value;
  const queryMatch = !query || `${record.customerName} ${record.pfNumber} ${record.mobileNumber} ${record.licenceCode}`.toLowerCase().includes(query);
  return queryMatch && (selectedStatus === "all" || statusFor(record) === selectedStatus);
}
function renderRegister() {
  const records = [...state.records].filter(matchesFilter).sort((a, b) => b.createdAt - a.createdAt);
  $("#resultCount").textContent = `${records.length} record${records.length === 1 ? "" : "s"}`;
  $("#emptyState").hidden = records.length !== 0;
  $("#licenceTableBody").innerHTML = records.map((record) => `<tr>
    <td><div class="table-customer"><span class="person-initial">${escapeHtml(getInitials(record.customerName))}</span><div><div class="table-customer-name">${escapeHtml(record.customerName)}</div><div class="table-customer-mobile">${escapeHtml(record.mobileNumber)}</div></div></div></td>
    <td><span class="pf-code">${escapeHtml(record.pfNumber)}</span></td>
    <td><span class="license-code">${escapeHtml(record.licenceCode)}</span><div class="person-meta">${escapeHtml(record.licenceType)}</div></td>
    <td>${formatDate(record.activationDate, { day: "2-digit", month: "short", year: "numeric" })} <span class="person-meta">→</span> ${record.expiryDate ? formatDate(record.expiryDate, { day: "2-digit", month: "short", year: "numeric" }) : "Lifetime"}</td>
    <td>${statusBadge(record)}</td>
    <td class="align-right"><div class="row-actions"><button class="row-action" data-action="view" data-id="${record.id}" type="button">View</button><button class="row-action" data-action="renew" data-id="${record.id}" type="button">Renew</button>${statusFor(record) !== "revoked" ? `<button class="row-action danger" data-action="revoke" data-id="${record.id}" type="button">Revoke</button>` : ""}</div></td>
  </tr>`).join("");
}
function renderCustomers() {
  const unique = new Map();
  state.records.forEach((record) => { if (!unique.has(record.pfNumber)) unique.set(record.pfNumber, record); });
  $("#customerGrid").innerHTML = [...unique.values()].sort((a, b) => a.customerName.localeCompare(b.customerName)).map((record) => `<article class="customer-card"><div class="customer-card-head"><span class="person-initial">${escapeHtml(getInitials(record.customerName))}</span>${statusBadge(record)}</div><h3>${escapeHtml(record.customerName)}</h3><div class="customer-pf">${escapeHtml(record.pfNumber)}</div><div class="customer-details"><div class="customer-detail-row"><span>Mobile</span><span>${escapeHtml(record.mobileNumber)}</span></div><div class="customer-detail-row"><span>Licence</span><span>${escapeHtml(record.licenceType)}</span></div><div class="customer-detail-row"><span>Code</span><span class="license-code">${escapeHtml(record.licenceCode)}</span></div></div><button class="secondary-button" data-action="view" data-id="${record.id}" type="button">View licence detail <span>→</span></button></article>`).join("");
}
function renderAll() { renderMetrics(); renderExpiryReport(); renderActivity(); renderRegister(); renderCustomers(); }

function setView(view) {
  $$(`[data-view-panel]`).forEach((panel) => panel.classList.toggle("active", panel.dataset.viewPanel === view));
  $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === view));
  $("#topbarPage").textContent = PAGE_LABELS[view] || "Dashboard";
  $("#sidebar").classList.remove("open");
}
function showModal(id) { $("#modalBackdrop").hidden = false; $(id).hidden = false; document.body.style.overflow = "hidden"; }
function closeModals() { $("#modalBackdrop").hidden = true; $$(".modal").forEach((modal) => { modal.hidden = true; }); document.body.style.overflow = ""; state.currentRecordId = null; }
function showToast(message) { $("#toastMessage").textContent = message; $("#toast").classList.add("show"); clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 2800); }

function openRegister() {
  $("#registerForm").reset();
  $("#activationDate").value = localDateString();
  $("#licenceType").value = "30 days";
  updateExpiryPreview();
  showModal("#registerModal");
  setTimeout(() => $("#customerName").focus(), 50);
}
function updateExpiryPreview() {
  const activation = $("#activationDate").value || localDateString();
  const type = $("#licenceType").value;
  $("#expiryDate").value = expiryFor(activation, type);
  $("#expiryDate").disabled = type === "Lifetime";
}
function createRecord(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const activationDate = form.get("activationDate") || localDateString();
  const type = form.get("licenceType");
  const record = { id: uid(), customerName: String(form.get("customerName")).trim(), pfNumber: String(form.get("pfNumber")).trim().toUpperCase(), mobileNumber: String(form.get("mobileNumber")).trim(), licenceType: type, activationDate, expiryDate: type === "Lifetime" ? "" : form.get("expiryDate"), licenceCode: uniqueLicenceCode(), createdAt: Date.now(), status: "active" };
  if (!record.customerName || !record.pfNumber || !record.mobileNumber) return;
  state.records.unshift(record); saveRecords(); renderAll(); closeModals(); setView("licences"); showToast(`Licence ${record.licenceCode} created`);
}

function openDetails(id) {
  const record = recordById(id); if (!record) return;
  state.currentRecordId = id;
  const status = statusFor(record);
  $("#detailModalTitle").textContent = record.customerName;
  $("#detailSubtitle").textContent = `${record.pfNumber} · ${statusLabel(status)} licence`;
  $("#detailBody").innerHTML = `<div class="detail-grid"><div class="detail-item"><span class="detail-label">User name</span><span class="detail-value">${escapeHtml(record.customerName)}</span></div><div class="detail-item"><span class="detail-label">PF number</span><span class="detail-value">${escapeHtml(record.pfNumber)}</span></div><div class="detail-item"><span class="detail-label">Mobile number</span><span class="detail-value">${escapeHtml(record.mobileNumber)}</span></div><div class="detail-item"><span class="detail-label">Licence type</span><span class="detail-value">${escapeHtml(record.licenceType)}</span></div><div class="detail-item"><span class="detail-label">Activation date</span><span class="detail-value">${formatDate(record.activationDate)}</span></div><div class="detail-item"><span class="detail-label">Expiry date</span><span class="detail-value">${record.expiryDate ? formatDate(record.expiryDate) : "Lifetime"}</span></div><div class="detail-item"><span class="detail-label">Licence code</span><span class="detail-value code">${escapeHtml(record.licenceCode)}</span></div><div class="detail-item"><span class="detail-label">Current status</span><span class="detail-value">${statusBadge(record)}</span></div></div>`;
  $("#detailActions").innerHTML = `<button class="text-button detail-actions-left" data-detail-action="print" type="button">Print receipt <span>↗</span></button><button class="secondary-button" data-detail-action="renew" type="button">Renew</button>${status !== "revoked" ? `<button class="primary-button" data-detail-action="revoke" type="button">Revoke</button>` : ""}`;
  showModal("#detailModal");
}
function openRenew(id) {
  const record = recordById(id); if (!record) return;
  state.currentRecordId = id; $("#renewRecordId").value = id; $("#renewLicenceType").value = record.licenceType === "Lifetime" ? "1 year" : record.licenceType;
  $("#renewSubtitle").textContent = `${record.customerName} · current code ${record.licenceCode}`;
  updateRenewPreview(); showModal("#renewModal");
}
function updateRenewPreview() {
  const record = recordById($("#renewRecordId").value); if (!record) return;
  const type = $("#renewLicenceType").value; const base = record.expiryDate && daysUntil(record.expiryDate) >= 0 ? parseDate(record.expiryDate) : parseDate(localDateString());
  const newExpiry = type === "Lifetime" ? "Lifetime access" : formatDate(localDateString(addPeriod(base, type)));
  $("#renewPreview").innerHTML = `<strong>${escapeHtml(record.customerName)}</strong> will receive a ${escapeHtml(type)} renewal from ${formatDate(localDateString())}. New expiry: <strong>${newExpiry}</strong>.`;
}
function submitRenew(event) {
  event.preventDefault(); const record = recordById($("#renewRecordId").value); if (!record) return;
  const type = $("#renewLicenceType").value; const base = record.expiryDate && daysUntil(record.expiryDate) >= 0 ? parseDate(record.expiryDate) : parseDate(localDateString());
  record.licenceType = type; record.activationDate = localDateString(); record.expiryDate = type === "Lifetime" ? "" : localDateString(addPeriod(base, type)); record.status = "active"; record.createdAt = Date.now();
  saveRecords(); renderAll(); closeModals(); showToast(`${record.customerName}'s licence renewed`);
}
function revokeRecord(id) {
  const record = recordById(id); if (!record || statusFor(record) === "revoked") return;
  if (!window.confirm(`Revoke the local licence for ${record.customerName}?`)) return;
  record.status = "revoked"; record.createdAt = Date.now(); saveRecords(); renderAll(); closeModals(); showToast(`${record.customerName}'s licence marked revoked`);
}

function printReceipt(id) {
  const record = recordById(id); if (!record) return;
  const receiptWindow = window.open("", "_blank", "width=760,height=850");
  if (!receiptWindow) { showToast("Allow pop-ups to print the receipt"); return; }
  const status = statusLabel(statusFor(record));
  receiptWindow.document.write(`<!doctype html><html><head><title>TTE DIARY Licence Receipt · ${escapeHtml(record.licenceCode)}</title><style>body{font-family:Arial,sans-serif;color:#28231e;margin:0;padding:42px;background:#f6f3ef}.receipt{max-width:640px;margin:0 auto;background:#fff;padding:42px;border-top:8px solid #f97316;box-shadow:0 8px 32px #0001}.brand{font-weight:800;letter-spacing:.14em;color:#c2410c;font-size:13px}.eyebrow{text-transform:uppercase;letter-spacing:.14em;font-size:10px;color:#9c938a;font-weight:700;margin-top:38px}.title{font-size:30px;letter-spacing:-.04em;margin:8px 0}.code{font-family:monospace;font-size:22px;color:#c2410c;background:#fff3e8;border-radius:8px;padding:12px;display:inline-block;margin:19px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#eee9e4;margin:20px 0}.item{padding:13px;background:white}.label{font-size:9px;text-transform:uppercase;letter-spacing:.1em;color:#9c938a}.value{font-weight:700;font-size:12px;margin-top:5px}.foot{font-size:10px;line-height:1.6;color:#898078;border-top:1px solid #eee9e4;padding-top:18px;margin-top:26px}@media print{body{padding:0;background:#fff}.receipt{box-shadow:none;margin:0;max-width:none}}</style></head><body><article class="receipt"><div class="brand">TTE DIARY</div><div class="eyebrow">Licence receipt · browser demo</div><div class="title">Licence issued to ${escapeHtml(record.customerName)}</div><div class="code">${escapeHtml(record.licenceCode)}</div><div class="grid"><div class="item"><div class="label">PF number</div><div class="value">${escapeHtml(record.pfNumber)}</div></div><div class="item"><div class="label">Mobile number</div><div class="value">${escapeHtml(record.mobileNumber)}</div></div><div class="item"><div class="label">Licence type</div><div class="value">${escapeHtml(record.licenceType)}</div></div><div class="item"><div class="label">Status</div><div class="value">${status}</div></div><div class="item"><div class="label">Activation date</div><div class="value">${formatDate(record.activationDate)}</div></div><div class="item"><div class="label">Expiry date</div><div class="value">${record.expiryDate ? formatDate(record.expiryDate) : "Lifetime"}</div></div></div><div class="foot">This receipt was generated by the TTE DIARY GitHub Pages prototype. The code and status shown here are demonstration data stored in the browser and are not proof of secure activation, device binding or server-side revocation.</div></article><script>window.onload=()=>window.print();<\/script></body></html>`);
  receiptWindow.document.close();
}

function exportCsv() {
  const headings = ["USER NAME", "PF NUMBER", "MOBILE NUMBER", "LICENCE TYPE", "ACTIVATION DATE", "EXPIRY DATE", "LICENCE CODE", "STATUS"];
  const rows = state.records.map((record) => [record.customerName, record.pfNumber, record.mobileNumber, record.licenceType, record.activationDate, record.expiryDate || "Lifetime", record.licenceCode, statusLabel(statusFor(record))]);
  const csv = [headings, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
  const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); link.download = `tte-diary-licences-${localDateString()}.csv`; link.click(); URL.revokeObjectURL(link.href); showToast("CSV export downloaded");
}

function wireEvents() {
  $$(".nav-item").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
  [$("#openRegisterBtn"), $("#openRegisterBtn2"), $("#openRegisterBtn3")].forEach((button) => button.addEventListener("click", openRegister));
  [$("#securityNotesBtn"), $("#alertSecurityBtn"), $("#securityPanelBtn")].forEach((button) => button.addEventListener("click", () => showModal("#securityModal")));
  [$("#viewAllFromReport"), $("#viewAllActivity")].forEach((button) => button.addEventListener("click", () => setView("licences")));
  $("#menuToggle").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
  $("#profileBtn").addEventListener("click", () => showToast("Demo administrator profile"));
  $("#registerForm").addEventListener("submit", createRecord);
  $("#activationDate").addEventListener("change", updateExpiryPreview); $("#licenceType").addEventListener("change", updateExpiryPreview);
  $("#searchInput").addEventListener("input", renderRegister); $("#statusFilter").addEventListener("change", renderRegister); $("#exportCsvBtn").addEventListener("click", exportCsv);
  $("#renewLicenceType").addEventListener("change", updateRenewPreview); $("#renewForm").addEventListener("submit", submitRenew);
  $("#modalBackdrop").addEventListener("click", closeModals); $$("[data-close-modal]").forEach((button) => button.addEventListener("click", closeModals));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeModals(); });
  document.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (actionButton) { const action = actionButton.dataset.action; const id = actionButton.dataset.id; if (action === "view") openDetails(id); if (action === "renew") openRenew(id); if (action === "revoke") revokeRecord(id); }
    const detailAction = event.target.closest("[data-detail-action]");
    if (detailAction && state.currentRecordId) {
      const id = state.currentRecordId;
      if (detailAction.dataset.detailAction === "print") printReceipt(id);
      if (detailAction.dataset.detailAction === "renew") { closeModals(); openRenew(id); }
      if (detailAction.dataset.detailAction === "revoke") revokeRecord(id);
    }
  });
}

loadRecords(); wireEvents(); renderAll();
