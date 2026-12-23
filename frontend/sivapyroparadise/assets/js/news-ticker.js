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

  function sanitizeLink(raw) {
    const val = String(raw || "").trim();
    if (!val) return "";
    if (/^(javascript|data|vbscript):/i.test(val)) return "";
    if (/^(https?:\/\/|\.{0,2}\/|#|[a-z0-9][a-z0-9._-]*(\.html?|\/|\?|#|$))/i.test(val)) {
      return val;
    }
    return "";
  }

  function injectStyles() {
    if (document.getElementById("sppNewsTickerStyle")) return;
    const style = document.createElement("style");
    style.id = "sppNewsTickerStyle";
    style.textContent = `
      .spp-news-ticker-bar {
        width: 100%;
        display: flex;
        align-items: center;
        background: linear-gradient(90deg, #1a0b1d 0%, #4a0e4e 50%, #1a0b1d 100%);
        border-top: 1px solid rgba(245, 213, 125, 0.28);
        border-bottom: 2px solid #d4a843;
        min-height: 44px;
        overflow: hidden;
        position: relative;
        z-index: 90;
        font-family: "Poppins", sans-serif;
        box-shadow: 0 4px 16px rgba(26, 11, 29, 0.18);
      }

      .spp-news-label {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 0 16px;
        height: 44px;
        background: linear-gradient(135deg, #d4a843 0%, #f5d57d 100%);
        color: #1c140d;
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.9px;
        text-transform: uppercase;
        z-index: 2;
        box-shadow: 4px 0 14px rgba(0, 0, 0, 0.28);
      }

      .spp-news-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #b91c1c;
        box-shadow: 0 0 0 0 rgba(185, 28, 28, 0.7);
        animation: sppNewsPulse 1.8s infinite;
      }

      @keyframes sppNewsPulse {
        0% { box-shadow: 0 0 0 0 rgba(185, 28, 28, 0.65); }
        70% { box-shadow: 0 0 0 7px rgba(185, 28, 28, 0); }
        100% { box-shadow: 0 0 0 0 rgba(185, 28, 28, 0); }
      }

      .spp-news-viewport {
        flex: 1;
        overflow: hidden;
        display: flex;
        align-items: center;
        position: relative;
        -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 3%, #000 97%, transparent 100%);
        mask-image: linear-gradient(90deg, transparent 0%, #000 3%, #000 97%, transparent 100%);
      }

      .spp-news-track {
        display: flex;
        align-items: center;
        width: max-content;
        will-change: transform;
        animation: sppNewsScroll var(--spp-ticker-duration, 24s) linear infinite;
      }

      .spp-news-ticker-bar:hover .spp-news-track,
      .spp-news-ticker-bar:focus-within .spp-news-track {
        animation-play-state: paused;
      }

      .spp-news-half {
        display: flex;
        align-items: center;
        flex-shrink: 0;
      }

      .spp-news-card {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 0 22px;
        color: #ffffff;
        font-size: 13.5px;
        line-height: 1.3;
        text-decoration: none;
        white-space: nowrap;
        position: relative;
        transition: color 0.2s ease;
      }

      .spp-news-card::after {
        content: "✦";
        margin-left: 22px;
        color: #f5d57d;
        font-size: 12px;
        opacity: 0.75;
      }

      a.spp-news-card:hover .spp-news-text {
        color: #f5d57d;
        text-decoration: underline;
      }

      .spp-news-badge {
        background: rgba(245, 213, 125, 0.16);
        border: 1px solid rgba(245, 213, 125, 0.5);
        color: #f5d57d;
        font-size: 10px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 6px;
        letter-spacing: 0.6px;
        text-transform: uppercase;
      }

      .spp-news-title {
        color: #f5d57d;
        font-weight: 700;
      }

      .spp-news-text {
        color: #f9fafb;
        font-weight: 500;
        letter-spacing: 0.2px;
      }

      .spp-news-link-arrow {
        color: #f5d57d;
        font-size: 12px;
        font-weight: 700;
      }

      @keyframes sppNewsScroll {
        0% {
          transform: translate3d(0, 0, 0);
        }
        100% {
          transform: translate3d(-50%, 0, 0);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .spp-news-track, .spp-news-dot { animation: none; }
        .spp-news-viewport { overflow-x: auto; mask-image: none; -webkit-mask-image: none; }
        .spp-news-half[aria-hidden="true"] { display: none; }
      }

      @media (max-width: 768px) {
        .spp-news-ticker-bar {
          min-height: 38px;
        }
        .spp-news-label {
          height: 38px;
          padding: 0 11px;
          font-size: 10px;
          gap: 6px;
        }
        .spp-news-card {
          padding: 0 14px;
          font-size: 12px;
          gap: 7px;
        }
        .spp-news-card::after {
          margin-left: 14px;
          font-size: 10px;
        }
        .spp-news-badge {
          font-size: 9px;
          padding: 2px 6px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function buildCardHtml(item) {
    const safeLink = sanitizeLink(item.link);
    const badgeHtml = item.badge
      ? `<span class="spp-news-badge">${escapeHtml(item.badge)}</span>`
      : "";
    const titleHtml = item.title
      ? `<span class="spp-news-title">${escapeHtml(item.title)}:</span>`
      : "";
    const textHtml = `<span class="spp-news-text">${escapeHtml(item.text)}</span>`;
    const arrowHtml = safeLink ? '<span class="spp-news-link-arrow">↗</span>' : "";
    const inner = `${badgeHtml}${titleHtml}${textHtml}${arrowHtml}`;

    if (safeLink) {
      const isExternal = /^https?:\/\//i.test(safeLink);
      const targetAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a class="spp-news-card" href="${escapeHtml(safeLink)}"${targetAttr}>${inner}</a>`;
    }
    return `<div class="spp-news-card">${inner}</div>`;
  }

  let lastNewsJson = null;
  let newsLoading = false;

  function renderNewsTicker(items) {
    const existing = document.getElementById("sppNewsTickerBar");
    if (!Array.isArray(items) || !items.length) {
      if (existing) existing.remove();
      return;
    }

    injectStyles();

    const singleCycleHtml = items.map(buildCardHtml).join("");
    const totalChars = items.reduce(
      (sum, it) =>
        sum +
        String(it.badge || "").length +
        String(it.title || "").length +
        String(it.text || "").length,
      0
    );
    const estWidth = Math.max(240, totalChars * 9 + items.length * 140);
    const repeatCount = Math.max(1, Math.min(8, Math.ceil(1800 / estWidth)));
    const halfHtml = new Array(repeatCount).fill(singleCycleHtml).join("");
    const durationSec = Math.max(18, Math.round((estWidth * repeatCount) / 72));

    const bar = existing || document.createElement("div");
    bar.id = "sppNewsTickerBar";
    bar.className = "spp-news-ticker-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Latest News");
    bar.style.setProperty("--spp-ticker-duration", `${durationSec}s`);
    bar.innerHTML = `
      <div class="spp-news-label">
        <span class="spp-news-dot" aria-hidden="true"></span>
        <span>Updates</span>
      </div>
      <div class="spp-news-viewport">
        <div class="spp-news-track">
          <div class="spp-news-half">${halfHtml}</div>
          <div class="spp-news-half" aria-hidden="true">${halfHtml}</div>
        </div>
      </div>
    `;

    if (!existing) {
      const navbar = document.querySelector(".spp-main-header") || document.querySelector(".navbar");
      if (navbar && navbar.parentNode) {
        navbar.insertAdjacentElement("afterend", bar);
      } else {
        document.body.prepend(bar);
      }
    }
  }

  async function loadNewsTicker() {
    if (newsLoading) return;
    newsLoading = true;
    try {
      const res = await fetch(`${API_BASE}/news/public?_=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        console.warn(`[NewsTicker] Failed to load news (HTTP ${res.status})`);
        return;
      }
      const data = await res.json();
      if (!Array.isArray(data.items)) throw new Error("Invalid news response");
      const json = JSON.stringify(data.items);
      if (json !== lastNewsJson) {
        renderNewsTicker(data.items);
        lastNewsJson = json;
      }
    } catch (err) {
      console.warn("[NewsTicker] Unable to reach news API:", err && err.message ? err.message : err);
    } finally {
      newsLoading = false;
    }
  }

  window.renderSppNewsTicker = renderNewsTicker;
  window.refreshSppNewsTicker = loadNewsTicker;

  document.addEventListener("DOMContentLoaded", () => {
    loadNewsTicker();
    window.setInterval(() => {
      if (!document.hidden) loadNewsTicker();
    }, 60000);
  });
})();
