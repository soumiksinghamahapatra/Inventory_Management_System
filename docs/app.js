/* Interactive UI controller for Pro Inventory Manager (DSA Edition) Web Demo */

(function () {
  const { binarySearchWithTrace, quickSort } = window.IMS_DSA;
  const { InventoryManager, buildInventoryCsv } = window.IMS_STORE;

  const LOW_STOCK_THRESHOLD = 10;
  const CHART_COLORS = ["#89b4fa", "#cba6f7", "#f38ba8", "#a6e3a1", "#6c7086"];

  const manager = new InventoryManager();
  let currentView = "dashboard";
  let adminLoginFailures = {};
  let promoteFailures = 0;
  let highlightedBstPath = [];
  let selectedSupplier = null;
  let tooltipEl = null;

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatINR(value) {
    return "₹" + Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatINRCompact(value) {
    const num = Number(value);
    if (num >= 100000) return "₹" + (num / 100000).toFixed(2) + "L";
    return "₹" + num.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }

  function showToast(message, type = "info") {
    const container = $("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s";
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function showTooltip(text, x, y) {
    if (!tooltipEl) {
      tooltipEl = document.createElement("div");
      tooltipEl.className = "chart-tooltip";
      document.body.appendChild(tooltipEl);
    }
    tooltipEl.textContent = text;
    tooltipEl.style.left = `${x + 12}px`;
    tooltipEl.style.top = `${y - 28}px`;
    tooltipEl.classList.remove("hidden");
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.add("hidden");
  }

  /* ---------------- Modals ---------------- */
  function openModal(title, bodyHtml, onMount) {
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = bodyHtml;
    $("modal-overlay").classList.remove("hidden");
    if (onMount) onMount($("modal-body"));
  }

  function closeModal() {
    $("modal-overlay").classList.add("hidden");
    $("modal-body").innerHTML = "";
  }

  $("modal-close").addEventListener("click", closeModal);
  $("modal-overlay").addEventListener("click", (e) => {
    if (e.target === $("modal-overlay")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("modal-overlay").classList.contains("hidden")) {
      closeModal();
    }
  });

  /* ---------------- Auth ---------------- */
  function switchAuthTab(mode) {
    const isLogin = mode === "login";
    $("tab-login").classList.toggle("active", isLogin);
    $("tab-login").setAttribute("aria-selected", String(isLogin));
    $("tab-register").classList.toggle("active", !isLogin);
    $("tab-register").setAttribute("aria-selected", String(!isLogin));
    $("login-form").classList.toggle("hidden", !isLogin);
    $("register-form").classList.toggle("hidden", isLogin);
    $("login-error").classList.add("hidden");
    $("reg-error").classList.add("hidden");
    $("reg-success").classList.add("hidden");
  }

  $("tab-login").addEventListener("click", () => switchAuthTab("login"));
  $("tab-register").addEventListener("click", () => switchAuthTab("register"));

  function enterApp(user) {
    manager.currentUser = user;
    promoteFailures = 0;
    const isAdmin = user.role === "admin";

    $("auth-screen").classList.add("hidden");
    $("app-shell").classList.remove("hidden");

    $("sidebar-username").textContent = user.username;
    $("user-avatar").textContent = user.username.charAt(0).toUpperCase();

    const roleLabel = user.role.toUpperCase();
    for (const badgeId of ["sidebar-role-badge", "mobile-role-badge"]) {
      const badge = $(badgeId);
      badge.textContent = roleLabel;
      badge.className = `badge ${isAdmin ? "badge-blue" : "badge-teal"}`;
    }

    document.querySelectorAll(".admin-only").forEach((el) => {
      el.classList.toggle("hidden", !isAdmin);
    });

    if (!isAdmin && currentView === "users") {
      currentView = "dashboard";
    }
    navigateTo(currentView);
    showToast(`Signed in as ${user.username} (${user.role}).`, "success");
  }

  $("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const username = $("login-username").value.trim();
    const password = $("login-password").value;
    const errEl = $("login-error");
    errEl.classList.add("hidden");

    if ((adminLoginFailures[username] || 0) >= 3) {
      errEl.textContent = "Account temporarily locked due to 3 failed admin login attempts.";
      errEl.classList.remove("hidden");
      return;
    }

    const user = manager.authenticateUser(username, password);
    if (user) {
      adminLoginFailures[username] = 0;
      enterApp(user);
      return;
    }

    const role = manager.getUserRole(username);
    if (role === "admin") {
      adminLoginFailures[username] = (adminLoginFailures[username] || 0) + 1;
      const left = 3 - adminLoginFailures[username];
      errEl.textContent = `Invalid admin credentials. ${left} attempt${left === 1 ? "" : "s"} remaining.`;
    } else {
      errEl.textContent = "Invalid credentials. Please try again or register.";
    }
    errEl.classList.remove("hidden");
  });

  $("register-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const username = $("reg-username").value.trim();
    const password = $("reg-password").value.trim();
    const errEl = $("reg-error");
    const okEl = $("reg-success");
    errEl.classList.add("hidden");
    okEl.classList.add("hidden");

    if (!username || !password) {
      errEl.textContent = "Username and Password cannot be empty.";
      errEl.classList.remove("hidden");
      return;
    }

    const res = manager.registerUser(username, password);
    if (res.ok) {
      okEl.textContent = `${res.message} Switching to Login...`;
      okEl.classList.remove("hidden");
      $("login-username").value = username;
      $("login-password").value = password;
      setTimeout(() => switchAuthTab("login"), 850);
    } else {
      errEl.textContent = res.message;
      errEl.classList.remove("hidden");
    }
  });

  $("btn-demo-admin").addEventListener("click", () => {
    const user = manager.authenticateUser("admin", "admin");
    if (user) {
      adminLoginFailures.admin = 0;
      enterApp(user);
    } else {
      $("login-username").value = "admin";
      $("login-password").value = "admin";
      showToast("Admin password was changed or account missing. Use Reset Demo Data if needed.", "warn");
    }
  });

  $("btn-demo-user").addEventListener("click", () => {
    const existing = manager.authenticateUser("viewer", "viewer");
    if (existing) {
      enterApp(existing);
    } else {
      enterApp({ id: -1, username: "demo-viewer", role: "user" });
    }
  });

  $("btn-logout").addEventListener("click", () => {
    manager.currentUser = null;
    $("app-shell").classList.add("hidden");
    $("auth-screen").classList.remove("hidden");
    closeMobileSidebar();
    switchAuthTab("login");
  });

  $("btn-reset-demo").addEventListener("click", () => {
    openModal(
      "Reset Demo Data",
      `<p class="text-muted">Restore the original 15 seeded inventory items, default accounts (<code>admin/admin</code>, <code>viewer/viewer</code>), and clear order history, undo stack, and queue?</p>
       <div class="modal-actions">
         <button type="button" class="btn btn-ghost" id="cancel-reset">Cancel</button>
         <button type="button" class="btn btn-red" id="confirm-reset">Reset Data</button>
       </div>`,
      (body) => {
        body.querySelector("#cancel-reset").addEventListener("click", closeModal);
        body.querySelector("#confirm-reset").addEventListener("click", () => {
          manager.resetDemoData();
          highlightedBstPath = [];
          selectedSupplier = null;
          adminLoginFailures = {};
          closeModal();
          refreshActiveView();
          updateNavBadges();
          showToast("Demo data restored to original 15 seeded items.", "success");
        });
      }
    );
  });

  /* ---------------- Navigation ---------------- */
  function closeMobileSidebar() {
    $("sidebar").classList.remove("open");
    $("sidebar-backdrop").classList.add("hidden");
  }

  $("mobile-menu-btn").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
    $("sidebar-backdrop").classList.toggle("hidden", !$("sidebar").classList.contains("open"));
  });
  $("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

  function navigateTo(view) {
    currentView = view;
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.querySelectorAll(".view").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${view}`);
    });
    closeMobileSidebar();
    refreshActiveView();
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.view));
  });

  document.querySelectorAll("[data-goto]").forEach((el) => {
    el.addEventListener("click", () => navigateTo(el.dataset.goto));
  });

  function updateNavBadges() {
    const qSize = manager.orderQueue.size();
    const pill = $("nav-queue-count");
    pill.textContent = String(qSize);
    pill.classList.toggle("hidden", qSize === 0);

    const undoCount = $("undo-count");
    if (undoCount) undoCount.textContent = String(manager.undoStack.size());
  }

  function refreshActiveView() {
    updateNavBadges();
    if (currentView === "dashboard") renderDashboard();
    else if (currentView === "inventory") renderInventory();
    else if (currentView === "orders") renderOrders();
    else if (currentView === "reports") renderReports();
    else if (currentView === "visualizer") renderVisualizer();
    else if (currentView === "users") renderUsers();
  }

  /* ---------------- Dashboard & SVG Charts ---------------- */
  $("dashboard-chart-type").addEventListener("change", () => renderDashboardChart(manager.getAllItems()));

  function getCategoryData(items) {
    const totals = new Map();
    for (const item of items) {
      totals.set(item.category, (totals.get(item.category) || 0) + item.stock);
    }
    const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 5) {
      const top = sorted.slice(0, 4);
      const others = sorted.slice(4).reduce((sum, [, val]) => sum + val, 0);
      top.push(["Others", others]);
      return top;
    }
    return sorted;
  }

  function renderDashboardChart(items) {
    const stage = $("dashboard-chart");
    const chartType = $("dashboard-chart-type").value;
    $("dashboard-chart-title").textContent =
      chartType === "donut" ? "Stock Distribution by Category" : "Stock Available by Category";

    const data = getCategoryData(items);
    if (!data.length) {
      stage.innerHTML = `<div class="empty-state">No inventory items yet. Add items to display charts.</div>`;
      return;
    }

    if (chartType === "donut") {
      const total = data.reduce((s, [, v]) => s + v, 0) || 1;
      const cx = 140;
      const cy = 140;
      const r = 92;
      const circumference = 2 * Math.PI * r;
      let offset = 0;

      const slices = data
        .map(([label, val], idx) => {
          const frac = val / total;
          const dash = frac * circumference;
          const color = CHART_COLORS[idx % CHART_COLORS.length];
          const pct = (frac * 100).toFixed(1);
          const circle = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="34"
            stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}"
            transform="rotate(-90 ${cx} ${cy})" class="chart-slice"
            data-tip="${escapeHtml(label)}: ${val} units (${pct}%)"></circle>`;
          offset += dash;
          return circle;
        })
        .join("");

      const legend = data
        .map(([label, val], idx) => {
          const color = CHART_COLORS[idx % CHART_COLORS.length];
          const pct = ((val / total) * 100).toFixed(1);
          const y = 62 + idx * 36;
          return `<g>
            <rect x="292" y="${y - 10}" width="13" height="13" rx="3" fill="${color}"></rect>
            <text x="313" y="${y + 1}" fill="#cdd6f4" font-size="13" font-weight="600">${escapeHtml(label)}</text>
            <text x="313" y="${y + 16}" fill="#a6adc8" font-size="11">${val} units (${pct}%)</text>
          </g>`;
        })
        .join("");

      stage.innerHTML = `<svg viewBox="0 0 490 280" role="img" aria-label="Donut chart of stock by category">
        ${slices}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#cdd6f4" font-size="24" font-weight="800">${total}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" fill="#a6adc8" font-size="11">total units</text>
        ${legend}
      </svg>`;
    } else {
      const w = 540;
      const h = 285;
      const padL = 48;
      const padR = 20;
      const padT = 22;
      const padB = 48;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const maxVal = Math.max(...data.map(([, v]) => v), 1);
      const niceMax = Math.ceil(maxVal / 20) * 20;

      const gridLines = [0, 0.25, 0.5, 0.75, 1]
        .map((t) => {
          const val = Math.round(niceMax * t);
          const y = padT + plotH - t * plotH;
          return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#313244" stroke-dasharray="3 3"></line>
            <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#a6adc8" font-size="11">${val}</text>`;
        })
        .join("");

      const slotW = plotW / data.length;
      const barW = Math.min(62, slotW * 0.58);
      const bars = data
        .map(([label, val], idx) => {
          const barH = (val / niceMax) * plotH;
          const x = padL + idx * slotW + (slotW - barW) / 2;
          const y = padT + plotH - barH;
          const color = idx === 0 ? "#cba6f7" : CHART_COLORS[idx % CHART_COLORS.length];
          return `<g>
            <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="6" fill="${color}"
              class="chart-slice" data-tip="${escapeHtml(label)}: ${val} units"></rect>
            <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" fill="#cdd6f4" font-size="11.5" font-weight="700">${val}</text>
            <text x="${x + barW / 2}" y="${h - 22}" text-anchor="middle" fill="#a6adc8" font-size="11.5">${escapeHtml(
              label.length > 12 ? label.slice(0, 11) + "…" : label
            )}</text>
          </g>`;
        })
        .join("");

      stage.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Bar chart of stock by category">
        ${gridLines}
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#45475a"></line>
        ${bars}
      </svg>`;
    }

    stage.querySelectorAll(".chart-slice").forEach((el) => {
      el.style.cursor = "pointer";
      el.addEventListener("mousemove", (e) => showTooltip(el.dataset.tip, e.clientX, e.clientY));
      el.addEventListener("mouseleave", hideTooltip);
    });
  }

  function renderDashboard() {
    const items = manager.getAllItems();
    const totalStock = items.reduce((s, i) => s + i.stock, 0);
    const totalValue = items.reduce((s, i) => s + i.stock * i.price, 0);
    const lowItems = manager.getLowStockItems(LOW_STOCK_THRESHOLD);

    $("stat-total-items").textContent = String(items.length);
    $("stat-total-stock").textContent = totalStock.toLocaleString("en-IN");
    $("stat-low-stock").textContent = String(lowItems.length);
    $("stat-low-stock").setAttribute("data-alert", lowItems.length > 0 ? "true" : "false");
    $("stat-total-value").textContent = formatINRCompact(totalValue);

    $("watchlist-count").textContent = `${lowItems.length} alert${lowItems.length === 1 ? "" : "s"}`;
    const watchlistEl = $("dashboard-watchlist");
    if (!lowItems.length) {
      watchlistEl.innerHTML = `<div class="empty-state">All items are stocked above ${LOW_STOCK_THRESHOLD} units.</div>`;
    } else {
      watchlistEl.innerHTML = lowItems
        .map(
          (i) => `<div class="watch-item">
            <div>
              <div class="watch-name">${escapeHtml(i.name)}</div>
              <div class="watch-meta">ID ${i.item_id} &middot; ${escapeHtml(i.supplier)}</div>
            </div>
            <span class="badge badge-red">${i.stock} left</span>
          </div>`
        )
        .join("");
    }

    $("dsa-footprint").innerHTML = [
      ["HashMap", items.length, "O(1) lookup"],
      ["Price BST", `${manager.priceBST.nodeCount} nodes`, `height ${manager.priceBST.getHeight()}`],
      ["Supplier Graph", `${manager.supplierGraph.getAllSuppliers().length} nodes`, `${manager.supplierGraph.edgeCount()} edges`],
      ["Undo Stack", manager.undoStack.size(), "LIFO O(1)"],
      ["Order Queue", manager.orderQueue.size(), "FIFO O(1)"],
      ["Order List", manager.orderHistory.size(), "Linked List"],
    ]
      .map(
        ([label, val, cx]) => `<div class="footprint-tile">
          <div class="fp-label">${label}</div>
          <div class="fp-val">${escapeHtml(val)}</div>
          <div class="fp-complexity">${escapeHtml(cx)}</div>
        </div>`
      )
      .join("");

    renderDashboardChart(items);
  }

  /* ---------------- Inventory ---------------- */
  $("inv-search").addEventListener("input", renderInventory);
  $("inv-sort").addEventListener("change", renderInventory);
  $("btn-add-item").addEventListener("click", () => openItemForm(null));
  $("btn-undo").addEventListener("click", () => {
    const undone = manager.undoLastAction();
    if (!undone) {
      showToast("The Undo Stack is empty.", "warn");
      return;
    }
    showToast(`Reverted '${undone.action}' on ${undone.item.name} via Stack.pop().`, "success");
    renderInventory();
    updateNavBadges();
  });

  function renderInventory() {
    const isAdmin = manager.currentRole === "admin";
    const query = $("inv-search").value.trim();
    const sortMode = $("inv-sort").value;
    const allItems = manager.getAllItems();
    const traceEl = $("algo-trace");

    let displayed = [];
    if (query) {
      if (/^\d+$/.test(query)) {
        const targetId = Number(query);
        const { sorted } = quickSort(allItems, (x) => x.item_id);
        const { item, steps } = binarySearchWithTrace(sorted, targetId, (x) => x.item_id);
        displayed = item ? [item] : [];
        traceEl.classList.remove("hidden");
        traceEl.classList.toggle("miss", !item);
        traceEl.textContent = item
          ? `Binary Search O(log n) for ID ${targetId}: probed [${steps.join(" → ")}] — FOUND in ${steps.length} step${steps.length === 1 ? "" : "s"}!`
          : `Binary Search O(log n) for ID ${targetId}: probed [${steps.join(" → ")}] — not found.`;
      } else {
        const q = query.toLowerCase();
        displayed = allItems.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            item.supplier.toLowerCase().includes(q)
        );
        traceEl.classList.remove("hidden", "miss");
        traceEl.textContent = `Keyword filter matched ${displayed.length} of ${allItems.length} items.`;
      }
    } else if (sortMode === "low") {
      displayed = allItems.filter((i) => i.stock <= LOW_STOCK_THRESHOLD);
      traceEl.classList.remove("hidden", "miss");
      traceEl.textContent = `Filtered to ${displayed.length} low-stock item${displayed.length === 1 ? "" : "s"} (stock ≤ ${LOW_STOCK_THRESHOLD}).`;
    } else {
      const keyMap = {
        id: [(x) => x.item_id, "ID"],
        price: [(x) => x.price, "Price"],
        stock: [(x) => x.stock, "Stock"],
      };
      const [keyFn, label] = keyMap[sortMode] || keyMap.id;
      const { sorted, comparisons } = quickSort(allItems, keyFn);
      displayed = sorted;
      traceEl.classList.remove("hidden", "miss");
      traceEl.textContent = `QuickSort O(n log n) by ${label}: ${sorted.length} items sorted in ${comparisons} comparisons.`;
    }

    const tbody = $("inv-tbody");
    const colSpan = isAdmin ? 7 : 6;
    if (!displayed.length) {
      tbody.innerHTML = `<tr><td colspan="${colSpan}" class="empty-state">No matching inventory items found.</td></tr>`;
      return;
    }

    tbody.innerHTML = displayed
      .map((item) => {
        const low = item.stock <= LOW_STOCK_THRESHOLD;
        return `<tr>
          <td class="mono">${item.item_id}</td>
          <td>${escapeHtml(item.name)}</td>
          <td class="${low ? "stock-low" : "stock-ok"}">${item.stock}${low ? " !" : ""}</td>
          <td class="mono">${formatINR(item.price)}</td>
          <td>${escapeHtml(item.category)}</td>
          <td>${escapeHtml(item.supplier)}</td>
          ${
            isAdmin
              ? `<td><div class="row-actions">
                  <button type="button" class="btn btn-green btn-sm" data-action="restock" data-id="${item.item_id}">📦 Restock</button>
                  <button type="button" class="btn btn-primary btn-sm" data-action="edit" data-id="${item.item_id}">✏️ Edit</button>
                  <button type="button" class="btn btn-red btn-sm" data-action="delete" data-id="${item.item_id}">✕ Delete</button>
                </div></td>`
              : ""
          }
        </tr>`;
      })
      .join("");
  }

  $("inv-tbody").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;
    const item = manager.inventoryDict.get(id);
    if (!item) return;

    if (action === "edit") {
      openItemForm(item);
    } else if (action === "restock") {
      openModal(
        `Quick Restock — ${item.name}`,
        `<form id="restock-form" class="modal-body" style="padding:0">
          <div class="field">
            <label for="restock-qty">Units to add (Order IN via FIFO Queue)</label>
            <input id="restock-qty" type="number" min="1" max="10000" value="10" required />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" id="cancel-restock">Cancel</button>
            <button type="submit" class="btn btn-green">Process Restock</button>
          </div>
        </form>`,
        (body) => {
          body.querySelector("#cancel-restock").addEventListener("click", closeModal);
          body.querySelector("#restock-form").addEventListener("submit", (ev) => {
            ev.preventDefault();
            const qty = Number(body.querySelector("#restock-qty").value);
            if (qty > 0) {
              manager.queueOrder(id, qty, "IN");
              manager.processOrderQueue();
              closeModal();
              renderInventory();
              updateNavBadges();
              showToast(`Restocked ${item.name} (+${qty} units).`, "success");
            }
          });
        }
      );
    } else if (action === "delete") {
      openModal(
        "Confirm Delete",
        `<p>Delete <strong>${escapeHtml(item.name)}</strong> (ID ${item.item_id})? This action is pushed to the <strong>Undo Stack</strong>.</p>
         <div class="modal-actions">
           <button type="button" class="btn btn-ghost" id="cancel-del">Cancel</button>
           <button type="button" class="btn btn-red" id="confirm-del">Delete Item</button>
         </div>`,
        (body) => {
          body.querySelector("#cancel-del").addEventListener("click", closeModal);
          body.querySelector("#confirm-del").addEventListener("click", () => {
            manager.deleteItem(id);
            closeModal();
            renderInventory();
            updateNavBadges();
            showToast(`Deleted ${item.name}. Use Undo Stack to restore.`, "warn");
          });
        }
      );
    }
  });

  function openItemForm(existing) {
    const isEdit = Boolean(existing);
    openModal(
      isEdit ? `Edit Item — ID ${existing.item_id}` : "Create New Item",
      `<form id="item-form" class="modal-body" style="padding:0">
        <div class="field">
          <label for="f-name">Item Name</label>
          <input id="f-name" type="text" required value="${escapeHtml(existing ? existing.name : "")}" placeholder="e.g. Mechanical Numpad" />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="field">
            <label for="f-stock">Stock Units</label>
            <input id="f-stock" type="number" min="0" required value="${existing ? existing.stock : 10}" />
          </div>
          <div class="field">
            <label for="f-price">Unit Price (₹)</label>
            <input id="f-price" type="number" min="0" step="0.01" required value="${existing ? existing.price : 999}" />
          </div>
        </div>
        <div class="field">
          <label for="f-category">Category</label>
          <input id="f-category" type="text" required value="${escapeHtml(existing ? existing.category : "")}" placeholder="e.g. Accessories" />
        </div>
        <div class="field">
          <label for="f-supplier">Supplier</label>
          <input id="f-supplier" type="text" required value="${escapeHtml(existing ? existing.supplier : "")}" placeholder="e.g. GadgetHub" />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" id="cancel-item">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Create Item"}</button>
        </div>
      </form>`,
      (body) => {
        body.querySelector("#cancel-item").addEventListener("click", closeModal);
        body.querySelector("#item-form").addEventListener("submit", (ev) => {
          ev.preventDefault();
          const name = body.querySelector("#f-name").value.trim();
          const stock = Number(body.querySelector("#f-stock").value);
          const price = Number(body.querySelector("#f-price").value);
          const category = body.querySelector("#f-category").value.trim();
          const supplier = body.querySelector("#f-supplier").value.trim();

          if (!name || !category || !supplier || stock < 0 || price < 0) {
            showToast("Please fill all fields with valid values.", "error");
            return;
          }

          if (isEdit) {
            manager.updateItem(existing.item_id, name, stock, price, category, supplier);
            showToast(`Updated ${name}. Previous state pushed to Undo Stack.`, "success");
          } else {
            const added = manager.addItem(name, stock, price, category, supplier);
            showToast(`Created ${added.name} (ID ${added.item_id}).`, "success");
          }

          closeModal();
          renderInventory();
          updateNavBadges();
        });
      }
    );
  }

  /* ---------------- Orders ---------------- */
  $("order-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const itemId = Number($("order-item").value);
    const type = $("order-type").value;
    const qty = Number($("order-qty").value);
    if (!itemId || qty < 1) return;

    manager.queueOrder(itemId, qty, type);
    updateNavBadges();
    renderOrdersQueueStrip();
    const item = manager.inventoryDict.get(itemId);
    showToast(`Enqueued ${type} ×${qty} for ${item ? item.name : "item #" + itemId}.`, "info");
  });

  $("btn-process-queue").addEventListener("click", () => {
    if (manager.orderQueue.isEmpty()) {
      showToast("The FIFO queue is currently empty.", "warn");
      return;
    }
    const { processed, skipped } = manager.processOrderQueue();
    renderOrders();
    updateNavBadges();
    if (skipped.length > 0) {
      showToast(
        `Processed ${processed.length} order(s), skipped ${skipped.length} due to insufficient stock.`,
        "warn"
      );
    } else {
      showToast(`Processed ${processed.length} order(s) in strict FIFO order.`, "success");
    }
  });

  function renderOrdersQueueStrip() {
    const queueItems = manager.orderQueue.toArray();
    $("queue-status").textContent = `${queueItems.length} pending`;
    const strip = $("queue-strip");
    if (!queueItems.length) {
      strip.innerHTML = `<div class="empty-state" style="width:100%;padding:12px;">Queue is empty — enqueue Restock (IN) or Sale (OUT) orders above.</div>`;
      return;
    }
    const nodes = queueItems
      .map((entry) => {
        const item = manager.inventoryDict.get(entry.item_id);
        const cls = entry.type === "IN" ? "in" : "out";
        return `<div class="queue-node ${cls}">
          <div style="font-weight:700">${escapeHtml(entry.type)} &times;${entry.quantity}</div>
          <div class="text-muted" style="font-size:11.5px">#${entry.item_id} ${escapeHtml(item ? item.name : "Unknown")}</div>
        </div>`;
      })
      .join(`<span class="queue-arrow">&rarr;</span>`);
    strip.innerHTML = `<span class="queue-label">Front</span><span class="queue-arrow">&rarr;</span>${nodes}<span class="queue-arrow">&rarr;</span><span class="queue-label">Rear</span>`;
  }

  function renderOrders() {
    const select = $("order-item");
    const prev = select.value;
    const { sorted } = quickSort(manager.getAllItems(), (i) => i.item_id);
    select.innerHTML = sorted
      .map(
        (i) =>
          `<option value="${i.item_id}">${i.item_id} — ${escapeHtml(i.name)} (Stock: ${i.stock})</option>`
      )
      .join("");
    if (prev && sorted.some((i) => String(i.item_id) === prev)) {
      select.value = prev;
    }

    renderOrdersQueueStrip();

    const history = manager.orderHistory.getAll();
    $("history-count").textContent = `${history.length} node${history.length === 1 ? "" : "s"}`;
    const tbody = $("orders-tbody");
    if (!history.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No processed orders yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = history
      .map((order) => {
        const item = manager.inventoryDict.get(order.item_id);
        const opSign = order.order_type === "IN" ? "(+)" : "(-)";
        return `<tr>
          <td class="mono">${order.order_id}</td>
          <td class="mono">${order.item_id}</td>
          <td>${escapeHtml(item ? item.name : "Deleted Item")}</td>
          <td class="${order.order_type === "IN" ? "op-in" : "op-out"}">${escapeHtml(order.order_type)} ${opSign}${order.quantity}</td>
          <td>${escapeHtml(order.username)}</td>
          <td class="mono text-muted">${escapeHtml(order.timestamp)}</td>
        </tr>`;
      })
      .join("");
  }

  /* ---------------- Reports ---------------- */
  $("btn-export-csv").addEventListener("click", () => {
    const items = manager.getAllItems();
    if (!items.length) {
      showToast("Inventory is empty — nothing to export.", "warn");
      return;
    }
    const csv = buildInventoryCsv(items);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    a.href = url;
    a.download = `inventory_export_${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${items.length} items to CSV.`, "success");
  });

  function renderReports() {
    const lowItems = manager.getLowStockItems(LOW_STOCK_THRESHOLD);
    const banner = $("reports-alert-banner");
    if (lowItems.length) {
      banner.classList.remove("hidden");
      banner.innerHTML = `<strong>Low Stock Alert (${lowItems.length} items &le; ${LOW_STOCK_THRESHOLD} units):</strong> ` +
        lowItems.map((i) => `${escapeHtml(i.name)} (${i.stock} left)`).join(" &middot; ");
    } else {
      banner.classList.add("hidden");
    }

    const suppliers = manager.supplierGraph.getAllSuppliers();
    $("supplier-tbody").innerHTML = suppliers.length
      ? suppliers
          .map((sup) => {
            const ids = manager.supplierGraph.getSupplierItems(sup);
            return `<tr>
              <td><strong>${escapeHtml(sup)}</strong></td>
              <td class="mono">[${ids.join(", ")}]</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="2" class="empty-state">No supplier edges.</td></tr>`;

    const bstItems = manager.priceBST.inOrderTraversal();
    $("bst-tbody").innerHTML = bstItems.length
      ? bstItems
          .map(
            (i) => `<tr>
              <td class="mono text-blue">${formatINR(i.price)}</td>
              <td class="mono">${i.item_id}</td>
              <td>${escapeHtml(i.name)}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="3" class="empty-state">BST is empty.</td></tr>`;
  }

  /* ---------------- DSA Visualizer ---------------- */
  $("bst-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = $("bst-search-input").value.trim();
    const resEl = $("bst-search-result");
    if (!raw) {
      highlightedBstPath = [];
      resEl.classList.add("hidden");
      renderBstSvg();
      return;
    }
    const key = Number(raw);
    const result = manager.priceBST.searchWithTrace(key);
    highlightedBstPath = result.visited;
    resEl.classList.remove("hidden");
    resEl.classList.toggle("miss", !result.found);
    resEl.textContent = result.found
      ? `BST search(${formatINR(key)}): visited [${result.visited.map((v) => "₹" + v).join(" → ")}] — FOUND: ${result.items.map((i) => i.name).join(", ")}`
      : `BST search(${formatINR(key)}): visited [${result.visited.map((v) => "₹" + v).join(" → ")}] — no item at exact price.`;
    renderBstSvg();
  });

  $("hashmap-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = Number($("hashmap-input").value);
    const el = $("hashmap-result");
    const item = manager.inventoryDict.get(id);
    if (item) {
      el.innerHTML = `<span class="text-green"><strong>O(1) HIT</strong></span> &mdash; <strong>${escapeHtml(item.name)}</strong><br/>
        <span class="text-muted">Stock: ${item.stock} &middot; Price: ${formatINR(item.price)} &middot; Supplier: ${escapeHtml(item.supplier)}</span>`;
    } else {
      el.innerHTML = `<span class="text-red"><strong>O(1) MISS</strong></span> &mdash; No item found for key <code>${id}</code>.`;
    }
  });

  function renderBstSvg() {
    const wrap = $("bst-svg-wrap");
    const root = manager.priceBST.root;
    if (!root) {
      wrap.innerHTML = `<div class="empty-state">BST is empty.</div>`;
      return;
    }

    // Assign x by in-order rank and y by depth for crisp non-overlapping layout
    const positioned = [];
    const edges = [];
    let counter = 0;

    function layout(node, depth) {
      if (!node) return null;
      const leftPos = layout(node.left, depth + 1);
      const rank = counter;
      counter += 1;
      const cur = { node, rank, depth };
      positioned.push(cur);
      const rightPos = layout(node.right, depth + 1);
      if (leftPos) edges.push([cur, leftPos]);
      if (rightPos) edges.push([cur, rightPos]);
      return cur;
    }

    layout(root, 0);
    const maxDepth = Math.max(...positioned.map((p) => p.depth));
    const stepX = 68;
    const stepY = 64;
    const width = Math.max(540, counter * stepX + 60);
    const height = (maxDepth + 1) * stepY + 46;

    const coords = (p) => ({
      x: 42 + p.rank * stepX,
      y: 34 + p.depth * stepY,
    });

    const pathSet = new Set(highlightedBstPath);

    const edgeSvg = edges
      .map(([a, b]) => {
        const p1 = coords(a);
        const p2 = coords(b);
        const active = pathSet.has(a.node.key) && pathSet.has(b.node.key);
        return `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${
          active ? "#94e2d5" : "#45475a"
        }" stroke-width="${active ? 2.6 : 1.5}"></line>`;
      })
      .join("");

    const nodeSvg = positioned
      .map((p) => {
        const { x, y } = coords(p);
        const inPath = pathSet.has(p.node.key);
        const isHit = inPath && p.node.key === highlightedBstPath[highlightedBstPath.length - 1];
        const stroke = isHit ? "#a6e3a1" : inPath ? "#94e2d5" : "#89b4fa";
        const fill = isHit ? "#263a2c" : inPath ? "#22383a" : "#24243a";
        const label = p.node.items.map((i) => i.name).join(", ");
        return `<g class="chart-slice" data-tip="Price ₹${p.node.key} — ${escapeHtml(label)}">
          <circle cx="${x}" cy="${y}" r="22" fill="${fill}" stroke="${stroke}" stroke-width="2"></circle>
          <text x="${x}" y="${y + 4}" text-anchor="middle" fill="#cdd6f4" font-size="10.5" font-weight="700">₹${p.node.key}</text>
        </g>`;
      })
      .join("");

    wrap.innerHTML = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Binary Search Tree diagram">
      ${edgeSvg}
      ${nodeSvg}
    </svg>`;

    wrap.querySelectorAll(".chart-slice").forEach((el) => {
      el.style.cursor = "pointer";
      el.addEventListener("mousemove", (e) => showTooltip(el.dataset.tip, e.clientX, e.clientY));
      el.addEventListener("mouseleave", hideTooltip);
    });
  }

  function renderGraphSvg() {
    const suppliers = manager.supplierGraph.getAllSuppliers();
    const items = manager.getAllItems();
    const chipsEl = $("graph-chips");
    const wrap = $("graph-svg-wrap");

    if (!suppliers.length) {
      chipsEl.innerHTML = "";
      wrap.innerHTML = `<div class="empty-state">Graph is empty.</div>`;
      return;
    }

    if (selectedSupplier && !suppliers.includes(selectedSupplier)) {
      selectedSupplier = null;
    }

    chipsEl.innerHTML =
      `<button type="button" class="chip ${selectedSupplier === null ? "active" : ""}" data-sup="">All Suppliers</button>` +
      suppliers
        .map(
          (s) =>
            `<button type="button" class="chip ${selectedSupplier === s ? "active" : ""}" data-sup="${escapeHtml(s)}">${escapeHtml(s)}</button>`
        )
        .join("");

    chipsEl.querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        selectedSupplier = chip.dataset.sup || null;
        renderGraphSvg();
      });
    });

    const rowGap = 36;
    const height = Math.max(suppliers.length, items.length) * rowGap + 50;
    const width = 760;
    const leftX = 165;
    const rightX = 560;

    const supPos = new Map();
    suppliers.forEach((s, idx) => {
      const y = 32 + idx * ((height - 64) / Math.max(suppliers.length - 1, 1));
      supPos.set(s, { x: leftX, y: suppliers.length === 1 ? height / 2 : y });
    });

    const itemPos = new Map();
    items.forEach((it, idx) => {
      const y = 32 + idx * ((height - 64) / Math.max(items.length - 1, 1));
      itemPos.set(it.item_id, { x: rightX, y: items.length === 1 ? height / 2 : y, item: it });
    });

    const edges = [];
    for (const sup of suppliers) {
      const p1 = supPos.get(sup);
      for (const id of manager.supplierGraph.getSupplierItems(sup)) {
        const p2 = itemPos.get(id);
        if (!p2) continue;
        const active = !selectedSupplier || selectedSupplier === sup;
        edges.push(
          `<path d="M ${p1.x} ${p1.y} C ${leftX + 140} ${p1.y}, ${rightX - 140} ${p2.y}, ${p2.x} ${p2.y}"
            fill="none" stroke="${active ? (selectedSupplier ? "#94e2d5" : "#6c7086") : "#313244"}"
            stroke-width="${active && selectedSupplier ? 2.4 : 1.3}" opacity="${active ? 0.9 : 0.25}"></path>`
        );
      }
    }

    const supNodes = suppliers
      .map((s) => {
        const p = supPos.get(s);
        const active = !selectedSupplier || selectedSupplier === s;
        return `<g opacity="${active ? 1 : 0.3}">
          <rect x="${p.x - 150}" y="${p.y - 12}" width="150" height="24" rx="6" fill="#24243a" stroke="${
            selectedSupplier === s ? "#94e2d5" : "#89b4fa"
          }"></rect>
          <text x="${p.x - 75}" y="${p.y + 4}" text-anchor="middle" fill="#cdd6f4" font-size="11" font-weight="600">${escapeHtml(
            s.length > 20 ? s.slice(0, 19) + "…" : s
          )}</text>
        </g>`;
      })
      .join("");

    const itemNodes = items
      .map((it) => {
        const p = itemPos.get(it.item_id);
        const connected = !selectedSupplier || manager.supplierGraph.getSupplierItems(selectedSupplier).includes(it.item_id);
        return `<g opacity="${connected ? 1 : 0.28}">
          <rect x="${p.x}" y="${p.y - 11}" width="185" height="22" rx="6" fill="#24243a" stroke="${
            connected && selectedSupplier ? "#a6e3a1" : "#cba6f7"
          }"></rect>
          <text x="${p.x + 10}" y="${p.y + 4}" fill="#cdd6f4" font-size="10.5">#${it.item_id} ${escapeHtml(
            it.name.length > 20 ? it.name.slice(0, 19) + "…" : it.name
          )}</text>
        </g>`;
      })
      .join("");

    wrap.innerHTML = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Supplier to item bipartite graph">
      ${edges.join("")}
      ${supNodes}
      ${itemNodes}
    </svg>`;
  }

  function renderVisualizer() {
    renderBstSvg();
    renderGraphSvg();

    const stackFrames = manager.undoStack.toArray();
    $("viz-stack-size").textContent = `${stackFrames.length} item${stackFrames.length === 1 ? "" : "s"}`;
    $("viz-stack").innerHTML = stackFrames.length
      ? stackFrames
          .map(
            (frame, idx) => `<div class="stack-frame">
              <span><strong>${escapeHtml(frame.action.toUpperCase())}</strong> &mdash; ${escapeHtml(frame.item.name)}</span>
              <span class="badge ${idx === stackFrames.length - 1 ? "badge-mauve" : "badge-blue"}">${
                idx === stackFrames.length - 1 ? "TOP" : `#${idx + 1}`
              }</span>
            </div>`
          )
          .join("")
      : `<div class="empty-state">Stack is empty — edit, add, or delete an item as Admin.</div>`;

    const history = manager.orderHistory.getAll();
    $("viz-ll-size").textContent = `${history.length} node${history.length === 1 ? "" : "s"}`;
    $("viz-linked-list").innerHTML = history.length
      ? history
          .map((o, idx) => {
            const tag =
              idx === 0 && idx === history.length - 1
                ? "HEAD / TAIL"
                : idx === 0
                  ? "HEAD"
                  : idx === history.length - 1
                    ? "TAIL"
                    : `NODE ${idx}`;
            return `<div class="ll-node">
              <div class="ll-tag">${tag}</div>
              <div><strong>Order #${o.order_id}</strong></div>
              <div class="${o.order_type === "IN" ? "op-in" : "op-out"}">${escapeHtml(o.order_type)} &times;${o.quantity} (Item #${o.item_id})</div>
            </div>`;
          })
          .join(`<span class="queue-arrow">&rarr;</span>`) +
        `<span class="queue-arrow">&rarr;</span><span class="mono text-muted">null</span>`
      : `<div class="empty-state" style="width:100%">Linked List is empty — process an order in Orders &amp; Restock.</div>`;
  }

  /* ---------------- Users (Admin Only) ---------------- */
  function renderUsers() {
    const users = manager.getStandardUsers();
    const tbody = $("users-tbody");
    if (!users.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="empty-state">No standard users found. Register a new account to test user management.</td></tr>`;
      return;
    }

    tbody.innerHTML = users
      .map(
        (u) => `<tr>
          <td class="mono">${u.id}</td>
          <td>${escapeHtml(u.username)}</td>
          <td><span class="badge badge-teal">${escapeHtml(u.role.toUpperCase())}</span></td>
          <td><div class="row-actions">
            <button type="button" class="btn btn-outline-blue btn-sm" data-uact="promote" data-user="${escapeHtml(u.username)}">⬆ Promote to Admin</button>
            <button type="button" class="btn btn-outline-red btn-sm" data-uact="ban" data-uid="${u.id}" data-user="${escapeHtml(u.username)}">🚫 Disable User</button>
          </div></td>
        </tr>`
      )
      .join("");
  }

  $("users-tbody").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-uact]");
    if (!btn) return;
    const act = btn.dataset.uact;
    const username = btn.dataset.user;

    if (act === "ban") {
      const uid = Number(btn.dataset.uid);
      openModal(
        "Confirm Disable User",
        `<p>Permanently remove user <strong>${escapeHtml(username)}</strong>?</p>
         <div class="modal-actions">
           <button type="button" class="btn btn-ghost" id="cancel-ban">Cancel</button>
           <button type="button" class="btn btn-red" id="confirm-ban">Disable User</button>
         </div>`,
        (body) => {
          body.querySelector("#cancel-ban").addEventListener("click", closeModal);
          body.querySelector("#confirm-ban").addEventListener("click", () => {
            manager.deleteUser(uid);
            closeModal();
            renderUsers();
            showToast(`Removed user '${username}'.`, "warn");
          });
        }
      );
    } else if (act === "promote") {
      if (promoteFailures >= 3) {
        showToast("Too many failed attempts. Promotion blocked for this session.", "error");
        return;
      }
      openModal(
        `Promote '${username}' to Admin`,
        `<form id="promote-form" class="modal-body" style="padding:0">
          <p class="text-muted" style="margin:0">Enter your admin password to authorize promoting <strong>${escapeHtml(username)}</strong>.</p>
          <div class="field">
            <label for="promote-pwd">Your Admin Password</label>
            <input id="promote-pwd" type="password" required placeholder="Enter admin password" />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" id="cancel-prom">Cancel</button>
            <button type="submit" class="btn btn-primary">Verify &amp; Promote</button>
          </div>
        </form>`,
        (body) => {
          body.querySelector("#cancel-prom").addEventListener("click", closeModal);
          body.querySelector("#promote-form").addEventListener("submit", (ev) => {
            ev.preventDefault();
            const pwd = body.querySelector("#promote-pwd").value.trim();
            const res = manager.promoteToAdmin(username, manager.currentUsername, pwd);
            if (res.ok) {
              promoteFailures = 0;
              closeModal();
              renderUsers();
              showToast(res.message, "success");
            } else {
              if (res.message.includes("Invalid admin credentials")) {
                promoteFailures += 1;
                showToast(`Invalid verification. Attempt ${promoteFailures}/3.`, "error");
              } else {
                showToast(res.message, "error");
              }
            }
          });
        }
      );
    }
  });
})();
