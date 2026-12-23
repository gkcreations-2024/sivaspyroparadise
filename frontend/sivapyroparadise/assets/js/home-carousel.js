(function () {
  "use strict";

  const API_BASE =
    window.SPP_API_BASE ||
    (window.location.protocol === "file:"
      ? "http://localhost:5501/api"
      : `${window.location.origin}/api`);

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

  function renderCards(track, products, types) {
    const typesMap = new Map((types || []).map((t) => [t.id, t.name]));
    const featured = products.slice(0, 16);

    track.innerHTML = featured
      .map((p) => {
        const disc = calcDiscount(p.mrp, p.price);
        const typeName = typesMap.get(p.typeId) || "Crackers";
        const mrpHtml =
          Number(p.mrp) > Number(p.price)
            ? `<s class="hc-mrp">${formatINR(p.mrp)}</s>`
            : "";
        const discBadge =
          disc > 0 ? `<span class="hc-discount">${disc}% OFF</span>` : "";

        return `
          <a href="./ordernow.html" class="hc-card">
            <div class="hc-media">
              ${discBadge}
              <img src="${escapeHtml(p.image || "./assets/crackers/1.webp")}" alt="${escapeHtml(p.name)}" loading="lazy" />
            </div>
            <div class="hc-body">
              <span class="hc-cat">${escapeHtml(typeName)}</span>
              <h3 class="hc-title">${escapeHtml(p.name)}</h3>
              <div class="hc-price-row">
                <span class="hc-price">${formatINR(p.price)}</span>
                ${mrpHtml}
                ${p.per ? `<span class="hc-per">${escapeHtml(p.per)}</span>` : ""}
              </div>
            </div>
          </a>
        `;
      })
      .join("");
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const track = document.getElementById("homeProductTrack");
    const prevBtn = document.getElementById("homeCarouselPrev");
    const nextBtn = document.getElementById("homeCarouselNext");
    if (!track) return;

    const scrollStep = () => Math.max(260, Math.round(track.clientWidth * 0.75));

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        track.scrollBy({ left: -scrollStep(), behavior: "smooth" });
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        track.scrollBy({ left: scrollStep(), behavior: "smooth" });
      });
    }

    try {
      const res = await fetch(`${API_BASE}/storefront?_=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        console.warn(`[HomeCarousel] Failed to load products (HTTP ${res.status})`);
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.products) && data.products.length > 0) {
        renderCards(track, data.products, data.types);
      }
    } catch (err) {
      console.warn("[HomeCarousel] Unable to reach storefront API:", err && err.message ? err.message : err);
    }
  });
})();
