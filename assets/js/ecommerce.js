const STORAGE_KEY = "foodCommerceDataV1";

const defaultData = {
  products: [
    { id: 1, name: "Empanada de Carne", cost: 450, marginPct: 55, retailPrice: 700, wholesalePrice: 620 },
    { id: 2, name: "Tarta de Verdura", cost: 2200, marginPct: 45, retailPrice: 3200, wholesalePrice: 2900 },
    { id: 3, name: "Combo Almuerzo", cost: 3000, marginPct: 50, retailPrice: 4500, wholesalePrice: 4100 }
  ],
  sales: [],
  orders: [],
  nextIds: { product: 4, sale: 1, order: 1 }
};

let db = loadData();
let cart = [];

const elements = {
  productForm: document.getElementById("productForm"),
  productName: document.getElementById("productName"),
  productCost: document.getElementById("productCost"),
  productMargin: document.getElementById("productMargin"),
  productRetail: document.getElementById("productRetail"),
  productWholesale: document.getElementById("productWholesale"),
  suggestedPrice: document.getElementById("suggestedPrice"),
  productsTableBody: document.getElementById("productsTableBody"),

  salesForm: document.getElementById("salesForm"),
  saleDate: document.getElementById("saleDate"),
  saleProduct: document.getElementById("saleProduct"),
  saleType: document.getElementById("saleType"),
  saleQty: document.getElementById("saleQty"),
  salesTableBody: document.getElementById("salesTableBody"),
  summaryDate: document.getElementById("summaryDate"),

  metricSales: document.getElementById("metricSales"),
  metricCosts: document.getElementById("metricCosts"),
  metricProfit: document.getElementById("metricProfit"),
  metricMargin: document.getElementById("metricMargin"),

  onlineBuyerType: document.getElementById("onlineBuyerType"),
  catalogGrid: document.getElementById("catalogGrid"),
  cartBody: document.getElementById("cartBody"),
  cartTotal: document.getElementById("cartTotal"),
  checkoutForm: document.getElementById("checkoutForm"),
  customerName: document.getElementById("customerName"),
  customerAddress: document.getElementById("customerAddress"),
  customerNotes: document.getElementById("customerNotes"),

  ordersBody: document.getElementById("ordersBody"),
  resetData: document.getElementById("resetData"),
  appMessage: document.getElementById("appMessage")
};

init();

function init() {
  const today = getToday();
  elements.saleDate.value = today;
  elements.summaryDate.value = today;

  bindEvents();
  renderAll();
}

function bindEvents() {
  elements.productForm.addEventListener("submit", handleCreateProduct);
  elements.salesForm.addEventListener("submit", handleRegisterSale);
  elements.checkoutForm.addEventListener("submit", handleCheckout);

  elements.summaryDate.addEventListener("change", () => {
    renderDailySalesTable();
    renderMetrics();
  });

  elements.onlineBuyerType.addEventListener("change", () => {
    renderCatalog();
    renderCart();
  });

  elements.catalogGrid.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-add-id]");
    if (!btn) return;

    const productId = Number(btn.dataset.addId);
    const qtyInput = document.getElementById(`qty-${productId}`);
    const qty = Number(qtyInput.value);

    if (!qty || qty <= 0) {
      showMessage("La cantidad debe ser mayor a 0.", true);
      return;
    }

    addToCart(productId, qty);
    qtyInput.value = 1;
  });

  elements.cartBody.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-remove-id]");
    if (!btn) return;

    const productId = Number(btn.dataset.removeId);
    cart = cart.filter((item) => item.productId !== productId);
    renderCart();
  });

  [elements.productCost, elements.productMargin].forEach((input) => {
    input.addEventListener("input", updateSuggestedPrice);
  });

  elements.resetData.addEventListener("click", () => {
    const confirmed = window.confirm("¿Seguro que quieres borrar todos los datos (productos, ventas y pedidos)?");
    if (!confirmed) return;

    db = structuredClone(defaultData);
    cart = [];
    saveData();
    renderAll();
    showMessage("Datos reiniciados correctamente.");
  });
}

function handleCreateProduct(event) {
  event.preventDefault();

  const name = elements.productName.value.trim();
  const cost = Number(elements.productCost.value);
  const marginPct = Number(elements.productMargin.value);
  let retailPrice = Number(elements.productRetail.value);
  let wholesalePrice = Number(elements.productWholesale.value);

  if (!name || cost <= 0 || marginPct < 0) {
    showMessage("Completa nombre, costo y margen correctamente.", true);
    return;
  }

  const suggested = calculateSuggestedPrice(cost, marginPct);
  if (!retailPrice || retailPrice <= 0) retailPrice = suggested;
  if (!wholesalePrice || wholesalePrice <= 0) wholesalePrice = Math.max(1, Math.round(retailPrice * 0.9));

  db.products.push({
    id: db.nextIds.product++,
    name,
    cost,
    marginPct,
    retailPrice,
    wholesalePrice
  });

  saveData();
  elements.productForm.reset();
  elements.suggestedPrice.textContent = "$0.00";
  renderAll();
  showMessage("Producto creado con precios de minorista y mayorista.");
}

function handleRegisterSale(event) {
  event.preventDefault();

  const date = elements.saleDate.value;
  const productId = Number(elements.saleProduct.value);
  const clientType = elements.saleType.value;
  const qty = Number(elements.saleQty.value);

  const product = db.products.find((item) => item.id === productId);
  if (!product || !date || qty <= 0) {
    showMessage("Revisa fecha, producto y cantidad.", true);
    return;
  }

  const unitPrice = clientType === "mayorista" ? product.wholesalePrice : product.retailPrice;

  db.sales.push({
    id: db.nextIds.sale++,
    date,
    productId,
    productName: product.name,
    clientType,
    qty,
    unitCost: product.cost,
    unitPrice,
    totalCost: product.cost * qty,
    totalSale: unitPrice * qty,
    totalProfit: (unitPrice - product.cost) * qty,
    source: "manual"
  });

  saveData();
  elements.saleQty.value = 1;
  renderMetrics();
  renderDailySalesTable();
  showMessage("Venta diaria registrada.");
}

function addToCart(productId, qty) {
  const product = db.products.find((item) => item.id === productId);
  if (!product) {
    showMessage("Producto no encontrado.", true);
    return;
  }

  const clientType = elements.onlineBuyerType.value;
  const unitPrice = clientType === "mayorista" ? product.wholesalePrice : product.retailPrice;

  const existing = cart.find((item) => item.productId === productId);
  if (existing) {
    existing.qty += qty;
    existing.total = existing.qty * existing.unitPrice;
  } else {
    cart.push({
      productId,
      productName: product.name,
      clientType,
      unitPrice,
      unitCost: product.cost,
      qty,
      total: qty * unitPrice
    });
  }

  renderCart();
  showMessage("Producto agregado al carrito.");
}

function handleCheckout(event) {
  event.preventDefault();

  if (cart.length === 0) {
    showMessage("El carrito está vacío.", true);
    return;
  }

  const customerName = elements.customerName.value.trim();
  const customerAddress = elements.customerAddress.value.trim();
  const customerNotes = elements.customerNotes.value.trim();

  if (!customerName || !customerAddress) {
    showMessage("Completa nombre y dirección para finalizar la compra online.", true);
    return;
  }

  const orderTotal = cart.reduce((sum, item) => sum + item.total, 0);
  const orderDate = getToday();

  db.orders.unshift({
    id: db.nextIds.order++,
    date: orderDate,
    customerName,
    customerAddress,
    customerNotes,
    items: cart.map((item) => ({ ...item })),
    total: orderTotal,
    status: "Confirmado"
  });

  cart.forEach((item) => {
    db.sales.push({
      id: db.nextIds.sale++,
      date: orderDate,
      productId: item.productId,
      productName: item.productName,
      clientType: item.clientType,
      qty: item.qty,
      unitCost: item.unitCost,
      unitPrice: item.unitPrice,
      totalCost: item.qty * item.unitCost,
      totalSale: item.total,
      totalProfit: (item.unitPrice - item.unitCost) * item.qty,
      source: "online"
    });
  });

  saveData();
  cart = [];
  elements.checkoutForm.reset();
  renderAll();
  showMessage("Pedido online confirmado y ventas registradas.");
}

function renderAll() {
  renderProductOptions();
  renderProductsTable();
  renderCatalog();
  renderCart();
  renderDailySalesTable();
  renderMetrics();
  renderOrders();
}

function renderProductOptions() {
  const options = db.products
    .map((product) => `<option value="${product.id}">${product.name}</option>`)
    .join("");

  elements.saleProduct.innerHTML = options || `<option value="">No hay productos</option>`;
}

function renderProductsTable() {
  if (db.products.length === 0) {
    elements.productsTableBody.innerHTML = `<tr><td colspan="7" class="empty">No hay productos cargados.</td></tr>`;
    return;
  }

  elements.productsTableBody.innerHTML = db.products
    .map((product, index) => {
      const suggested = calculateSuggestedPrice(product.cost, product.marginPct);
      return `
        <tr>
          <td>${index + 1}</td>
          <td>${product.name}</td>
          <td>${formatMoney(product.cost)}</td>
          <td>${product.marginPct}%</td>
          <td>${formatMoney(suggested)}</td>
          <td>${formatMoney(product.retailPrice)}</td>
          <td>${formatMoney(product.wholesalePrice)}</td>
        </tr>
      `;
    })
    .join("");
}

function renderCatalog() {
  if (db.products.length === 0) {
    elements.catalogGrid.innerHTML = `<p class="empty">Primero crea productos para habilitar compras online.</p>`;
    return;
  }

  elements.catalogGrid.innerHTML = db.products
    .map((product) => {
      return `
      <article class="product-card">
        <h4>${product.name}</h4>
        <span class="price-badge">Minorista: ${formatMoney(product.retailPrice)}</span>
        <span class="price-badge">Mayorista: ${formatMoney(product.wholesalePrice)}</span>
        <div class="inline" style="margin-top:0.6rem;">
          <input id="qty-${product.id}" type="number" min="1" step="1" value="1" style="width: 80px;" />
          <button type="button" data-add-id="${product.id}">Agregar</button>
        </div>
      </article>
      `;
    })
    .join("");
}

function renderCart() {
  if (cart.length === 0) {
    elements.cartBody.innerHTML = `<tr><td colspan="6" class="empty">Tu carrito está vacío.</td></tr>`;
    elements.cartTotal.textContent = formatMoney(0);
    return;
  }

  elements.cartBody.innerHTML = cart
    .map(
      (item) => `
      <tr>
        <td>${item.productName}</td>
        <td>${item.clientType}</td>
        <td>${item.qty}</td>
        <td>${formatMoney(item.unitPrice)}</td>
        <td>${formatMoney(item.total)}</td>
        <td><button class="danger" type="button" data-remove-id="${item.productId}">Quitar</button></td>
      </tr>
    `
    )
    .join("");

  const total = cart.reduce((sum, item) => sum + item.total, 0);
  elements.cartTotal.textContent = formatMoney(total);
}

function renderDailySalesTable() {
  const date = elements.summaryDate.value;
  const rows = db.sales.filter((sale) => sale.date === date);

  if (rows.length === 0) {
    elements.salesTableBody.innerHTML = `<tr><td colspan="8" class="empty">No hay ventas para la fecha seleccionada.</td></tr>`;
    return;
  }

  elements.salesTableBody.innerHTML = rows
    .map(
      (sale) => `
      <tr>
        <td>${sale.date}</td>
        <td>${sale.productName}</td>
        <td>${sale.clientType}</td>
        <td>${sale.qty}</td>
        <td>${formatMoney(sale.unitCost)}</td>
        <td>${formatMoney(sale.totalSale)}</td>
        <td>${formatMoney(sale.totalProfit)}</td>
        <td>${sale.source}</td>
      </tr>
    `
    )
    .join("");
}

function renderMetrics() {
  const date = elements.summaryDate.value;
  const rows = db.sales.filter((sale) => sale.date === date);

  const sales = rows.reduce((sum, row) => sum + row.totalSale, 0);
  const costs = rows.reduce((sum, row) => sum + row.totalCost, 0);
  const profit = rows.reduce((sum, row) => sum + row.totalProfit, 0);
  const margin = sales > 0 ? (profit / sales) * 100 : 0;

  elements.metricSales.textContent = formatMoney(sales);
  elements.metricCosts.textContent = formatMoney(costs);
  elements.metricProfit.textContent = formatMoney(profit);
  elements.metricMargin.textContent = `${margin.toFixed(2)}%`;
}

function renderOrders() {
  if (db.orders.length === 0) {
    elements.ordersBody.innerHTML = `<tr><td colspan="6" class="empty">Aún no hay pedidos online.</td></tr>`;
    return;
  }

  elements.ordersBody.innerHTML = db.orders
    .map(
      (order) => `
      <tr>
        <td>#${order.id}</td>
        <td>${order.date}</td>
        <td>${order.customerName}</td>
        <td>${order.items.length}</td>
        <td>${formatMoney(order.total)}</td>
        <td>${order.status}</td>
      </tr>
    `
    )
    .join("");
}

function updateSuggestedPrice() {
  const cost = Number(elements.productCost.value);
  const margin = Number(elements.productMargin.value);

  if (!cost || margin < 0) {
    elements.suggestedPrice.textContent = "$0.00";
    return;
  }

  const suggested = calculateSuggestedPrice(cost, margin);
  elements.suggestedPrice.textContent = formatMoney(suggested);
}

function calculateSuggestedPrice(cost, marginPct) {
  return Math.round(cost * (1 + marginPct / 100));
}

function formatMoney(value) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2
  }).format(value || 0);
}

function showMessage(message, isError = false) {
  elements.appMessage.textContent = message;
  elements.appMessage.style.color = isError ? "#dc2626" : "#0f766e";

  window.clearTimeout(showMessage.timer);
  showMessage.timer = window.setTimeout(() => {
    elements.appMessage.textContent = "";
  }, 2600);
}

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(defaultData);

  try {
    const parsed = JSON.parse(saved);
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      nextIds: {
        product: parsed?.nextIds?.product || 1,
        sale: parsed?.nextIds?.sale || 1,
        order: parsed?.nextIds?.order || 1
      }
    };
  } catch {
    return structuredClone(defaultData);
  }
}
