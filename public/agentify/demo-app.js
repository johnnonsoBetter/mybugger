/*
 * The demo app the visitor reproduces the seeded bug in. Plain ES module, mounted by
 * DemoApp.jsx, and by the report panel. All operations run through window.BugBoard.
 */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function money(cents) {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * One seeded, deterministic bug: line-item quantities above 9 are dropped from the
 * invoice total (parsed as a single digit), so the invoice shows less than the cart.
 */
export class DemoApp {
  constructor(board) {
    this.board = board;
    this.tasks = [
      { id: "t1", title: "Fix flaky login test", status: "open", estimate: 3 },
      { id: "t2", title: "Update billing copy", status: "in_progress", estimate: 2 },
      { id: "t3", title: "Rotate staging keys", status: "done", estimate: 1 },
    ];
    this.cart = [
      { id: "SKU-1001", name: "Pro plan seat", qty: 2, unitCents: 1900 },
      { id: "SKU-2002", name: "Priority support", qty: 1, unitCents: 900 },
    ];
    this.invoice = null;
  }

  getState() {
    return {
      tasks: this.tasks.map((task) => ({ ...task })),
      cart: this.cart.map((line) => ({ ...line })),
      cartTotalCents: this.cart.reduce((sum, line) => sum + line.qty * line.unitCents, 0),
      invoice: this.invoice ? { ...this.invoice } : null,
    };
  }

  openInvoice(expectedVersion) {
    this.board.record("click", { target: "open_invoice" });
    if (this.invoice === null) {
      return { ok: false, reason: "Generate the invoice from the cart first (Generate invoice from cart)." };
    }
    return { ok: true, invoice: { ...this.invoice } };
  }

  generateInvoice(expectedVersion) {
    this.board.record("click", { target: "generate_invoice" });
    const cartTotal = this.cart.reduce((sum, line) => sum + line.qty * line.unitCents, 0);
    // The seeded bug: a parsing step reads only the last digit of a two-digit quantity.
    const buggyTotal = this.cart.reduce((sum, line) => {
      const qtyDigit = line.qty > 9 ? line.qty % 10 : line.qty;
      return sum + qtyDigit * line.unitCents;
    }, 0);
    this.board.record("api_call", {
      endpoint: "/api/invoice/preview",
      method: "POST",
      status: 200,
      cartQuantity: this.cart.map((line) => `${line.id} x${line.qty}`).join(", "),
    });
    this.invoice = {
      id: "INV-2078",
      lines: this.cart.map((line) => ({ ...line })),
      cartTotalCents: cartTotal,
      invoiceTotalCents: buggyTotal,
      discrepancyCents: cartTotal - buggyTotal,
      createdAt: new Date().toISOString(),
    };
    this.board.record("console_error", {
      message: `Invoice total mismatch: expected ${money(cartTotal)}, got ${money(buggyTotal)} (INV-2078)`,
      source: "invoice.js:214",
    });
    this.board.record("toast", { kind: "warning", text: `Invoice total ${money(buggyTotal)} does not match cart ${money(cartTotal)}` });
    this.version += 1;
    return { ok: true, invoice: { ...this.invoice } };
  }

  updateTaskStatus(taskId, status) {
    this.board.record("click", { target: "task_status", taskId });
    const task = this.tasks.find((item) => item.id === taskId);
    if (!task) {
      return { ok: false, reason: `No task with id ${taskId}.` };
    }
    const allowed = ["open", "in_progress", "done"];
    if (!allowed.includes(status)) {
      return { ok: false, reason: `Status must be one of ${allowed.join(", ")}.` };
    }
    task.status = status;
    this.board.record("input_change", { field: "task_status", taskId, status });
    this.version += 1;
    return { ok: true, tasks: this.getState().tasks };
  }

  addTask(title, estimate) {
    this.board.record("click", { target: "add_task" });
    const clean = String(title || "").trim();
    if (!clean) {
      return { ok: false, reason: "A task needs a title." };
    }
    if (clean.length > 80) {
      return { ok: false, reason: "Keep the title under 80 characters." };
    }
    this.board.record("input_change", { field: "task_title", value: clean });
    this.board.record("form_submit", { form: "add_task", title: clean, estimate });
    this.tasks.push({ id: `t${this.tasks.length + 1}`, title: clean, status: "open", estimate });
    this.version += 1;
    return { ok: true, tasks: this.getState().tasks };
  }

  /**
   * Update the cart quantity for one line, through the page's own form.
   */
  setCartQty(sku, qty) {
    this.board.record("input_change", { field: "cart_qty", sku, value: String(qty) });
    const line = this.cart.find((item) => item.id === sku);
    if (!line) {
      return { ok: false, reason: `No cart line with SKU ${sku}.` };
    }
    const parsed = Number(qty);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
      return { ok: false, reason: "Quantity must be a whole number from 1 to 50." };
    }
    line.qty = parsed;
    this.invoice = null;
    this.version += 1;
    this.board.record("api_call", { endpoint: "/api/cart", method: "PATCH", status: 200, sku, qty: parsed });
    return { ok: true, cart: this.getState().cart };
  }

  /**
   * Fill a text input. Recorded with masking, so the value the visitor typed is not
   * kept unless the field is allowlisted as non-secret.
   */
  typeIntoField(fieldName, value) {
    this.board.record("input_change", { field: fieldName, value: String(value ?? "") });
    return { ok: true };
  }
}
