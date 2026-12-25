/* Client-side localStorage persistence & InventoryManager controller mirroring core.py + database/db_manager.py */

(function () {
  const {
    Item,
    Order,
    LinkedList,
    Stack,
    OrderQueue,
    BinarySearchTree,
    SupplierGraph,
  } = window.IMS_DSA;

  const STORAGE_KEY = "pro_inventory_manager_dsa_v1";

  // Compact pure-JS SHA-256 (synchronous, works on HTTPS, localhost, and file://)
  function sha256Hex(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }

    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let i;
    let j;
    let result = "";

    const words = [];
    const utf8 = unescape(encodeURIComponent(ascii));
    const asciiBitLength = utf8.length * 8;

    let hash = [];
    const k = [];
    let primeCounter = 0;

    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate += 1) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
        primeCounter += 1;
      }
    }

    let padded = utf8 + "\x80";
    while ((padded.length % 64) - 56) padded += "\x00";
    for (i = 0; i < padded.length; i += 1) {
      j = padded.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash;
      hash = hash.slice(0, 8);

      for (i = 0; i < 64; i += 1) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];

        const a = hash[0];
        const e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }

      for (i = 0; i < 8; i += 1) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }

    for (i = 0; i < 8; i += 1) {
      for (j = 3; j + 1; j -= 1) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  // Exact 15 seeded items from database/db_manager.py
  const SEED_ITEMS = [
    [101, "Laptop Dell Inspiron 15", 12, 55000, "Electronics", "TechWorld Pvt Ltd"],
    [102, "Wireless Mouse Logitech M235", 50, 799, "Accessories", "GadgetHub"],
    [103, "Mechanical Keyboard Redragon K552", 30, 3499, "Accessories", "KeyTech"],
    [104, "24-inch Monitor Samsung LED", 20, 12999, "Electronics", "DisplayMart"],
    [105, "External Hard Drive 1TB Seagate", 25, 4200, "Storage", "Storage Solutions"],
    [106, "USB Flash Drive 64GB SanDisk", 100, 599, "Storage", "Storage Solutions"],
    [107, "Office Chair Ergonomic", 15, 7500, "Furniture", "Comfort Seating"],
    [108, "Study Desk Wooden", 10, 9999, "Furniture", "FurniCraft"],
    [109, "Printer HP LaserJet Pro", 8, 18500, "Electronics", "PrintTech"],
    [110, "Router TP-Link Dual Band", 18, 2299, "Networking", "NetConnect"],
    [111, "CCTV Camera 1080p Security Cam", 22, 3200, "Security", "SafeHome"],
    [112, "Power Bank 10000mAh Mi", 40, 1299, "Accessories", "GadgetHub"],
    [113, "Air Conditioner 1.5 Ton LG", 5, 38000, "Appliances", "CoolTech"],
    [114, "Water Dispenser", 7, 6800, "Appliances", "AquaPure"],
    [115, "Extension Board 6 Socket Anchor", 60, 450, "Electrical", "ElectroMart"],
  ];

  function createInitialState() {
    return {
      nextItemId: 116,
      nextOrderId: 1,
      nextUserId: 3,
      items: SEED_ITEMS.map((row) => ({
        item_id: row[0],
        name: row[1],
        stock: row[2],
        price: row[3],
        category: row[4],
        supplier: row[5],
      })),
      orders: [],
      users: [
        {
          id: 1,
          username: "admin",
          password: sha256Hex("admin"),
          role: "admin",
        },
        {
          id: 2,
          username: "viewer",
          password: sha256Hex("viewer"),
          role: "user",
        },
      ],
    };
  }

  function formatTimestamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(
      d.getUTCHours()
    )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  }

  function loadPersistedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items) && Array.isArray(parsed.users)) {
          return parsed;
        }
      }
    } catch (_err) {
      // Fall back to fresh seeded state
    }
    const fresh = createInitialState();
    savePersistedState(fresh);
    return fresh;
  }

  function savePersistedState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota issues in restricted browsing modes
    }
  }

  class InventoryManager {
    constructor(currentUser = null) {
      this.state = loadPersistedState();
      this.currentUser = currentUser;
      this.inventoryDict = new Map();
      this.orderHistory = new LinkedList();
      this.undoStack = new Stack();
      this.orderQueue = new OrderQueue();
      this.priceBST = new BinarySearchTree();
      this.supplierGraph = new SupplierGraph();
      this.loadData();
    }

    get currentRole() {
      return this.currentUser ? this.currentUser.role : "user";
    }

    get currentUsername() {
      return this.currentUser ? this.currentUser.username : "System";
    }

    _persist() {
      savePersistedState(this.state);
    }

    loadData() {
      this.inventoryDict.clear();
      this.priceBST = new BinarySearchTree();
      this.supplierGraph.clear();

      for (const row of this.state.items) {
        const item = new Item(
          row.item_id,
          row.name,
          row.stock,
          row.price,
          row.category,
          row.supplier
        );
        this._addToStructures(item);
      }

      this.orderHistory = new LinkedList();
      const sortedOrders = [...this.state.orders].sort((a, b) => a.order_id - b.order_id);
      for (const row of sortedOrders) {
        this.orderHistory.append(
          new Order(
            row.order_id,
            row.item_id,
            row.quantity,
            row.order_type,
            row.timestamp,
            row.username || "System"
          )
        );
      }
    }

    _rebuildDerivedStructures() {
      this.priceBST = new BinarySearchTree();
      this.supplierGraph.clear();
      for (const item of this.inventoryDict.values()) {
        this.priceBST.insert(item.price, item);
        this.supplierGraph.addItemToSupplier(item.supplier, item.item_id);
      }
    }

    _addToStructures(item) {
      this.inventoryDict.set(item.item_id, item);
      this.priceBST.insert(item.price, item);
      this.supplierGraph.addItemToSupplier(item.supplier, item.item_id);
    }

    addItem(name, stock, price, category, supplier) {
      const itemId = this.state.nextItemId;
      this.state.nextItemId += 1;
      const item = new Item(itemId, name, stock, price, category, supplier);
      this.state.items.push({ ...item });
      this._persist();
      this._addToStructures(item);
      this.undoStack.push({ action: "add", item: item.clone() });
      return item;
    }

    updateItem(itemId, name, stock, price, category, supplier) {
      const id = Number(itemId);
      if (!this.inventoryDict.has(id)) return false;

      const oldItem = this.inventoryDict.get(id);
      this.undoStack.push({ action: "update", item: oldItem.clone() });

      const updated = new Item(id, name, stock, price, category, supplier);
      const idx = this.state.items.findIndex((i) => i.item_id === id);
      if (idx !== -1) this.state.items[idx] = { ...updated };
      this._persist();

      this.inventoryDict.set(id, updated);
      this._rebuildDerivedStructures();
      return true;
    }

    deleteItem(itemId) {
      const id = Number(itemId);
      if (!this.inventoryDict.has(id)) return false;

      const item = this.inventoryDict.get(id);
      this.undoStack.push({ action: "delete", item: item.clone() });

      this.state.items = this.state.items.filter((i) => i.item_id !== id);
      this._persist();
      this.loadData();
      return true;
    }

    undoLastAction() {
      const last = this.undoStack.pop();
      if (!last) return null;

      const { action, item } = last;
      if (action === "add") {
        this.state.items = this.state.items.filter((i) => i.item_id !== item.item_id);
      } else if (action === "delete") {
        this.state.items.push({ ...item });
      } else if (action === "update") {
        const idx = this.state.items.findIndex((i) => i.item_id === item.item_id);
        if (idx !== -1) this.state.items[idx] = { ...item };
      }

      this._persist();
      this.loadData();
      return last;
    }

    queueOrder(itemId, quantity, orderType) {
      this.orderQueue.enqueue({
        item_id: Number(itemId),
        quantity: Number(quantity),
        type: orderType,
      });
    }

    processOrderQueue() {
      const processed = [];
      const skipped = [];

      while (!this.orderQueue.isEmpty()) {
        const orderData = this.orderQueue.dequeue();
        const item = this.inventoryDict.get(orderData.item_id);
        if (!item) {
          skipped.push({ ...orderData, reason: "Item no longer exists" });
          continue;
        }

        let newStock = item.stock;
        if (orderData.type === "IN") {
          newStock += orderData.quantity;
        } else if (orderData.type === "OUT") {
          if (item.stock >= orderData.quantity) {
            newStock -= orderData.quantity;
          } else {
            skipped.push({
              ...orderData,
              name: item.name,
              reason: `Insufficient stock (${item.stock} available)`,
            });
            continue;
          }
        }

        item.stock = newStock;
        const rowIdx = this.state.items.findIndex((i) => i.item_id === item.item_id);
        if (rowIdx !== -1) this.state.items[rowIdx].stock = newStock;

        const orderId = this.state.nextOrderId;
        this.state.nextOrderId += 1;
        const orderObj = new Order(
          orderId,
          orderData.item_id,
          orderData.quantity,
          orderData.type,
          formatTimestamp(),
          this.currentUsername
        );
        this.state.orders.push({ ...orderObj });
        this.orderHistory.append(orderObj);
        processed.push(orderObj);
      }

      this._persist();
      return { processed, skipped };
    }

    getAllItems() {
      return Array.from(this.inventoryDict.values());
    }

    getLowStockItems(threshold = 10) {
      return this.getAllItems().filter((item) => item.stock <= threshold);
    }

    resetDemoData() {
      this.state = createInitialState();
      this.undoStack = new Stack();
      this.orderQueue = new OrderQueue();
      this._persist();
      this.loadData();
    }

    // Auth & Users (mirroring db_manager.py)
    registerUser(username, password) {
      const cleanUser = username.trim();
      if (this.state.users.some((u) => u.username === cleanUser)) {
        return { ok: false, message: "Username already exists." };
      }
      const user = {
        id: this.state.nextUserId,
        username: cleanUser,
        password: sha256Hex(password),
        role: "user",
      };
      this.state.nextUserId += 1;
      this.state.users.push(user);
      this._persist();
      return { ok: true, message: `Successfully created user: ${cleanUser}.` };
    }

    authenticateUser(username, password) {
      const hashed = sha256Hex(password);
      const user = this.state.users.find((u) => u.username === username);
      if (!user) return null;
      if (user.password === hashed) {
        return { id: user.id, username: user.username, role: user.role };
      }
      return null;
    }

    getUserRole(username) {
      const user = this.state.users.find((u) => u.username === username);
      return user ? user.role : null;
    }

    getStandardUsers() {
      return this.state.users
        .filter((u) => u.role !== "admin")
        .map((u) => ({ id: u.id, username: u.username, role: u.role }));
    }

    promoteToAdmin(targetUsername, adminUsername, adminPassword) {
      const creator = this.authenticateUser(adminUsername, adminPassword);
      if (!creator || creator.role !== "admin") {
        return { ok: false, message: "Unauthorized: Invalid admin credentials." };
      }
      if (targetUsername === adminUsername) {
        return { ok: false, message: "Cannot modify your own role." };
      }
      const target = this.state.users.find((u) => u.username === targetUsername);
      if (!target) {
        return { ok: false, message: `User '${targetUsername}' does not exist.` };
      }
      if (target.role === "admin") {
        return { ok: false, message: `User '${targetUsername}' is already an admin.` };
      }
      target.role = "admin";
      this._persist();
      return { ok: true, message: `Success: ${targetUsername} is now an admin.` };
    }

    deleteUser(userId) {
      const id = Number(userId);
      this.state.users = this.state.users.filter((u) => u.id !== id);
      this._persist();
    }
  }

  function csvCell(val) {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  }

  function buildInventoryCsv(items) {
    const header = ["ID", "Name", "Stock", "Price", "Category", "Supplier"]
      .map(csvCell)
      .join(",");
    const rows = items.map((item) =>
      [
        item.item_id,
        item.name,
        item.stock,
        `₹${item.price.toFixed(2)}`,
        item.category,
        item.supplier,
      ]
        .map(csvCell)
        .join(",")
    );
    return "\uFEFF" + [header, ...rows].join("\r\n");
  }

  window.IMS_STORE = {
    InventoryManager,
    buildInventoryCsv,
    sha256Hex,
  };
})();
