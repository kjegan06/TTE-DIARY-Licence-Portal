
const PAGE_LABELS = {
  dashboard: "Dashboard",
  licences: "Licence register",
  customers: "Customers"
};

const DAY_MS = 24 * 60 * 60 * 1000;

const SUPABASE_URL = "https://uuuxyirpwoeuydwhtwdt.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_6o9VI_2A6L-QZN58ch2xog_25A7FE_g";

// Supabase client with explicit URL session detection.
const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

// Password recovery listener.
let passwordRecoveryMode = false;

db.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") {
    passwordRecoveryMode = true;
    showPasswordRecovery();
  }
});

const state = {
  records: [],
  currentRecordId: null,
  toastTimer: null
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function pad(value) {
  return String(value).padStart(2, "0");
}

function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDate(value) {
  return value ? new Date(`${value}T12:00:00`) : null;
}

function formatDate(value, options = {
  day: "2-digit",
  month: "short",
  year: "numeric"
}) {
  const date = parseDate(value);
  return date ? date.toLocaleDateString("en-IN", options) : "—";
}

function formatShortDate(value) {
  return formatDate(value, {
    day: "2-digit",
    month: "short"
  });
}

function todayStart() {
  return parseDate(localDateString()).getTime();
}

function daysUntil(value) {
  const date = parseDate(value);
  return date ? Math.round((date.getTime() - todayStart()) / DAY_MS) : null;
}

function getInitials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "TD";
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;"
  }[char]));
}

function addPeriod(date, type) {
  const next = new Date(date);

  if (type === "30 days") next.setDate(next.getDate() + 30);
  if (type === "6 months") next.setMonth(next.getMonth() + 6);
  if (type === "1 year") next.setFullYear(next.getFullYear() + 1);

  return next;
}

function expiryFor(activationDate, type) {
  return type === "Lifetime"
    ? ""
    : localDateString(addPeriod(parseDate(activationDate), type));
}

function statusFor(record) {
  if (record.status === "revoked") return "revoked";

  if (record.licenceType === "Lifetime" || !record.expiryDate) {
    return "active";
  }

  return daysUntil(record.expiryDate) < 0 ? "expired" : "active";
}

function statusLabel(status) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusBadge(record) {
  const status = statusFor(record);
  return `<span class="status-badge ${status}">${statusLabel(status)}</span>`;
}

function recordById(id) {
  return state.records.find((record) => String(record.id) === String(id));
}

/* SUPABASE DATABASE */

async function loadRecords() {
  const { data, error } = await db
    .from("licences")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  state.records = (data || []).map((row) => ({
    id: row.id,
    customerName: row.customer_name,
    pfNumber: row.pf_number,
    mobileNumber: row.mobile_number,
    licenceType: row.licence_type,
    activationDate: row.activation_date,
    expiryDate: row.expiry_date || "",
    licenceCode: row.licence_code,
    createdAt: new Date(row.created_at).getTime(),
    status: row.revoked_at ? "revoked" : "active"
  }));
}

/* DASHBOARD */

function renderMetrics() {
  const stats = state.records.reduce((result, record) => {
    result.total += 1;
    result[statusFor(record)] += 1;
    return result;
  }, {
    total: 0,
    active: 0,
    expired: 0,
    revoked: 0
  });

  $("#totalCustomers").textContent = stats.total;
  $("#activeLicences").textContent = stats.active;
  $("#expiredLicences").textContent = stats.expired;
  $("#revokedLicences").textContent = stats.revoked;
  $("#customerTrend").textContent = stats.total;
}

function renderExpiryReport() {
  const expiring = state.records
    .filter((record) =>
      statusFor(record) !== "revoked" &&
      record.expiryDate &&
      daysUntil(record.expiryDate) <= 90
    )
    .sort((a, b) =>
      parseDate(a.expiryDate) - parseDate(b.expiryDate)
    );

  const expired = state.records.filter(
    (record) => statusFor(record) === "expired"
  ).length;

  const next7 = expiring.filter((record) =>
    daysUntil(record.expiryDate) >= 0 &&
    daysUntil(record.expiryDate) <= 7
  ).length;

  const next30 = expiring.filter((record) =>
    daysUntil(record.expiryDate) > 7 &&
    daysUntil(record.expiryDate) <= 30
  ).length;

  $("#expirySummary").innerHTML = `
    <div class="summary-chip red">
      <strong>${expired}</strong>
      <span>Already expired</span>
    </div>
    <div class="summary-chip orange">
      <strong>${next7}</strong>
      <span>Next 7 days</span>
    </div>
    <div class="summary-chip">
      <strong>${next30}</strong>
      <span>Next 30 days</span>
    </div>
  `;

  if (!expiring.length) {
    $("#expiryList").innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✓</div>
        <h3>Clear runway</h3>
        <p>No non-revoked licences expire in the next 90 days.</p>
      </div>
    `;
    return;
  }

  $("#expiryList").innerHTML = expiring.slice(0, 5).map((record) => {
    const remaining = daysUntil(record.expiryDate);

    const timing = remaining < 0
      ? `${Math.abs(remaining)} days ago`
      : remaining === 0
        ? "Today"
        : `${remaining} days left`;

    return `
      <div class="expiry-row">
        <div class="person-cell">
          <span class="person-initial">${escapeHtml(getInitials(record.customerName))}</span>
          <div>
            <div class="person-name">${escapeHtml(record.customerName)}</div>
            <div class="person-meta">${escapeHtml(record.pfNumber)} · ${escapeHtml(record.licenceType)}</div>
          </div>
        </div>
        <div class="expiry-date">
          <strong>${formatShortDate(record.expiryDate)}</strong>
          <small>${timing}</small>
        </div>
        ${statusBadge(record)}
      </div>
    `;
  }).join("");
}

function relativeTime(timestamp) {
  const minutes = Math.max(
    1,
    Math.floor((Date.now() - timestamp) / 60000)
  );

  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours}h ago`;

  return `${Math.floor(hours / 24)}d ago`;
}

function renderActivity() {
  const recent = [...state.records]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 4);

  $("#activityList").innerHTML = recent.map((record) => {
    const status = statusFor(record);

    const action = status === "revoked"
      ? "Revoked access for"
      : "Registered licence for";

    return `
      <div class="activity-item">
        <div class="activity-icon ${status === "revoked" ? "revoked" : ""}">
          ${status === "revoked" ? "×" : "+"}
        </div>
        <div class="activity-copy">
          <strong>${action}</strong>
          ${escapeHtml(record.customerName)}
          <span class="activity-time">
            ${relativeTime(record.createdAt)} · ${escapeHtml(record.licenceCode)}
          </span>
        </div>
      </div>
    `;
  }).join("");

  $("#currentDateLabel").textContent =
    new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
}

/* LICENCE REGISTER */

function matchesFilter(record) {
  const query = $("#searchInput").value.trim().toLowerCase();
  const selectedStatus = $("#statusFilter").value;

  const queryMatch = !query ||
    `${record.customerName} ${record.pfNumber} ${record.mobileNumber} ${record.licenceCode}`
      .toLowerCase()
      .includes(query);

  return queryMatch &&
    (selectedStatus === "all" || statusFor(record) === selectedStatus);
}

function renderRegister() {
  const records = [...state.records]
    .filter(matchesFilter)
    .sort((a, b) => b.createdAt - a.createdAt);

  $("#resultCount").textContent =
    `${records.length} record${records.length === 1 ? "" : "s"}`;

  $("#emptyState").hidden = records.length !== 0;

  $("#licenceTableBody").innerHTML = records.map((record) => `
    <tr>
      <td>
        <div class="table-customer">
          <span class="person-initial">${escapeHtml(getInitials(record.customerName))}</span>
          <div>
            <div class="table-customer-name">${escapeHtml(record.customerName)}</div>
            <div class="table-customer-mobile">${escapeHtml(record.mobileNumber)}</div>
          </div>
        </div>
      </td>
      <td><span class="pf-code">${escapeHtml(record.pfNumber)}</span></td>
      <td>
        <span class="license-code">${escapeHtml(record.licenceCode)}</span>
        <div class="person-meta">${escapeHtml(record.licenceType)}</div>
      </td>
      <td>
        ${formatDate(record.activationDate)}
        <span class="person-meta">→</span>
        ${record.expiryDate ? formatDate(record.expiryDate) : "Lifetime"}
      </td>
      <td>${statusBadge(record)}</td>
      <td class="align-right">
        <div class="row-actions">
          <button class="row-action" data-action="view" data-id="${record.id}" type="button">View</button>
          <button class="row-action" data-action="renew" data-id="${record.id}" type="button">Renew</button>
          ${statusFor(record) !== "revoked"
            ? `<button class="row-action danger" data-action="revoke" data-id="${record.id}" type="button">Revoke</button>`
            : ""}
        </div>
      </td>
    </tr>
  `).join("");
}

function renderCustomers() {
  const unique = new Map();

  state.records.forEach((record) => {
    if (!unique.has(record.pfNumber)) {
      unique.set(record.pfNumber, record);
    }
  });

  $("#customerGrid").innerHTML = [...unique.values()]
    .sort((a, b) => a.customerName.localeCompare(b.customerName))
    .map((record) => `
      <article class="customer-card">
        <div class="customer-card-head">
          <span class="person-initial">${escapeHtml(getInitials(record.customerName))}</span>
          ${statusBadge(record)}
        </div>
        <h3>${escapeHtml(record.customerName)}</h3>
        <div class="customer-pf">${escapeHtml(record.pfNumber)}</div>
        <div class="customer-details">
          <div class="customer-detail-row">
            <span>Mobile</span>
            <span>${escapeHtml(record.mobileNumber)}</span>
          </div>
          <div class="customer-detail-row">
            <span>Licence</span>
            <span>${escapeHtml(record.licenceType)}</span>
          </div>
          <div class="customer-detail-row">
            <span>Code</span>
            <span class="license-code">${escapeHtml(record.licenceCode)}</span>
          </div>
        </div>
        <button class="secondary-button" data-action="view" data-id="${record.id}" type="button">
          View licence detail <span>→</span>
        </button>
      </article>
    `).join("");
}

function renderAll() {
  renderMetrics();
  renderExpiryReport();
  renderActivity();
  renderRegister();
  renderCustomers();
}

/* NAVIGATION AND MODALS */

function setView(view) {
  // CORRECTED LINE: two dollar signs together.
  $$("[data-view-panel]").forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.viewPanel === view);
  });

  $$(".nav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.view === view);
  });

  $("#topbarPage").textContent = PAGE_LABELS[view] || "Dashboard";
  $("#sidebar").classList.remove("open");
}

function showModal(id) {
  $("#modalBackdrop").hidden = false;
  $(id).hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModals() {
  $("#modalBackdrop").hidden = true;

  $$(".modal").forEach((modal) => {
    modal.hidden = true;
  });

  document.body.style.overflow = "";
  state.currentRecordId = null;
}

function showToast(message) {
  $("#toastMessage").textContent = message;
  $("#toast").classList.add("show");

  clearTimeout(state.toastTimer);

  state.toastTimer = setTimeout(() => {
    $("#toast").classList.remove("show");
  }, 2800);
}

/* CREATE LICENCE */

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

async function createRecord(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  const activationDate =
    form.get("activationDate") || localDateString();

  const type = form.get("licenceType");

  const customerName =
    String(form.get("customerName") || "").trim();

  const pfNumber =
    String(form.get("pfNumber") || "").trim().toUpperCase();

  const mobileNumber =
    String(form.get("mobileNumber") || "").trim();

  const expiryDate = type === "Lifetime"
    ? null
    : form.get("expiryDate");

  if (!customerName || !pfNumber || !mobileNumber) {
    showToast("Please complete all required fields.");
    return;
  }

  const { data, error } = await db
    .from("licences")
    .insert({
      customer_name: customerName,
      pf_number: pfNumber,
      mobile_number: mobileNumber,
      licence_type: type,
      activation_date: activationDate,
      expiry_date: expiryDate
    })
    .select()
    .single();

  if (error) {
    showToast("Unable to create licence: " + error.message);
    return;
  }

  try {
    await loadRecords();
    renderAll();
  } catch (loadError) {
    showToast("Licence saved, but refresh failed: " + loadError.message);
    return;
  }

  closeModals();
  setView("licences");
  showToast(`Licence ${data.licence_code} created`);
}

/* LICENCE DETAILS */

function openDetails(id) {
  const record = recordById(id);

  if (!record) return;

  state.currentRecordId = id;

  const status = statusFor(record);

  $("#detailModalTitle").textContent = record.customerName;
  $("#detailSubtitle").textContent =
    `${record.pfNumber} · ${statusLabel(status)} licence`;

  $("#detailBody").innerHTML = `
    <div class="detail-grid">
      <div class="detail-item">
        <span class="detail-label">User name</span>
        <span class="detail-value">${escapeHtml(record.customerName)}</span>
      </div>
      <div class="detail-item">
        <span class="detail-label">PF number</span>
        <span class="detail-value">${escapeHtml(record.pfNumber)}</span>
      </div>
      <div class="detail-item">
        <span class="detail-label">Mobile number</span>
        <span class="detail-value">${escapeHtml(record.mobileNumber)}</span>
      </div>
      <div class="detail-item">
        <span class="detail-label">Licence type</span>
        <span class="detail-value">${escapeHtml(record.licenceType)}</span>
      </div>
      <div class="detail-item">
        <span class="detail-label">Activation date</span>
        <span class="detail-value">${formatDate(record.activationDate)}</span>
      </div>
      <div class="detail-item">
        <span class="detail-label">Expiry date</span>
        <span class="detail-value">${record.expiryDate ? formatDate(record.expiryDate) : "Lifetime"}</span>
      </div>
      <div class="detail-item">
        <span class="detail-label">Licence code</span>
        <span class="detail-value code">${escapeHtml(record.licenceCode)}</span>
      </div>
      <div class="detail-item">
        <span class="detail-label">Current status</span>
        <span class="detail-value">${statusBadge(record)}</span>
      </div>
    </div>
  `;

  $("#detailActions").innerHTML = `
    <button class="text-button detail-actions-left" data-detail-action="print" type="button">
      Print receipt <span>↗</span>
    </button>
    <button class="secondary-button" data-detail-action="renew" type="button">Renew</button>
    ${status !== "revoked"
      ? `<button class="primary-button" data-detail-action="revoke" type="button">Revoke</button>`
      : ""}
  `;

  showModal("#detailModal");
}

/* RENEW LICENCE */

function openRenew(id) {
  const record = recordById(id);

  if (!record) return;

  state.currentRecordId = id;
  $("#renewRecordId").value = id;

  $("#renewLicenceType").value =
    record.licenceType === "Lifetime"
      ? "1 year"
      : record.licenceType;

  $("#renewSubtitle").textContent =
    `${record.customerName} · current code ${record.licenceCode}`;

  updateRenewPreview();
  showModal("#renewModal");
}

function updateRenewPreview() {
  const record = recordById($("#renewRecordId").value);

  if (!record) return;

  const type = $("#renewLicenceType").value;

  const base = record.expiryDate &&
    daysUntil(record.expiryDate) >= 0
      ? parseDate(record.expiryDate)
      : parseDate(localDateString());

  const newExpiry = type === "Lifetime"
    ? "Lifetime access"
    : formatDate(localDateString(addPeriod(base, type)));

  $("#renewPreview").innerHTML = `
    <strong>${escapeHtml(record.customerName)}</strong>
    will receive a ${escapeHtml(type)} renewal from
    ${formatDate(localDateString())}.
    New expiry: <strong>${newExpiry}</strong>.
  `;
}

async function submitRenew(event) {
  event.preventDefault();

  const record = recordById($("#renewRecordId").value);

  if (!record) return;

  const type = $("#renewLicenceType").value;

  const base = record.expiryDate &&
    daysUntil(record.expiryDate) >= 0
      ? parseDate(record.expiryDate)
      : parseDate(localDateString());

  const activationDate = localDateString();

  const expiryDate = type === "Lifetime"
    ? null
    : localDateString(addPeriod(base, type));

  const { error } = await db
    .from("licences")
    .update({
      licence_type: type,
      activation_date: activationDate,
      expiry_date: expiryDate,
      revoked_at: null
    })
    .eq("id", record.id);

  if (error) {
    showToast("Unable to renew licence: " + error.message);
    return;
  }

  try {
    await loadRecords();
    renderAll();
  } catch (loadError) {
    showToast("Renewal saved, but refresh failed: " + loadError.message);
    return;
  }

  closeModals();
  showToast(`${record.customerName}'s licence renewed`);
}

/* REVOKE LICENCE */

async function revokeRecord(id) {
  const record = recordById(id);

  if (!record || statusFor(record) === "revoked") return;

  if (!window.confirm(
    `Revoke the licence for ${record.customerName}?`
  )) return;

  const { error } = await db
    .from("licences")
    .update({
      revoked_at: new Date().toISOString()
    })
    .eq("id", id);

  if (error) {
    showToast("Unable to revoke licence: " + error.message);
    return;
  }

  try {
    await loadRecords();
    renderAll();
  } catch (loadError) {
    showToast("Revocation saved, but refresh failed: " + loadError.message);
    return;
  }

  closeModals();
  showToast(`${record.customerName}'s licence revoked`);
}

/* PRINT RECEIPT */

function printReceipt(id) {
  const record = recordById(id);

  if (!record) return;

  const receiptWindow = window.open(
    "",
    "_blank",
    "width=760,height=850"
  );

  if (!receiptWindow) {
    showToast("Allow pop-ups to print the receipt");
    return;
  }

  const status = statusLabel(statusFor(record));

  receiptWindow.document.write(`
    <!doctype html>
    <html>
    <head>
      <title>TTE DIARY Licence Receipt</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          color: #28231e;
          margin: 0;
          padding: 42px;
          background: #f6f3ef;
        }
        .receipt {
          max-width: 640px;
          margin: 0 auto;
          background: #fff;
          padding: 42px;
          border-top: 8px solid #f97316;
          box-shadow: 0 8px 32px #0001;
        }
        .brand {
          font-weight: 800;
          letter-spacing: .14em;
          color: #c2410c;
          font-size: 13px;
        }
        .eyebrow {
          text-transform: uppercase;
          letter-spacing: .14em;
          font-size: 10px;
          color: #9c938a;
          font-weight: 700;
          margin-top: 38px;
        }
        .title {
          font-size: 30px;
          margin: 8px 0;
        }
        .code {
          font-family: monospace;
          font-size: 22px;
          color: #c2410c;
          background: #fff3e8;
          border-radius: 8px;
          padding: 12px;
          display: inline-block;
          margin: 19px 0;
        }
        .grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1px;
          background: #eee9e4;
          margin: 20px 0;
        }
        .item {
          padding: 13px;
          background: white;
        }
        .label {
          font-size: 9px;
          text-transform: uppercase;
          color: #9c938a;
        }
        .value {
          font-weight: 700;
          font-size: 12px;
          margin-top: 5px;
        }
        .foot {
          font-size: 10px;
          line-height: 1.6;
          color: #898078;
          border-top: 1px solid #eee9e4;
          padding-top: 18px;
          margin-top: 26px;
        }
        @media print {
          body {
            padding: 0;
            background: #fff;
          }
          .receipt {
            box-shadow: none;
            margin: 0;
            max-width: none;
          }
        }
      </style>
    </head>
    <body>
      <article class="receipt">
        <div class="brand">TTE DIARY</div>
        <div class="eyebrow">Licence receipt</div>
        <div class="title">
          Licence issued to ${escapeHtml(record.customerName)}
        </div>
        <div class="code">${escapeHtml(record.licenceCode)}</div>
        <div class="grid">
          <div class="item">
            <div class="label">PF number</div>
            <div class="value">${escapeHtml(record.pfNumber)}</div>
          </div>
          <div class="item">
            <div class="label">Mobile number</div>
            <div class="value">${escapeHtml(record.mobileNumber)}</div>
          </div>
          <div class="item">
            <div class="label">Licence type</div>
            <div class="value">${escapeHtml(record.licenceType)}</div>
          </div>
          <div class="item">
            <div class="label">Status</div>
            <div class="value">${status}</div>
          </div>
          <div class="item">
            <div class="label">Activation date</div>
            <div class="value">${formatDate(record.activationDate)}</div>
          </div>
          <div class="item">
            <div class="label">Expiry date</div>
            <div class="value">
              ${record.expiryDate ? formatDate(record.expiryDate) : "Lifetime"}
            </div>
          </div>
        </div>
        <div class="foot">
          TTE DIARY licence receipt. This receipt records the details
          stored in the licence database. It is not proof of device
          activation.
        </div>
      </article>
      <script>
        window.onload = () => window.print();
      <\/script>
    </body>
    </html>
  `);

  receiptWindow.document.close();
}

/* CSV EXPORT */

function exportCsv() {
  const headings = [
    "USER NAME",
    "PF NUMBER",
    "MOBILE NUMBER",
    "LICENCE TYPE",
    "ACTIVATION DATE",
    "EXPIRY DATE",
    "LICENCE CODE",
    "STATUS"
  ];

  const rows = state.records.map((record) => [
    record.customerName,
    record.pfNumber,
    record.mobileNumber,
    record.licenceType,
    record.activationDate,
    record.expiryDate || "Lifetime",
    record.licenceCode,
    statusLabel(statusFor(record))
  ]);

  const csv = [headings, ...rows]
    .map((row) =>
      row.map((cell) =>
        `"${String(cell).replace(/"/g, '""')}"`
      ).join(",")
    )
    .join("\n");

  const link = document.createElement("a");

  link.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" })
  );

  link.download = `tte-diary-licences-${localDateString()}.csv`;
  link.click();

  URL.revokeObjectURL(link.href);
  showToast("CSV export downloaded");
}

/* BUTTON AND FORM EVENTS */

function wireEvents() {
  $$(".nav-item").forEach((button) => {
    button.addEventListener("click", () =>
      setView(button.dataset.view)
    );
  });

  [
    $("#openRegisterBtn"),
    $("#openRegisterBtn2"),
    $("#openRegisterBtn3")
  ].filter(Boolean).forEach((button) => {
    button.addEventListener("click", openRegister);
  });

  [
    $("#securityNotesBtn"),
    $("#alertSecurityBtn"),
    $("#securityPanelBtn")
  ].filter(Boolean).forEach((button) => {
    button.addEventListener("click", () =>
      showModal("#securityModal")
    );
  });

  [
    $("#viewAllFromReport"),
    $("#viewAllActivity")
  ].filter(Boolean).forEach((button) => {
    button.addEventListener("click", () => setView("licences"));
  });

  $("#menuToggle").addEventListener("click", () =>
    $("#sidebar").classList.toggle("open")
  );

  $("#profileBtn").addEventListener("click", () =>
    showToast("Administrator account")
  );

  $("#registerForm").addEventListener("submit", createRecord);

  $("#activationDate").addEventListener("change", updateExpiryPreview);
  $("#licenceType").addEventListener("change", updateExpiryPreview);

  $("#searchInput").addEventListener("input", renderRegister);
  $("#statusFilter").addEventListener("change", renderRegister);

  $("#exportCsvBtn").addEventListener("click", exportCsv);

  $("#renewLicenceType").addEventListener("change", updateRenewPreview);
  $("#renewForm").addEventListener("submit", submitRenew);

  $("#modalBackdrop").addEventListener("click", closeModals);

  $$("[data-close-modal]").forEach((button) => {
    button.addEventListener("click", closeModals);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModals();
  });

  document.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");

    if (actionButton) {
      const action = actionButton.dataset.action;
      const id = actionButton.dataset.id;

      if (action === "view") openDetails(id);
      if (action === "renew") openRenew(id);
      if (action === "revoke") revokeRecord(id);
    }

    const detailAction = event.target.closest("[data-detail-action]");

    if (detailAction && state.currentRecordId) {
      const id = state.currentRecordId;

      if (detailAction.dataset.detailAction === "print") {
        printReceipt(id);
      }

      if (detailAction.dataset.detailAction === "renew") {
        closeModals();
        openRenew(id);
      }

      if (detailAction.dataset.detailAction === "revoke") {
        revokeRecord(id);
      }
    }
  });
}

/* ADMIN LOGIN */

const loginScreen = $("#loginScreen");
const appShell = $(".app-shell");
const loginForm = $("#loginForm");
const loginError = $("#loginError");

let appStarted = false;

appShell.style.display = "none";

async function verifyAdmin(session) {
  if (!session) return false;

  const { data, error } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error || !data) {
    await db.auth.signOut();

    loginError.textContent =
      "This account is not an authorised admin.";

    return false;
  }

  try {
    if (!appStarted) {
      await loadRecords();
      wireEvents();
      renderAll();
      appStarted = true;
    }
  } catch (loadError) {
    loginError.textContent =
      "Unable to load database records: " + loadError.message;

    return false;
  }

  loginScreen.style.display = "none";
  appShell.style.display = "";
  loginError.textContent = "";

  return true;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  loginError.textContent = "Checking login...";

  const email = $("#adminEmail").value;
  const password = $("#adminPassword").value;

  const { data, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    loginError.textContent =
      "Login failed. Check your email and password.";

    return;
  }

  await verifyAdmin(data.session);
});

/* RESTORE EXISTING LOGIN SESSION */

(async () => {
  const { data, error } = await db.auth.getSession();

  if (error) {
    loginError.textContent = "Unable to check login session.";
    return;
  }

  if (passwordRecoveryMode) {
    showPasswordRecovery();
    return;
  }

  if (data.session) {
    await verifyAdmin(data.session);
  }
})();

/* PASSWORD RECOVERY */

const resetPasswordScreen = $("#resetPasswordScreen");
const resetPasswordForm = $("#resetPasswordForm");
const resetPasswordError = $("#resetPasswordError");
const forgotPasswordBtn = $("#forgotPasswordBtn");

forgotPasswordBtn.addEventListener("click", async () => {
  const email = $("#adminEmail").value.trim();

  if (!email) {
    loginError.textContent = "Enter your admin email first.";
    return;
  }

  loginError.textContent = "Sending recovery email...";

  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: "https://kjegan06.github.io/TTE-DIARY-Licence-Portal/"
  });

  if (error) {
    loginError.textContent = error.message;
    return;
  }

  loginError.textContent = "Recovery email sent. Check your inbox.";
});

function showPasswordRecovery() {
  passwordRecoveryMode = true;
  loginScreen.style.display = "none";
  appShell.style.display = "none";
  resetPasswordScreen.style.display = "block";
  resetPasswordError.textContent = "";
}

/* SAVE NEW PASSWORD */

resetPasswordForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const password = $("#newAdminPassword").value;
  const confirmPassword = $("#confirmAdminPassword").value;

  if (password.length < 8) {
    resetPasswordError.textContent =
      "Password must contain at least 8 characters.";
    return;
  }

  if (password !== confirmPassword) {
    resetPasswordError.textContent = "Passwords do not match.";
    return;
  }

  const { data: sessionData, error: sessionError } =
    await db.auth.getSession();

  if (sessionError || !sessionData.session) {
    resetPasswordError.textContent =
      "Recovery session is missing or expired. Request a fresh reset email and open its link in the same browser where you requested it.";
    return;
  }

  resetPasswordError.textContent = "Updating password...";

  const { error } = await db.auth.updateUser({
    password: password
  });

  if (error) {
    resetPasswordError.textContent = error.message;
    return;
  }

  await db.auth.signOut();

  resetPasswordForm.reset();
  resetPasswordScreen.style.display = "none";
  loginScreen.style.display = "block";
  appShell.style.display = "none";

  loginError.textContent =
    "Password updated successfully. Please log in with your new password.";
});
