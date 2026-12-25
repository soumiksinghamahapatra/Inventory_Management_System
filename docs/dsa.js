/* Faithful ES6 ports of models/ and data_structures/ */

class Item {
  constructor(item_id, name, stock, price, category, supplier) {
    this.item_id = Number(item_id);
    this.name = String(name);
    this.stock = Number(stock);
    this.price = Number(price);
    this.category = String(category || "");
    this.supplier = String(supplier || "");
  }

  clone() {
    return new Item(
      this.item_id,
      this.name,
      this.stock,
      this.price,
      this.category,
      this.supplier
    );
  }
}

class Order {
  constructor(order_id, item_id, quantity, order_type, timestamp = "", username = "System") {
    this.order_id = Number(order_id);
    this.item_id = Number(item_id);
    this.quantity = Number(quantity);
    this.order_type = String(order_type);
    this.timestamp = String(timestamp || "");
    this.username = String(username || "System");
  }
}

class ListNode {
  constructor(data) {
    this.data = data;
    this.next = null;
  }
}

class LinkedList {
  constructor() {
    this.head = null;
    this.tail = null;
    this._size = 0;
  }

  append(data) {
    const newNode = new ListNode(data);
    if (!this.head) {
      this.head = newNode;
      this.tail = newNode;
    } else {
      this.tail.next = newNode;
      this.tail = newNode;
    }
    this._size += 1;
  }

  prepend(data) {
    const newNode = new ListNode(data);
    if (!this.head) {
      this.head = newNode;
      this.tail = newNode;
    } else {
      newNode.next = this.head;
      this.head = newNode;
    }
    this._size += 1;
  }

  getAll() {
    const result = [];
    let current = this.head;
    while (current) {
      result.push(current.data);
      current = current.next;
    }
    return result;
  }

  isEmpty() {
    return this.head === null;
  }

  size() {
    return this._size;
  }
}

class Stack {
  constructor() {
    this.items = [];
  }

  push(item) {
    this.items.push(item);
  }

  pop() {
    return this.isEmpty() ? null : this.items.pop();
  }

  isEmpty() {
    return this.items.length === 0;
  }

  peek() {
    return this.isEmpty() ? null : this.items[this.items.length - 1];
  }

  size() {
    return this.items.length;
  }

  toArray() {
    return [...this.items];
  }
}

class OrderQueue {
  constructor() {
    this.items = [];
  }

  enqueue(item) {
    this.items.push(item);
  }

  dequeue() {
    return this.isEmpty() ? null : this.items.shift();
  }

  isEmpty() {
    return this.items.length === 0;
  }

  size() {
    return this.items.length;
  }

  peek() {
    return this.isEmpty() ? null : this.items[0];
  }

  toArray() {
    return [...this.items];
  }
}

class TreeNode {
  constructor(key, item) {
    this.key = key;
    this.items = [item];
    this.left = null;
    this.right = null;
  }
}

class BinarySearchTree {
  constructor() {
    this.root = null;
    this.nodeCount = 0;
  }

  insert(key, item) {
    if (this.root === null) {
      this.root = new TreeNode(key, item);
      this.nodeCount += 1;
    } else {
      this._insertRecursive(this.root, key, item);
    }
  }

  _insertRecursive(node, key, item) {
    if (key === node.key) {
      node.items.push(item);
    } else if (key < node.key) {
      if (node.left === null) {
        node.left = new TreeNode(key, item);
        this.nodeCount += 1;
      } else {
        this._insertRecursive(node.left, key, item);
      }
    } else if (node.right === null) {
      node.right = new TreeNode(key, item);
      this.nodeCount += 1;
    } else {
      this._insertRecursive(node.right, key, item);
    }
  }

  inOrderTraversal() {
    const result = [];
    this._inOrderRecursive(this.root, result);
    return result;
  }

  _inOrderRecursive(node, result) {
    if (!node) return;
    this._inOrderRecursive(node.left, result);
    for (const item of node.items) {
      result.push(item);
    }
    this._inOrderRecursive(node.right, result);
  }

  searchWithTrace(key) {
    const visited = [];
    let current = this.root;
    while (current) {
      visited.push(current.key);
      if (key === current.key) {
        return { items: current.items, visited, found: true };
      }
      current = key < current.key ? current.left : current.right;
    }
    return { items: [], visited, found: false };
  }

  getHeight(node = this.root) {
    if (!node) return 0;
    return 1 + Math.max(this.getHeight(node.left), this.getHeight(node.right));
  }
}

class SupplierGraph {
  constructor() {
    this.graph = new Map();
  }

  addSupplier(supplier) {
    if (!this.graph.has(supplier)) {
      this.graph.set(supplier, []);
    }
  }

  addItemToSupplier(supplier, itemId) {
    if (!this.graph.has(supplier)) {
      this.addSupplier(supplier);
    }
    const list = this.graph.get(supplier);
    if (!list.includes(itemId)) {
      list.push(itemId);
    }
  }

  removeItemFromSupplier(supplier, itemId) {
    if (!this.graph.has(supplier)) return;
    const list = this.graph.get(supplier).filter((id) => id !== itemId);
    this.graph.set(supplier, list);
  }

  getSupplierItems(supplier) {
    return this.graph.get(supplier) ? [...this.graph.get(supplier)] : [];
  }

  getAllSuppliers() {
    return Array.from(this.graph.keys());
  }

  edgeCount() {
    let total = 0;
    for (const list of this.graph.values()) {
      total += list.length;
    }
    return total;
  }

  clear() {
    this.graph.clear();
  }
}

function binarySearchWithTrace(arr, targetVal, keyFunc = (x) => x) {
  let low = 0;
  let high = arr.length - 1;
  const steps = [];
  const normalizedTarget =
    typeof targetVal === "string" ? targetVal.toLowerCase() : targetVal;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    let midVal = keyFunc(arr[mid]);
    if (typeof midVal === "string") {
      midVal = midVal.toLowerCase();
    }
    steps.push(midVal);

    if (midVal === normalizedTarget) {
      return { item: arr[mid], steps };
    }
    if (midVal < normalizedTarget) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return { item: null, steps };
}

function quickSort(arr, keyFunc = (x) => x, reverse = false) {
  let comparisons = 0;

  function sort(slice) {
    if (slice.length <= 1) return slice;
    const pivot = slice[Math.floor(slice.length / 2)];
    let pivotVal = keyFunc(pivot);
    const isStr = typeof pivotVal === "string";
    if (isStr) pivotVal = pivotVal.toLowerCase();

    const left = [];
    const middle = [];
    const right = [];

    for (const x of slice) {
      let val = keyFunc(x);
      if (isStr) val = String(val).toLowerCase();
      comparisons += 1;
      if (val < pivotVal) left.push(x);
      else if (val > pivotVal) right.push(x);
      else middle.push(x);
    }

    return reverse
      ? [...sort(right), ...middle, ...sort(left)]
      : [...sort(left), ...middle, ...sort(right)];
  }

  return { sorted: sort(arr), comparisons };
}

window.IMS_DSA = {
  Item,
  Order,
  LinkedList,
  Stack,
  OrderQueue,
  BinarySearchTree,
  SupplierGraph,
  binarySearchWithTrace,
  quickSort,
};
