/**
 * DeskFlow Client-Side Application Core
 * State management, Live Real-time SLA Timers, and Transition Rules Enforcement
 */

const API_BASE = 'https://bajaj-final-backend.onrender.com/tickets';

// State Management
let state = {
  tickets: [],
  filters: {
    search: '',
    priority: '',
    sla: '',
    statusCard: '' // Active click filter from the stats strip
  },
  currentView: 'kanban', // 'kanban' or 'list'
  selectedTicket: null,
  isSubmitting: false
};

// SLA Thresholds in Hours
const SLA_LIMITS = {
  low: 72,
  medium: 24,
  high: 4,
  urgent: 1
};

// DOM Elements
const serverStatus = document.getElementById('serverStatus');
const openCreateModalBtn = document.getElementById('openCreateModalBtn');
const createModal = document.getElementById('createModal');
const closeCreateModalBtn = document.getElementById('closeCreateModalBtn');
const cancelCreateModalBtn = document.getElementById('cancelCreateModalBtn');
const createTicketForm = document.getElementById('createTicketForm');
const submitCreateBtn = document.getElementById('submitCreateBtn');
const createFormError = document.getElementById('createFormError');

// Filter Inputs
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const priorityFilter = document.getElementById('priorityFilter');
const slaFilter = document.getElementById('slaFilter');
const activeFiltersRow = document.getElementById('activeFiltersRow');
const activeChips = document.getElementById('activeChips');
const clearAllFiltersBtn = document.getElementById('clearAllFiltersBtn');
const resetFiltersEmptyBtn = document.getElementById('resetFiltersEmptyBtn');

// View Switchers
const viewKanbanBtn = document.getElementById('viewKanbanBtn');
const viewListBtn = document.getElementById('viewListBtn');
const boardView = document.getElementById('boardView');
const listView = document.getElementById('listView');
const emptyState = document.getElementById('emptyState');

// Stats Cards
const statCardOpen = document.getElementById('statCardOpen');
const statCardProgress = document.getElementById('statCardProgress');
const statCardResolved = document.getElementById('statCardResolved');
const statCardClosed = document.getElementById('statCardClosed');
const statCardBreached = document.getElementById('statCardBreached');

// Details Drawer
const detailsModal = document.getElementById('detailsModal');
const closeDetailsBtn = document.getElementById('closeDetailsBtn');
const detailTicketId = document.getElementById('detailTicketId');
const detailSubject = document.getElementById('detailSubject');
const detailDescription = document.getElementById('detailDescription');
const detailEmail = document.getElementById('detailEmail');
const detailSlaBanner = document.getElementById('detailSlaBanner');
const detailSlaCountdown = document.getElementById('detailSlaCountdown');
const detailPriority = document.getElementById('detailPriority');
const detailStatus = document.getElementById('detailStatus');
const detailCreatedAt = document.getElementById('detailCreatedAt');
const detailResolvedAt = document.getElementById('detailResolvedAt');
const transitionButtonsContainer = document.getElementById('transitionButtonsContainer');
const deleteTicketBtn = document.getElementById('deleteTicketBtn');

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  fetchTickets();
  
  // Start the live SLA timer ticking every second
  setInterval(runLiveSlaTicking, 1000);
});

// Event Listeners
function setupEventListeners() {
  // Modal toggles
  openCreateModalBtn.addEventListener('click', () => toggleModal(createModal, true));
  closeCreateModalBtn.addEventListener('click', () => toggleModal(createModal, false));
  cancelCreateModalBtn.addEventListener('click', () => toggleModal(createModal, false));
  
  closeDetailsBtn.addEventListener('click', () => toggleModal(detailsModal, false));
  
  // Close modals when clicking backdrop
  createModal.addEventListener('click', (e) => {
    if (e.target === createModal) toggleModal(createModal, false);
  });
  detailsModal.addEventListener('click', (e) => {
    if (e.target === detailsModal) toggleModal(detailsModal, false);
  });

  // View toggles
  viewKanbanBtn.addEventListener('click', () => switchView('kanban'));
  viewListBtn.addEventListener('click', () => switchView('list'));

  // Form submission with validation
  createTicketForm.addEventListener('submit', handleFormSubmit);

  // Input listeners
  searchInput.addEventListener('input', (e) => {
    state.filters.search = e.target.value.trim();
    toggleClearSearchBtn();
    renderBoard();
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.filters.search = '';
    toggleClearSearchBtn();
    renderBoard();
  });

  priorityFilter.addEventListener('change', (e) => {
    state.filters.priority = e.target.value;
    renderBoard();
  });

  slaFilter.addEventListener('change', (e) => {
    state.filters.sla = e.target.value;
    renderBoard();
  });

  // Stats filter clicks
  const statCards = [statCardOpen, statCardProgress, statCardResolved, statCardClosed, statCardBreached];
  statCards.forEach(card => {
    card.addEventListener('click', () => {
      const selectedFilter = card.dataset.filter;
      if (state.filters.statusCard === selectedFilter) {
        state.filters.statusCard = ''; // Toggle off
      } else {
        state.filters.statusCard = selectedFilter;
      }
      
      // Update active visuals
      statCards.forEach(c => c.classList.remove('active-filter'));
      if (state.filters.statusCard) {
        card.classList.add('active-filter');
      }
      
      renderBoard();
    });
  });

  // Clearing Filters
  clearAllFiltersBtn.addEventListener('click', resetAllFilters);
  resetFiltersEmptyBtn.addEventListener('click', resetAllFilters);

  // Delete Action
  deleteTicketBtn.addEventListener('click', handleDeleteTicket);
}

// Helper to switch view mode
function switchView(view) {
  state.currentView = view;
  if (view === 'kanban') {
    viewKanbanBtn.classList.add('active');
    viewListBtn.classList.remove('active');
    boardView.classList.remove('hide');
    listView.classList.add('hide');
  } else {
    viewKanbanBtn.classList.remove('active');
    viewListBtn.classList.add('active');
    boardView.classList.add('hide');
    listView.classList.remove('hide');
  }
  renderBoard();
}

// Toggle clear search button visibility
function toggleClearSearchBtn() {
  if (state.filters.search) {
    clearSearchBtn.classList.remove('hide');
  } else {
    clearSearchBtn.classList.add('hide');
  }
}

// Toggle modals with classes and transitions
function toggleModal(modalEl, show) {
  if (show) {
    modalEl.classList.add('show');
    document.body.style.overflow = 'hidden';
  } else {
    modalEl.classList.remove('show');
    document.body.style.overflow = '';
    
    // Clean form if closing create form
    if (modalEl === createModal) {
      createTicketForm.reset();
      clearFormValidationErrors();
    }
  }
}

// API: Fetch all tickets
async function fetchTickets() {
  updateServerIndicator('checking');
  try {
    const response = await fetch(API_BASE);
    if (!response.ok) throw new Error('API request failed');
    
    const data = await response.json();
    state.tickets = data;
    
    // Update server indicator based on database engine
    const isJsonDbMode = response.headers.get('x-database-mode') === 'json' || 
                         (data.length > 0 && !data[0]._id);
                         
    updateServerIndicator('connected', isJsonDbMode);
    renderBoard();
  } catch (error) {
    console.error('Error fetching tickets:', error);
    updateServerIndicator('error');
  }
}

// Update server connection header indicator
function updateServerIndicator(status, isJsonDb = false) {
  const dot = serverStatus.querySelector('.status-dot');
  const label = serverStatus.querySelector('.status-label');
  
  if (status === 'checking') {
    dot.className = 'status-dot warning';
    label.textContent = 'Connecting...';
  } else if (status === 'connected') {
    dot.className = 'status-dot pulsing';
    label.textContent = isJsonDb ? 'Connected (JSON DB Mode)' : 'Connected (MongoDB Atlas)';
  } else {
    dot.className = 'status-dot';
    dot.style.backgroundColor = '#ef4444';
    dot.style.animation = 'none';
    label.textContent = 'Server Offline';
  }
}

// Filter tickets combinatively based on active filters
function getFilteredTickets() {
  return state.tickets.filter(ticket => {
    // 1. Text Search matching Subject, Email, or Description
    if (state.filters.search) {
      const q = state.filters.search.toLowerCase();
      const matchSubj = ticket.subject && ticket.subject.toLowerCase().includes(q);
      const matchEmail = ticket.customerEmail && ticket.customerEmail.toLowerCase().includes(q);
      const matchDesc = ticket.description && ticket.description.toLowerCase().includes(q);
      if (!matchSubj && !matchEmail && !matchDesc) return false;
    }

    // 2. Priority Filter
    if (state.filters.priority && ticket.priority !== state.filters.priority) {
      return false;
    }

    // 3. SLA Filter
    if (state.filters.sla) {
      const breached = isTicketSlaBreached(ticket);
      if (state.filters.sla === 'breached' && !breached) return false;
      if (state.filters.sla === 'normal' && breached) return false;
    }

    // 4. Status Strip click filter
    if (state.filters.statusCard) {
      if (state.filters.statusCard === 'breached') {
        // "SLA Breached" status card filters specifically for open/in-progress tickets that have breached SLA
        const isBreached = isTicketSlaBreached(ticket);
        const isOpenOrProgress = ticket.status === 'open' || ticket.status === 'in_progress';
        if (!isBreached || !isOpenOrProgress) return false;
      } else {
        // Filter by exact status (open, in_progress, resolved, closed)
        if (ticket.status !== state.filters.statusCard) return false;
      }
    }

    return true;
  });
}

// Check if a ticket has breached its SLA
function isTicketSlaBreached(ticket) {
  // If already resolved or closed, SLA is locked. We check if it breached before resolution.
  if (ticket.status === 'resolved' || ticket.status === 'closed') {
    const createdTime = new Date(ticket.createdAt).getTime();
    const endTime = ticket.resolvedAt ? new Date(ticket.resolvedAt).getTime() : new Date().getTime();
    const elapsedHrs = (endTime - createdTime) / (1000 * 60 * 60);
    const limit = SLA_LIMITS[ticket.priority] || 24;
    return elapsedHrs > limit;
  }
  
  // For open tickets, check elapsed time up to now
  const createdTime = new Date(ticket.createdAt).getTime();
  const elapsedHrs = (Date.now() - createdTime) / (1000 * 60 * 60);
  const limit = SLA_LIMITS[ticket.priority] || 24;
  return elapsedHrs > limit;
}

// Calculate human-friendly SLA remaining string or breach age
function getSlaCountdownText(ticket) {
  const createdTime = new Date(ticket.createdAt).getTime();
  const limitHrs = SLA_LIMITS[ticket.priority] || 24;
  const limitMs = limitHrs * 60 * 60 * 1000;
  const targetTime = createdTime + limitMs;
  
  // If resolved/closed
  if (ticket.status === 'resolved' || ticket.status === 'closed') {
    const finalTime = ticket.resolvedAt ? new Date(ticket.resolvedAt).getTime() : Date.now();
    const elapsed = finalTime - createdTime;
    const isBreached = elapsed > limitMs;
    const diff = Math.abs(elapsed - limitMs);
    const formatted = formatDuration(diff);
    return isBreached ? `Breached by ${formatted} at completion` : `Met SLA with ${formatted} remaining`;
  }

  // Ticking countdown
  const now = Date.now();
  const diff = targetTime - now;
  const formatted = formatDuration(Math.abs(diff));
  
  if (diff < 0) {
    return `🚨 Breached by ${formatted}`;
  } else {
    return `⌛ ${formatted} remaining`;
  }
}

// Calculate the actual ticket running lifetime (Age)
function getTicketAgeText(ticket) {
  const createdTime = new Date(ticket.createdAt).getTime();
  const now = Date.now();
  const elapsed = now - createdTime;
  return formatDuration(elapsed);
}

// Formats a duration in milliseconds to dynamic human-readable string
function formatDuration(ms) {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  
  const hrs = Math.floor(min / 60);
  const remMin = min % 60;
  if (hrs < 24) return `${hrs}h ${remMin}m`;
  
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return `${days}d ${remHrs}h`;
}

// Master Render Method
function renderBoard() {
  updateStatsStrip();
  updateFilterChips();
  
  const filtered = getFilteredTickets();
  
  if (filtered.length === 0) {
    emptyState.classList.remove('hide');
    boardView.classList.add('hide');
    listView.classList.add('hide');
    return;
  }
  
  emptyState.classList.add('hide');
  
  if (state.currentView === 'kanban') {
    boardView.classList.remove('hide');
    listView.classList.add('hide');
    renderKanbanColumns(filtered);
  } else {
    boardView.classList.add('hide');
    listView.classList.remove('hide');
    renderListTable(filtered);
  }
}

// Render Kanban Lanes
function renderKanbanColumns(filteredTickets) {
  const lanes = {
    open: document.getElementById('laneCardsOpen'),
    in_progress: document.getElementById('laneCardsProgress'),
    resolved: document.getElementById('laneCardsResolved'),
    closed: document.getElementById('laneCardsClosed')
  };

  // Clear lanes
  Object.values(lanes).forEach(el => el.innerHTML = '');

  // Counters
  const counts = { open: 0, in_progress: 0, resolved: 0, closed: 0 };

  filteredTickets.forEach(ticket => {
    const lane = lanes[ticket.status];
    if (lane) {
      counts[ticket.status]++;
      lane.appendChild(createTicketCard(ticket));
    }
  });

  // Update counters
  document.getElementById('countLaneOpen').textContent = counts.open;
  document.getElementById('countLaneProgress').textContent = counts.in_progress;
  document.getElementById('countLaneResolved').textContent = counts.resolved;
  document.getElementById('countLaneClosed').textContent = counts.closed;
  
  // Setup Kanban Lane Drag & Drop handlers
  setupDragAndDrop();
}

// Setup Kanban drag and drop events dynamically
function setupDragAndDrop() {
  const cards = document.querySelectorAll('.ticket-card');
  const columns = document.querySelectorAll('.lane-cards');

  cards.forEach(card => {
    card.addEventListener('dragstart', (e) => {
      card.classList.add('dragging');
      e.dataTransfer.setData('text/plain', card.dataset.id);
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
    });
  });

  columns.forEach(column => {
    const laneStatus = column.parentElement.dataset.status;

    column.addEventListener('dragover', (e) => {
      e.preventDefault();
      column.classList.add('drag-over');
    });

    column.addEventListener('dragleave', () => {
      column.classList.remove('drag-over');
    });

    column.addEventListener('drop', async (e) => {
      e.preventDefault();
      column.classList.remove('drag-over');
      
      const ticketId = e.dataTransfer.getData('text/plain');
      const ticket = state.tickets.find(t => (t.id || t._id) === ticketId);
      
      if (ticket && ticket.status !== laneStatus) {
        // Enforce transition rules
        const transitionError = checkStatusTransition(ticket.status, laneStatus);
        if (transitionError) {
          showToastError(transitionError);
          return;
        }

        // Apply state transition via API
        await updateTicketStatus(ticketId, laneStatus);
      }
    });
  });
}

// Show a temporary red glowing error banner on transition breach
function showToastError(message) {
  const toast = document.createElement('div');
  toast.style.position = 'fixed';
  toast.style.bottom = '2rem';
  toast.style.right = '2rem';
  toast.style.backgroundColor = '#ef4444';
  toast.style.color = '#ffffff';
  toast.style.padding = '0.9rem 1.5rem';
  toast.style.borderRadius = '8px';
  toast.style.fontFamily = 'Outfit, sans-serif';
  toast.style.fontWeight = '600';
  toast.style.fontSize = '0.9rem';
  toast.style.boxShadow = '0 10px 25px rgba(239, 68, 68, 0.4)';
  toast.style.zIndex = '9999';
  toast.style.animation = 'slide-in-toast 0.25s cubic-bezier(0.4, 0, 0.2, 1)';
  toast.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${message}`;
  
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'slide-out-toast 0.25s forwards';
    setTimeout(() => toast.remove(), 250);
  }, 4000);
}

// Add CSS keyframes dynamically for toast
const styleSheet = document.createElement("style");
styleSheet.innerText = `
@keyframes slide-in-toast {
  from { transform: translateY(50px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
@keyframes slide-out-toast {
  from { transform: translateY(0); opacity: 1; }
  to { transform: translateY(50px); opacity: 0; }
}
`;
document.head.appendChild(styleSheet);

// Enforce transition rules (Open ⇄ In Progress ⇄ Resolved ⇄ Closed)
function checkStatusTransition(from, to) {
  const allowed = {
    'open': ['in_progress'],
    'in_progress': ['open', 'resolved'],
    'resolved': ['in_progress', 'closed'],
    'closed': ['resolved']
  };

  if (from === to) return null;

  const validNext = allowed[from] || [];
  if (!validNext.includes(to)) {
    const capitalize = (s) => s.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    return `Cannot transition ticket status directly from "${capitalize(from)}" to "${capitalize(to)}". Please transition sequentially.`;
  }
  return null;
}

// Create Kanban card DOM Element
function createTicketCard(ticket) {
  const card = document.createElement('div');
  const id = ticket.id || ticket._id;
  card.className = `ticket-card priority-${ticket.priority}`;
  card.dataset.id = id;
  card.setAttribute('draggable', 'true');
  
  const isBreached = isTicketSlaBreached(ticket);
  const slaClass = isBreached ? 'breached' : '';
  const slaBadge = isBreached 
    ? `<span class="badge badge-sla-breached">SLA Breached</span>`
    : `<span class="badge badge-sla-normal">SLA OK</span>`;
    
  const priorityBadge = `<span class="badge badge-${ticket.priority}">${ticket.priority}</span>`;

  card.innerHTML = `
    <div class="card-header-row">
      <span class="card-id">#DF-${id.slice(-5).toUpperCase()}</span>
      <div class="card-badges">
        ${priorityBadge}
      </div>
    </div>
    <h4>${escapeHtml(ticket.subject)}</h4>
    <p class="card-desc">${escapeHtml(ticket.description)}</p>
    
    <div class="card-sla-strip ${slaClass}" data-ticket-id="${id}">
      <span><i class="fa-regular fa-clock"></i> <span class="sla-countdown-lbl">${getSlaCountdownText(ticket)}</span></span>
      ${slaBadge}
    </div>

    <div class="card-meta-row">
      <span class="card-customer">${escapeHtml(ticket.customerEmail)}</span>
      <span class="stat-label card-age-lbl" data-created="${ticket.createdAt}">${getTicketAgeText(ticket)} ago</span>
    </div>
  `;

  // Interaction
  card.addEventListener('click', (e) => {
    // Avoid drawer triggering if dragging
    if (card.classList.contains('dragging')) return;
    openDetailsDrawer(ticket);
  });

  return card;
}

// Render Rich List Table
function renderListTable(filteredTickets) {
  const body = document.getElementById('listTableBody');
  body.innerHTML = '';

  filteredTickets.forEach(ticket => {
    const id = ticket.id || ticket._id;
    const row = document.createElement('div');
    row.className = 'list-row';
    row.dataset.id = id;
    
    const isBreached = isTicketSlaBreached(ticket);
    const ageClass = isBreached ? 'col-age sla-breached-text' : 'col-age';
    
    row.innerHTML = `
      <div class="col-id">#DF-${id.slice(-5).toUpperCase()}</div>
      <div class="col-subject">${escapeHtml(ticket.subject)}</div>
      <div class="col-email">${escapeHtml(ticket.customerEmail)}</div>
      <div class="col-priority">
        <span class="badge badge-${ticket.priority}">${ticket.priority}</span>
      </div>
      <div class="col-status">
        <span class="badge badge-${ticket.status.replace('_', '-')}">${ticket.status.replace('_', ' ')}</span>
      </div>
      <div class="${ageClass}" data-created="${ticket.createdAt}">${getTicketAgeText(ticket)}</div>
      <div class="col-actions">
        <button class="btn-action open-detail-row-btn" title="View details"><i class="fa-solid fa-chevron-right"></i></button>
      </div>
    `;

    row.addEventListener('click', () => {
      openDetailsDrawer(ticket);
    });

    body.appendChild(row);
  });
}

// Update the interactive Metrics Strip at the top
function updateStatsStrip() {
  const total = state.tickets;
  
  const counts = {
    open: total.filter(t => t.status === 'open').length,
    in_progress: total.filter(t => t.status === 'in_progress').length,
    resolved: total.filter(t => t.status === 'resolved').length,
    closed: total.filter(t => t.status === 'closed').length,
    breached: total.filter(t => (t.status === 'open' || t.status === 'in_progress') && isTicketSlaBreached(t)).length
  };

  document.getElementById('statValOpen').textContent = counts.open;
  document.getElementById('statValProgress').textContent = counts.in_progress;
  document.getElementById('statValResolved').textContent = counts.resolved;
  document.getElementById('statValClosed').textContent = counts.closed;
  document.getElementById('statValBreached').textContent = counts.breached;
}

// Render dynamic chips showing active filters
function updateFilterChips() {
  const chips = [];

  if (state.filters.search) {
    chips.push({ type: 'search', label: `Search: "${state.filters.search}"` });
  }
  if (state.filters.priority) {
    chips.push({ type: 'priority', label: `Priority: ${state.filters.priority.toUpperCase()}` });
  }
  if (state.filters.sla) {
    chips.push({ type: 'sla', label: state.filters.sla === 'breached' ? 'SLA: Breached' : 'SLA: OK' });
  }
  if (state.filters.statusCard) {
    const cardLbl = state.filters.statusCard === 'breached' ? 'SLA Breached (Open)' : state.filters.statusCard.replace('_', ' ').toUpperCase();
    chips.push({ type: 'statusCard', label: `Filtered: ${cardLbl}` });
  }

  if (chips.length > 0) {
    activeFiltersRow.classList.remove('hide');
    activeChips.innerHTML = chips.map(chip => `
      <div class="filter-chip">
        <span>${chip.label}</span>
        <button onclick="removeFilter('${chip.type}')"><i class="fa-solid fa-xmark"></i></button>
      </div>
    `).join('');
  } else {
    activeFiltersRow.classList.add('hide');
    activeChips.innerHTML = '';
  }
}

// Global scope hook so onclick inside string template triggers properly
window.removeFilter = function(type) {
  if (type === 'search') {
    searchInput.value = '';
    state.filters.search = '';
    toggleClearSearchBtn();
  } else if (type === 'priority') {
    priorityFilter.value = '';
    state.filters.priority = '';
  } else if (type === 'sla') {
    slaFilter.value = '';
    state.filters.sla = '';
  } else if (type === 'statusCard') {
    state.filters.statusCard = '';
    document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active-filter'));
  }
  renderBoard();
};

function resetAllFilters() {
  searchInput.value = '';
  priorityFilter.value = '';
  slaFilter.value = '';
  state.filters = { search: '', priority: '', sla: '', statusCard: '' };
  document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active-filter'));
  toggleClearSearchBtn();
  renderBoard();
}

// Real-time ticking method running every second
function runLiveSlaTicking() {
  if (state.tickets.length === 0) return;

  // 1. Update list rows age
  if (state.currentView === 'list') {
    const listAgeElements = document.querySelectorAll('.list-table-body .col-age');
    listAgeElements.forEach(el => {
      const createdStr = el.dataset.created;
      if (createdStr) {
        const ticket = state.tickets.find(t => (t.id || t._id) === el.parentElement.dataset.id);
        if (ticket) {
          el.textContent = `${getTicketAgeText(ticket)}`;
          // Toggle breached text styles dynamically
          if (isTicketSlaBreached(ticket)) {
            el.className = 'col-age sla-breached-text';
          } else {
            el.className = 'col-age';
          }
        }
      }
    });
  }

  // 2. Update board cards SLA counts and running age label
  const slaCountdownStrips = document.querySelectorAll('.card-sla-strip');
  slaCountdownStrips.forEach(strip => {
    const ticketId = strip.dataset.ticketId;
    const ticket = state.tickets.find(t => (t.id || t._id) === ticketId);
    if (ticket) {
      const isBreached = isTicketSlaBreached(ticket);
      const textEl = strip.querySelector('.sla-countdown-lbl');
      if (textEl) textEl.textContent = getSlaCountdownText(ticket);
      
      const badgeContainer = strip.querySelector('.badge');
      if (badgeContainer) {
        if (isBreached) {
          badgeContainer.className = 'badge badge-sla-breached';
          badgeContainer.textContent = 'SLA Breached';
          strip.classList.add('breached');
        } else {
          badgeContainer.className = 'badge badge-sla-normal';
          badgeContainer.textContent = 'SLA OK';
          strip.classList.remove('breached');
        }
      }
    }
  });

  const cardAgeLabels = document.querySelectorAll('.card-age-lbl');
  cardAgeLabels.forEach(lbl => {
    const createdStr = lbl.dataset.created;
    if (createdStr) {
      const ticket = state.tickets.find(t => (t.id || t._id) === lbl.closest('.ticket-card').dataset.id);
      if (ticket) {
        lbl.textContent = `${getTicketAgeText(ticket)} ago`;
      }
    }
  });

  // 3. Update active details drawer countdowns
  if (state.selectedTicket && detailsModal.classList.contains('show')) {
    const isBreached = isTicketSlaBreached(state.selectedTicket);
    detailSlaCountdown.textContent = getSlaCountdownText(state.selectedTicket);
    
    if (isBreached) {
      detailSlaBanner.className = 'sla-banner breached';
    } else {
      detailSlaBanner.className = 'sla-banner';
    }
  }

  // 4. Update the statistics top counter periodically
  updateStatsStrip();
}

// Details Drawer Opener
function openDetailsDrawer(ticket) {
  state.selectedTicket = ticket;
  const id = ticket.id || ticket._id;

  detailTicketId.textContent = `#DF-${id.slice(-5).toUpperCase()}`;
  detailSubject.textContent = ticket.subject;
  detailDescription.textContent = ticket.description;
  detailEmail.textContent = ticket.customerEmail;
  
  // Set meta values
  detailPriority.className = `badge badge-${ticket.priority}`;
  detailPriority.textContent = ticket.priority;
  
  detailStatus.className = `badge badge-${ticket.status.replace('_', '-')}`;
  detailStatus.textContent = ticket.status.replace('_', ' ');
  
  detailCreatedAt.textContent = formatDate(ticket.createdAt);
  detailResolvedAt.textContent = ticket.resolvedAt ? formatDate(ticket.resolvedAt) : 'Not Resolved Yet';
  
  // Trigger SLA Tick visual
  const isBreached = isTicketSlaBreached(ticket);
  detailSlaCountdown.textContent = getSlaCountdownText(ticket);
  if (isBreached) {
    detailSlaBanner.className = 'sla-banner breached';
  } else {
    detailSlaBanner.className = 'sla-banner';
  }

  // Render Transition Buttons according to rules
  renderTransitionButtons(ticket);

  toggleModal(detailsModal, true);
}

// Render dynamic state transition buttons based on rules
function renderTransitionButtons(ticket) {
  transitionButtonsContainer.innerHTML = '';
  
  const statuses = [
    { value: 'open', label: 'Open', icon: 'fa-envelope-open' },
    { value: 'in_progress', label: 'In Progress', icon: 'fa-spinner' },
    { value: 'resolved', label: 'Resolved', icon: 'fa-square-check' },
    { value: 'closed', label: 'Closed', icon: 'fa-circle-check' }
  ];

  const currentStatus = ticket.status;

  statuses.forEach(st => {
    const btn = document.createElement('button');
    btn.className = 'btn-transition';
    
    if (st.value === currentStatus) {
      btn.classList.add('active-state');
    }

    btn.innerHTML = `<i class="fa-solid ${st.icon}"></i> ${st.label}`;
    
    // Check if transition is allowed
    const error = checkStatusTransition(currentStatus, st.value);
    if (error && st.value !== currentStatus) {
      btn.disabled = true;
      btn.title = error; // Adds hover explanatory tooltip
    }

    btn.addEventListener('click', async () => {
      if (st.value === currentStatus) return;
      
      const ticketId = ticket.id || ticket._id;
      // Close drawer temporarily or update inline
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Updating...`;
      
      await updateTicketStatus(ticketId, st.value);
      
      // Update selected ticket in state and re-open drawer with fresh values
      const updated = state.tickets.find(t => (t.id || t._id) === ticketId);
      if (updated) {
        openDetailsDrawer(updated);
      }
    });

    transitionButtonsContainer.appendChild(btn);
  });
}

// API: Update status
async function updateTicketStatus(id, newStatus) {
  try {
    const response = await fetch(`${API_BASE}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.message || 'Failed to update status');
    }

    const updatedTicket = await response.json();
    
    // Update local state ticket
    state.tickets = state.tickets.map(t => {
      const tid = t.id || t._id;
      return tid === id ? updatedTicket : t;
    });

    renderBoard();
  } catch (error) {
    console.error('Error transitioning ticket status:', error);
    showToastError(error.message || 'Status transition failed due to network error.');
    renderBoard(); // refresh state views
  }
}

// API: Delete Ticket
async function handleDeleteTicket() {
  if (!state.selectedTicket) return;
  const id = state.selectedTicket.id || state.selectedTicket._id;

  if (confirm(`Are you absolutely sure you want to delete ticket #DF-${id.slice(-5).toUpperCase()}?\nThis action cannot be undone.`)) {
    try {
      const response = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Delete request failed');

      // Remove from state
      state.tickets = state.tickets.filter(t => (t.id || t._id) !== id);
      
      // Close drawer
      toggleModal(detailsModal, false);
      state.selectedTicket = null;
      
      renderBoard();
    } catch (error) {
      console.error('Error deleting ticket:', error);
      showToastError('Failed to delete support ticket.');
    }
  }
}

// Client form submit with full validation rules
async function handleFormSubmit(e) {
  e.preventDefault();
  if (state.isSubmitting) return;

  clearFormValidationErrors();
  createFormError.classList.add('hide');

  const subject = document.getElementById('createSubject').value.trim();
  const description = document.getElementById('createDescription').value.trim();
  const email = document.getElementById('createEmail').value.trim();
  const priority = document.getElementById('createPriority').value;

  // Validation checking
  let hasErrors = false;

  if (!subject) {
    showFieldError('createSubject', 'errSubject', 'Subject line is required.');
    hasErrors = true;
  } else if (subject.length < 5) {
    showFieldError('createSubject', 'errSubject', 'Subject must be at least 5 characters.');
    hasErrors = true;
  }

  if (!description) {
    showFieldError('createDescription', 'errDescription', 'Issue description is required.');
    hasErrors = true;
  } else if (description.length < 15) {
    showFieldError('createDescription', 'errDescription', 'Description must details at least 15 characters.');
    hasErrors = true;
  }

  if (!email) {
    showFieldError('createEmail', 'errEmail', 'Customer email is required.');
    hasErrors = true;
  } else if (!validateEmail(email)) {
    showFieldError('createEmail', 'errEmail', 'Please enter a valid email address.');
    hasErrors = true;
  }

  if (!priority) {
    showFieldError('createPriority', 'errPriority', 'Priority triage tier is required.');
    hasErrors = true;
  }

  if (hasErrors) return;

  // Set submitting state
  state.isSubmitting = true;
  submitCreateBtn.disabled = true;
  submitCreateBtn.querySelector('.btn-text').classList.add('hide');
  submitCreateBtn.querySelector('.btn-loading').classList.remove('hide');

  try {
    const response = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject, description, customerEmail: email, priority })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.message || 'Creation rejected by server.');
    }

    const newTicket = await response.json();
    
    // Add to local state
    state.tickets.unshift(newTicket);
    
    // Success feedback
    toggleModal(createModal, false);
    renderBoard();
  } catch (error) {
    console.error('Error creating ticket:', error);
    createFormError.textContent = error.message || 'Server encountered an error saving the ticket.';
    createFormError.classList.remove('hide');
  } finally {
    state.isSubmitting = false;
    submitCreateBtn.disabled = false;
    submitCreateBtn.querySelector('.btn-text').classList.remove('hide');
    submitCreateBtn.querySelector('.btn-loading').classList.add('hide');
  }
}

// Validation UI helpers
function showFieldError(inputId, errorId, message) {
  const input = document.getElementById(inputId);
  const errContainer = document.getElementById(errorId);
  
  // Traverse up to find form-group container
  input.closest('.form-group').classList.add('has-error');
  errContainer.textContent = message;
}

function clearFormValidationErrors() {
  document.querySelectorAll('.form-group').forEach(group => group.classList.remove('has-error'));
  document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
}

// Regex email checker
function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Dates formatter
function formatDate(dateStr) {
  const date = new Date(dateStr);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

// Basic protection against HTML injection XSS
function escapeHtml(unsafe) {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
