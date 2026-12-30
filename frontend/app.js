/**
 * AI 振源幫幫我 - 前端互動邏輯 (Vanilla JS)
 */

// --- 狀態管理 ---
let state = {
  groups: [],
  events: [],
  todos: [],
  currentView: 'all',
  currentFilter: 'all',  // 'all' | 'active' | 'completed'
  editingTodoId: null,   // 正處於行內編輯的事項 ID
};

// --- DOM 元素快取 ---
const dom = {
  // Stats
  statTotal: document.getElementById('stat-total'),
  statActive: document.getElementById('stat-active'),
  statCompleted: document.getElementById('stat-completed'),
  countAll: document.getElementById('count-all'),

  // Events
  eventsContainer: document.getElementById('events-container'),
  btnAddGroup: document.getElementById('btn-add-group'),
  btnAddEvent: document.getElementById('btn-add-event'),
  mobileEventSelect: document.getElementById('mobile-event-select'),

  // Current Event Info
  currentEventIcon: document.getElementById('current-event-icon'),
  currentEventName: document.getElementById('current-event-name'),
  currentEventDesc: document.getElementById('current-event-desc'),
  currentEventActions: document.getElementById('current-event-actions'),
  btnRenameCurrentGroup: document.getElementById('btn-rename-current-group'),
  btnRenameCurrentEvent: document.getElementById('btn-rename-current-event'),
  btnDeleteCurrentEvent: document.getElementById('btn-delete-current-event'),

  // Filters & Input
  filterTabs: document.querySelectorAll('.filter-tab'),
  addTodoForm: document.getElementById('add-todo-form'),
  newTodoInput: document.getElementById('new-todo-input'),
  newTodoEventSelect: document.getElementById('new-todo-event-select'),
  btnAddTodo: document.getElementById('btn-add-todo'),

  // Todos
  todosContainer: document.getElementById('todos-container'),
  emptyState: document.getElementById('empty-state'),
  connectionStatus: document.getElementById('connection-status'),
  connectionMessage: document.getElementById('connection-message'),
  btnRetry: document.getElementById('btn-retry'),

  // Modals
  modalAddEvent: document.getElementById('modal-add-event'),
  modalEditEvent: document.getElementById('modal-edit-event'),
  modalDeleteConfirm: document.getElementById('modal-delete-confirm'),
  modalEventGroup: document.getElementById('modal-event-group'),
  eventGroupForm: document.getElementById('event-group-form'),
  eventGroupTitle: document.getElementById('event-group-title'),
  eventGroupName: document.getElementById('event-group-name'),
  eventGroupError: document.getElementById('event-group-error'),
  btnSaveGroup: document.getElementById('btn-save-group'),

  // Add Event Form
  newEventName: document.getElementById('new-event-name'),
  newEventGroup: document.getElementById('new-event-group'),
  btnConfirmAddEvent: document.getElementById('btn-confirm-add-event'),
  emojiPickerAdd: document.getElementById('emoji-picker-add'),

  // Edit Event Form
  editEventId: document.getElementById('edit-event-id'),
  editEventName: document.getElementById('edit-event-name'),
  editEventGroup: document.getElementById('edit-event-group'),
  btnConfirmEditEvent: document.getElementById('btn-confirm-edit-event'),
  emojiPickerEdit: document.getElementById('emoji-picker-edit'),

  // Delete Confirm
  deleteConfirmMessage: document.getElementById('delete-confirm-message'),
  btnConfirmDelete: document.getElementById('btn-confirm-delete'),

  // Confetti Canvas
  confettiCanvas: document.getElementById('confetti-canvas'),
};

let deleteActionCallback = null;
let latestRefresh = 0;
let hasLoaded = false;
let editingGroupId = null;
const collapsedGroups = new Set();
const ungrouped = { id: null, name: '未分組' };

async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.detail || `HTTP error! status: ${res.status}`);
  }
  return res.json();
}

// ==================== API 服務層 ====================

const api = {
  async getGroups() {
    return apiFetch('/api/event-groups');
  },
  async saveGroup(id, name) {
    return apiFetch(id === null ? '/api/event-groups' : `/api/event-groups/${id}`, {
      method: id === null ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
  },
  async getEvents() {
    return apiFetch('/api/events');
  },
  async createEvent(name, icon, groupId) {
    return apiFetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, icon, group_id: groupId })
    });
  },
  async updateEvent(id, changes) {
    return apiFetch(`/api/events/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes)
    });
  },
  async deleteEvent(id) {
    return apiFetch(`/api/events/${id}`, { method: 'DELETE' });
  },
  async getTodos() {
    return apiFetch('/api/todos');
  },
  async createTodo(eventId, title) {
    return apiFetch('/api/todos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_id: eventId, title })
    });
  },
  async updateTodo(id, data) {
    return apiFetch(`/api/todos/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  },
  async deleteTodo(id) {
    return apiFetch(`/api/todos/${id}`, { method: 'DELETE' });
  }
};

// ==================== 頁面初始化與資料加載 ====================

async function init() {
  bindTravelPage();
  bindAppMenu();
  bindEvents();
  setupConfetti();
  if (window.location.protocol === 'file:') {
    showFileModeNotice();
    return;
  }
  await refreshData();
}

function bindAppMenu() {
  const drawer = document.getElementById('app-menu');
  const menuButton = document.getElementById('open-app-menu');
  const pages = [...document.querySelectorAll('[data-module-page]')];
  const headers = document.querySelectorAll('[data-module-header]');
  const links = drawer.querySelectorAll('[data-module-link]');
  let currentPage;

  function showModule() {
    const module = window.location.hash.slice(1);
    const page = pages.find(panel => panel.dataset.modulePage === module) || pages[0];
    for (const panel of pages) panel.hidden = panel !== page;
    for (const header of headers) header.hidden = header.dataset.moduleHeader !== page.dataset.modulePage;
    for (const link of links) {
      if (link.dataset.moduleLink === page.dataset.modulePage) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (currentPage && currentPage !== page) {
      window.scrollTo(0, 0);
      page.focus({ preventScroll: true });
    }
    if (currentPage !== page) page.dispatchEvent(new Event('moduleopen'));
    currentPage = page;
  }

  menuButton.addEventListener('click', () => {
    drawer.showModal();
    menuButton.setAttribute('aria-expanded', 'true');
    drawer.querySelector('[aria-current="page"]')?.focus();
  });
  document.getElementById('close-app-menu').addEventListener('click', () => drawer.close());
  drawer.addEventListener('close', () => menuButton.setAttribute('aria-expanded', 'false'));
  drawer.addEventListener('click', event => {
    if (event.target === drawer) {
      drawer.close();
      return;
    }
    const link = event.target.closest('a[data-module-link]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (window.location.hash !== link.hash) window.location.hash = link.hash;
    drawer.close();
  });

  window.addEventListener('hashchange', showModule);
  showModule();
}

function showFileModeNotice() {
  const existing = document.querySelector('.file-mode-banner');
  if (existing) return;
  const banner = document.createElement('div');
  banner.className = 'file-mode-banner';
  banner.innerHTML = `
    <span>🐾 <strong>溫馨提醒：</strong>您目前直接使用檔案總管開啟 (<code>file://</code>)。因為此待辦清單有連接本地 SQLite 資料庫，若要完整新增／更名／儲存資料，請雙擊執行專案目錄下的 <code>start.bat</code> 啟動伺服器，並造訪 <strong><a href="http://localhost:8000" target="_blank">http://localhost:8000</a></strong> 喔！</span>
  `;
  document.querySelector('.app-wrapper').prepend(banner);
}

async function refreshData() {
  const refreshId = ++latestRefresh;
  if (!hasLoaded || !dom.connectionStatus.hidden) {
    dom.connectionStatus.hidden = false;
    dom.connectionMessage.textContent = '正在載入待辦清單…';
    dom.btnRetry.disabled = true;
  }
  try {
    const [groups, events, todos] = await Promise.all([
      api.getGroups(),
      api.getEvents(),
      api.getTodos()
    ]);
    if (refreshId !== latestRefresh) return;
    if (!hasLoaded) dom.btnAddTodo.disabled = false;
    hasLoaded = true;
    state.groups = groups;
    state.events = events;
    state.todos = todos;

    // 檢查目前選取的事件是否還存在
    if (state.currentView !== 'all' && !selectedEvent() && !selectedGroup()) {
      state.currentView = 'all';
    }

    dom.connectionStatus.hidden = true;
    render();
  } catch (err) {
    if (refreshId !== latestRefresh) return;
    console.warn('無法載入待辦清單', err);
    dom.connectionMessage.textContent = hasLoaded
      ? '無法更新清單，目前顯示上次載入的資料。'
      : '無法載入待辦清單，請確認連線後重試。';
    dom.connectionStatus.hidden = false;
    dom.btnRetry.hidden = false;
    dom.btnRetry.disabled = false;
  }
}

function selectedEvent() {
  return state.events.find(event => state.currentView === `event:${event.id}`);
}

function selectedGroup() {
  if (state.currentView === 'group:null') return ungrouped;
  return state.groups.find(group => state.currentView === `group:${group.id}`);
}

function selectView(view) {
  state.currentView = view;
  const event = selectedEvent();
  if (event) collapsedGroups.delete(event.group_id);
  render();
}

// 輔助函式：去除名稱中開頭重複的 Emoji 圖示，避免造成重複顯示
function formatEventName(name, icon) {
  if (!name) return '';
  let str = String(name).trim();
  if (icon && str.startsWith(icon)) {
    str = str.slice(icon.length).trim();
  }
  return str || name;
}

// ==================== 畫面渲染邏輯 ====================

function render() {
  renderStats();
  renderEvents();
  renderCurrentEventHeader();
  renderEventSelectDropdown();
  renderTodos();
}

function renderStats() {
  const total = state.todos.length;
  const active = state.todos.filter(t => !t.completed).length;
  const completed = state.todos.filter(t => t.completed).length;

  dom.statTotal.textContent = total;
  dom.statActive.textContent = active;
  dom.statCompleted.textContent = completed;
  dom.countAll.textContent = active;
}

function renderEvents() {
  const allTab = dom.eventsContainer.querySelector('[data-view="all"]');
  const active = document.activeElement;
  const focusId = dom.eventsContainer.contains(active) ? active.dataset.navKey : null;
  const allSelected = state.currentView === 'all';
  allTab.classList.toggle('active', allSelected);
  allTab.setAttribute('aria-pressed', String(allSelected));
  const sections = [allTab];
  const mobileOptions = [new Option('🌟 全部事項', 'all')];
  const groups = [...state.groups];
  if (state.events.some(event => event.group_id === null) || state.currentView === 'group:null') {
    groups.push(ungrouped);
  }

  for (const group of groups) {
    const events = state.events.filter(event => event.group_id === group.id);
    const view = `group:${group.id}`;
    const rowsId = `group-events-${group.id}`;
    const expanded = !collapsedGroups.has(group.id);
    const groupSection = document.createElement('div');
    groupSection.className = 'event-group';
    const heading = document.createElement('div');
    heading.className = 'event-group-heading';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'group-toggle';
    toggle.dataset.navKey = `toggle:${group.id}`;
    toggle.setAttribute('aria-label', `${expanded ? '收合' : '展開'} ${group.name}`);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-controls', rowsId);
    toggle.innerHTML = '<span aria-hidden="true">›</span>';
    toggle.addEventListener('click', () => {
      if (expanded) collapsedGroups.add(group.id);
      else collapsedGroups.delete(group.id);
      renderEvents();
    });
    const count = events.reduce((total, event) => total + (event.active_count || 0), 0);
    heading.append(toggle, makeViewButton(view, group.name, group.id === null ? '📂' : '📁', count));

    const rows = document.createElement('div');
    rows.id = rowsId;
    rows.className = 'group-children';
    rows.hidden = !expanded;
    if (events.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'group-empty';
      empty.textContent = '還沒有分類';
      rows.append(empty);
    }
    const options = document.createElement('optgroup');
    options.label = group.name;
    options.append(new Option(`${group.name}（全部）`, view));
    for (const event of events) {
      const name = formatEventName(event.name, event.icon);
      const eventView = `event:${event.id}`;
      rows.append(makeViewButton(eventView, name, event.icon || '📌', event.active_count));
      options.append(new Option(`${event.icon || '📌'} ${name}`, eventView));
    }
    groupSection.append(heading, rows);
    sections.push(groupSection);
    mobileOptions.push(options);
  }
  dom.eventsContainer.replaceChildren(...sections);
  dom.mobileEventSelect.replaceChildren(...mobileOptions);
  dom.mobileEventSelect.value = state.currentView;
  if (focusId) {
    const nextFocus = [...dom.eventsContainer.querySelectorAll('[data-nav-key]')]
      .find(button => button.dataset.navKey === focusId) || allTab;
    nextFocus.focus({ preventScroll: true });
  }
}

function makeViewButton(view, name, icon, count) {
  const button = document.createElement('button');
  const selected = state.currentView === view;
  button.type = 'button';
  button.className = selected ? 'event-item active' : 'event-item';
  button.dataset.view = view;
  button.dataset.navKey = view;
  button.setAttribute('aria-pressed', String(selected));
  button.innerHTML = `
    <span class="event-item-left">
      <span class="event-icon" aria-hidden="true">${escapeHtml(icon)}</span>
      <span class="event-name">${escapeHtml(name)}</span>
    </span>
    <span class="event-count">${count || 0}</span>
  `;
  button.addEventListener('click', () => selectView(view));
  return button;
}

function renderCurrentEventHeader() {
  const event = selectedEvent();
  const group = selectedGroup();
  const editableGroup = group && group.id !== null;
  dom.currentEventIcon.textContent = event ? event.icon || '📌' : group ? '📁' : '🌟';
  dom.currentEventName.textContent = event ? formatEventName(event.name, event.icon) : group?.name || '全部事項';
  dom.currentEventDesc.textContent = event
    ? `共 ${event.total_count || 0} 項目（${event.active_count || 0} 項進行中）`
    : group ? `共 ${state.events.filter(item => item.group_id === group.id).length} 個分類` : '';
  dom.currentEventActions.style.display = event || editableGroup ? 'flex' : 'none';
  dom.btnRenameCurrentGroup.hidden = !editableGroup;
  dom.btnRenameCurrentEvent.hidden = !event;
  dom.btnDeleteCurrentEvent.hidden = !event;
}

function renderEventSelectDropdown() {
  const previousValue = dom.newTodoEventSelect.value;
  const event = selectedEvent();
  const group = selectedGroup();
  const preferredValue = event ? String(event.id) : previousValue;
  const events = group ? state.events.filter(item => item.group_id === group.id) : state.events;
  dom.newTodoEventSelect.innerHTML = '';
  if (events.length === 0) {
    dom.newTodoEventSelect.append(new Option('請先新增分類', ''));
    return;
  }
  for (const item of events) {
    const name = formatEventName(item.name, item.icon);
    const opt = new Option(`${item.icon || '📌'} ${name}`, item.id);
    dom.newTodoEventSelect.appendChild(opt);
    if (preferredValue === opt.value) opt.selected = true;
  }
}

function renderTodos() {
  const focusedCard = document.activeElement.closest('.todo-card');
  const focusTodoId = focusedCard?.dataset.todoId;
  const restoreCheckbox = document.activeElement.classList.contains('custom-checkbox');
  dom.todosContainer.innerHTML = '';
  if (!hasLoaded) return;

  // 根據當前事件與狀態過濾
  let filtered = state.todos;

  const event = selectedEvent();
  const group = selectedGroup();
  const visibleEvents = group ? state.events.filter(item => item.group_id === group.id) : state.events;
  if (event) {
    filtered = filtered.filter(todo => todo.event_id === event.id);
  } else if (group) {
    const eventIds = new Set(visibleEvents.map(item => item.id));
    filtered = filtered.filter(todo => eventIds.has(todo.event_id));
  }

  if (state.currentFilter === 'active') {
    filtered = filtered.filter(t => !t.completed);
  } else if (state.currentFilter === 'completed') {
    filtered = filtered.filter(t => t.completed);
  }

  if (filtered.length === 0) {
    dom.emptyState.style.display = 'flex';
    const emptyTitle = dom.emptyState.querySelector('.empty-title');
    const emptySub = dom.emptyState.querySelector('.empty-subtitle');
    if (visibleEvents.length === 0) {
      emptyTitle.textContent = group ? '這個群組還沒有分類' : '還沒有事件分類';
      emptySub.textContent = '新增分類或把現有分類移進來，就能在這裡查看待辦。';
    } else if (state.currentFilter === 'completed') {
      emptyTitle.textContent = '還沒有已完成的待辦';
      emptySub.textContent = '';
    } else if (state.currentFilter === 'active') {
      emptyTitle.textContent = '目前沒有進行中的待辦';
      emptySub.textContent = '';
    } else {
      emptyTitle.textContent = '目前沒有待辦';
      emptySub.textContent = '在上方輸入想做的事，就能新增待辦。';
    }
    if (restoreCheckbox) document.querySelector('.filter-tab.active').focus({ preventScroll: true });
    return;
  } else {
    dom.emptyState.style.display = 'none';
  }

  filtered.forEach(todo => {
    const isEditing = state.editingTodoId === todo.id;
    const card = document.createElement('div');
    card.className = `todo-card ${todo.completed ? 'completed' : ''}`;
    card.setAttribute('data-todo-id', todo.id);

    if (isEditing) {
      // 行內編輯模式
      card.innerHTML = `
        <div class="inline-edit-form">
          <input type="text" class="inline-edit-input" aria-label="編輯待辦內容" value="${escapeHtml(todo.title)}" maxlength="500" />
          <button class="btn-primary btn-sm btn-save-inline">確定</button>
          <button class="btn-secondary btn-sm btn-cancel-inline">取消</button>
        </div>
      `;

      const input = card.querySelector('.inline-edit-input');
      const btnSave = card.querySelector('.btn-save-inline');
      const btnCancel = card.querySelector('.btn-cancel-inline');

      setTimeout(() => {
        input.focus();
        input.select();
      }, 50);

      const saveInlineEdit = async () => {
        const val = input.value.trim();
        if (!val || btnSave.disabled) return;
        btnSave.disabled = true;
        try {
          await api.updateTodo(todo.id, { title: val });
          state.editingTodoId = null;
          await refreshData();
        } catch (err) {
          alert('修改失敗，請再試一次');
        } finally {
          btnSave.disabled = false;
        }
      };

      btnSave.addEventListener('click', saveInlineEdit);
      btnCancel.addEventListener('click', () => {
        state.editingTodoId = null;
        renderTodos();
      });

      input.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          saveInlineEdit();
        } else if (e.key === 'Escape') {
          state.editingTodoId = null;
          renderTodos();
        }
      });

    } else {
      // 正常顯示模式
      card.innerHTML = `
        <div class="todo-left">
          <button type="button" class="custom-checkbox" role="checkbox" aria-checked="${Boolean(todo.completed)}" aria-label="完成：${escapeHtml(todo.title)}"></button>
          <div class="todo-content-wrapper">
            <div class="todo-title" title="雙擊可更名">${escapeHtml(todo.title)}</div>
            <div class="todo-meta">
              ${!event ? `
                <span class="todo-event-tag">
                  ${escapeHtml(todo.event_icon || '📌')} ${escapeHtml(formatEventName(todo.event_name, todo.event_icon))}
                </span>
              ` : ''}
              <span class="todo-date">${formatDate(todo.created_at)}</span>
            </div>
          </div>
        </div>
        <div class="todo-actions">
          <button class="btn-icon btn-rename-todo" title="更名" aria-label="更名待辦">✏️</button>
          <button class="btn-icon btn-danger btn-delete-todo" title="刪除" aria-label="刪除待辦">🗑️</button>
        </div>
      `;

      // 勾選完成
      const checkbox = card.querySelector('.custom-checkbox');
      if (restoreCheckbox && focusTodoId === String(todo.id)) checkbox.dataset.restoreFocus = '';
      checkbox.addEventListener('click', async () => {
        if (checkbox.getAttribute('aria-disabled') === 'true') return;
        checkbox.setAttribute('aria-disabled', 'true');
        try {
          const updated = await api.updateTodo(todo.id, { completed: !todo.completed });
          if (updated.completed) {
            triggerConfetti();
            showKumaToast();
          }
          await refreshData();
        } catch (err) {
          alert('無法更新完成狀態，請再試一次。');
        } finally {
          checkbox.removeAttribute('aria-disabled');
        }
      });

      // 雙擊文字更名
      const titleEl = card.querySelector('.todo-title');
      titleEl.addEventListener('dblclick', () => {
        state.editingTodoId = todo.id;
        renderTodos();
      });

      // 筆按鈕更名
      const btnRename = card.querySelector('.btn-rename-todo');
      btnRename.addEventListener('click', () => {
        state.editingTodoId = todo.id;
        renderTodos();
      });

      // 刪除事項
      const btnDelete = card.querySelector('.btn-delete-todo');
      btnDelete.addEventListener('click', () => {
        openDeleteTodoModal(todo);
      });
    }

    dom.todosContainer.appendChild(card);
  });
  if (restoreCheckbox) {
    const nextFocus = dom.todosContainer.querySelector('[data-restore-focus]') || document.querySelector('.filter-tab.active');
    nextFocus.focus({ preventScroll: true });
  }
}

// ==================== 事件綁定 ====================

function bindEvents() {
  const allTab = dom.eventsContainer.querySelector('[data-view="all"]');
  allTab.addEventListener('click', () => selectView('all'));
  dom.mobileEventSelect.addEventListener('change', () => selectView(dom.mobileEventSelect.value));
  dom.btnRetry.addEventListener('click', refreshData);

  // 狀態篩選 Tabs
  dom.filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      dom.filterTabs.forEach(button => {
        button.classList.toggle('active', button === tab);
        button.setAttribute('aria-pressed', String(button === tab));
      });
      state.currentFilter = tab.dataset.filter;
      renderTodos();
    });
  });

  // 新增待辦事項 (點擊按鈕與 Enter 鍵)
  dom.addTodoForm.addEventListener('submit', event => {
    event.preventDefault();
    handleAddTodo();
  });

  // 當前事件更名與刪除按鈕
  dom.btnRenameCurrentEvent.addEventListener('click', () => {
    const event = selectedEvent();
    if (event) openEditEventModal(event);
  });

  dom.btnDeleteCurrentEvent.addEventListener('click', () => {
    const event = selectedEvent();
    if (event) openDeleteEventModal(event);
  });

  dom.btnAddGroup.addEventListener('click', () => openGroupModal());
  dom.btnRenameCurrentGroup.addEventListener('click', () => {
    const group = selectedGroup();
    if (group && group.id !== null) openGroupModal(group);
  });
  dom.eventGroupForm.addEventListener('submit', handleSaveGroup);
  dom.btnAddEvent.addEventListener('click', openAddEventModal);

  dom.btnConfirmAddEvent.addEventListener('click', handleConfirmAddEvent);
  dom.newEventName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) handleConfirmAddEvent();
  });

  // 編輯事件 Modal 儲存
  dom.btnConfirmEditEvent.addEventListener('click', handleConfirmEditEvent);
  dom.editEventName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) handleConfirmEditEvent();
  });

  // 刪除確認 Modal
  dom.btnConfirmDelete.addEventListener('click', async () => {
    if (!deleteActionCallback || dom.btnConfirmDelete.disabled) return;
    dom.btnConfirmDelete.disabled = true;
    try {
      await deleteActionCallback();
      deleteActionCallback = null;
      closeAllModals();
    } catch (err) {
      alert('刪除失敗，請再試一次。');
    } finally {
      dom.btnConfirmDelete.disabled = false;
    }
  });

  // Emoji Picker 點擊切換
  setupEmojiPicker(dom.emojiPickerAdd);
  setupEmojiPicker(dom.emojiPickerEdit);

  // 關閉 Modal 通用按鈕
  document.querySelectorAll('.btn-close-modal, .btn-cancel-modal').forEach(btn => {
    btn.addEventListener('click', closeAllModals);
  });

  // 點擊 Modal 外圍灰色背景關閉
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', event => {
      if (event.target === overlay) overlay.close();
    });
  });

  // 對話框由瀏覽器處理 Escape，清單只處理行內編輯。
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) {
      if (state.editingTodoId !== null) {
        state.editingTodoId = null;
        renderTodos();
      }
    }
  });
}

// ==================== 操作處理函式 ====================

async function handleAddTodo() {
  const draft = dom.newTodoInput.value;
  const title = draft.trim();
  if (!title || !hasLoaded || dom.btnAddTodo.disabled) return;

  const eventId = Number(dom.newTodoEventSelect.value);
  if (!eventId) {
    openAddEventModal();
    return;
  }

  dom.btnAddTodo.disabled = true;
  try {
    await api.createTodo(eventId, title);
    if (dom.newTodoInput.value === draft) dom.newTodoInput.value = '';
    await refreshData();
  } catch (err) {
    alert("新增事項失敗，請重試！");
  } finally {
    dom.btnAddTodo.disabled = false;
  }
}

function openGroupModal(group = null) {
  editingGroupId = group?.id ?? null;
  dom.eventGroupTitle.textContent = group ? '更名群組' : '新增群組';
  dom.eventGroupName.value = group?.name ?? '';
  dom.eventGroupError.hidden = true;
  openModal(dom.modalEventGroup);
  if (group) dom.eventGroupName.select();
}

async function handleSaveGroup(event) {
  event.preventDefault();
  if (dom.btnSaveGroup.disabled) return;
  const id = editingGroupId;
  const name = dom.eventGroupName.value.trim();
  if (!name) {
    dom.eventGroupError.textContent = '請輸入群組名稱。';
    dom.eventGroupError.hidden = false;
    dom.eventGroupName.focus();
    return;
  }
  dom.btnSaveGroup.disabled = true;
  dom.eventGroupError.hidden = true;
  try {
    const saved = await api.saveGroup(id, name);
    if (dom.modalEventGroup.open && editingGroupId === id) dom.modalEventGroup.close();
    await refreshData();
    if (id === null && state.groups.some(group => group.id === saved.id)) {
      selectView(`group:${saved.id}`);
    }
  } catch (err) {
    dom.eventGroupError.textContent = '無法儲存群組，請再試一次。';
    dom.eventGroupError.hidden = false;
  } finally {
    dom.btnSaveGroup.disabled = false;
  }
}

function setGroupOptions(select, groupId) {
  select.replaceChildren(
    new Option('未分組', ''),
    ...state.groups.map(group => new Option(group.name, group.id))
  );
  select.value = groupId === null ? '' : String(groupId);
}

function openAddEventModal() {
  dom.newEventName.value = '';
  setGroupOptions(dom.newEventGroup, selectedGroup()?.id ?? selectedEvent()?.group_id ?? null);
  setSelectedEmoji(dom.emojiPickerAdd, '📌');
  openModal(dom.modalAddEvent);
}

async function handleConfirmAddEvent() {
  if (dom.btnConfirmAddEvent.disabled) return;
  const name = dom.newEventName.value.trim();
  if (!name) {
    alert("請輸入事件名稱！");
    return;
  }
  const icon = getSelectedEmoji(dom.emojiPickerAdd) || '📌';

  dom.btnConfirmAddEvent.disabled = true;
  try {
    const newEvent = await api.createEvent(name, icon, Number(dom.newEventGroup.value) || null);
    closeAllModals();
    await refreshData();
    if (state.events.some(event => event.id === newEvent.id)) {
      selectView(`event:${newEvent.id}`);
    }
  } catch (err) {
    alert("新增事件失敗，請重試！");
  } finally {
    dom.btnConfirmAddEvent.disabled = false;
  }
}

function openEditEventModal(event) {
  dom.editEventId.value = event.id;
  dom.editEventName.value = event.name;
  setGroupOptions(dom.editEventGroup, event.group_id);
  dom.emojiPickerEdit.querySelector('[data-custom-emoji]')?.remove();
  if (event.icon && ![...dom.emojiPickerEdit.querySelectorAll('.emoji-opt')].some(btn => btn.dataset.emoji === event.icon)) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'emoji-opt';
    option.dataset.emoji = event.icon;
    option.dataset.customEmoji = '';
    option.textContent = event.icon;
    dom.emojiPickerEdit.append(option);
  }
  setSelectedEmoji(dom.emojiPickerEdit, event.icon || '📌');
  openModal(dom.modalEditEvent);
  dom.editEventName.select();
}

async function handleConfirmEditEvent() {
  if (dom.btnConfirmEditEvent.disabled) return;
  const id = Number(dom.editEventId.value);
  const name = dom.editEventName.value.trim();
  if (!name) {
    alert("請輸入事件名稱！");
    return;
  }
  const icon = getSelectedEmoji(dom.emojiPickerEdit) || '📌';

  dom.btnConfirmEditEvent.disabled = true;
  try {
    const existing = state.events.find(event => event.id === id);
    const groupId = Number(dom.editEventGroup.value) || null;
    const changes = {};
    if (name !== existing?.name) changes.name = name;
    if (icon !== (existing?.icon || '📌')) changes.icon = icon;
    if (groupId !== existing?.group_id) changes.group_id = groupId;
    const updated = await api.updateEvent(id, changes);
    if (state.currentView === `event:${id}`) collapsedGroups.delete(updated.group_id);
    closeAllModals();
    await refreshData();
  } catch (err) {
    alert("修改事件失敗，請重試！");
  } finally {
    dom.btnConfirmEditEvent.disabled = false;
  }
}

function openDeleteEventModal(event) {
  const count = event.total_count || 0;
  const displayName = formatEventName(event.name, event.icon);
  dom.deleteConfirmMessage.innerHTML = `
    確定要刪除事件分類 <strong>「${escapeHtml(displayName)}」</strong> 嗎？<br>
    ${count > 0 ? `<span style="color: var(--kuma-danger); font-weight: bold;">⚠️ 該分類下的 ${count} 個待辦事項將會一併被刪除！</span>` : '目前此分類下無待辦事項。'}
  `;
  deleteActionCallback = async () => {
    await api.deleteEvent(event.id);
    if (state.currentView === `event:${event.id}`) {
      state.currentView = `group:${event.group_id}`;
    }
    await refreshData();
  };
  openModal(dom.modalDeleteConfirm);
}

function openDeleteTodoModal(todo) {
  dom.deleteConfirmMessage.innerHTML = `
    確定要刪除待辦事項 <strong>「${escapeHtml(todo.title)}」</strong> 嗎？
  `;
  deleteActionCallback = async () => {
    await api.deleteTodo(todo.id);
    await refreshData();
  };
  openModal(dom.modalDeleteConfirm);
}

// ==================== Modal 輔助函式 ====================

function openModal(modalEl) {
  if (!modalEl.open) modalEl.showModal();
}

function closeAllModals() {
  document.querySelector('dialog[open]')?.close();
}

function setupEmojiPicker(container) {
  container.addEventListener('click', event => {
    const option = event.target.closest('.emoji-opt');
    if (option) setSelectedEmoji(container, option.dataset.emoji);
  });
}

function getSelectedEmoji(container) {
  const activeBtn = container.querySelector('.emoji-opt.active');
  return activeBtn ? activeBtn.dataset.emoji : '📌';
}

function setSelectedEmoji(container, emoji) {
  let found = false;
  container.querySelectorAll('.emoji-opt').forEach(btn => {
    if (btn.dataset.emoji === emoji) {
      btn.classList.add('active');
      found = true;
    } else {
      btn.classList.remove('active');
    }
  });
  if (!found) {
    container.querySelector('.emoji-opt')?.classList.add('active');
  }
}

// ==================== 紙花慶祝特效 (Confetti) ====================

let confettiPieces = [];
let confettiAnimationId = null;

function setupConfetti() {
  const canvas = dom.confettiCanvas;
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();
}

function triggerConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#FFAAA6', '#FFD3B6', '#D4EDDA', '#C5E1A5', '#FFF9C4', '#8C6B53', '#E09F67'];
  const count = 45;
  for (let i = 0; i < count; i++) {
    confettiPieces.push({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * 300,
      y: window.innerHeight * 0.4 + (Math.random() - 0.5) * 100,
      size: Math.random() * 8 + 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      vx: (Math.random() - 0.5) * 8,
      vy: Math.random() * -6 - 4,
      rotation: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 10,
      opacity: 1,
      gravity: 0.28
    });
  }

  if (!confettiAnimationId) {
    runConfettiLoop();
  }
}

function runConfettiLoop() {
  const canvas = dom.confettiCanvas;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let i = confettiPieces.length - 1; i >= 0; i--) {
    const p = confettiPieces[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity;
    p.rotation += p.vRot;
    p.opacity -= 0.012;

    if (p.opacity <= 0 || p.y > canvas.height) {
      confettiPieces.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate((p.rotation * Math.PI) / 180);
    ctx.globalAlpha = p.opacity;
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.restore();
  }

  if (confettiPieces.length > 0) {
    confettiAnimationId = requestAnimationFrame(runConfettiLoop);
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    confettiAnimationId = null;
  }
}

// ==================== 工具函式 ====================

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day} ${h}:${min}`;
}

let toastTimer = null;
function showKumaToast() {
  const toast = document.getElementById('kuma-toast');
  if (!toast) return;
  toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3200);
}

// 啟動應用
document.addEventListener('DOMContentLoaded', init);
