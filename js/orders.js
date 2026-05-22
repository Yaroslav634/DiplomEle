// orders.js
const API_BASE_URL = window.location.origin.includes("localhost")
  ? `http://localhost:${window.location.port || 3001}/api`
  : "/api";

let currentUser = null;
let allOrders = [];

document.addEventListener("DOMContentLoaded", async () => {
  initThemeToggle();
  await checkAuth();
  await loadOrders();
  
  // Поиск по заказам
  document.getElementById("searchOrders")?.addEventListener("input", (e) => {
    const searchTerm = e.target.value.toLowerCase();
    filterBySearch(searchTerm);
  });
});

// ============ ТЕМА ============
function initThemeToggle() {
  // Применяем сохранённую тему
  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("theme", "light");
  }
  
  const existingBtn = document.getElementById("themeToggle");
  if (existingBtn) {
    existingBtn.addEventListener("click", toggleTheme);
    return;
  }
  
  const btn = document.createElement("button");
  btn.id = "themeToggle";
  btn.className = "theme-toggle-btn";
  btn.innerHTML = '<i class="fas fa-sun"></i><i class="fas fa-moon"></i>';
  btn.title = "Переключить тему";
  document.body.appendChild(btn);
  
  btn.addEventListener("click", toggleTheme);
}

function toggleTheme() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  if (isDark) {
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("theme", "light");
  } else {
    document.documentElement.setAttribute("data-theme", "dark");
    localStorage.setItem("theme", "dark");
  }
}

// ============ АВТОРИЗАЦИЯ ============
async function checkAuth() {
  try {
    const response = await fetch(`${API_BASE_URL}/me`, {
      credentials: "include",
    });
    const data = await response.json();

    if (data.success && data.authenticated) {
      currentUser = data.user;
      updateAuthUI();
    } else {
      window.location.href = "/";
    }
  } catch (error) {
    console.error("Ошибка авторизации:", error);
    window.location.href = "/";
  }
}

function updateAuthUI() {
  const authSection = document.getElementById("authSection");
  if (!authSection || !currentUser) return;

  let roleText = "Пользователь";
  let roleColor = "var(--user-badge)";
  if (currentUser.role === "admin") {
    roleText = "Админ";
    roleColor = "var(--admin-badge)";
  } else if (currentUser.role === "manager") {
    roleText = "Менеджер";
    roleColor = "var(--manager-badge)";
  }

  authSection.innerHTML = `
    <div class="user-menu">
      <span><i class="fas fa-user"></i> ${currentUser.full_name || currentUser.username}</span>
      <span class="role-badge" style="background: ${roleColor}; color: white;">${roleText}</span>
      ${currentUser.role === "admin" || currentUser.role === "manager" ? 
        `<a href="/admin.html" class="nav-link" style="color: white;"><i class="fas fa-cog"></i> Админка</a>` : ""}
      <button onclick="logout()" class="logout-btn"><i class="fas fa-sign-out-alt"></i> Выйти</button>
    </div>
  `;
}

async function logout() {
  try {
    await fetch(`${API_BASE_URL}/logout`, {
      method: "POST",
      credentials: "include",
    });
    window.location.href = "/";
  } catch (error) {
    showNotification("Ошибка при выходе", "error");
  }
}

// ============ ЗАГРУЗКА ЗАКАЗОВ ============
async function loadOrders() {
  showLoading(true);
  try {
    const response = await fetch(`${API_BASE_URL}/my-orders`, {
      credentials: "include",
    });
    allOrders = await response.json();
    
    updateFilterCounts();
    displayOrders(allOrders);
    filterOrders('all');
  } catch (error) {
    console.error("Ошибка загрузки заказов:", error);
    document.getElementById("ordersList").innerHTML = `
      <div class="empty-message">
        <i class="fas fa-exclamation-triangle" style="font-size: 2rem; color: var(--warning-color); margin-bottom: 15px;"></i>
        <p>Ошибка загрузки заказов</p>
        <button class="btn btn-small btn-secondary" onclick="loadOrders()" style="margin-top: 15px;">
          <i class="fas fa-sync-alt"></i> Повторить
        </button>
      </div>
    `;
  } finally {
    showLoading(false);
  }
}

// ============ ОТОБРАЖЕНИЕ ЗАКАЗОВ ============
function displayOrders(orders) {
  const listEl = document.getElementById("ordersList");
  const emptyState = document.getElementById("emptyState");
  
  if (!listEl) return;

  if (orders.length === 0) {
    listEl.innerHTML = "";
    if (emptyState) emptyState.style.display = "block";
    return;
  }

  if (emptyState) emptyState.style.display = "none";

  listEl.innerHTML = orders
    .map((order) => {
      const displayAmount = order.final_amount || order.total_amount || 0;
      const statusClass = getStatusClass(order.status);
      const statusText = getStatusText(order.status);
      const statusIcon = getStatusIcon(order.status);
      const progressPercent = getProgressPercent(order.status);
      
      return `
        <div class="order-card-enhanced" data-status="${order.status}" data-id="${order.id}">
          <div class="order-card-header">
            <div class="order-number-section">
              <span class="order-card-number">${order.order_number}</span>
              <span class="order-card-date">
                <i class="far fa-calendar-alt"></i> ${formatDate(order.created_at)}
              </span>
            </div>
            <span class="status-badge ${statusClass}">
              ${statusIcon} ${statusText}
            </span>
          </div>

          <div class="order-progress-bar">
            <div class="order-progress-fill" style="width: ${progressPercent}%; background: ${getStatusColor(order.status)};"></div>
          </div>

          <div class="order-card-body">
            <div class="order-info-row">
              <i class="fas fa-user"></i>
              <span>${order.customer_name}</span>
            </div>
            ${order.customer_phone ? `
              <div class="order-info-row">
                <i class="fas fa-phone"></i>
                <span>${order.customer_phone}</span>
              </div>
            ` : ""}
          </div>

          <div class="order-card-footer">
            <div class="order-card-total">
              <span class="total-label">Сумма:</span>
              <span class="total-value">${new Intl.NumberFormat("ru-RU").format(displayAmount)} ₽</span>
            </div>
            <button onclick="viewOrder(${order.id})" class="btn btn-primary btn-small">
              <i class="fas fa-eye"></i> Подробнее
            </button>
          </div>
        </div>
      `;
    })
    .join("");
}

// ============ ФИЛЬТРАЦИЯ ============
function filterOrders(status) {
  document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.remove("active"));
  
  let filtered;
  let tabIndex = 0;
  
  switch(status) {
    case "all":
      filtered = [...allOrders];
      tabIndex = 0;
      break;
    case "new":
      filtered = allOrders.filter((o) => o.status === "new");
      tabIndex = 1;
      break;
    case "processing":
      filtered = allOrders.filter((o) => 
        ["processing", "confirmed", "manufacturing", "ready", "delivered"].includes(o.status)
      );
      tabIndex = 2;
      break;
    case "completed":
      filtered = allOrders.filter((o) => o.status === "completed");
      tabIndex = 3;
      break;
    case "cancelled":
      filtered = allOrders.filter((o) => o.status === "cancelled");
      tabIndex = 4;
      break;
    default:
      filtered = [...allOrders];
  }
  
  const tabs = document.querySelectorAll(".filter-tab");
  if (tabs[tabIndex]) tabs[tabIndex].classList.add("active");
  
  displayOrders(filtered);
}

function filterBySearch(searchTerm) {
  const activeTab = document.querySelector(".filter-tab.active");
  let status = "all";
  
  if (activeTab) {
    const icon = activeTab.querySelector("i");
    if (icon) {
      if (icon.classList.contains("fa-file-alt")) status = "new";
      else if (icon.classList.contains("fa-spinner")) status = "processing";
      else if (icon.classList.contains("fa-check-circle")) status = "completed";
      else if (icon.classList.contains("fa-times-circle")) status = "cancelled";
    }
  }
  
  let filtered;
  switch(status) {
    case "new":
      filtered = allOrders.filter((o) => o.status === "new");
      break;
    case "processing":
      filtered = allOrders.filter((o) => 
        ["processing", "confirmed", "manufacturing", "ready", "delivered"].includes(o.status)
      );
      break;
    case "completed":
      filtered = allOrders.filter((o) => o.status === "completed");
      break;
    case "cancelled":
      filtered = allOrders.filter((o) => o.status === "cancelled");
      break;
    default:
      filtered = [...allOrders];
  }
  
  if (searchTerm) {
    filtered = filtered.filter((o) => 
      (o.order_number && o.order_number.toLowerCase().includes(searchTerm)) ||
      (o.customer_name && o.customer_name.toLowerCase().includes(searchTerm)) ||
      (o.customer_phone && o.customer_phone.includes(searchTerm))
    );
  }
  
  displayOrders(filtered);
}

function updateFilterCounts() {
  const countAll = document.getElementById("countAll");
  const countNew = document.getElementById("countNew");
  const countProcessing = document.getElementById("countProcessing");
  const countCompleted = document.getElementById("countCompleted");
  const countCancelled = document.getElementById("countCancelled");
  
  if (countAll) countAll.textContent = allOrders.length;
  if (countNew) countNew.textContent = allOrders.filter(o => o.status === "new").length;
  if (countProcessing) countProcessing.textContent = allOrders.filter(o => 
    ["processing", "confirmed", "manufacturing", "ready", "delivered"].includes(o.status)
  ).length;
  if (countCompleted) countCompleted.textContent = allOrders.filter(o => o.status === "completed").length;
  if (countCancelled) countCancelled.textContent = allOrders.filter(o => o.status === "cancelled").length;
}

// ============ ДЕТАЛИ ЗАКАЗА ============
async function viewOrder(id) {
  showLoading(true);
  try {
    const response = await fetch(`${API_BASE_URL}/orders/${id}`, {
      credentials: "include",
    });
    const data = await response.json();

    if (data.success) {
      displayOrderDetails(data);
      document.getElementById("orderModal").style.display = "flex";
    } else {
      showNotification("Ошибка загрузки заказа", "error");
    }
  } catch (error) {
    console.error("Ошибка:", error);
    showNotification("Ошибка при загрузке", "error");
  } finally {
    showLoading(false);
  }
}

function displayOrderDetails(data) {
  const order = data.order;
  const components = data.components || [];
  const services = data.services || [];
  const history = data.history || [];

  document.getElementById("modalOrderNumber").textContent = `Заказ ${order.order_number}`;

  // Таймлайн статусов
  const statuses = ["new", "processing", "confirmed", "manufacturing", "ready", "delivered", "completed"];
  const currentIndex = statuses.indexOf(order.status);
  
  let timeline = '<div class="order-timeline">';
  
  if (order.status === "cancelled") {
    const cancelIndex = statuses.indexOf(
      history.find(h => h.old_status && statuses.includes(h.old_status))?.old_status || "new"
    );
    for (let i = 0; i <= cancelIndex; i++) {
      timeline += `
        <div class="timeline-step completed">
          <div class="timeline-dot"><i class="fas fa-check"></i></div>
          <div class="timeline-label">${getStatusText(statuses[i])}</div>
        </div>
      `;
    }
    timeline += `
      <div class="timeline-step cancelled">
        <div class="timeline-dot"><i class="fas fa-times"></i></div>
        <div class="timeline-label">Отменён</div>
      </div>
    `;
  } else {
    for (let i = 0; i < statuses.length; i++) {
      let stepClass = "";
      if (i < currentIndex) stepClass = "completed";
      else if (i === currentIndex) stepClass = "active";
      
      timeline += `
        <div class="timeline-step ${stepClass}">
          <div class="timeline-dot">${i < currentIndex ? '<i class="fas fa-check"></i>' : i === currentIndex ? '<i class="fas fa-spinner fa-spin"></i>' : i + 1}</div>
          <div class="timeline-label">${getStatusText(statuses[i])}</div>
        </div>
      `;
    }
  }
  
  timeline += '</div>';

  let html = timeline;
  
  // Блок клиента
  html += `
    <div class="detail-section">
      <h4><i class="fas fa-user"></i> Информация о клиенте</h4>
      <div class="detail-grid">
        <div class="detail-item">
          <span class="detail-label">Имя</span>
          <span class="detail-value">${order.customer_name}</span>
        </div>
        ${order.customer_email ? `
        <div class="detail-item">
          <span class="detail-label">Email</span>
          <span class="detail-value">${order.customer_email}</span>
        </div>` : ""}
        ${order.customer_phone ? `
        <div class="detail-item">
          <span class="detail-label">Телефон</span>
          <span class="detail-value">${order.customer_phone}</span>
        </div>` : ""}
        ${order.customer_address ? `
        <div class="detail-item">
          <span class="detail-label">Адрес</span>
          <span class="detail-value">${order.customer_address}</span>
        </div>` : ""}
      </div>
    </div>
  `;

  // Блок доставки
  html += `
    <div class="detail-section">
      <h4><i class="fas fa-truck"></i> Доставка и оплата</h4>
      <div class="detail-grid">
        <div class="detail-item">
          <span class="detail-label">Способ доставки</span>
          <span class="detail-value">${order.delivery_method === "pickup" ? "🏪 Самовывоз" : "🚚 Доставка"}</span>
        </div>
        ${order.delivery_address ? `
        <div class="detail-item">
          <span class="detail-label">Адрес доставки</span>
          <span class="detail-value">${order.delivery_address}</span>
        </div>` : ""}
        <div class="detail-item">
          <span class="detail-label">Оплата</span>
          <span class="detail-value">${order.payment_method === "cash" ? "💵 Наличные" : order.payment_method === "card" ? "💳 Карта" : "📄 По счёту"}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Дата создания</span>
          <span class="detail-value">${formatDateTime(order.created_at)}</span>
        </div>
      </div>
    </div>
  `;

  // Состав заказа
  if (components.length > 0 || services.length > 0) {
    html += `
      <div class="detail-section">
        <h4><i class="fas fa-list-ul"></i> Состав заказа</h4>
        <div class="order-items-list">
    `;
    
    components.forEach(comp => {
      html += `
        <div class="order-item">
          <div class="order-item-info">
            <span class="order-item-name">${comp.name}</span>
            <span class="order-item-qty">×${comp.quantity}</span>
          </div>
          <span class="order-item-price">${new Intl.NumberFormat("ru-RU").format(comp.total_price || comp.unit_price * comp.quantity)} ₽</span>
        </div>
      `;
    });
    
    if (services.length > 0) {
      html += `<div class="order-items-divider">Услуги</div>`;
      services.forEach(serv => {
        html += `
          <div class="order-item service">
            <div class="order-item-info">
              <span class="order-item-name">${serv.name}</span>
            </div>
            <span class="order-item-price">${new Intl.NumberFormat("ru-RU").format(serv.total_price || serv.unit_price)} ₽</span>
          </div>
        `;
      });
    }
    
    html += `</div></div>`;
  }

  // Итого
  const total = order.final_amount || order.total_amount || 0;
  html += `
    <div class="order-total-block">
      <span>ИТОГО</span>
      <span>${new Intl.NumberFormat("ru-RU").format(total)} ₽</span>
    </div>
  `;

  // Комментарии
  if (order.comments) {
    html += `
      <div class="detail-section">
        <h4><i class="fas fa-comment"></i> Комментарий к заказу</h4>
        <div class="comment-box">${order.comments}</div>
      </div>
    `;
  }
  
  if (order.manager_comments) {
    html += `
      <div class="detail-section">
        <h4><i class="fas fa-comment-dots"></i> Комментарий менеджера</h4>
        <div class="comment-box manager">${order.manager_comments}</div>
      </div>
    `;
  }

  // История
  if (history.length > 0) {
    html += `
      <div class="detail-section">
        <h4><i class="fas fa-history"></i> История изменений</h4>
        <div class="history-list">
    `;
    
    history.forEach(h => {
      html += `
        <div class="history-item">
          <div class="history-dot"></div>
          <div class="history-content">
            <div class="history-status">
              ${h.old_status ? `${getStatusText(h.old_status)} → ` : ""}<strong>${getStatusText(h.new_status)}</strong>
            </div>
            <div class="history-meta">
              ${formatDateTime(h.created_at)} — ${h.changed_by_name || "Система"}
            </div>
            ${h.comment ? `<div class="history-comment">${h.comment}</div>` : ""}
          </div>
        </div>
      `;
    });
    
    html += `</div></div>`;
  }

  document.getElementById("orderDetails").innerHTML = html;
}

function closeModal() {
  document.getElementById("orderModal").style.display = "none";
}

// ============ ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ============
function getStatusClass(status) {
  const map = {
    new: "status-new",
    processing: "status-processing",
    confirmed: "status-confirmed",
    manufacturing: "status-manufacturing",
    ready: "status-ready",
    delivered: "status-delivered",
    completed: "status-completed",
    cancelled: "status-cancelled",
  };
  return map[status] || "status-new";
}

function getStatusText(status) {
  const map = {
    new: "Новый",
    processing: "В обработке",
    confirmed: "Подтверждён",
    manufacturing: "В производстве",
    ready: "Готов",
    delivered: "Доставлен",
    completed: "Выполнен",
    cancelled: "Отменён",
  };
  return map[status] || status;
}

function getStatusIcon(status) {
  const map = {
    new: "📝",
    processing: "⚙️",
    confirmed: "✅",
    manufacturing: "🏭",
    ready: "📦",
    delivered: "🚚",
    completed: "🎉",
    cancelled: "❌",
  };
  return map[status] || "📋";
}

function getStatusColor(status) {
  const map = {
    new: "#3b82f6",
    processing: "#f59e0b",
    confirmed: "#10b981",
    manufacturing: "#8b5cf6",
    ready: "#06b6d4",
    delivered: "#f97316",
    completed: "#10b981",
    cancelled: "#ef4444",
  };
  return map[status] || "#94a3b8";
}

function getProgressPercent(status) {
  const map = {
    new: 10,
    processing: 30,
    confirmed: 45,
    manufacturing: 60,
    ready: 75,
    delivered: 90,
    completed: 100,
    cancelled: 100,
  };
  return map[status] || 0;
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

function formatDateTime(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function showLoading(show) {
  const loading = document.getElementById("loading");
  if (loading) loading.style.display = show ? "flex" : "none";
}

function showNotification(message, type = "info") {
  const notification = document.createElement("div");
  notification.className = `notification ${type}`;
  const icon = type === "success" ? "check-circle" : type === "error" ? "exclamation-circle" : type === "warning" ? "exclamation-triangle" : "info-circle";
  notification.innerHTML = `<i class="fas fa-${icon}"></i> ${message}`;
  document.body.appendChild(notification);
  setTimeout(() => notification.remove(), 3000);
}

// ============ ГЛОБАЛЬНЫЕ ФУНКЦИИ ============
window.logout = logout;
window.viewOrder = viewOrder;
window.closeModal = closeModal;
window.filterOrders = filterOrders;
window.loadOrders = loadOrders;