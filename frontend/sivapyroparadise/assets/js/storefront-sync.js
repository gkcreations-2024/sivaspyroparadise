(function () {
  "use strict";

  const API_BASE =
    window.location.protocol === "file:"
      ? "http://localhost:5501/api"
      : `${window.location.origin}/api`;

  const ANCHOR_BY_TYPE_SLUG = {
    chakkars: "ground-chakkar-section",
    flowerpots: "flowerpots-section",
    rockets: "rocket-air-section",
    bombs: "bomb-section",
    "sound-crackers": "one-sound-section",
    giftbox: "gift-boxes-section",
  };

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

  function calcDiscount(mrp, price) {
    const m = Number(mrp) || 0;
    const p = Number(price) || 0;
    if (m <= 0 || p >= m) return 0;
    return Math.round(((m - p) / m) * 100);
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
    if (!offer || !offer.enabled || !offer.banner) return;
    const existing = document.getElementById("sppOfferBanner");
    if (existing) existing.remove();

    const banner = document.createElement("div");
    banner.id = "sppOfferBanner";
    banner.style.cssText =
      "background:#111111;color:#f5d57d;text-align:center;padding:10px 16px;font-size:13px;font-weight:600;letter-spacing:0.4px;";
    banner.textContent = offer.banner;

    const container = document.querySelector(".container");
    if (container && container.parentNode) {
      container.parentNode.insertBefore(banner, container);
    }
  }

  function renderAtlasProducts(data) {
    const tbody = document.getElementById("productTable");
    if (!tbody || !Array.isArray(data.products) || !data.products.length) return;

    const typesMap = new Map((data.types || []).map((t) => [t.id, t]));
    const grouped = new Map();

    data.products.forEach((p) => {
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

    const cartSvg =
      '<svg class="cart-btn-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zm10 0c-1.1 0-1.99.9-1.99 2S15.9 22 17 22s2-.9 2-2-.9-2-2-2zM7.16 14.26l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1 1 0 0 0 20 3.5H5.21l-.94-2H1v2h2l3.6 7.59-1.35 2.44C4.52 15.37 5.48 17 7 17h12v-2H7.42c-.14 0-.25-.11-.26-.24z"/></svg>';

    const htmlParts = [];
    grouped.forEach((group) => {
      const anchor = ANCHOR_BY_TYPE_SLUG[group.slug];
      const idAttr = anchor ? ` id="${escapeHtml(anchor)}"` : "";
      htmlParts.push(
        `<tr class="product-category"${idAttr}><td colspan="5">${escapeHtml(group.title)}</td></tr>`
      );

      group.items.forEach((p) => {
        const disc = calcDiscount(p.mrp, p.price);
        const tagText = String(p.tag || "").trim();
        const tagCls = tagText.toUpperCase() === "BESTSELLER" ? "tag-best" : "tag-top";
        const discHtml = disc > 0 ? `<span class="badge-discount">${disc}% off</span>` : "";
        const tagHtml = tagText
          ? `<span class="badge-tag ${tagCls}">${escapeHtml(tagText)}</span>`
          : "";
        const mrpHtml =
          Number(p.mrp) > Number(p.price) ? `<s class="mrp">${formatINR(p.mrp)}</s>` : "";
        const perHtml = p.per ? `<span class="per">(${escapeHtml(p.per)})</span>` : "";

        htmlParts.push(`
          <tr class="product-card">
            <td class="card-media">
              ${discHtml}
              ${tagHtml}
              <img src="${escapeHtml(p.image || "./assets/crackers/1.webp")}" class="product-img" alt="${escapeHtml(p.name)}" loading="lazy" />
            </td>
            <td class="card-title">${escapeHtml(p.name)}</td>
            <td class="card-code">${escapeHtml(p.code)}</td>
            <td class="card-pricing">
              <span class="price" data-price="${Number(p.price)}">${formatINR(p.price)}</span>
              ${mrpHtml}
              ${perHtml}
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
          </tr>
        `);
      });
    });

    tbody.innerHTML = htmlParts.join("\n");
    bindImageModal();
    if (typeof window.refreshOrderCatalogFilters === "function") {
      window.refreshOrderCatalogFilters();
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const res = await fetch(`${API_BASE}/storefront`);
      if (!res.ok) return;
      const data = await res.json();
      renderOfferBanner(data.offer);
      renderAtlasProducts(data);
    } catch {
      // Static HTML cards remain active if backend/Atlas is offline
    }
  });
})();
