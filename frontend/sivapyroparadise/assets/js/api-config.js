(function () {
  "use strict";

  // Centralized API base URL for Siva's Pyro Paradise storefront & admin.
  // In production on Netlify, keep `${window.location.origin}/api` when using `_redirects`,
  // or set `window.SPP_API_BASE = "https://your-hostinger-backend-domain/api"` before this script.
  const defaultBase =
    window.location.protocol === "file:"
      ? "http://localhost:5501/api"
      : `${window.location.origin}/api`;

  window.SPP_API_BASE = window.SPP_API_BASE || defaultBase;
  window.getSppApiBase = function () {
    return window.SPP_API_BASE;
  };
})();
