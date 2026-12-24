(function () {
  "use strict";

  const API_BASE =
    window.SPP_API_BASE ||
    (window.location.protocol === "file:"
      ? "http://localhost:5501/api"
      : `${window.location.origin}/api`);

  const TOKEN_KEY = "spp_admin_token_v3";
  const USER_KEY = "spp_admin_user_v3";

  const DEFAULT_OFFER = {
    enabled: false,
    percent: 80,
    banner:
      "💥 Diwali Mega Bumper Sale: Flat 80% OFF on all crackers! Direct Sivakasi Factory Rates",
  };

  const state = {
    orders: [],
    categories: [],
    types: [],
    products: [],
    enquiries: [],
    newsletter: [],
    news: [],
    offer: Object.assign({}, DEFAULT_OFFER),
    activeTab: "orders",
    activeOrderId: null,
    manualOrderItems: [],
    dbConnected: false,
  };

  /* ================= API & HELPERS ================= */
  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  }

  function setSession(token, username) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, username);
  }

  function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }

  async function apiFetch(path, options = {}) {
    const headers = Object.assign(
      { "Content-Type": "application/json" },
      options.headers || {}
    );
    let token = getToken();
    if (window.sppFirebaseAuth && path !== "/admin/login" && path !== "/admin/firebase-login") {
      try {
        const fbToken = await window.sppFirebaseAuth.getFreshToken();
        if (fbToken) {
          token = fbToken;
          sessionStorage.setItem(TOKEN_KEY, fbToken);
        }
      } catch {
        // Fall back to stored token
      }
    }
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== "/admin/login" && path !== "/admin/firebase-login") {
      clearSession();
      renderAuth();
      throw new Error("Session expired. Please sign in again.");
    }
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatINR(num) {
    return "₹" + (Number(num) || 0).toLocaleString("en-IN");
  }

  function formatPaymentMethod(method) {
    const map = {
      CASH_ON_DELIVERY: "Cash on Delivery",
      UPI_GPAY: "UPI / GPay / PhonePe",
      BANK_TRANSFER: "Bank Transfer",
      DIRECT_ORDER: "Direct Order",
    };
    return map[method] || method || "Direct Order";
  }

  function calcDiscount(mrp, price) {
    const m = Number(mrp) || 0;
    const p = Number(price) || 0;
    if (m <= 0 || p >= m) return 0;
    return Math.round(((m - p) / m) * 100);
  }

  function formatTimestamp(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso || "");
    const datePart = d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const timePart = d
      .toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
      .toLowerCase();
    return `${datePart}, ${timePart}`;
  }

  function slugify(str) {
    return String(str || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  }

  function getCategoryName(catId) {
    const found = state.categories.find((c) => c.id === catId);
    return found ? found.name : "Uncategorized";
  }

  function getTypeName(typeId) {
    const found = state.types.find((t) => t.id === typeId);
    return found ? found.name : "General";
  }

  function orderTotal(order) {
    if (order.totalAmount !== undefined && order.totalAmount !== null) {
      return Number(order.totalAmount) || 0;
    }
    return (order.items || []).reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 0),
      0
    );
  }

  function showToast(msg, type = "info") {
    const box = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /* ================= HEALTH & DATA SYNC ================= */
  async function checkHealth() {
    const pill = document.getElementById("atlasStatusPill");
    const loginBanner = document.getElementById("loginAtlasBanner");
    try {
      const h = await apiFetch("/health");
      state.dbConnected = Boolean(h.dbConnected);
      if (state.dbConnected) {
        pill.textContent = "● Atlas Connected";
        pill.className = "atlas-status-pill online";
        loginBanner.classList.add("hidden");
      } else {
        pill.textContent = "● Atlas Disconnected";
        pill.className = "atlas-status-pill offline";
        loginBanner.textContent =
          "MongoDB Atlas is not connected yet. Add your MONGODB_URI to backend/.env and restart the server.";
        loginBanner.classList.remove("hidden");
      }
    } catch {
      state.dbConnected = false;
      pill.textContent = "● Backend Offline";
      pill.className = "atlas-status-pill offline";
      loginBanner.textContent =
        "Backend server unreachable. Run 'npm start' inside backend/ to connect to MongoDB Atlas.";
      loginBanner.classList.remove("hidden");
    }
  }

  async function fetchAllAdminData() {
    const [orders, categories, types, products, enquiries, newsletter, offer, news] =
      await Promise.all([
        apiFetch("/orders"),
        apiFetch("/categories"),
        apiFetch("/types"),
        apiFetch("/products"),
        apiFetch("/enquiries"),
        apiFetch("/newsletter"),
        apiFetch("/offers"),
        apiFetch("/news"),
      ]);

    state.orders = orders;
    state.categories = categories;
    state.types = types;
    state.products = products;
    state.enquiries = enquiries;
    state.newsletter = newsletter;
    state.news = news;
    state.offer = Object.assign({}, DEFAULT_OFFER, offer || {});
    renderAll();
  }

  /* ================= AUTH ================= */
  async function renderAuth() {
    const authed = Boolean(getToken());
    const hintUser = sessionStorage.getItem(USER_KEY) || "admin";
    const hintEl = document.getElementById("hintUsername");
    if (hintEl) hintEl.textContent = hintUser;
    document.getElementById("loginView").classList.toggle("hidden", authed);
    document.getElementById("adminShell").classList.toggle("hidden", !authed);

    await checkHealth();
    if (authed) {
      try {
        await fetchAllAdminData();
      } catch (err) {
        showToast(err.message, "error");
      }
    }
  }

  function initAuth() {
    const passInput = document.getElementById("loginPassword");
    const toggleBtn = document.getElementById("togglePasswordBtn");
    toggleBtn.addEventListener("click", () => {
      const hidden = passInput.type === "password";
      passInput.type = hidden ? "text" : "password";
      toggleBtn.innerHTML = hidden
        ? '<i class="fa-regular fa-eye-slash"></i>'
        : '<i class="fa-regular fa-eye"></i>';
    });

    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = document.getElementById("loginUsername").value.trim();
      const password = passInput.value;
      const err = document.getElementById("loginError");
      try {
        let res;
        if (username.includes("@") && window.sppFirebaseAuth) {
          const fb = await window.sppFirebaseAuth.signInWithEmail(username, password);
          res = await apiFetch("/admin/firebase-login", {
            method: "POST",
            body: JSON.stringify({ idToken: fb.idToken }),
          });
        } else {
          res = await apiFetch("/admin/login", {
            method: "POST",
            body: JSON.stringify({ username, password }),
          });
        }
        err.classList.add("hidden");
        setSession(res.token, res.username);
        passInput.value = "";
        await renderAuth();
        showToast("Signed in & synced with MongoDB Atlas", "success");
      } catch (ex) {
        err.textContent = ex.message || "Invalid credentials.";
        err.classList.remove("hidden");
      }
    });

    const googleBtn = document.getElementById("googleLoginBtn");
    if (googleBtn) {
      googleBtn.addEventListener("click", async () => {
        const err = document.getElementById("loginError");
        if (!window.sppFirebaseAuth) {
          err.textContent = "Firebase SDK is not loaded. Please refresh and try again.";
          err.classList.remove("hidden");
          return;
        }
        try {
          const fb = await window.sppFirebaseAuth.signInWithGoogle();
          const res = await apiFetch("/admin/firebase-login", {
            method: "POST",
            body: JSON.stringify({ idToken: fb.idToken }),
          });
          err.classList.add("hidden");
          setSession(res.token, res.username);
          await renderAuth();
          showToast("Signed in with Google (Firebase)", "success");
        } catch (ex) {
          err.textContent = ex.message || "Google sign-in failed.";
          err.classList.remove("hidden");
        }
      });
    }

    document.getElementById("logoutBtn").addEventListener("click", async () => {
      if (window.sppFirebaseAuth) {
        await window.sppFirebaseAuth.signOut();
      }
      clearSession();
      renderAuth();
      showToast("Signed out");
    });
  }

  /* ================= TABS ================= */
  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tab}`);
    });
  }

  function initTabs() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
  }

  /* ================= TAB 1: ORDERS (MONGODB) ================= */
  function matchesDateFilter(iso, mode) {
    if (mode === "ALL") return true;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return true;
    const now = new Date();
    if (mode === "TODAY") {
      return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
      );
    }
    if (mode === "WEEK") return now - d <= 7 * 24 * 60 * 60 * 1000;
    if (mode === "MONTH") {
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }
    return true;
  }

  function renderOrders() {
    const counts = {
      total: state.orders.length,
      revenue: 0,
      Pending: 0,
      Confirmed: 0,
      Processing: 0,
      Delivered: 0,
      Cancelled: 0,
    };

    state.orders.forEach((o) => {
      if (counts[o.status] !== undefined) counts[o.status]++;
      if (o.status !== "Cancelled") counts.revenue += orderTotal(o);
    });

    document.getElementById("statTotalOrders").textContent = counts.total;
    document.getElementById("statTotalRevenue").textContent = formatINR(counts.revenue);
    document.getElementById("statPendingOrders").textContent = counts.Pending;
    document.getElementById("statConfirmedOrders").textContent = counts.Confirmed;
    document.getElementById("statProcessingOrders").textContent = counts.Processing;
    document.getElementById("statDeliveredOrders").textContent = counts.Delivered;
    document.getElementById("statCancelledOrders").textContent = counts.Cancelled;

    const q = document.getElementById("orderSearch").value.trim().toLowerCase();
    const st = document.getElementById("orderStatusFilter").value;
    const dt = document.getElementById("orderDateFilter").value;

    const filtered = state.orders.filter((o) => {
      if (st !== "ALL" && o.status !== st) return false;
      if (!matchesDateFilter(o.createdAt, dt)) return false;
      if (q) {
        const c = o.customer || {};
        const hay = `${o.orderNumber || o.id} ${o.invoiceNo} ${c.name} ${c.mobile}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("ordersCountLabel").textContent =
      `${filtered.length} of ${state.orders.length} orders`;

    const container = document.getElementById("ordersList");
    if (!filtered.length) {
      container.innerHTML =
        '<div class="empty-box">No orders found in MongoDB Atlas yet. Place an order on the storefront or click "+ New Order".</div>';
      return;
    }

    container.innerHTML = filtered
      .map((o) => {
        const orderKey = o.orderNumber || o.id;
        const c = o.customer || {};
        const total = orderTotal(o);
        const fullAddr = [c.address, c.city, c.pincode].filter(Boolean).join(", ");
        const itemsHtml = (o.items || [])
          .map(
            (it) => `
              <tr>
                <td>
                  <div class="order-item-prod">
                    <img class="order-item-thumb" src="${escapeHtml(it.image || "./assets/crackers/1.webp")}" alt="${escapeHtml(it.name)}" />
                    <div>
                      <strong>${escapeHtml(it.name)}</strong>
                      ${it.code ? `<span class="order-item-code">(${escapeHtml(it.code)})</span>` : ""}
                    </div>
                  </div>
                </td>
                <td>${escapeHtml(it.packing || "-")}</td>
                <td class="center">${Number(it.qty)}</td>
                <td class="num">${formatINR(it.mrp)}</td>
                <td class="num"><strong>${formatINR(it.price)}</strong></td>
                <td class="num"><strong>${formatINR(Number(it.price) * Number(it.qty))}</strong></td>
              </tr>
            `
          )
          .join("");

        return `
          <article class="order-card">
            <div class="order-card-head">
              <div class="order-id-group">
                <span class="order-num">#${escapeHtml(orderKey)}</span>
                <span class="inv-pill">📄 ${escapeHtml(o.invoiceNo)}</span>
                <span class="order-status-pill st-${escapeHtml(o.status)}">${escapeHtml(o.status)}</span>
              </div>
              <span class="order-timestamp">${escapeHtml(formatTimestamp(o.createdAt))}</span>
            </div>

            <div class="order-card-customer">
              <div class="cust-lines">
                <div class="cust-name-line">👤 ${escapeHtml(c.name)}</div>
                <div>📞 Mobile: ${escapeHtml(c.mobile)}${c.email ? ` · ✉️ ${escapeHtml(c.email)}` : ""}</div>
                <div>📍 Address: ${escapeHtml(fullAddr)}</div>
                <div>💳 Payment: ${escapeHtml(formatPaymentMethod(o.paymentMethod))} · ${escapeHtml(o.paymentStatus || "Pending")}${c.referred ? ` · Ref: ${escapeHtml(c.referred)}` : ""}</div>
              </div>
              <button type="button" class="btn btn-outline" data-view-order="${escapeHtml(orderKey)}">
                👁️ View Order
              </button>
            </div>

            <div class="order-items-wrap">
              <table class="order-items-table">
                <thead>
                  <tr>
                    <th>CRACKER ITEM</th>
                    <th>PACKING</th>
                    <th class="center">QTY</th>
                    <th class="num">MRP</th>
                    <th class="num">OFFER PRICE</th>
                    <th class="num">TOTAL</th>
                  </tr>
                </thead>
                <tbody>${itemsHtml}</tbody>
              </table>
              <div class="order-card-foot">Order Total: ${formatINR(total)}</div>
            </div>
          </article>
        `;
      })
      .join("");

    container.querySelectorAll("[data-view-order]").forEach((btn) => {
      btn.addEventListener("click", () => openOrderModal(btn.dataset.viewOrder));
    });
  }

  function openOrderModal(orderKey) {
    const order = state.orders.find((o) => (o.orderNumber || o.id) === orderKey);
    if (!order) return;
    state.activeOrderId = orderKey;

    const c = order.customer || {};
    const fullAddr = [c.address, c.city, c.pincode].filter(Boolean).join(", ");
    const total = orderTotal(order);

    document.getElementById("orderModalTitle").textContent = `Order #${orderKey}`;
    document.getElementById("orderDetailStatus").value = order.status;
    document.getElementById("orderDetailPayment").value = order.paymentStatus || "Pending";
    document.getElementById("orderDetailNote").value = order.note || "";

    const rowsHtml = (order.items || [])
      .map(
        (it, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(it.name)}${it.code ? ` (${escapeHtml(it.code)})` : ""}</td>
            <td>${escapeHtml(it.packing || "-")}</td>
            <td>${Number(it.qty)}</td>
            <td>${formatINR(it.price)}</td>
            <td><strong>${formatINR(Number(it.price) * Number(it.qty))}</strong></td>
          </tr>
        `
      )
      .join("");

    document.getElementById("printableInvoice").innerHTML = `
      <div class="invoice-top">
        <div>
          <h4>Siva's Pyro Paradise</h4>
          <p>Sivakasi to Sattur Main Road, Konampatti, Sivakasi - 626189</p>
          <p>Phone / GPay: +91 96559 82583 | Email: sivaspyroparadise@gmail.com</p>
        </div>
        <div style="text-align:right;">
          <strong>${escapeHtml(order.invoiceNo)}</strong>
          <p>Order: #${escapeHtml(orderKey)}</p>
          <p>${escapeHtml(formatTimestamp(order.createdAt))}</p>
        </div>
      </div>

      <div class="invoice-cust-box">
        <div>
          <strong>Billed To:</strong><br />
          ${escapeHtml(c.name)}<br />
          ${escapeHtml(fullAddr)}
        </div>
        <div>
          <strong>Contact &amp; Payment:</strong><br />
          Mobile: ${escapeHtml(c.mobile)}<br />
          ${c.email ? `Email: ${escapeHtml(c.email)}<br />` : ""}
          Method: ${escapeHtml(formatPaymentMethod(order.paymentMethod))}<br />
          Status: ${escapeHtml(order.status)} · Payment: ${escapeHtml(order.paymentStatus || "Pending")}
        </div>
      </div>

      <table class="mini-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Cracker Item</th>
            <th>Packing</th>
            <th>Qty</th>
            <th>Offer Price</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div style="display:flex;justify-content:space-between;align-items:center;padding-top:12px;font-weight:700;font-size:15px;">
        <span style="font-size:12px;font-weight:500;color:#6e695f;">${escapeHtml(order.note || "Direct Factory Wholesale Order")}</span>
        <span>Total Amount: ${formatINR(total)}</span>
      </div>
    `;

    openModal("orderModal");
  }

  function initOrderEvents() {
    ["orderSearch", "orderStatusFilter", "orderDateFilter"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderOrders);
      document.getElementById(id).addEventListener("change", renderOrders);
    });

    document.getElementById("refreshOrdersBtn").addEventListener("click", async () => {
      try {
        state.orders = await apiFetch("/orders");
        renderOrders();
        showToast("Orders refreshed from MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("clearOrdersBtn").addEventListener("click", async () => {
      if (!state.orders.length) return;
      if (!confirm("Delete ALL orders from MongoDB Atlas?")) return;
      try {
        await apiFetch("/orders", { method: "DELETE" });
        state.orders = [];
        renderOrders();
        showToast("All orders deleted from MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("saveOrderBtn").addEventListener("click", async () => {
      try {
        const updated = await apiFetch(`/orders/${encodeURIComponent(state.activeOrderId)}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: document.getElementById("orderDetailStatus").value,
            paymentStatus: document.getElementById("orderDetailPayment").value,
            note: document.getElementById("orderDetailNote").value.trim(),
          }),
        });
        const idx = state.orders.findIndex(
          (o) => (o.orderNumber || o.id) === state.activeOrderId
        );
        if (idx !== -1) state.orders[idx] = updated;
        renderOrders();
        closeModal("orderModal");
        showToast(`Order #${state.activeOrderId} updated in MongoDB Atlas`, "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("deleteSingleOrderBtn").addEventListener("click", async () => {
      if (!confirm(`Delete order #${state.activeOrderId} from MongoDB Atlas?`)) return;
      try {
        await apiFetch(`/orders/${encodeURIComponent(state.activeOrderId)}`, {
          method: "DELETE",
        });
        state.orders = state.orders.filter(
          (o) => (o.orderNumber || o.id) !== state.activeOrderId
        );
        renderOrders();
        closeModal("orderModal");
        showToast("Order deleted", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("printInvoiceBtn").addEventListener("click", () => window.print());

    function populateOrderProductPicker() {
      const q = document.getElementById("ordProductSearch").value.trim().toLowerCase();
      const pick = document.getElementById("ordProductPick");
      const countEl = document.getElementById("ordProductMatchCount");
      const matches = state.products.filter((p) => {
        if (!q) return true;
        return `${p.code} ${p.name}`.toLowerCase().includes(q);
      });

      countEl.textContent = `${matches.length} of ${state.products.length} crackers`;
      if (!matches.length) {
        pick.innerHTML = '<option value="">No matching crackers found</option>';
        return;
      }

      pick.innerHTML = matches
        .map(
          (p) =>
            `<option value="${escapeHtml(p.id)}">${escapeHtml(p.code)} — ${escapeHtml(
              p.name
            )} (${formatINR(p.price)})</option>`
        )
        .join("");
    }

    document.getElementById("ordProductSearch").addEventListener("input", populateOrderProductPicker);
    document.getElementById("ordProductSearch").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("addOrderItemBtn").click();
      }
    });

    document.getElementById("topNewOrderBtn").addEventListener("click", () => {
      state.manualOrderItems = [];
      document.getElementById("createOrderForm").reset();
      document.getElementById("ordCustCity").value = "Tamil Nadu";
      document.getElementById("ordProductSearch").value = "";
      populateOrderProductPicker();
      renderManualOrderItems();
      openModal("createOrderModal");
    });

    document.getElementById("addOrderItemBtn").addEventListener("click", () => {
      const pid = document.getElementById("ordProductPick").value;
      const qty = Math.max(1, parseInt(document.getElementById("ordItemQty").value, 10) || 1);
      const prod = state.products.find((p) => p.id === pid);
      if (!prod) return;
      const existing = state.manualOrderItems.find((x) => x.code === prod.code);
      if (existing) {
        existing.qty += qty;
      } else {
        state.manualOrderItems.push({
          productId: prod.id,
          code: prod.code,
          name: prod.name,
          packing: prod.per,
          qty,
          mrp: Number(prod.mrp),
          price: Number(prod.price),
          image: prod.image,
        });
      }
      renderManualOrderItems();
    });

    document.getElementById("createOrderForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.manualOrderItems.length) {
        showToast("Please add at least one cracker item.", "error");
        return;
      }
      try {
        const created = await apiFetch("/orders/manual", {
          method: "POST",
          body: JSON.stringify({
            status: document.getElementById("ordStatus").value,
            customer: {
              name: document.getElementById("ordCustName").value.trim(),
              mobile: document.getElementById("ordCustMobile").value.trim(),
              address: document.getElementById("ordCustAddress").value.trim(),
              city: document.getElementById("ordCustCity").value.trim(),
              pincode: document.getElementById("ordCustPincode").value.trim(),
            },
            items: state.manualOrderItems,
          }),
        });
        state.orders.unshift(created);
        renderOrders();
        closeModal("createOrderModal");
        switchTab("orders");
        showToast(`Saved order #${created.orderNumber} to MongoDB Atlas`, "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  function renderManualOrderItems() {
    const tbody = document.getElementById("manualOrderItemsBody");
    if (!state.manualOrderItems.length) {
      tbody.innerHTML =
        '<tr><td colspan="6" style="text-align:center;color:#6e695f;">No items added yet.</td></tr>';
      document.getElementById("manualOrderTotal").textContent = "₹0";
      return;
    }
    let total = 0;
    tbody.innerHTML = state.manualOrderItems
      .map((it, idx) => {
        const line = it.price * it.qty;
        total += line;
        return `
          <tr>
            <td>${escapeHtml(it.name)} (${escapeHtml(it.code)})</td>
            <td>${escapeHtml(it.packing)}</td>
            <td>${it.qty}</td>
            <td>${formatINR(it.price)}</td>
            <td><strong>${formatINR(line)}</strong></td>
            <td>
              <button type="button" class="inline-del-link" data-rm-line="${idx}">Remove</button>
            </td>
          </tr>
        `;
      })
      .join("");
    document.getElementById("manualOrderTotal").textContent = formatINR(total);
    tbody.querySelectorAll("[data-rm-line]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.manualOrderItems.splice(Number(btn.dataset.rmLine), 1);
        renderManualOrderItems();
      });
    });
  }

  /* ================= TAB 2: CATEGORIES ================= */
  function renderCategories() {
    const q = document.getElementById("categorySearch").value.trim().toLowerCase();
    const list = state.categories.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.slug} ${c.description || ""}`.toLowerCase().includes(q);
    });

    document.getElementById("categoriesCountLabel").textContent =
      `${list.length} of ${state.categories.length} categories`;

    const grid = document.getElementById("categoriesGrid");
    if (!list.length) {
      grid.innerHTML = '<div class="empty-box" style="grid-column:1/-1;">No categories found.</div>';
      return;
    }

    grid.innerHTML = list
      .map((c) => {
        const typeCount = state.types.filter((t) => t.categoryId === c.id).length;
        return `
          <article class="meta-card">
            <div class="meta-card-top">
              <div class="meta-card-title"><span>📁</span><span>${escapeHtml(c.name)}</span></div>
              <span class="slug-pill">${escapeHtml(c.slug)}</span>
            </div>
            <span class="cream-pill">${typeCount} Cracker Types</span>
            <p class="meta-card-desc">${escapeHtml(c.description || "No description provided.")}</p>
            <div class="card-btn-pair">
              <button type="button" class="btn btn-outline" data-edit-cat="${escapeHtml(c.id)}">
                ✏️ Edit
              </button>
              <button type="button" class="btn btn-danger" data-del-cat="${escapeHtml(c.id)}">
                🗑️ Delete
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-edit-cat]").forEach((btn) => {
      btn.addEventListener("click", () => openCategoryModal(btn.dataset.editCat));
    });
    grid.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cat = state.categories.find((x) => x.id === btn.dataset.delCat);
        if (!cat || !confirm(`Delete category "${cat.name}"?`)) return;
        try {
          await apiFetch(`/categories/${encodeURIComponent(cat.id)}`, { method: "DELETE" });
          state.categories = state.categories.filter((x) => x.id !== cat.id);
          syncDropdowns();
          renderCategories();
          renderTypes();
          renderProducts();
          showToast(`Deleted category "${cat.name}"`, "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }

  function openCategoryModal(catId = null) {
    document.getElementById("categoryForm").reset();
    if (catId) {
      const cat = state.categories.find((c) => c.id === catId);
      if (!cat) return;
      document.getElementById("categoryModalTitle").textContent = "Edit Category";
      document.getElementById("catId").value = cat.id;
      document.getElementById("catName").value = cat.name;
      document.getElementById("catSlug").value = cat.slug;
      document.getElementById("catDesc").value = cat.description || "";
    } else {
      document.getElementById("categoryModalTitle").textContent = "Add Category";
      document.getElementById("catId").value = "";
    }
    openModal("categoryModal");
  }

  function initCategoryEvents() {
    document.getElementById("categorySearch").addEventListener("input", renderCategories);
    document.getElementById("addCategoryBtn").addEventListener("click", () => openCategoryModal());
    document.getElementById("refreshCategoriesBtn").addEventListener("click", async () => {
      try {
        state.categories = await apiFetch("/categories");
        syncDropdowns();
        renderCategories();
        showToast("Categories refreshed from MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("catName").addEventListener("input", (e) => {
      if (!document.getElementById("catId").value) {
        document.getElementById("catSlug").value = slugify(e.target.value);
      }
    });

    document.getElementById("categoryForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("catId").value;
      const body = {
        name: document.getElementById("catName").value.trim(),
        slug: slugify(document.getElementById("catSlug").value),
        description: document.getElementById("catDesc").value.trim(),
      };
      try {
        if (id) {
          const updated = await apiFetch(`/categories/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: JSON.stringify(body),
          });
          const idx = state.categories.findIndex((c) => c.id === id);
          if (idx !== -1) state.categories[idx] = updated;
          showToast(`Updated category "${updated.name}"`, "success");
        } else {
          const created = await apiFetch("/categories", {
            method: "POST",
            body: JSON.stringify(body),
          });
          state.categories.push(created);
          showToast(`Added category "${created.name}"`, "success");
        }
        syncDropdowns();
        renderCategories();
        renderTypes();
        renderProducts();
        closeModal("categoryModal");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================= TAB 3: CRACKER TYPES ================= */
  function renderTypes() {
    const q = document.getElementById("typeSearch").value.trim().toLowerCase();
    const catFilter = document.getElementById("typeCategoryFilter").value;

    const list = state.types.filter((t) => {
      if (catFilter !== "ALL" && t.categoryId !== catFilter) return false;
      if (q) {
        const hay = `${t.name} ${t.slug} ${t.description || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("typesCountLabel").textContent =
      `${list.length} of ${state.types.length} cracker types`;

    const grid = document.getElementById("typesGrid");
    if (!list.length) {
      grid.innerHTML = '<div class="empty-box" style="grid-column:1/-1;">No cracker types found.</div>';
      return;
    }

    grid.innerHTML = list
      .map(
        (t) => `
          <article class="meta-card">
            <div class="meta-card-top">
              <div class="meta-card-title"><span>🏷️</span><span>${escapeHtml(t.name)}</span></div>
              <span class="slug-pill">${escapeHtml(t.slug)}</span>
            </div>
            <span class="cream-pill">📁 ${escapeHtml(getCategoryName(t.categoryId))}</span>
            <p class="meta-card-desc">${escapeHtml(t.description || "No description provided.")}</p>
            <div class="card-btn-pair">
              <button type="button" class="btn btn-outline" data-edit-type="${escapeHtml(t.id)}">
                ✏️ Edit
              </button>
              <button type="button" class="btn btn-danger" data-del-type="${escapeHtml(t.id)}">
                🗑️ Delete
              </button>
            </div>
          </article>
        `
      )
      .join("");

    grid.querySelectorAll("[data-edit-type]").forEach((btn) => {
      btn.addEventListener("click", () => openTypeModal(btn.dataset.editType));
    });
    grid.querySelectorAll("[data-del-type]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const t = state.types.find((x) => x.id === btn.dataset.delType);
        if (!t || !confirm(`Delete cracker type "${t.name}"?`)) return;
        try {
          await apiFetch(`/types/${encodeURIComponent(t.id)}`, { method: "DELETE" });
          state.types = state.types.filter((x) => x.id !== t.id);
          syncDropdowns();
          renderTypes();
          renderCategories();
          renderProducts();
          showToast(`Deleted cracker type "${t.name}"`, "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }

  function openTypeModal(typeId = null) {
    syncDropdowns();
    document.getElementById("typeForm").reset();
    if (typeId) {
      const t = state.types.find((x) => x.id === typeId);
      if (!t) return;
      document.getElementById("typeModalTitle").textContent = "Edit Cracker Type";
      document.getElementById("typeId").value = t.id;
      document.getElementById("typeCategoryId").value = t.categoryId;
      document.getElementById("typeName").value = t.name;
      document.getElementById("typeSlug").value = t.slug;
      document.getElementById("typeDesc").value = t.description || "";
    } else {
      document.getElementById("typeModalTitle").textContent = "Add Cracker Type";
      document.getElementById("typeId").value = "";
      document.getElementById("typeCategoryId").value = "";
    }
    openModal("typeModal");
  }

  function initTypeEvents() {
    document.getElementById("typeSearch").addEventListener("input", renderTypes);
    document.getElementById("typeCategoryFilter").addEventListener("change", renderTypes);
    document.getElementById("addTypeBtn").addEventListener("click", () => openTypeModal());
    document.getElementById("refreshTypesBtn").addEventListener("click", async () => {
      try {
        state.types = await apiFetch("/types");
        syncDropdowns();
        renderTypes();
        showToast("Cracker types refreshed from MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("typeName").addEventListener("input", (e) => {
      if (!document.getElementById("typeId").value) {
        document.getElementById("typeSlug").value = slugify(e.target.value);
      }
    });

    document.getElementById("typeForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("typeId").value;
      const categoryId = document.getElementById("typeCategoryId").value;
      const name = document.getElementById("typeName").value.trim();
      const slug = slugify(document.getElementById("typeSlug").value) || slugify(name);
      const description = document.getElementById("typeDesc").value.trim();

      if (!categoryId) {
        showToast("Please select a Parent Category.", "error");
        return;
      }

      try {
        if (id) {
          const updated = await apiFetch(`/types/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: JSON.stringify({ categoryId, name, slug, description }),
          });
          const idx = state.types.findIndex((x) => x.id === id);
          if (idx !== -1) state.types[idx] = updated;
          showToast(`Updated cracker type "${name}"`, "success");
        } else {
          const created = await apiFetch("/types", {
            method: "POST",
            body: JSON.stringify({ categoryId, name, slug, description }),
          });
          state.types.push(created);
          showToast(`Added cracker type "${name}"`, "success");
        }
        syncDropdowns();
        renderTypes();
        renderCategories();
        renderProducts();
        closeModal("typeModal");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================= TAB 4: PRODUCTS ================= */
  function syncDropdowns() {
    const catOpts = state.categories
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
      .join("");

    const tcFilter = document.getElementById("typeCategoryFilter");
    const prevTc = tcFilter.value || "ALL";
    tcFilter.innerHTML = '<option value="ALL">All Categories</option>' + catOpts;
    tcFilter.value = state.categories.some((c) => c.id === prevTc) ? prevTc : "ALL";

    const pcFilter = document.getElementById("productCategoryFilter");
    const prevPc = pcFilter.value || "ALL";
    pcFilter.innerHTML = '<option value="ALL">All Categories</option>' + catOpts;
    pcFilter.value = state.categories.some((c) => c.id === prevPc) ? prevPc : "ALL";

    document.getElementById("typeCategoryId").innerHTML =
      '<option value="">Select Category</option>' + catOpts;
    document.getElementById("prodCategoryId").innerHTML = catOpts;

    syncProductTypeFilters();
  }

  function syncProductTypeFilters() {
    const selectedCat = document.getElementById("productCategoryFilter").value;
    const ptFilter = document.getElementById("productTypeFilter");
    const prevPt = ptFilter.value || "ALL";
    const matchingTypes =
      selectedCat === "ALL"
        ? state.types
        : state.types.filter((t) => t.categoryId === selectedCat);

    ptFilter.innerHTML =
      '<option value="ALL">All Types</option>' +
      matchingTypes
        .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`)
        .join("");
    ptFilter.value = matchingTypes.some((t) => t.id === prevPt) ? prevPt : "ALL";
  }

  function syncModalProductTypes(catId, selectedTypeId = null) {
    const ptSelect = document.getElementById("prodTypeId");
    const types = state.types.filter((t) => t.categoryId === catId);
    const list = types.length ? types : state.types;
    ptSelect.innerHTML = list
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`)
      .join("");
    if (selectedTypeId && list.some((t) => t.id === selectedTypeId)) {
      ptSelect.value = selectedTypeId;
    }
  }

  function renderProducts() {
    const q = document.getElementById("productSearch").value.trim().toLowerCase();
    const cat = document.getElementById("productCategoryFilter").value;
    const typ = document.getElementById("productTypeFilter").value;

    const list = state.products.filter((p) => {
      if (cat !== "ALL" && p.categoryId !== cat) return false;
      if (typ !== "ALL" && p.typeId !== typ) return false;
      if (q) {
        const hay = `${p.name} ${p.code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("productsCountLabel").textContent =
      `${list.length} of ${state.products.length} products`;

    const grid = document.getElementById("productsGrid");
    if (!list.length) {
      grid.innerHTML = '<div class="empty-box" style="grid-column:1/-1;">No crackers found.</div>';
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const disc = calcDiscount(p.mrp, p.price);
        const perPart = p.per ? ` (${escapeHtml(p.per)})` : "";
        const hiddenTag = p.visible === false ? '<span class="hidden-badge">Hidden</span>' : "";
        return `
          <article class="admin-prod-card">
            <div class="admin-prod-media">
              <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" />
            </div>
            <div class="admin-prod-code">${escapeHtml(p.code)}${hiddenTag}</div>
            <div class="admin-prod-name">${escapeHtml(p.name)}</div>
            <div class="admin-prod-prices">
              ${Number(p.mrp) > Number(p.price) ? `<s class="admin-prod-mrp">${formatINR(p.mrp)}</s>` : ""}
              <span class="admin-prod-offer">${formatINR(p.price)}</span>
              ${disc > 0 ? `<span class="admin-prod-disc-pill">${disc}% OFF</span>` : ""}
            </div>
            <div class="admin-prod-meta">
              ${escapeHtml(getCategoryName(p.categoryId))} · ${escapeHtml(getTypeName(p.typeId))}${perPart}
            </div>
            <div class="card-btn-pair">
              <button type="button" class="btn btn-outline" data-edit-prod="${escapeHtml(p.id)}">
                Edit
              </button>
              <button type="button" class="btn btn-danger" data-del-prod="${escapeHtml(p.id)}">
                Delete
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-edit-prod]").forEach((btn) => {
      btn.addEventListener("click", () => openProductModal(btn.dataset.editProd));
    });
    grid.querySelectorAll("[data-del-prod]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const p = state.products.find((x) => x.id === btn.dataset.delProd);
        if (!p || !confirm(`Delete "${p.name}" (${p.code})?`)) return;
        try {
          await apiFetch(`/products/${encodeURIComponent(p.id)}`, { method: "DELETE" });
          state.products = state.products.filter((x) => x.id !== p.id);
          renderProducts();
          showToast(`Deleted "${p.name}"`, "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }

  function updateModalDiscountBox() {
    const mrp = Number(document.getElementById("prodMrp").value) || 0;
    const price = Number(document.getElementById("prodPrice").value) || 0;
    const disc = calcDiscount(mrp, price);
    const box = document.getElementById("prodDiscountBox");
    box.textContent = `${disc}% OFF`;
    box.classList.toggle("has-discount", disc > 0);
  }

  function updateModalImagePreview(src, label) {
    const row = document.getElementById("prodImagePreviewRow");
    if (!src) {
      row.classList.add("hidden");
      return;
    }
    document.getElementById("prodImagePreview").src = src;
    document.getElementById("prodImageName").textContent =
      label || (src.startsWith("data:") ? "Uploaded image" : src.split("/").pop());
    row.classList.remove("hidden");
  }

  function openProductModal(prodId = null) {
    syncDropdowns();
    document.getElementById("productForm").reset();
    document.getElementById("prodImageFile").value = "";

    if (prodId) {
      const p = state.products.find((x) => x.id === prodId);
      if (!p) return;
      document.getElementById("productModalTitle").textContent = "Edit Cracker";
      document.getElementById("prodId").value = p.id;
      document.getElementById("prodCode").value = p.code;
      document.getElementById("prodName").value = p.name;
      document.getElementById("prodCategoryId").value = p.categoryId;
      syncModalProductTypes(p.categoryId, p.typeId);
      document.getElementById("prodMrp").value = p.mrp;
      document.getElementById("prodPrice").value = p.price;
      document.getElementById("prodPer").value = p.per || "";
      document.getElementById("prodTag").value = p.tag || "";
      document.getElementById("prodDesc").value = p.description || "";
      document.getElementById("prodVisible").checked = p.visible !== false;
      document.getElementById("prodImage").value = p.image || "./assets/crackers/1.webp";
      updateModalImagePreview(p.image);
    } else {
      document.getElementById("productModalTitle").textContent = "Add Cracker";
      document.getElementById("prodId").value = "";
      const firstCat = state.categories[0] ? state.categories[0].id : "";
      document.getElementById("prodCategoryId").value = firstCat;
      syncModalProductTypes(firstCat);
      document.getElementById("prodVisible").checked = true;
      document.getElementById("prodImage").value = "./assets/crackers/1.webp";
      updateModalImagePreview(null);
    }

    updateModalDiscountBox();
    openModal("productModal");
  }

  function readUploadedCrackerImage(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = reader.result;
        if (typeof Image === "undefined" || file.size <= 160 * 1024) {
          resolve(rawUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx2d = canvas.getContext("2d");
          ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/webp", 0.84));
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function initProductEvents() {
    document.getElementById("productSearch").addEventListener("input", renderProducts);
    document.getElementById("productCategoryFilter").addEventListener("change", () => {
      syncProductTypeFilters();
      renderProducts();
    });
    document.getElementById("productTypeFilter").addEventListener("change", renderProducts);
    document.getElementById("addProductBtn").addEventListener("click", () => openProductModal());

    document.getElementById("prodCategoryId").addEventListener("change", (e) => {
      syncModalProductTypes(e.target.value);
    });

    document.getElementById("prodMrp").addEventListener("input", updateModalDiscountBox);
    document.getElementById("prodPrice").addEventListener("input", updateModalDiscountBox);

    document.getElementById("prodImageFile").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const dataUrl = await readUploadedCrackerImage(file);
      document.getElementById("prodImage").value = dataUrl;
      updateModalImagePreview(dataUrl, file.name);
    });

    document.getElementById("deleteAllProductsBtn").addEventListener("click", async () => {
      if (!state.products.length) return;
      if (!confirm("Delete ALL products from MongoDB Atlas?")) return;
      try {
        await apiFetch("/products", { method: "DELETE" });
        state.products = [];
        renderProducts();
        showToast("All products deleted", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("productForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("prodId").value;
      const body = {
        name: document.getElementById("prodName").value.trim(),
        code: document.getElementById("prodCode").value.trim(),
        categoryId: document.getElementById("prodCategoryId").value,
        typeId: document.getElementById("prodTypeId").value,
        per: document.getElementById("prodPer").value.trim(),
        mrp: Number(document.getElementById("prodMrp").value),
        price: Number(document.getElementById("prodPrice").value),
        tag: document.getElementById("prodTag").value.trim(),
        description: document.getElementById("prodDesc").value.trim(),
        visible: document.getElementById("prodVisible").checked,
        image: document.getElementById("prodImage").value.trim() || "./assets/crackers/1.webp",
      };

      try {
        if (id) {
          const updated = await apiFetch(`/products/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: JSON.stringify(body),
          });
          const idx = state.products.findIndex((x) => x.id === id);
          if (idx !== -1) state.products[idx] = updated;
          showToast(`Updated "${updated.name}"`, "success");
        } else {
          const created = await apiFetch("/products", {
            method: "POST",
            body: JSON.stringify(body),
          });
          state.products.unshift(created);
          showToast(`Added "${created.name}" to MongoDB Atlas`, "success");
        }
        renderProducts();
        closeModal("productModal");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================= TAB 5: ENQUIRIES ================= */
  function renderEnquiries() {
    const typeFilter = document.getElementById("enquiryTypeFilter").value;
    const list = state.enquiries.filter(
      (e) => typeFilter === "ALL" || e.type === typeFilter
    );

    document.getElementById("enquiriesCountLabel").textContent = `${list.length} enquiries`;
    const box = document.getElementById("enquiriesList");
    if (!list.length) {
      box.innerHTML = '<div class="empty-box">No enquiries found.</div>';
      return;
    }

    box.innerHTML = list
      .map(
        (e) => `
          <article class="enquiry-card">
            <div class="enquiry-top">
              <span class="enquiry-type">${escapeHtml(e.type)}</span>
              <span class="enquiry-date">${escapeHtml(formatTimestamp(e.createdAt))}</span>
            </div>
            <div class="enquiry-name">${escapeHtml(e.name || "Anonymous")}</div>
            <div class="enquiry-bottom">
              <div>
                Phone:
                <a class="enquiry-phone" href="tel:${escapeHtml(e.phone)}">${escapeHtml(e.phone)}</a>
                ${e.note ? ` · <span>${escapeHtml(e.note)}</span>` : ""}
              </div>
              <button type="button" class="inline-del-link" data-del-enq="${escapeHtml(e.id)}">
                Delete
              </button>
            </div>
          </article>
        `
      )
      .join("");

    box.querySelectorAll("[data-del-enq]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await apiFetch(`/enquiries/${encodeURIComponent(btn.dataset.delEnq)}`, {
            method: "DELETE",
          });
          state.enquiries = state.enquiries.filter((x) => x.id !== btn.dataset.delEnq);
          renderEnquiries();
          showToast("Enquiry removed", "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }

  function initEnquiryEvents() {
    document.getElementById("enquiryTypeFilter").addEventListener("change", renderEnquiries);
    document.getElementById("addEnquiryBtn").addEventListener("click", () => {
      document.getElementById("enquiryForm").reset();
      openModal("enquiryModal");
    });

    document.getElementById("clearEnquiriesBtn").addEventListener("click", async () => {
      if (!state.enquiries.length || !confirm("Clear ALL enquiries from MongoDB Atlas?")) return;
      try {
        await apiFetch("/enquiries", { method: "DELETE" });
        state.enquiries = [];
        renderEnquiries();
        showToast("All enquiries cleared", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("enquiryForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch("/enquiries", {
          method: "POST",
          body: JSON.stringify({
            type: document.getElementById("enqType").value,
            name: document.getElementById("enqName").value.trim() || "Anonymous",
            phone: document.getElementById("enqPhone").value.trim(),
            note: document.getElementById("enqNote").value.trim(),
          }),
        });
        state.enquiries.unshift(res.enquiry);
        renderEnquiries();
        closeModal("enquiryModal");
        showToast("Enquiry saved to MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================= TAB 6: NEWSLETTER ================= */
  function renderNewsletter() {
    const q = document.getElementById("newsletterSearch").value.trim().toLowerCase();
    const list = state.newsletter.filter((s) => {
      if (!q) return true;
      return `${s.email} ${s.source || ""}`.toLowerCase().includes(q);
    });

    document.getElementById("newsletterCountLabel").textContent = `${list.length} subscribers`;
    const box = document.getElementById("newsletterList");
    if (!list.length) {
      box.innerHTML = '<div class="empty-box">No newsletter subscribers yet.</div>';
      return;
    }

    box.innerHTML = list
      .map(
        (s) => `
          <article class="enquiry-card">
            <div class="enquiry-top">
              <span class="enquiry-type">SUBSCRIBED · ${escapeHtml(s.source || "Website")}</span>
              <span class="enquiry-date">${escapeHtml(formatTimestamp(s.createdAt))}</span>
            </div>
            <div class="enquiry-bottom">
              <strong style="color:#1f1d1a;font-size:14px;">${escapeHtml(s.email)}</strong>
              <button type="button" class="inline-del-link" data-del-sub="${escapeHtml(s.id)}">
                Remove
              </button>
            </div>
          </article>
        `
      )
      .join("");

    box.querySelectorAll("[data-del-sub]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await apiFetch(`/newsletter/${encodeURIComponent(btn.dataset.delSub)}`, {
            method: "DELETE",
          });
          state.newsletter = state.newsletter.filter((x) => x.id !== btn.dataset.delSub);
          renderNewsletter();
          showToast("Subscriber removed", "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }

  function initNewsletterEvents() {
    document.getElementById("newsletterSearch").addEventListener("input", renderNewsletter);
    document.getElementById("addSubscriberBtn").addEventListener("click", () => {
      document.getElementById("subscriberForm").reset();
      document.getElementById("subSource").value = "Website Footer";
      openModal("subscriberModal");
    });

    document.getElementById("subscriberForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch("/newsletter", {
          method: "POST",
          body: JSON.stringify({
            email: document.getElementById("subEmail").value.trim().toLowerCase(),
            source: document.getElementById("subSource").value.trim() || "Admin",
          }),
        });
        state.newsletter.unshift(res.subscriber);
        renderNewsletter();
        closeModal("subscriberModal");
        showToast("Subscriber saved to MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("exportNewsletterCsvBtn").addEventListener("click", () => {
      const csv = [
        "Email,Source,Subscribed At",
        ...state.newsletter.map(
          (s) => `"${s.email}","${s.source || ""}","${formatTimestamp(s.createdAt)}"`
        ),
      ].join("\r\n");
      downloadFile("sivapyro-newsletter.csv", csv, "text/csv;charset=utf-8;");
      showToast("Exported newsletter CSV", "success");
    });

    document.getElementById("clearNewsletterBtn").addEventListener("click", async () => {
      if (!state.newsletter.length || !confirm("Remove ALL newsletter subscribers?")) return;
      try {
        await apiFetch("/newsletter", { method: "DELETE" });
        state.newsletter = [];
        renderNewsletter();
        showToast("Cleared newsletter list", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================= TAB 7: OFFERS ================= */
  function renderOfferPreview() {
    const enabled = document.getElementById("offerEnabled").checked;
    const pct = Math.min(95, Math.max(1, Number(document.getElementById("offerPercent").value) || 80));

    document.querySelectorAll(".preset-pill").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.pct) === pct);
    });

    const sample = state.products[0] || {
      name: "Flower Pots Big",
      per: "10 Box",
      typeId: "",
      mrp: 1460,
      price: 146,
      image: "./assets/crackers/flowerpots big.jpeg",
    };

    const mrp = Number(sample.mrp) || 1000;
    const offerPrice = enabled
      ? Math.max(1, Math.round((mrp * (100 - pct)) / 100))
      : Number(sample.price) || mrp;
    const displayPct = enabled ? pct : calcDiscount(mrp, offerPrice);
    const saved = Math.max(0, mrp - offerPrice);

    const badge = document.getElementById("offerPrevBadge");
    badge.textContent = `${displayPct}% off`;
    badge.classList.toggle("hidden", displayPct <= 0);

    document.getElementById("offerPrevImg").src = sample.image;
    document.getElementById("offerPrevTitle").textContent = sample.name;
    document.getElementById("offerPrevMeta").textContent =
      `${sample.per || "1 Pack"} · ${getTypeName(sample.typeId)}`;
    document.getElementById("offerPrevPrice").textContent = formatINR(offerPrice);
    const prevMrp = document.getElementById("offerPrevMrp");
    prevMrp.textContent = formatINR(mrp);
    prevMrp.classList.toggle("hidden", mrp <= offerPrice);
    document.getElementById("offerPrevSave").textContent =
      saved > 0
        ? `Customer Saves ${formatINR(saved)} (${displayPct}% OFF)`
        : "Standard MRP Pricing";
  }

  function renderOffersTab() {
    document.getElementById("offerEnabled").checked = Boolean(state.offer.enabled);
    document.getElementById("offerPercent").value = state.offer.percent || 80;
    document.getElementById("offerBanner").value = state.offer.banner || DEFAULT_OFFER.banner;
    renderOfferPreview();
  }

  function initOfferEvents() {
    document.getElementById("offerEnabled").addEventListener("change", renderOfferPreview);
    document.getElementById("offerPercent").addEventListener("input", renderOfferPreview);

    document.querySelectorAll(".preset-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("offerPercent").value = btn.dataset.pct;
        renderOfferPreview();
      });
    });

    document.getElementById("offerForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const enabled = document.getElementById("offerEnabled").checked;
      const percent = Math.min(
        95,
        Math.max(1, Number(document.getElementById("offerPercent").value) || 80)
      );
      const banner = document.getElementById("offerBanner").value.trim();

      try {
        const res = await apiFetch("/offers", {
          method: "PUT",
          body: JSON.stringify({ enabled, percent, banner }),
        });
        state.offer = res.offer;
        if (Array.isArray(res.products)) state.products = res.products;
        renderProducts();
        renderOfferPreview();
        showToast(
          enabled
            ? `Applied ${percent}% OFF across ${state.products.length} Atlas products`
            : "Offer settings saved in MongoDB Atlas",
          "success"
        );
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================= TAB 8: NEWS TICKER ================= */
  function renderNewsPreview() {
    const activeItems = state.news.filter((n) => n.active !== false);
    document.getElementById("newsPreviewCount").textContent = `${activeItems.length} live`;

    const strip = document.getElementById("newsTickerPreview");
    if (!activeItems.length) {
      strip.innerHTML =
        '<span class="news-preview-empty">No live news cards yet — click "+ Add News Card" to publish running text on the website.</span>';
      return;
    }

    const chipHtml = activeItems
      .map((n) => {
        const badge = n.badge ? `<span class="chip-badge">${escapeHtml(n.badge)}</span>` : "";
        const title = n.title ? `<span class="chip-title">${escapeHtml(n.title)}:</span>` : "";
        return `<span class="news-preview-chip">${badge}${title}<span>${escapeHtml(n.text)}</span></span>`;
      })
      .join("");

    strip.innerHTML = `<div class="news-preview-track">${chipHtml}${chipHtml}</div>`;
  }

  function renderNews() {
    renderNewsPreview();

    const q = document.getElementById("newsSearch").value.trim().toLowerCase();
    const statusFilter = document.getElementById("newsStatusFilter").value;

    const list = state.news.filter((n) => {
      if (statusFilter === "ACTIVE" && n.active === false) return false;
      if (statusFilter === "HIDDEN" && n.active !== false) return false;
      if (!q) return true;
      return `${n.badge || ""} ${n.title || ""} ${n.text || ""}`
        .toLowerCase()
        .includes(q);
    });

    document.getElementById("newsCountLabel").textContent =
      `${list.length} of ${state.news.length} news cards`;

    const grid = document.getElementById("newsGrid");
    if (!list.length) {
      grid.innerHTML =
        '<div class="empty-box" style="grid-column:1/-1;">No news cards found. Click "+ Add News Card" to publish running news on the website.</div>';
      return;
    }

    grid.innerHTML = list
      .map((n) => {
        const isLive = n.active !== false;
        const badge = escapeHtml(n.badge || "NEWS");
        const title = n.title ? escapeHtml(n.title) : "Running News Card";
        return `
          <article class="meta-card">
            <div class="meta-card-top">
              <div class="meta-card-title">
                <span>📰</span>
                <span>${title}</span>
              </div>
              <button
                type="button"
                class="news-status-pill ${isLive ? "live" : "paused"}"
                data-toggle-news="${escapeHtml(n.id)}"
                title="Click to toggle visibility on website"
              >
                ${isLive ? "● Live" : "Hidden"}
              </button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="cream-pill">${badge}</span>
              <span class="slug-pill">Order: ${Number(n.sortOrder) || 0}</span>
            </div>
            <p class="meta-card-desc">${escapeHtml(n.text)}</p>
            <div class="card-btn-pair">
              <button type="button" class="btn btn-outline" data-edit-news="${escapeHtml(n.id)}">
                Edit
              </button>
              <button type="button" class="btn btn-danger" data-del-news="${escapeHtml(n.id)}">
                Delete
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-edit-news]").forEach((btn) => {
      btn.addEventListener("click", () => openNewsModal(btn.dataset.editNews));
    });

    grid.querySelectorAll("[data-toggle-news]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const item = state.news.find((x) => x.id === btn.dataset.toggleNews);
        if (!item) return;
        try {
          const updated = await apiFetch(`/news/${encodeURIComponent(item.id)}`, {
            method: "PUT",
            body: JSON.stringify({
              badge: item.badge || "NEWS",
              title: item.title || "",
              text: item.text,
              link: item.link || "",
              sortOrder: Number(item.sortOrder) || 0,
              active: item.active === false,
            }),
          });
          const idx = state.news.findIndex((x) => x.id === item.id);
          if (idx !== -1) state.news[idx] = updated;
          renderNews();
          showToast(
            updated.active !== false
              ? "News card is now live on website"
              : "News card hidden from website",
            "success"
          );
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });

    grid.querySelectorAll("[data-del-news]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const item = state.news.find((x) => x.id === btn.dataset.delNews);
        if (!item || !confirm(`Delete news card "${item.title || item.text.slice(0, 40)}"?`)) {
          return;
        }
        try {
          await apiFetch(`/news/${encodeURIComponent(item.id)}`, { method: "DELETE" });
          state.news = state.news.filter((x) => x.id !== item.id);
          renderNews();
          showToast("News card deleted", "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }

  function openNewsModal(newsId = null) {
    document.getElementById("newsForm").reset();
    if (newsId) {
      const n = state.news.find((x) => x.id === newsId);
      if (!n) return;
      document.getElementById("newsModalTitle").textContent = "Edit News Card";
      document.getElementById("newsId").value = n.id;
      document.getElementById("newsBadge").value = n.badge || "NEWS";
      document.getElementById("newsTitle").value = n.title || "";
      document.getElementById("newsText").value = n.text || "";
      document.getElementById("newsSortOrder").value = Number(n.sortOrder) || 0;
      document.getElementById("newsActive").checked = n.active !== false;
    } else {
      document.getElementById("newsModalTitle").textContent = "Add News Card";
      document.getElementById("newsId").value = "";
      document.getElementById("newsBadge").value = "NEWS";
      document.getElementById("newsSortOrder").value = state.news.length;
      document.getElementById("newsActive").checked = true;
    }
    openModal("newsModal");
  }

  function initNewsEvents() {
    document.getElementById("newsSearch").addEventListener("input", renderNews);
    document.getElementById("newsStatusFilter").addEventListener("change", renderNews);
    document.getElementById("addNewsBtn").addEventListener("click", () => openNewsModal());
    document.getElementById("refreshNewsBtn").addEventListener("click", async () => {
      try {
        state.news = await apiFetch("/news");
        renderNews();
        showToast("News cards refreshed from MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("newsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("newsId").value;
      const body = {
        badge: document.getElementById("newsBadge").value.trim() || "NEWS",
        title: document.getElementById("newsTitle").value.trim(),
        text: document.getElementById("newsText").value.trim(),
        link: "",
        sortOrder: Number(document.getElementById("newsSortOrder").value) || 0,
        active: document.getElementById("newsActive").checked,
      };

      if (!body.text) {
        showToast("Running news text is required.", "error");
        return;
      }

      try {
        if (id) {
          const updated = await apiFetch(`/news/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: JSON.stringify(body),
          });
          const idx = state.news.findIndex((x) => x.id === id);
          if (idx !== -1) state.news[idx] = updated;
          showToast("Updated news card in MongoDB Atlas", "success");
        } else {
          const created = await apiFetch("/news", {
            method: "POST",
            body: JSON.stringify(body),
          });
          state.news.push(created);
          showToast("Added news card to running ticker!", "success");
        }
        state.news.sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
        renderNews();
        closeModal("newsModal");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================= SETTINGS, BACKUP & HTML EXPORT ================= */
  function generateOrderNowTbodyHtml() {
    const grouped = new Map();
    state.products
      .filter((p) => p.visible !== false)
      .forEach((p) => {
        const label = getTypeName(p.typeId).toUpperCase();
        if (!grouped.has(label)) grouped.set(label, []);
        grouped.get(label).push(p);
      });

    const cartSvg =
      '<svg class="cart-btn-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zm10 0c-1.1 0-1.99.9-1.99 2S15.9 22 17 22s2-.9 2-2-.9-2-2-2zM7.16 14.26l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1 1 0 0 0 20 3.5H5.21l-.94-2H1v2h2l3.6 7.59-1.35 2.44C4.52 15.37 5.48 17 7 17h12v-2H7.42c-.14 0-.25-.11-.26-.24z"/></svg>';

    const parts = ['        <tbody id="productTable">'];
    grouped.forEach((items, sectionName) => {
      parts.push(
        `          <tr class="product-category">\n            <td colspan="5">${escapeHtml(sectionName)}</td>\n          </tr>`
      );
      items.forEach((p) => {
        const disc = calcDiscount(p.mrp, p.price);
        const tagCls = String(p.tag || "").toUpperCase() === "BESTSELLER" ? "tag-best" : "tag-top";
        parts.push(`          <tr class="product-card">
            <td class="card-media">${
              disc > 0 ? `\n              <span class="badge-discount">${disc}% off</span>` : ""
            }${
          p.tag
            ? `\n              <span class="badge-tag ${tagCls}">${escapeHtml(p.tag)}</span>`
            : ""
        }
              <img src="${escapeHtml(p.image)}" class="product-img" alt="${escapeHtml(p.name)}" loading="lazy" />
            </td>
            <td class="card-title">${escapeHtml(p.name)}</td>
            <td class="card-code">${escapeHtml(p.code)}</td>
            <td class="card-pricing">
              <span class="price" data-price="${Number(p.price)}">${formatINR(p.price)}</span>${
          Number(p.mrp) > Number(p.price)
            ? `\n              <s class="mrp">${formatINR(p.mrp)}</s>`
            : ""
        }${p.per ? `\n              <span class="per">(${escapeHtml(p.per)})</span>` : ""}
            </td>
            <td class="card-actions">
              <button type="button" class="add-to-cart-btn" onclick="addToCartCard(this)">
                ${cartSvg}
                <span>ADD TO CART</span>
              </button>
              <div class="quantity-controls">
                <button type="button" class="qt-btn minus" onclick="updateQty(this, -1)" aria-label="Decrease quantity">−</button>
                <input type="number" class="quantity" value="0" min="0" readonly aria-label="Quantity for ${escapeHtml(p.name)}" />
                <button type="button" class="qt-btn plus" onclick="updateQty(this, 1)" aria-label="Increase quantity">+</button>
                <span class="subtotal">₹0</span>
              </div>
            </td>
          </tr>`);
      });
    });
    parts.push("        </tbody>");
    return parts.join("\n");
  }

  function initTopAndSettingsEvents() {
    document.getElementById("topExportHtmlBtn").addEventListener("click", () => {
      document.getElementById("exportHtmlOutput").value = generateOrderNowTbodyHtml();
      openModal("exportHtmlModal");
    });

    document.getElementById("copyHtmlExportBtn").addEventListener("click", async () => {
      const val = document.getElementById("exportHtmlOutput").value;
      try {
        await navigator.clipboard.writeText(val);
        showToast("Copied HTML snippet to clipboard", "success");
      } catch {
        document.getElementById("exportHtmlOutput").select();
        document.execCommand("copy");
        showToast("Copied HTML snippet", "success");
      }
    });

    document.getElementById("downloadHtmlExportBtn").addEventListener("click", () => {
      downloadFile(
        "ordernow-products-tbody.html",
        document.getElementById("exportHtmlOutput").value,
        "text/html"
      );
      showToast("Downloaded ordernow-products-tbody.html", "success");
    });

    document.getElementById("topSettingsBtn").addEventListener("click", () => {
      document.getElementById("secUsername").value = sessionStorage.getItem(USER_KEY) || "admin";
      openModal("settingsModal");
    });

    document.getElementById("securityForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch("/admin/credentials", {
          method: "PUT",
          body: JSON.stringify({
            username: document.getElementById("secUsername").value.trim(),
            currentPassword: document.getElementById("secCurrentPass").value,
            newPassword: document.getElementById("secNewPass").value,
          }),
        });
        setSession(res.token, res.username);
        document.getElementById("secCurrentPass").value = "";
        document.getElementById("secNewPass").value = "";
        document.getElementById("hintUsername").textContent = res.username;
        showToast("Updated admin credentials in MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("backupExportBtn").addEventListener("click", async () => {
      try {
        const backup = await apiFetch("/admin/backup");
        downloadFile(
          "sivapyro-atlas-backup.json",
          JSON.stringify(backup, null, 2),
          "application/json"
        );
        showToast("Downloaded MongoDB Atlas backup JSON", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("resetAllBtn").addEventListener("click", async () => {
      if (!confirm("Reset Categories, Cracker Types, Products & Offers in MongoDB Atlas back to defaults?")) {
        return;
      }
      try {
        await apiFetch("/admin/reset-seed", { method: "POST" });
        await fetchAllAdminData();
        closeModal("settingsModal");
        showToast("Catalog reset to default 166 crackers in MongoDB Atlas", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  function initModals() {
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll(".modal").forEach((modal) => {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal(modal.id);
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal:not(.hidden)").forEach((m) => closeModal(m.id));
      }
    });
  }

  function renderAll() {
    syncDropdowns();
    renderOrders();
    renderCategories();
    renderTypes();
    renderProducts();
    renderEnquiries();
    renderNewsletter();
    renderOffersTab();
    renderNews();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initAuth();
    initTabs();
    initOrderEvents();
    initCategoryEvents();
    initTypeEvents();
    initProductEvents();
    initEnquiryEvents();
    initNewsletterEvents();
    initOfferEvents();
    initNewsEvents();
    initTopAndSettingsEvents();
    initModals();
    renderAuth();
  });
})();
