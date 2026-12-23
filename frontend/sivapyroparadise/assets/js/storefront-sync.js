(function () {
  "use strict";

  const API_BASE =
    window.SPP_API_BASE ||
    (window.location.protocol === "file:"
      ? "http://localhost:5501/api"
      : `${window.location.origin}/api`);

  const ANCHOR_BY_TYPE_SLUG = {
    chakkars: "ground-chakkar-section",
    flowerpots: "flowerpots-section",
    rockets: "rocket-air-section",
    bombs: "bomb-section",
    "sound-crackers": "one-sound-section",
    giftbox: "gift-boxes-section",
  };

  let activeRequestId = 0;
  let initialFetchPromise = null;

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

  function bindImageModal() {
    const modal = document.getElementById("imageModal");
    const modalImg = document.getElementById("modalImage");
    const captionText = document.getElementById("caption");
    if (!modal || !modalImg || !captionText) return;

    document.querySelectorAll(".product-img").forEach((img) => {
      img.onclick = function () {
        modal.style.display = "block";
        modalImg.src = this.src;
        captionText.innerHTML = this.alt;
      };
    });
  }

  function renderOfferBanner(offer) {
    const existing = document.getElementById("sppOfferBanner");
    if (!offer || !offer.enabled || !offer.banner) {
      if (existing) existing.remove();
      return;
    }

    const banner = existing || document.createElement("div");
    banner.id = "sppOfferBanner";
    banner.style.cssText =
      "background:#111111;color:#f5d57d;text-align:center;padding:10px 16px;font-size:13px;font-weight:600;letter-spacing:0.4px;";
    banner.textContent = offer.banner;

    if (!existing) {
      const container = document.querySelector(".container");
      if (container && container.parentNode) {
        container.parentNode.insertBefore(banner, container);
      }
    }
  }

  function renderStatusRow(tbody, message, showRetry) {
    if (!tbody) return;
    tbody.classList.remove("is-loading");
    const retryHtml = showRetry
      ? '<button type="button" id="sppRetryCatalogBtn" class="catalog-reset-btn" style="margin-top:12px;">Retry</button>'
      : "";
    tbody.innerHTML = `
      <tr class="catalog-status-row">
        <td colspan="5">
          <div class="catalog-status-box">
            <p>${escapeHtml(message)}</p>
            ${retryHtml}
          </div>
        </td>
      </tr>
    `;
    const countEl = document.getElementById("orderSearchCount");
    if (countEl) countEl.textContent = showRetry ? "Unable to load" : "0 crackers";

    const retryBtn = document.getElementById("sppRetryCatalogBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => loadStorefront(true));
    }
  }

  function renderAtlasProducts(data) {
    const tbody = document.getElementById("productTable");
    if (!tbody) return;

    const products = Array.isArray(data && data.products) ? data.products : [];
    if (!products.length) {
      renderStatusRow(tbody, "No active crackers are currently available.", false);
      return;
    }

    const typesMap = new Map((data.types || []).map((t) => [t.id, t]));
    const grouped = new Map();

    products.forEach((p) => {
      const t = typesMap.get(p.typeId);
      const key = t ? t.id : "general";
      if (!grouped.has(key)) {
        grouped.set(key, {
          title: t ? t.name.toUpperCase() : "CRACKERS",
          slug: t ? t.slug : "",
          items: [],
        });
      }
      grouped.get(key).items.push(p);
    });

    const htmlParts = [];
    grouped.forEach((group) => {
      const anchor = ANCHOR_BY_TYPE_SLUG[group.slug];
      const idAttr = anchor ? ` id="${escapeHtml(anchor)}"` : "";
      htmlParts.push(
        `<tr class="product-category"${idAttr} data-category-name="${escapeHtml(group.title)}"><td colspan="5"><span class="cat-title-text">${escapeHtml(group.title)}</span><span class="cat-count-pill">✦ ${group.items.length} ITEMS</span></td></tr>`
      );

      group.items.forEach((p) => {
        const mrpHtml =
          Number(p.mrp) > Number(p.price) ? `<s class="mrp">${formatINR(p.mrp)}</s>` : "";
        const metaParts = [];
        if (p.code) metaParts.push(escapeHtml(p.code));
        if (p.per) metaParts.push(escapeHtml(p.per));
        const metaText = metaParts.join(" • ");

        htmlParts.push(`
          <tr class="product-card">
            <td class="card-media">
              <img src="${escapeHtml(p.image || "./assets/crackers/1.webp")}" class="product-img" alt="${escapeHtml(p.name)}" loading="lazy" />
            </td>
            <td class="card-title">${escapeHtml(p.name)}</td>
            <td class="card-pricing">
              ${mrpHtml}
              <span class="price" data-price="${Number(p.price)}">${formatINR(p.price)}</span>
            </td>
            <td class="card-code">${metaText}</td>
            <td class="card-actions">
              <div class="quantity-controls">
                <button type="button" class="qt-btn minus" onclick="updateQty(this, -1)" aria-label="Decrease quantity">−</button>
                <input type="number" class="quantity" value="0" min="0" readonly aria-label="Quantity for ${escapeHtml(p.name)}" />
                <button type="button" class="qt-btn plus" onclick="updateQty(this, 1)" aria-label="Increase quantity">+</button>
              </div>
              <span class="subtotal">₹0</span>
            </td>
          </tr>
        `);
      });
    });

    tbody.classList.remove("is-loading");
    tbody.innerHTML = htmlParts.join("\n");
    bindImageModal();
    if (typeof window.refreshOrderCatalogFilters === "function") {
      window.refreshOrderCatalogFilters();
    }
  }

  function fetchStorefrontFresh() {
    return fetch(`${API_BASE}/storefront?_=${Date.now()}`, {
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    }).then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return res.json();
    });
  }

  async function loadStorefront(forceNew) {
    const reqId = ++activeRequestId;
    const tbody = document.getElementById("productTable");
    try {
      const promise =
        !forceNew && initialFetchPromise ? initialFetchPromise : fetchStorefrontFresh();
      initialFetchPromise = null;
      const data = await promise;
      if (reqId !== activeRequestId) return;
      renderOfferBanner(data.offer);
      renderAtlasProducts(data);
    } catch {
      if (reqId !== activeRequestId) return;
      renderStatusRow(
        tbody,
        "Unable to load the latest product catalog. Please check your connection and try again.",
        true
      );
    }
  }

  // Start fetching immediately on script load (no artificial delay)
  initialFetchPromise = fetchStorefrontFresh();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => loadStorefront(false));
  } else {
    loadStorefront(false);
  }
})();
