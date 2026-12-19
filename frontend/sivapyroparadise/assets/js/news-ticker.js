(function () {
  "use strict";

  const API_BASE =
    window.location.protocol === "file:"
      ? "http://localhost:5501/api"
      : `${window.location.origin}/api`;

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
        align-items: stretch;
        background: linear-gradient(90deg, #1c140d 0%, #2c1e12 50%, #1c140d 100%);
        border-top: 1px solid rgba(212, 168, 67, 0.35);
        border-bottom: 2px solid #b78d38;
        min-height: 46px;
        overflow: hidden;
        position: relative;
        z-index: 90;
        font-family: "Poppins", sans-serif;
      }

      .spp-news-viewport {
        flex: 1;
        overflow: hidden;
        display: flex;
        align-items: center;
        position: relative;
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
        gap: 9px;
        margin: 6px 12px;
        padding: 5px 14px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(212, 168, 67, 0.42);
        color: #ffffff;
        font-size: 13.5px;
        line-height: 1.3;
        text-decoration: none;
        white-space: nowrap;
        transition: background-color 0.2s ease, border-color 0.2s ease;
      }

      a.spp-news-card:hover {
        background: rgba(212, 168, 67, 0.22);
        border-color: #f5d57d;
      }

      .spp-news-badge {
        background: #d4a843;
        color: #1c140d;
        font-size: 10.5px;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        letter-spacing: 0.5px;
        text-transform: uppercase;
      }

      .spp-news-title {
        color: #f5d57d;
        font-weight: 700;
      }

      .spp-news-text {
        color: #ffffff;
        font-weight: 500;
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

      @media (max-width: 768px) {
        .spp-news-ticker-bar {
          min-height: 40px;
        }
        .spp-news-card {
          margin: 5px 8px;
          padding: 4px 11px;
          font-size: 12px;
          gap: 6px;
        }
        .spp-news-badge {
          font-size: 9.5px;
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
      <div class="spp-news-viewport">
        <div class="spp-news-track">
          <div class="spp-news-half">${halfHtml}</div>
          <div class="spp-news-half" aria-hidden="true">${halfHtml}</div>
        </div>
      </div>
    `;

    if (!existing) {
      const navbar = document.querySelector(".navbar");
      if (navbar && navbar.parentNode) {
        navbar.insertAdjacentElement("afterend", bar);
      } else {
        document.body.prepend(bar);
      }
    }
  }

  async function loadNewsTicker() {
    try {
      const res = await fetch(`${API_BASE}/news/public`);
      if (!res.ok) return;
      const data = await res.json();
      renderNewsTicker(data.items || []);
    } catch {
      // Silently ignore when offline
    }
  }

  window.renderSppNewsTicker = renderNewsTicker;
  window.refreshSppNewsTicker = loadNewsTicker;

  document.addEventListener("DOMContentLoaded", loadNewsTicker);
})();
