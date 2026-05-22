// index.js
const API_BASE_URL = window.location.origin.includes("localhost")
  ? `http://localhost:${window.location.port || 3001}/api`
  : "/api";

let currentUser = null;
let selectedCategory = null;
let selectedComponents = [];
let selectedServices = [];
let allComponents = [];
let allServices = [];
let categories = [];

let catalogFilters = {
  search: "",
  categoryId: "",
  priceMin: "",
  priceMax: "",
  inStock: "all",
  manufacturer: "all"
};

let currentPage = 1;
let itemsPerPage = 12;
let totalPages = 1;
let currentSort = 'default';

// ============ ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ============
function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showNotification(message, type = "info") {
  const notification = document.createElement("div");
  notification.className = `notification ${type}`;
  const icon = type === "success" ? "check-circle" : type === "error" ? "exclamation-circle" : type === "warning" ? "exclamation-triangle" : "info-circle";
  notification.innerHTML = `<i class="fas fa-${icon}"></i> ${escapeHtml(message)}`;
  document.body.appendChild(notification);
  setTimeout(() => notification.remove(), 3000);
}

function showLoading(show) {
  const loading = document.getElementById("loading");
  if (loading) loading.style.display = show ? "flex" : "none";
}

// ============ СТАТИСТИКА КАТАЛОГА ============
function updateCatalogStats() {
  if (!allComponents || allComponents.length === 0) return;
  
  const total = allComponents.length;
  const inStock = allComponents.filter(c => c.in_stock).length;
  const prices = allComponents.map(c => c.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const manufacturers = [...new Set(allComponents.map(c => c.manufacturer).filter(Boolean))];
  
  const totalEl = document.getElementById('totalProductsCount');
  const inStockEl = document.getElementById('inStockCount');
  const priceRangeEl = document.getElementById('priceRange');
  const manufacturersEl = document.getElementById('manufacturersCount');
  
  if (totalEl) totalEl.textContent = total;
  if (inStockEl) inStockEl.textContent = inStock;
  if (priceRangeEl) priceRangeEl.innerHTML = `от ${new Intl.NumberFormat("ru-RU").format(minPrice)} до ${new Intl.NumberFormat("ru-RU").format(maxPrice)} ₽`;
  if (manufacturersEl) manufacturersEl.textContent = manufacturers.length;
  
  updateBrandChips(manufacturers);
}

function updateBrandChips(manufacturers) {
  const container = document.getElementById('brandChips');
  if (!container) return;
  
  const topBrands = manufacturers.slice(0, 8);
  container.innerHTML = topBrands.map(brand => `
    <button class="brand-chip" data-brand="${escapeHtml(brand)}" style="padding: 6px 14px; border-radius: 30px; border: 1px solid var(--border-color); background: var(--bg-card); cursor: pointer; transition: all 0.2s; font-size: 13px;">
      ${escapeHtml(brand)}
    </button>
  `).join('');
  
  document.querySelectorAll('.brand-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const brand = chip.dataset.brand;
      catalogFilters.manufacturer = brand;
      filterCatalog();
      updateActiveFiltersDisplay();
      showNotification(`Фильтр по бренду: ${brand}`, "info");
    });
  });
}

// ============ СОРТИРОВКА ============
function initSortChips() {
  document.querySelectorAll('.sort-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const sort = chip.dataset.sort;
      document.querySelectorAll('.sort-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      updateCatalogSort(sort);
    });
  });
}

function updateCatalogSort(sortValue) {
  currentSort = sortValue;
  filterCatalog();
}

// ============ ДЕТАЛИ КОМПОНЕНТА ============
function openComponentDetail(componentId) {
  const comp = allComponents.find(c => c.id === componentId);
  if (!comp) return;

  const related = allComponents
    .filter(c => c.category_id === comp.category_id && c.id !== comp.id)
    .slice(0, 4);

  const imageHTML = comp.image_url
    ? `<img src="${comp.image_url}" alt="${escapeHtml(comp.name)}" 
           onerror="this.style.display='none'; this.parentElement.querySelector('.no-photo').style.display='flex';"
           onload="this.parentElement.querySelector('.no-photo').style.display='none';">`
    : '';

  const noPhotoHTML = `
    <div class="no-photo" style="display: ${comp.image_url ? 'none' : 'flex'}; align-items: center; justify-content: center; width: 100%; height: 100%;">
      <i class="fas fa-microchip" style="font-size: 4rem; opacity: 0.4;"></i>
    </div>`;

  const specsHTML = [
    { label: "Производитель", value: comp.manufacturer || "Не указан", icon: "fa-industry" },
    { label: "Категория", value: comp.category_name || "Без категории", icon: "fa-folder" },
    { label: "Мощность", value: comp.power_rating || "—", icon: "fa-bolt" },
    { label: "Напряжение", value: comp.voltage || "—", icon: "fa-plug" },
    { label: "Наличие", value: comp.in_stock ? "В наличии" : "Нет в наличии", 
      icon: comp.in_stock ? "fa-check-circle" : "fa-times-circle",
      class: comp.in_stock ? "spec-available" : "spec-unavailable" },
    { label: "Артикул", value: `ART-${comp.id.toString().padStart(4, '0')}`, icon: "fa-hashtag" },
  ].map(s => `
    <div class="component-spec-item ${s.class || ''}">
      <span class="component-spec-label"><i class="fas ${s.icon}"></i> ${s.label}</span>
      <span class="component-spec-value">${escapeHtml(s.value)}</span>
    </div>
  `).join("");

  let relatedHTML = '';
  if (related.length > 0) {
    relatedHTML = `
      <div class="related-section">
        <h4><i class="fas fa-layer-group"></i> Похожие товары</h4>
        <div class="related-grid">
          ${related.map(r => `
            <div class="related-card" onclick="openComponentDetail(${r.id})">
              <div class="related-card-image">
                ${r.image_url 
                  ? `<img src="${r.image_url}" alt="${escapeHtml(r.name)}" 
                       onerror="this.style.display='none'; this.parentElement.querySelector('.no-photo').style.display='flex';"
                       onload="this.parentElement.querySelector('.no-photo').style.display='none';">`
                  : ''}
                <div class="no-photo" style="display: ${r.image_url ? 'none' : 'flex'};">
                  <i class="fas fa-microchip"></i>
                </div>
              </div>
              <div class="related-card-info">
                <h5>${escapeHtml(r.name)}</h5>
                <p class="related-manufacturer">${escapeHtml(r.manufacturer || '')}</p>
                <div class="price">${new Intl.NumberFormat("ru-RU").format(r.price)} ₽</div>
              </div>
            </div>
          `).join("")}
        </div>
      </div>`;
  }

  const html = `
    <div class="component-detail-grid">
      <div class="component-detail-image">
        ${imageHTML}
        ${noPhotoHTML}
        ${!comp.in_stock ? '<div class="out-of-stock-badge">Нет в наличии</div>' : ''}
      </div>

      <div class="component-detail-info">
        <div class="detail-header">
          <h2>${escapeHtml(comp.name)}</h2>
          ${comp.manufacturer ? `<span class="detail-manufacturer"><i class="fas fa-industry"></i> ${escapeHtml(comp.manufacturer)}</span>` : ''}
        </div>
        
        <p class="detail-description">${escapeHtml(comp.description || "Описание отсутствует")}</p>
        
        <div class="component-detail-price">
          ${new Intl.NumberFormat("ru-RU").format(comp.price)} ₽
          ${comp.in_stock ? '<span class="price-available"><i class="fas fa-check"></i> В наличии</span>' : '<span class="price-unavailable"><i class="fas fa-times"></i> Нет в наличии</span>'}
        </div>

        <div class="detail-divider"></div>

        <h4><i class="fas fa-list-ul"></i> Характеристики</h4>
        <div class="component-specs">${specsHTML}</div>

        ${relatedHTML}

        <div class="detail-actions">
          <button class="btn btn-primary" onclick="addToCart(${comp.id}); closeComponentDetail();" ${!comp.in_stock ? 'disabled' : ''}>
            <i class="fas fa-cart-plus"></i> ${comp.in_stock ? 'Добавить в корзину' : 'Нет в наличии'}
          </button>
        </div>
      </div>
    </div>
  `;

  let modal = document.getElementById("componentDetailModal");
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'componentDetailModal';
    modal.innerHTML = `
      <div class="modal-content large">
        <div class="modal-header">
          <h2><i class="fas fa-info-circle"></i> Детали компонента</h2>
          <span class="close" onclick="closeComponentDetail()">&times;</span>
        </div>
        <div id="componentDetailContent"></div>
        <div class="modal-footer">
          <button class="btn btn-secondary" onclick="closeComponentDetail()">Закрыть</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  document.getElementById("componentDetailContent").innerHTML = html;
  modal.style.display = "flex";
}

function closeComponentDetail() {
  const modal = document.getElementById("componentDetailModal");
  if (modal) modal.style.display = "none";
}

// ============ КОРЗИНА ============
function addToCart(componentId) {
  const component = allComponents.find((c) => c.id === componentId);
  if (!component) return;
  if (selectedComponents.some((c) => c.id === componentId)) {
    showNotification("Компонент уже в корзине", "info");
    return;
  }

  selectedComponents.push({ ...component, quantity: 1 });
  updateCart();
  updateTotal();
  loadComponents();
  showNotification(`"${component.name}" добавлен в корзину`, "success");
  updateCartBadge();
}

function removeFromCart(componentId) {
  selectedComponents = selectedComponents.filter((c) => c.id !== componentId);
  updateCart();
  updateTotal();
  loadComponents();
  updateCartBadge();
}

function changeQuantity(componentId, delta) {
  const index = selectedComponents.findIndex((c) => c.id === componentId);
  if (index !== -1) {
    const newQuantity = (selectedComponents[index].quantity || 1) + delta;
    if (newQuantity > 0) {
      selectedComponents[index].quantity = newQuantity;
      updateCart();
      updateTotal();
    }
  }
}

function updateCart() {
  const cartEl = document.getElementById("selectedComponents");
  if (!cartEl) return;

  if (selectedComponents.length === 0) {
    cartEl.innerHTML = '<div class="empty-message">Нет выбранных компонентов</div>';
  } else {
    cartEl.innerHTML = selectedComponents
      .map(
        (comp) => `
          <div class="selected-item">
            <div style="flex: 1;">
              <h4>${escapeHtml(comp.name)}</h4>
              <p>${new Intl.NumberFormat("ru-RU").format(comp.price)} ₽</p>
              <div style="display: flex; gap: 10px; margin-top: 8px; align-items: center;">
                <button onclick="changeQuantity(${comp.id}, -1)" style="width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-panel); cursor: pointer;">
                  <i class="fas fa-minus"></i>
                </button>
                <span>${comp.quantity || 1}</span>
                <button onclick="changeQuantity(${comp.id}, 1)" style="width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-panel); cursor: pointer;">
                  <i class="fas fa-plus"></i>
                </button>
              </div>
            </div>
            <button onclick="removeFromCart(${comp.id})" style="background: var(--danger-color); color: white; border: none; width: 36px; height: 36px; border-radius: 10px; cursor: pointer;">
              <i class="fas fa-trash-alt"></i>
            </button>
          </div>
        `
      )
      .join("");
  }
}

function updateCartBadge() {
  let badge = document.querySelector('.cart-badge');
  const cartTitle = document.querySelector('.configurator-panel:last-child h3');

  if (!badge && cartTitle) {
    badge = document.createElement('span');
    badge.className = 'cart-badge';
    cartTitle.appendChild(badge);
  }

  if (badge) {
    const count = selectedComponents.length;
    badge.textContent = count;
    if (count === 0) {
      badge.classList.add('hidden');
    } else {
      badge.classList.remove('hidden');
    }
  }
}

// ============ РАСЧЁТ СТОИМОСТИ ============
function calculateTotal() {
  const componentsTotal = selectedComponents.reduce(
    (sum, comp) => sum + parseFloat(comp.price) * (comp.quantity || 1),
    0
  );
  const servicesTotal = selectedServices.reduce(
    (sum, service) => sum + parseFloat(service.price || 0),
    0
  );
  return {
    components: componentsTotal,
    services: servicesTotal,
    total: componentsTotal + servicesTotal,
  };
}

function updateTotal() {
  const totals = calculateTotal();
  const totalPriceEl = document.getElementById("totalPrice");
  if (totalPriceEl) {
    totalPriceEl.textContent = new Intl.NumberFormat("ru-RU").format(totals.total) + " ₽";
  }

  const saveConfigBtn = document.getElementById("saveConfigBtn");
  if (saveConfigBtn) {
    saveConfigBtn.disabled = selectedComponents.length === 0;
  }
}

// ============ ФИЛЬТРАЦИЯ КАТАЛОГА ============
function filterCatalog() {
  if (!allComponents || allComponents.length === 0) return;
  
  let filtered = [...allComponents];

  if (catalogFilters.search) {
    const searchLower = catalogFilters.search.toLowerCase();
    filtered = filtered.filter(
      (c) =>
        (c.name && c.name.toLowerCase().includes(searchLower)) ||
        (c.description && c.description.toLowerCase().includes(searchLower)) ||
        (c.manufacturer && c.manufacturer.toLowerCase().includes(searchLower))
    );
  }

  if (catalogFilters.categoryId) {
    filtered = filtered.filter((c) => c.category_id == catalogFilters.categoryId);
  }

  if (catalogFilters.priceMin) {
    const minPrice = parseFloat(catalogFilters.priceMin);
    if (!isNaN(minPrice)) {
      filtered = filtered.filter((c) => c.price >= minPrice);
    }
  }

  if (catalogFilters.priceMax) {
    const maxPrice = parseFloat(catalogFilters.priceMax);
    if (!isNaN(maxPrice)) {
      filtered = filtered.filter((c) => c.price <= maxPrice);
    }
  }

  if (catalogFilters.inStock !== "all") {
    const inStock = catalogFilters.inStock === "true";
    filtered = filtered.filter((c) => c.in_stock === inStock);
  }

  if (catalogFilters.manufacturer !== "all" && catalogFilters.manufacturer) {
    filtered = filtered.filter((c) => c.manufacturer === catalogFilters.manufacturer);
  }

  if (currentSort === 'price-asc') {
    filtered.sort((a, b) => a.price - b.price);
  } else if (currentSort === 'price-desc') {
    filtered.sort((a, b) => b.price - a.price);
  } else if (currentSort === 'name-asc') {
    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
  } else if (currentSort === 'name-desc') {
    filtered.sort((a, b) => (b.name || '').localeCompare(a.name || '', 'ru'));
  }

  const catalogGrid = document.getElementById("catalogGrid");
  if (!catalogGrid) return;

  if (filtered.length === 0) {
    catalogGrid.innerHTML = '<div class="empty-message">Ничего не найдено</div>';
    const showMoreContainer = document.getElementById('showMoreContainer');
    if (showMoreContainer) showMoreContainer.innerHTML = '';
    return;
  }

  if (typeof window.renderCatalogWithShowMore === 'function') {
    window.renderCatalogWithShowMore(filtered);
  } else {
    catalogGrid.innerHTML = filtered.map((comp) => `
      <div class="component-card" onclick="openComponentDetail(${comp.id})" style="cursor: pointer;">
        <div class="card-image">
          ${comp.image_url 
            ? `<img src="${comp.image_url}" alt="${escapeHtml(comp.name)}" 
                 onerror="this.style.display='none'; this.parentElement.querySelector('.no-photo').style.display='flex';"
                 onload="this.parentElement.querySelector('.no-photo').style.display='none';">`
            : ''}
          <div class="no-photo" style="display: ${comp.image_url ? 'none' : 'flex'};">
            <i class="fas fa-microchip"></i>
          </div>
          ${!comp.in_stock ? '<div class="out-of-stock-overlay"><i class="fas fa-times-circle"></i> Нет в наличии</div>' : ''}
        </div>
        <h4>${escapeHtml(comp.name)}</h4>
        <div class="manufacturer">
          <i class="fas fa-industry"></i> ${escapeHtml(comp.manufacturer || "Производитель не указан")}
        </div>
        <div class="description">${escapeHtml(comp.description || "Описание отсутствует")}</div>
        <div class="price">
          ${new Intl.NumberFormat("ru-RU").format(comp.price)} ₽
          <small>за шт.</small>
        </div>
        <div class="card-actions">
          <button class="btn btn-primary btn-small" onclick="event.stopPropagation(); addToCart(${comp.id})" ${!comp.in_stock ? 'disabled' : ''}>
            <i class="fas fa-cart-plus"></i> В корзину
          </button>
          <button class="btn btn-secondary btn-small" onclick="event.stopPropagation(); openComponentDetail(${comp.id})">
            <i class="fas fa-info-circle"></i>
          </button>
        </div>
      </div>
    `).join("");
  }
}

function resetAllFilters() {
  catalogFilters = {
    search: "",
    categoryId: "",
    priceMin: "",
    priceMax: "",
    inStock: "all",
    manufacturer: "all"
  };
  currentPage = 1;
  currentSort = 'default';
  
  const searchInput = document.getElementById("catalogSearch");
  if (searchInput) searchInput.value = "";
  const categorySelect = document.getElementById("catalogCategory");
  if (categorySelect) categorySelect.value = "";
  
  filterCatalog();
  updateActiveFiltersDisplay();
  showNotification("Фильтры сброшены", "info");
}

function updateActiveFiltersDisplay() {
  const container = document.getElementById("activeFiltersList");
  if (!container) return;

  const activeFilters = [];
  if (catalogFilters.search) activeFilters.push({ type: "search", label: 'Поиск: "' + catalogFilters.search + '"' });
  if (catalogFilters.priceMin) activeFilters.push({ type: "priceMin", label: "Цена от " + new Intl.NumberFormat("ru-RU").format(catalogFilters.priceMin) + " ₽" });
  if (catalogFilters.priceMax) activeFilters.push({ type: "priceMax", label: "Цена до " + new Intl.NumberFormat("ru-RU").format(catalogFilters.priceMax) + " ₽" });
  if (catalogFilters.inStock !== "all") activeFilters.push({ type: "inStock", label: catalogFilters.inStock === "true" ? "В наличии" : "Нет в наличии" });
  if (catalogFilters.manufacturer !== "all") activeFilters.push({ type: "manufacturer", label: "Бренд: " + catalogFilters.manufacturer });

  if (activeFilters.length === 0) {
    container.innerHTML = '<span style="color: var(--text-muted); font-size: 0.9rem;">Нет активных фильтров</span>';
  } else {
    container.innerHTML = activeFilters.map(f => `
      <span class="filter-chip">
        ${escapeHtml(f.label)}
        <i class="fas fa-times" onclick="removeFilter('${f.type}')"></i>
      </span>
    `).join('');
  }
}

function removeFilter(filterType) {
  switch(filterType) {
    case "search":
      catalogFilters.search = "";
      const searchInput = document.getElementById("catalogSearch");
      if (searchInput) searchInput.value = "";
      break;
    case "priceMin":
      catalogFilters.priceMin = "";
      break;
    case "priceMax":
      catalogFilters.priceMax = "";
      break;
    case "inStock":
      catalogFilters.inStock = "all";
      break;
    case "manufacturer":
      catalogFilters.manufacturer = "all";
      break;
  }
  currentPage = 1;
  filterCatalog();
  updateActiveFiltersDisplay();
}

// ============ ТЕМА ============
function initThemeToggle() {
  document.documentElement.removeAttribute("data-theme");
  localStorage.setItem("theme", "light");

  const btn = document.createElement("button");
  btn.id = "themeToggle";
  btn.className = "theme-toggle-btn";
  btn.innerHTML = '<i class="fas fa-sun"></i><i class="fas fa-moon"></i>';
  btn.title = "Переключить тему";
  document.body.appendChild(btn);

  btn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("theme", "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("theme", "dark");
    }
  });
}

// ============ ЗАГРУЗКА ДАННЫХ ============
async function loadCategories() {
  try {
    const response = await fetch(`${API_BASE_URL}/categories`);
    categories = await response.json();

    const categoriesList = document.getElementById("categoriesList");
    const catalogSelect = document.getElementById("catalogCategory");

    if (categoriesList) {
      if (categories.length === 0) {
        categoriesList.innerHTML = '<div class="empty-message">Нет категорий</div>';
      } else {
        categoriesList.innerHTML = categories
          .map(
            (cat) => `
              <div class="category-item ${selectedCategory === cat.id ? "active" : ""}" 
                   onclick="selectCategory(${cat.id})">
                <h4>${escapeHtml(cat.name)}</h4>
                <p>${escapeHtml(cat.description || "")}</p>
              </div>
            `
          )
          .join("");
      }
    }

    if (catalogSelect) {
      catalogSelect.innerHTML = '<option value="">Все категории</option>' +
        categories.map((cat) => `<option value="${cat.id}">${escapeHtml(cat.name)}</option>`).join("");
    }
  } catch (error) {
    console.error("Ошибка загрузки категорий:", error);
  }
}

function selectCategory(categoryId) {
  selectedCategory = selectedCategory === categoryId ? null : categoryId;
  loadComponents();
}

async function loadComponents() {
  showLoading(true);
  try {
    let url = `${API_BASE_URL}/components`;
    if (selectedCategory) {
      url += `?category_id=${selectedCategory}`;
    }

    const response = await fetch(url);
    allComponents = await response.json();

    updateCatalogStats();
    updateManufacturersList();

    const componentsList = document.getElementById("componentsList");
    if (!componentsList) return;

    if (allComponents.length === 0) {
      componentsList.innerHTML = '<div class="empty-message">Нет компонентов</div>';
    } else {
      componentsList.innerHTML = allComponents
        .map((comp) => {
          const isSelected = selectedComponents.some((c) => c.id === comp.id);
          return `
            <div class="component-item">
              <div class="component-info">
                <h4>${escapeHtml(comp.name)}</h4>
                <p>${escapeHtml(comp.description || "")}</p>
                <p><small>${escapeHtml(comp.manufacturer || "")}</small></p>
                <span class="stock-status ${comp.in_stock ? "stock-in" : "stock-out"}">
                  <i class="fas fa-${comp.in_stock ? "check-circle" : "times-circle"}"></i>
                  ${comp.in_stock ? "В наличии" : "Нет в наличии"}
                </span>
              </div>
              <div class="component-details">
                <div class="component-price">${new Intl.NumberFormat("ru-RU").format(comp.price)} ₽</div>
                <button class="add-btn" onclick="addToCart(${comp.id})" ${isSelected ? "disabled" : ""}>
                  <i class="fas fa-${isSelected ? "check" : "plus"}"></i>
                  ${isSelected ? "Добавлено" : "Добавить"}
                </button>
              </div>
            </div>
          `;
        })
        .join("");
    }

    filterCatalog();
  } catch (error) {
    console.error("Ошибка загрузки компонентов:", error);
  } finally {
    showLoading(false);
  }
}

function updateManufacturersList() {
  const manufacturers = [...new Set(allComponents.map(c => c.manufacturer).filter(m => m))];
  const sortedManufacturers = manufacturers.sort();
}

async function loadServices() {
  try {
    const response = await fetch(`${API_BASE_URL}/services`);
    allServices = await response.json();

    const servicesList = document.getElementById("servicesList");
    if (!servicesList) return;

    if (allServices.length === 0) {
      servicesList.innerHTML = '<div class="empty-message">Нет услуг</div>';
    } else {
      servicesList.innerHTML = allServices
        .map(
          (serv) => `
            <div class="service-item">
              <label>
                <input type="checkbox" class="service-checkbox" value="${serv.id}" 
                       onchange="toggleService(${serv.id}, ${serv.price}, '${serv.name.replace(/'/g, "\\'")}')">
                ${escapeHtml(serv.name)} (${new Intl.NumberFormat("ru-RU").format(serv.price)} ₽)
              </label>
            </div>
          `
        )
        .join("");
    }
  } catch (error) {
    console.error("Ошибка загрузки услуг:", error);
  }
}

function toggleService(serviceId, price, name) {
  const checkbox = event.target;
  if (checkbox.checked) {
    selectedServices.push({ id: serviceId, name, price });
    showNotification(`Услуга "${name}" добавлена`, "success");
  } else {
    selectedServices = selectedServices.filter((s) => s.id !== serviceId);
    showNotification(`Услуга "${name}" удалена`, "info");
  }
  updateTotal();
}

function filterComponents() {
  const searchTerm = document.getElementById("searchComponents")?.value.toLowerCase();
  document.querySelectorAll("#componentsList .component-item").forEach((item) => {
    const text = item.textContent.toLowerCase();
    item.style.display = !searchTerm || text.includes(searchTerm) ? "" : "none";
  });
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
      const authSection = document.getElementById("authSection");
      if (!authSection) return;

      let authHtml = `
        <div class="user-menu">
          <span><i class="fas fa-user"></i> ${escapeHtml(currentUser.full_name)}</span>
          <span class="role-badge">${currentUser.role === "admin" ? "Админ" : currentUser.role === "manager" ? "Менеджер" : "Пользователь"}</span>
      `;

      if (currentUser.role === "admin" || currentUser.role === "manager") {
        authHtml += `<a href="/admin.html" class="nav-link"><i class="fas fa-cog"></i> Админка</a>`;
      }

      authHtml += `<button onclick="logout()" class="logout-btn"><i class="fas fa-sign-out-alt"></i></button></div>`;

      authSection.innerHTML = authHtml;

      const saveConfigBtn = document.getElementById("saveConfigBtn");
      if (saveConfigBtn) saveConfigBtn.disabled = false;
    }
  } catch (error) {
    console.error("Ошибка авторизации:", error);
  }
}

// Загрузка категорий для подвала
async function loadFooterCategories() {
  try {
    const response = await fetch(`${API_BASE_URL}/categories`);
    const categories = await response.json();
    const footerCategories = document.getElementById('footerCategories');
    if (footerCategories && categories.length > 0) {
      const topCategories = categories.slice(0, 6);
      footerCategories.innerHTML = topCategories.map(cat => `
        <li><a href="#catalog" onclick="setCategoryFilter(${cat.id})">${escapeHtml(cat.name)}</a></li>
      `).join('');
    }
  } catch (error) {
    console.error("Ошибка загрузки категорий для подвала:", error);
  }
}

// Функция для фильтрации по категории
function setCategoryFilter(categoryId) {
  const catalogSelect = document.getElementById('catalogCategory');
  if (catalogSelect) {
    catalogSelect.value = categoryId;
    catalogFilters.categoryId = categoryId;
    filterCatalog();
    document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
  }
}

// Вызов в DOMContentLoaded
document.addEventListener("DOMContentLoaded", () => {
  // ... существующий код ...
  loadFooterCategories();
});

async function logout() {
  try {
    await fetch(`${API_BASE_URL}/logout`, {
      method: "POST",
      credentials: "include",
    });
    window.location.reload();
  } catch (error) {
    showNotification("Ошибка при выходе", "error");
  }
}

function showLoginModal() {
  const modal = document.getElementById("authModal");
  if (modal) {
    modal.style.display = "flex";
    showLoginForm();
  }
}

function showRegisterModal() {
  const modal = document.getElementById("authModal");
  if (modal) {
    modal.style.display = "flex";
    showRegisterForm();
  }
}

function closeModal() {
  document.getElementById("authModal").style.display = "none";
}

function showLoginForm() {
  document.getElementById("modalTitle").textContent = "Вход";
  document.getElementById("loginForm").style.display = "block";
  document.getElementById("registerForm").style.display = "none";
}

function showRegisterForm() {
  document.getElementById("modalTitle").textContent = "Регистрация";
  document.getElementById("loginForm").style.display = "none";
  document.getElementById("registerForm").style.display = "block";
}

async function login() {
  const username = document.getElementById("loginUsername")?.value;
  const password = document.getElementById("loginPassword")?.value;
  const errorEl = document.getElementById("loginError");

  if (!username || !password) {
    errorEl.textContent = "Заполните все поля";
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, password }),
    });

    const data = await response.json();

    if (data.success) {
      closeModal();
      await checkAuth();
      showNotification(`Добро пожаловать, ${data.user.full_name}!`, "success");
      window.location.reload();
    } else {
      errorEl.textContent = data.message;
    }
  } catch (error) {
    errorEl.textContent = "Ошибка соединения";
  }
}

async function register() {
  const username = document.getElementById("regUsername")?.value;
  const password = document.getElementById("regPassword")?.value;
  const password2 = document.getElementById("regPassword2")?.value;
  const email = document.getElementById("regEmail")?.value;
  const fullName = document.getElementById("regFullName")?.value;
  const phone = document.getElementById("regPhone")?.value;
  const errorEl = document.getElementById("registerError");

  if (!username || !password || !email || !fullName) {
    errorEl.textContent = "Заполните обязательные поля";
    return;
  }

  if (password !== password2) {
    errorEl.textContent = "Пароли не совпадают";
    return;
  }

  if (password.length < 6) {
    errorEl.textContent = "Пароль должен быть не менее 6 символов";
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, email, full_name: fullName, phone }),
    });

    const data = await response.json();

    if (data.success) {
      showNotification("Регистрация успешна!", "success");
      showLoginForm();
      document.getElementById("loginUsername").value = username;
    } else {
      errorEl.textContent = data.message;
    }
  } catch (error) {
    errorEl.textContent = "Ошибка соединения";
  }
}

// ============ ЗАКАЗ ============
function showOrderModal() {
  if (!currentUser) {
    showNotification("Необходимо авторизоваться", "warning");
    showLoginModal();
    return;
  }

  if (selectedComponents.length === 0) {
    showNotification("Добавьте хотя бы один компонент", "warning");
    return;
  }

  updateOrderSummary();
  document.getElementById("orderModal").style.display = "flex";
}

function closeOrderModal() {
  document.getElementById("orderModal").style.display = "none";
}

function updateOrderSummary() {
  const totals = calculateTotal();
  document.getElementById("orderSummaryComponents").textContent = new Intl.NumberFormat("ru-RU").format(totals.components) + " ₽";
  document.getElementById("orderSummaryServices").textContent = new Intl.NumberFormat("ru-RU").format(totals.services) + " ₽";
  document.getElementById("orderSummaryTotal").textContent = new Intl.NumberFormat("ru-RU").format(totals.total) + " ₽";
}

function toggleDeliveryAddress() {
  const method = document.getElementById("orderModalDeliveryMethod");
  const group = document.getElementById("deliveryAddressGroup");
  if (method && group) {
    group.style.display = method.value === "delivery" ? "block" : "none";
  }
}

async function submitOrder() {
  const customerName = document.getElementById("orderModalCustomerName")?.value.trim();
  if (!customerName) {
    showNotification("Введите ваше имя", "warning");
    return;
  }

  if (selectedComponents.length === 0) {
    showNotification("Добавьте компоненты", "warning");
    return;
  }

  const totals = calculateTotal();

  const orderData = {
    customer_name: customerName,
    customer_email: document.getElementById("orderModalCustomerEmail")?.value.trim() || null,
    customer_phone: document.getElementById("orderModalCustomerPhone")?.value.trim() || null,
    customer_address: document.getElementById("orderModalCustomerAddress")?.value.trim() || null,
    delivery_method: document.getElementById("orderModalDeliveryMethod")?.value || "pickup",
    delivery_address: document.getElementById("orderModalDeliveryAddress")?.value.trim() || null,
    payment_method: document.getElementById("orderModalPaymentMethod")?.value || "cash",
    config_name: document.getElementById("orderModalConfigName")?.value.trim() || "Моя конфигурация",
    components: selectedComponents.map((c) => ({
      id: parseInt(c.id),
      name: c.name,
      price: parseFloat(c.price),
      quantity: parseInt(c.quantity || 1),
    })),
    services: selectedServices.map((s) => ({
      id: parseInt(s.id),
      name: s.name,
      price: parseFloat(s.price),
    })),
    total_amount: totals.total,
    comments: document.getElementById("orderModalComments")?.value.trim() || null,
  };

  const confirmBtn = document.getElementById("confirmOrderBtn");
  const originalBtnText = confirmBtn.innerHTML;
  confirmBtn.disabled = true;
  confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Оформление заказа...';

  try {
    const response = await fetch(`${API_BASE_URL}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(orderData),
    });

    const data = await response.json();

    if (data.success) {
      closeOrderModal();
      
      selectedComponents = [];
      selectedServices = [];
      updateCart();
      updateTotal();
      document.querySelectorAll(".service-checkbox").forEach((cb) => (cb.checked = false));
      loadComponents();
      updateCartBadge();
      
      showNotification(`Заказ №${data.orderNumber} успешно создан!`, "success");
      
      setTimeout(() => {
        if (confirm("Заказ успешно создан! Перейти к моим заказам?")) {
          window.location.href = "/orders.html";
        }
      }, 500);
    } else {
      showNotification("Ошибка: " + data.message, "error");
    }
  } catch (error) {
    showNotification("Ошибка при создании заказа", "error");
  } finally {
    confirmBtn.disabled = false;
    confirmBtn.innerHTML = originalBtnText;
  }
}

// ============ ЗАПУСК ============
document.addEventListener("DOMContentLoaded", () => {
  loadCategories();
  loadComponents();
  loadServices();
  checkAuth();
  initThemeToggle();
  initSortChips();

  document.getElementById("searchComponents")?.addEventListener("input", filterComponents);
  document.getElementById("catalogSearch")?.addEventListener("input", (e) => {
    catalogFilters.search = e.target.value;
    currentPage = 1;
    filterCatalog();
    updateActiveFiltersDisplay();
  });
  document.getElementById("catalogCategory")?.addEventListener("change", (e) => {
    catalogFilters.categoryId = e.target.value;
    currentPage = 1;
    filterCatalog();
  });
  document.getElementById("orderModalClose")?.addEventListener("click", closeOrderModal);
  document.getElementById("cancelOrderBtn")?.addEventListener("click", closeOrderModal);
  document.getElementById("confirmOrderBtn")?.addEventListener("click", submitOrder);
});

// Глобальные функции
window.showLoginModal = showLoginModal;
window.showRegisterModal = showRegisterModal;
window.closeModal = closeModal;
window.showLoginForm = showLoginForm;
window.showRegisterForm = showRegisterForm;
window.login = login;
window.register = register;
window.logout = logout;
window.selectCategory = selectCategory;
window.addToCart = addToCart;
window.removeFromCart = removeFromCart;
window.changeQuantity = changeQuantity;
window.toggleService = toggleService;
window.showOrderModal = showOrderModal;
window.closeOrderModal = closeOrderModal;
window.submitOrder = submitOrder;
window.toggleDeliveryAddress = toggleDeliveryAddress;
window.filterCatalog = filterCatalog;
window.openComponentDetail = openComponentDetail;
window.closeComponentDetail = closeComponentDetail;
window.removeFilter = removeFilter;
window.resetAllFilters = resetAllFilters;
window.updateCatalogSort = updateCatalogSort;