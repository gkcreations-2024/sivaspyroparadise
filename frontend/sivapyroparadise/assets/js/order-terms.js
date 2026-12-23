(function () {
  "use strict";

  const STORAGE_KEY_ACCEPTED = "spp_terms_accepted_v1";
  const STORAGE_KEY_AT = "spp_terms_accepted_at_v1";

  const LUCIDE_ICONS = {
    "check-circle":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    "credit-card":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>',
    banknote:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>',
    truck:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>',
    clock:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    "x-circle":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>',
    "rotate-ccw":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
    "alert-triangle":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
    phone:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    "shield-check":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>',
    "chevron-down":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    "file-text":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>',
    "arrow-right":
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  };

  const ORDER_TERMS = [
    {
      num: "01",
      title: "Order Confirmation",
      badge: "Required",
      highlight: true,
      icon: "check-circle",
      text: "Orders are confirmed only after stock verification and confirmation by Siva's Pyro Paradise. Minimum order amount is Rs. 2,500 /-.",
    },
    {
      num: "02",
      title: "Payment Methods",
      badge: "Payment",
      highlight: false,
      icon: "credit-card",
      text: "Accepted payment options include Cash on Delivery (where available), UPI / Google Pay / PhonePe / Paytm, and Direct Bank Transfer as selected at checkout.",
    },
    {
      num: "03",
      title: "Cash on Delivery",
      badge: "COD",
      highlight: false,
      icon: "banknote",
      text: "Cash on Delivery (Pay at Dispatch / Delivery) is subject to order verification and serviceability for your delivery location.",
    },
    {
      num: "04",
      title: "Delivery Charges",
      badge: "Shipping",
      highlight: false,
      icon: "truck",
      text: "Transport and delivery charges depend on order weight, carton count, and destination. Applicable charges will be confirmed by our team prior to dispatch.",
    },
    {
      num: "05",
      title: "Delivery Time",
      badge: "Timeline",
      highlight: false,
      icon: "clock",
      text: "Dispatch and delivery timelines vary by destination, transport partner schedule, and festive season volume. Estimated timelines are shared upon confirmation.",
    },
    {
      num: "06",
      title: "Order Cancellation",
      badge: "Policy",
      highlight: false,
      icon: "x-circle",
      text: "Any order cancellation request must be communicated promptly to our store team before the order is packed or handed over for dispatch.",
    },
    {
      num: "07",
      title: "Returns & Refunds",
      badge: "Policy",
      highlight: false,
      icon: "rotate-ccw",
      text: "Due to safety and transport regulations for fireworks, returns and refunds are handled strictly on a case-by-case basis after store review.",
    },
    {
      num: "08",
      title: "Damaged or Incorrect Products",
      badge: "Support",
      highlight: true,
      icon: "alert-triangle",
      text: "If you receive damaged or incorrect products, please contact us immediately upon delivery with your order ID and photos so our team can assist.",
    },
    {
      num: "09",
      title: "Customer Contact Information",
      badge: "Verification",
      highlight: false,
      icon: "phone",
      text: "Customers must provide an accurate full name, 10-digit mobile number, and complete delivery address with PIN code for order confirmation and delivery updates.",
    },
    {
      num: "10",
      title: "Privacy & Customer Information",
      badge: "Privacy",
      highlight: true,
      icon: "shield-check",
      text: "Your contact and address details are used strictly for order processing, dispatch coordination, and customer support, and are never sold to third parties.",
    },
  ];

  function renderCardsHtml(limit) {
    const list = limit ? ORDER_TERMS.slice(0, limit) : ORDER_TERMS;
    return list
      .map(
        (term) => `
        <article class="spp-term-card">
          <div class="spp-term-card-top">
            <span class="spp-term-icon" aria-hidden="true">${LUCIDE_ICONS[term.icon] || ""}</span>
            <span class="spp-term-pill${term.highlight ? " is-highlight" : ""}">${term.badge}</span>
          </div>
          <h3 class="spp-term-heading">${term.num}. ${term.title}</h3>
          <p class="spp-term-desc">${term.text}</p>
        </article>
      `
      )
      .join("");
  }

  function renderFullTermsAccordion(openByDefault) {
    const itemsHtml = ORDER_TERMS.map(
      (term) => `
      <li class="spp-terms-full-item">
        <strong>${term.num}. ${term.title}</strong>
        <span>${term.text}</span>
      </li>
    `
    ).join("");

    return `
      <div class="spp-terms-accordion">
        <button
          type="button"
          class="spp-terms-toggle-btn"
          id="sppTermsToggleBtn"
          aria-expanded="${openByDefault ? "true" : "false"}"
          aria-controls="sppTermsFullPanel"
        >
          <span class="spp-terms-toggle-left">
            <span style="width:18px;height:18px;display:inline-flex;">${LUCIDE_ICONS["file-text"]}</span>
            <span>View Complete Order Terms &amp; Conditions (All 10 Policies)</span>
          </span>
          <span class="spp-terms-chevron" aria-hidden="true">${LUCIDE_ICONS["chevron-down"]}</span>
        </button>
        <div id="sppTermsFullPanel" class="spp-terms-panel${openByDefault ? " is-open" : ""}">
          <ul class="spp-terms-full-list">${itemsHtml}</ul>
        </div>
      </div>
    `;
  }

  function bindAccordion(container) {
    const toggleBtn = container.querySelector("#sppTermsToggleBtn");
    const panel = container.querySelector("#sppTermsFullPanel");
    if (!toggleBtn || !panel) return;
    toggleBtn.addEventListener("click", () => {
      const expanded = toggleBtn.getAttribute("aria-expanded") === "true";
      toggleBtn.setAttribute("aria-expanded", String(!expanded));
      panel.classList.toggle("is-open", !expanded);
    });
  }

  function setStoredAcceptance(accepted) {
    try {
      if (accepted) {
        sessionStorage.setItem(STORAGE_KEY_ACCEPTED, "true");
        if (!sessionStorage.getItem(STORAGE_KEY_AT)) {
          sessionStorage.setItem(STORAGE_KEY_AT, new Date().toISOString());
        }
      } else {
        sessionStorage.removeItem(STORAGE_KEY_ACCEPTED);
        sessionStorage.removeItem(STORAGE_KEY_AT);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function getStoredAcceptance() {
    try {
      return {
        accepted: sessionStorage.getItem(STORAGE_KEY_ACCEPTED) === "true",
        acceptedAt: sessionStorage.getItem(STORAGE_KEY_AT) || "",
      };
    } catch {
      return { accepted: false, acceptedAt: "" };
    }
  }

  function bindAcceptanceGate(container, targetButton, restoreSaved) {
    const checkbox = container.querySelector("#sppAgreeTermsCheckbox");
    const box = container.querySelector(".spp-terms-accept-box");
    const hint = container.querySelector(".spp-terms-accept-hint");
    if (!checkbox || !box) return;

    const syncState = (checked) => {
      box.classList.toggle("is-accepted", checked);
      if (hint) {
        hint.textContent = checked
          ? "Thank you! You may now proceed with your order."
          : "Please accept the Order Terms & Conditions above to enable placing your order.";
      }
      if (targetButton) {
        targetButton.disabled = !checked;
        targetButton.classList.toggle("spp-btn-terms-locked", !checked);
      }
      setStoredAcceptance(checked);
    };

    if (restoreSaved && getStoredAcceptance().accepted) {
      checkbox.checked = true;
    }
    syncState(checkbox.checked);

    checkbox.addEventListener("change", () => {
      syncState(checkbox.checked);
    });

    const form = checkbox.closest("form");
    if (form) {
      form.addEventListener("reset", () => {
        setTimeout(() => {
          checkbox.checked = false;
          syncState(false);
        }, 0);
      });
    }
  }

  window.sppOrderTerms = {
    getAcceptance() {
      const cb = document.getElementById("sppAgreeTermsCheckbox");
      const stored = getStoredAcceptance();
      const accepted = cb ? cb.checked : stored.accepted;
      return {
        termsAccepted: Boolean(accepted),
        termsAcceptedAt: accepted
          ? stored.acceptedAt || new Date().toISOString()
          : null,
      };
    },
  };

  document.addEventListener("DOMContentLoaded", () => {
    const mount = document.getElementById("sppOrderTermsMount");
    if (!mount) return;

    const isCheckoutPage = Boolean(document.getElementById("placeOrderBtn"));
    const isOrderNowPage = Boolean(document.getElementById("checkoutButton"));

    if (isCheckoutPage) {
      mount.innerHTML = `
        <section class="spp-terms-section spp-terms-compact" aria-labelledby="sppTermsTitle">
          <div class="spp-terms-header">
            <div>
              <span class="spp-terms-badge">Mandatory Before Placing Order</span>
              <h2 id="sppTermsTitle" class="spp-terms-title">Order Terms &amp; Conditions</h2>
              <p class="spp-terms-subtitle">
                Review our key order, payment, delivery, and privacy policies before submitting your order.
              </p>
            </div>
          </div>
          ${renderFullTermsAccordion(false)}
          <div class="spp-terms-accept-box">
            <label class="spp-terms-accept-label" for="sppAgreeTermsCheckbox">
              <input type="checkbox" id="sppAgreeTermsCheckbox" class="spp-terms-accept-checkbox" required />
              <span>I have read and agree to the Order Terms &amp; Conditions.</span>
            </label>
            <p class="spp-terms-accept-hint"></p>
          </div>
        </section>
      `;
      bindAccordion(mount);
      bindAcceptanceGate(mount, document.getElementById("placeOrderBtn"), true);
      return;
    }

    if (isOrderNowPage) {
      mount.innerHTML = `
        <section class="spp-terms-section" aria-labelledby="sppTermsTitle">
          <div class="spp-terms-header">
            <div>
              <span class="spp-terms-badge">Customer Order Policy</span>
              <h2 id="sppTermsTitle" class="spp-terms-title">Order Terms &amp; Conditions</h2>
              <p class="spp-terms-subtitle">
                Please review our order confirmation, payment, shipping, and customer privacy policies before checkout.
              </p>
            </div>
          </div>
          <div class="spp-terms-grid">
            ${renderCardsHtml(4)}
          </div>
          ${renderFullTermsAccordion(false)}
          <div class="spp-terms-accept-box">
            <label class="spp-terms-accept-label" for="sppAgreeTermsCheckbox">
              <input type="checkbox" id="sppAgreeTermsCheckbox" class="spp-terms-accept-checkbox" />
              <span>I have read and agree to the Order Terms &amp; Conditions.</span>
            </label>
            <p class="spp-terms-accept-hint"></p>
          </div>
        </section>
      `;
      bindAccordion(mount);
      bindAcceptanceGate(mount, document.getElementById("checkoutButton"), false);
      return;
    }

    // Home Page (index.html)
    mount.innerHTML = `
      <section class="spp-terms-section" aria-labelledby="sppTermsTitle">
        <div class="spp-terms-header">
          <div>
            <span class="spp-terms-badge">Transparent Store Policies</span>
            <h2 id="sppTermsTitle" class="spp-terms-title">Order Terms &amp; Conditions</h2>
            <p class="spp-terms-subtitle">
              Clear policies on order confirmation, payment methods, delivery coordination, and customer privacy at Siva's Pyro Paradise.
            </p>
          </div>
          <a href="./ordernow.html#sppOrderTermsMount" class="spp-terms-view-all-btn">
            <span>View All Order Terms</span>
            <span style="width:16px;height:16px;display:inline-flex;">${LUCIDE_ICONS["arrow-right"]}</span>
          </a>
        </div>
        <div class="spp-terms-grid">
          ${renderCardsHtml(10)}
        </div>
      </section>
    `;
  });
})();
