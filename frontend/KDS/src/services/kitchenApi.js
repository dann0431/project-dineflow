const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
const STORAGE_KEY = 'dineflow-kds-v1';

export const API_ENDPOINTS = [
  { method: 'GET', name: 'Orders', path: '/api/orders' },
  { method: 'PATCH', name: 'Kitchen status', path: '/api/orders/:id/kitchen-status' },
];

export const STATIONS = ['Hot kitchen', 'Grill', 'Cold & Bar', 'Bakery & Injera'];

export const SHIFT_SCHEDULE = [
  {
    id: 'morning',
    startTime: '06:00',
    endTime: '14:00',
    staff: ['Yonas Tadesse', 'Abel M.'],
    stations: ['Hot kitchen', 'Bakery & Injera', 'Cold & Bar'],
  },
  {
    id: 'afternoon',
    startTime: '14:00',
    endTime: '22:00',
    staff: ['Yonas Tadesse', 'Mekdes A.', 'Samuel T.'],
    stations: ['Hot kitchen', 'Grill', 'Cold & Bar'],
  },
  {
    id: 'night',
    startTime: '22:00',
    endTime: '06:00',
    staff: ['Liya K.', 'Dawit G.'],
    stations: ['Grill', 'Bakery & Injera'],
  },
];

function currentConnectionStatus() {
  return typeof navigator === 'undefined' || navigator.onLine ? 'ONLINE' : 'OFFLINE_QUEUED';
}

const venues = [
  { id: 'daily-table', name: 'The Daily Table', initials: 'DT', address: 'Addis Ababa · Bole' },
  { id: 'skylight-grand', name: 'Skylight Grand Hotel', initials: 'SG', address: 'Addis Ababa · Airport' },
];

const seedOrders = [
  {
    id: 'DF-2841', venueId: 'daily-table', status: 'SENT_TO_KITCHEN', source: 'Mobile App',
    service: 'Dine-In', location: 'Table 06 · Seat 2', zone: 'Zone A · Main Hall', guest: 'Mekdes A.',
    ageSeconds: 462, slaSeconds: 720, items: [
      { id: '2841a', name: 'Special Tibs', quantity: 2, prepMins: 15, station: 'Hot kitchen', checked: false, allergy: 'Peanut allergy' },
      { id: '2841b', name: 'Injera', quantity: 2, prepMins: 3, station: 'Bakery & Injera', checked: false },
      { id: '2841c', name: 'House salad', quantity: 1, prepMins: 5, station: 'Cold & Bar', checked: false },
    ], notes: ['Extra spicy', 'No butter'],
  },
  {
    id: 'DF-2842', venueId: 'daily-table', status: 'PREPARING', source: 'QR Web',
    service: 'Room Service', location: 'Room 204', zone: 'Zone C · East Wing', guest: 'Samuel T.',
    ageSeconds: 318, slaSeconds: 780, items: [
      { id: '2842a', name: 'Doro wat', quantity: 1, prepMins: 18, station: 'Hot kitchen', checked: true },
      { id: '2842b', name: 'Extra injera', quantity: 2, prepMins: 3, station: 'Bakery & Injera', checked: true },
      { id: '2842c', name: 'Lime soda', quantity: 1, prepMins: 4, station: 'Cold & Bar', checked: false },
    ], notes: ['Extra injera on side'],
  },
  {
    id: 'DF-2843', venueId: 'daily-table', status: 'PREPARING', source: 'Mobile App',
    service: 'Takeaway', location: 'Pickup counter · A3', zone: 'Zone B · Pass', guest: 'Liya K.',
    ageSeconds: 151, slaSeconds: 540, items: [
      { id: '2843a', name: 'Grilled lamb', quantity: 1, prepMins: 14, station: 'Grill', checked: true },
      { id: '2843b', name: 'Roasted vegetables', quantity: 1, prepMins: 10, station: 'Hot kitchen', checked: false },
    ], notes: ['No butter'],
  },
  {
    id: 'DF-2844', venueId: 'daily-table', status: 'READY', source: 'QR Web',
    service: 'Dine-In', location: 'Table 12 · Seat 1', zone: 'Zone A · Main Hall', guest: 'Dawit G.',
    ageSeconds: 74, slaSeconds: 600, items: [
      { id: '2844a', name: 'Kitfo', quantity: 1, prepMins: 12, station: 'Hot kitchen', checked: true },
      { id: '2844b', name: 'Mushroom tibs', quantity: 1, prepMins: 13, station: 'Grill', checked: true },
    ], notes: ['Medium spice'],
  },
  {
    id: 'DF-2845', venueId: 'skylight-grand', status: 'SENT_TO_KITCHEN', source: 'Mobile App',
    service: 'Room Service', location: 'Room 508', zone: 'Zone D · Tower', guest: 'Nadia R.',
    ageSeconds: 255, slaSeconds: 720, items: [
      { id: '2845a', name: 'Beef tenderloin', quantity: 1, prepMins: 18, station: 'Grill', checked: false },
      { id: '2845b', name: 'Caesar salad', quantity: 1, prepMins: 6, station: 'Cold & Bar', checked: false },
    ], notes: ['Dressing on side'],
  },
];

const initialState = {
  orders: seedOrders,
  activeVenueId: 'daily-table',
  preferences: { sound: true, compact: false, language: 'en' },
  activeShiftId: 'afternoon',
  shiftAssignments: {
    morning: { staff: 'Yonas Tadesse', station: 'Hot kitchen' },
    afternoon: { staff: 'Yonas Tadesse', station: 'Hot kitchen' },
    night: { staff: 'Liya K.', station: 'Grill' },
  },
  handoverNotes: '',
  connectionStatus: currentConnectionStatus(),
  pendingSync: [],
  inventory: [
    { id: 'injera', name: 'Injera', count: '8 packs', low: true, read: false, out: false },
    { id: 'eggs', name: 'Eggs', count: '6 units', low: true, read: false, out: false },
    { id: 'berbere', name: 'Berbere', count: '24 jars', low: false, read: true, out: false },
    { id: 'olive-oil', name: 'Olive oil', count: '12 bottles', low: false, read: true, out: false },
    { id: 'tomatoes', name: 'Tomatoes', count: '0 units', low: false, read: true, out: true },
  ],
  activity: [{ id: 'a1', text: 'Kitchen display is ready', time: Date.now() }],
  lastServed: null,
  alertSequence: 0,
  lastAlert: null,
};

let state;
const listeners = new Set();
let intervalStarted = false;
let connectionMonitorStarted = false;

function readStorage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return structuredClone(initialState);
    const parsed = JSON.parse(stored);
    const restored = { ...structuredClone(initialState), ...parsed };
    restored.preferences = { ...initialState.preferences, ...parsed.preferences };
    restored.activeShiftId = SHIFT_SCHEDULE.some((shift) => shift.id === restored.activeShiftId)
      ? restored.activeShiftId : initialState.activeShiftId;
    restored.shiftAssignments = Object.fromEntries(SHIFT_SCHEDULE.map((shift) => {
      const saved = parsed.shiftAssignments?.[shift.id] || {};
      const fallback = initialState.shiftAssignments[shift.id];
      return [shift.id, {
        staff: shift.staff.includes(saved.staff) ? saved.staff : fallback.staff,
        station: shift.stations.includes(saved.station) ? saved.station : fallback.station,
      }];
    }));
    restored.handoverNotes = typeof restored.handoverNotes === 'string'
      ? restored.handoverNotes.slice(0, 500) : initialState.handoverNotes;
    restored.connectionStatus = currentConnectionStatus();
    restored.pendingSync = Array.isArray(restored.pendingSync) ? restored.pendingSync : [];
    if (restored.lastServed?.order) restored.lastServed = restored.lastServed.order;
    delete restored.completed;
    delete restored.requests;
    delete restored.onBreak;
    restored.orders = restored.orders.map((order) => ({
      ...order,
      items: order.items.map((item) => ({
        ...item,
        prepMins: item.prepMins || defaultPrepMins(item),
      })),
    }));
    return restored;
  } catch (error) {
    console.warn('DineFlow KDS could not read local data; using seed data.', error);
    return structuredClone(initialState);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('DineFlow KDS could not persist local data.', error);
  }
}

function emit(queueable = true) {
  state.connectionStatus = currentConnectionStatus();
  if (queueable && state.connectionStatus === 'OFFLINE_QUEUED') {
    state.pendingSync.push({ id: `sync-${Date.now()}-${state.pendingSync.length + 1}`, queuedAt: Date.now() });
  }
  persist();
  listeners.forEach((listener) => listener());
}

function updateOrder(orderId, transform) {
  state.orders = state.orders.map((order) => order.id === orderId ? transform(order) : order);
  emit();
}

function logActivity(text) {
  state.activity = [{ id: `a-${Date.now()}`, text, time: Date.now() }, ...state.activity].slice(0, 8);
}

export function getState() {
  if (!state) state = readStorage();
  return state;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function startConnectionMonitor() {
  if (connectionMonitorStarted) return () => {};
  connectionMonitorStarted = true;
  const refresh = () => {
    if (state) emit(false);
  };
  window.addEventListener('online', refresh);
  window.addEventListener('offline', refresh);
  refresh();
  return () => {
    window.removeEventListener('online', refresh);
    window.removeEventListener('offline', refresh);
    connectionMonitorStarted = false;
  };
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export async function fetchOrders() {
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/api/orders`);
  if (!response.ok) {
    const payload = await response.json();
    const message = typeof payload.error === 'string' && payload.error.trim()
      ? payload.error
      : `DineFlow API request failed (${response.status}).`;
    throw new Error(message);
  }
  return response.json();
}

export async function updateBackendKitchenStatus(orderId, kitchenStatus) {
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/api/orders/${encodeURIComponent(orderId)}/kitchen-status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kitchen_status: kitchenStatus }),
  });
  if (!response.ok) {
    const payload = await response.json();
    const message = typeof payload.error === 'string' && payload.error.trim()
      ? payload.error
      : `DineFlow API request failed (${response.status}).`;
    throw new Error(message);
  }
  return response.json();
}

function apiVenueId(venueId) {
  return venues[Number(venueId) - 1]?.id || `venue-${venueId}`;
}

function statusFromApi(value) {
  return ({
    queued: 'SENT_TO_KITCHEN',
    sent_to_kitchen: 'SENT_TO_KITCHEN',
    preparing: 'PREPARING',
    ready: 'READY',
    completed: 'COMPLETED',
    cancelled: 'CANCELLED',
  })[String(value || '').toLowerCase()] || 'SENT_TO_KITCHEN';
}

function stationFromApi(value) {
  const normalized = String(value || '').toLowerCase().replace(/[\s_-]+/g, '');
  if (normalized.includes('grill')) return 'Grill';
  if (normalized.includes('cold') || normalized === 'bar') return 'Cold & Bar';
  if (normalized.includes('bakery') || normalized.includes('injera') || normalized === 'pastry') return 'Bakery & Injera';
  return 'Hot kitchen';
}

function mapApiOrder(order) {
  const id = String(order.id);
  const existing = state.orders.find((item) => item.id === id);
  const location = order.location && typeof order.location === 'object' ? order.location : {};
  const items = (Array.isArray(order.items) ? order.items : []).map((item, index) => {
    const itemId = String(item.id ?? `${id}-${index + 1}`);
    const previous = existing?.items.find((entry) => entry.id === itemId);
    return {
      id: itemId,
      name: item.name || String(item),
      quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
      prepMins: Number(item.prepMins || item.prep_mins) || 8,
      station: stationFromApi(item.station),
      checked: previous?.checked || false,
      ...(item.allergy ? { allergy: item.allergy } : {}),
    };
  });
  const orderType = String(order.order_type || '').toUpperCase();
  const tableNumber = location.tableNumber || order.table_number;
  const roomNumber = location.roomNumber || (String(order.table_number || '').match(/^Room\s+(.+)$/i) || [])[1];
  const service = orderType === 'ROOM_SERVICE' ? 'Room Service'
    : orderType === 'TAKEAWAY' || !orderType && !order.table_number ? 'Takeaway' : 'Dine-In';
  const locationLabel = service === 'Room Service' ? `Room ${roomNumber || ''}`.trim()
    : service === 'Takeaway' ? `Pickup${location.pickupReference ? ` · ${location.pickupReference}` : ''}`
      : `Table ${tableNumber || ''}`.trim();
  const createdAt = new Date(order.created_at).getTime();
  return {
    id,
    venueId: apiVenueId(order.venue_id),
    status: statusFromApi(order.kitchen_status),
    source: order.source || 'QR Web',
    service,
    location: locationLabel,
    zone: location.zone || '',
    guest: order.customer_name || 'Guest',
    ageSeconds: Number.isFinite(createdAt) ? Math.max(0, Math.floor((Date.now() - createdAt) / 1000)) : 0,
    slaSeconds: 720,
    items,
    notes: items.map((item, index) => {
      const sourceItem = order.items[index];
      return sourceItem && typeof sourceItem === 'object' ? sourceItem.note || '' : '';
    }).filter(Boolean),
  };
}

export function replaceOrdersFromApi(orders, venueId) {
  if (!state) state = readStorage();
  const numericVenueId = venues.findIndex((venue) => venue.id === venueId) + 1;
  const activeOrders = orders
    .filter((order) => Number(order.venue_id) === numericVenueId
      && ['verified', 'paid'].includes(String(order.payment_status || '').toLowerCase())
      && !['completed', 'cancelled'].includes(String(order.kitchen_status || '').toLowerCase()))
    .map(mapApiOrder);
  state.orders = [...state.orders.filter((order) => order.venueId !== venueId), ...activeOrders];
  emit(false);
}

export function listVenues() {
  return venues;
}

export function setVenue(venueId) {
  if (!venues.some((venue) => venue.id === venueId)) throw new Error(`Unknown venue: ${venueId}`);
  state.activeVenueId = venueId;
  emit(false);
}

export function activateShift(shiftId) {
  if (!SHIFT_SCHEDULE.some((shift) => shift.id === shiftId)) throw new Error(`Unknown shift: ${shiftId}`);
  state.activeShiftId = shiftId;
  emit(false);
}

export function setShiftAssignment(type, value) {
  const shift = SHIFT_SCHEDULE.find((item) => item.id === state.activeShiftId);
  if (type === 'staff' && shift.staff.includes(value)) {
    state.shiftAssignments[shift.id] = { ...state.shiftAssignments[shift.id], staff: value };
  } else if (type === 'station' && shift.stations.includes(value)) {
    state.shiftAssignments[shift.id] = { ...state.shiftAssignments[shift.id], station: value };
  } else {
    throw new Error(`Invalid ${type} assignment for the active shift: ${value}`);
  }
  emit(false);
}

export function setHandoverNotes(notes) {
  if (typeof notes !== 'string') throw new TypeError('Handover notes must be text.');
  state.handoverNotes = notes.slice(0, 500);
  emit(false);
}

export function setPreference(name, value) {
  state.preferences = { ...state.preferences, [name]: value };
  emit(false);
}

export function startPreparing(orderId) {
  updateOrder(orderId, (order) => order.status === 'SENT_TO_KITCHEN'
    && !order.changeType ? { ...order, status: 'PREPARING', startedAt: Date.now() } : order);
}

export function toggleItem(orderId, itemId) {
  updateOrder(orderId, (order) => ({
    ...order,
    items: order.status === 'PREPARING' && !order.changeType
      ? order.items.map((item) => item.id === itemId ? { ...item, checked: !item.checked } : item)
      : order.items,
  }));
}

export function markReady(orderId) {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order || order.status !== 'PREPARING' || order.changeType || !order.items.every((item) => item.checked)) return false;
  updateOrder(orderId, (item) => ({ ...item, status: 'READY', readyAt: Date.now() }));
  return true;
}

export function confirmServed(orderId) {
  const index = state.orders.findIndex((order) => order.id === orderId && order.status === 'READY');
  if (index < 0) return false;
  const [order] = state.orders.splice(index, 1);
  state.lastServed = order;
  logActivity(`${order.id} served · ${order.location}`);
  emit();
  return true;
}

export function recallLast() {
  if (!state.lastServed) return false;
  const order = state.lastServed;
  state.orders.unshift({ ...order, status: 'READY', ageSeconds: Math.max(0, order.ageSeconds || 0) });
  state.lastServed = null;
  logActivity(`${order.id} recalled to expo`);
  emit();
  return true;
}

export function addTestOrder() {
  const id = `DF-${Math.floor(2850 + Math.random() * 149)}`;
  const order = {
    id, venueId: state.activeVenueId, status: 'SENT_TO_KITCHEN', source: 'Mobile App',
    service: 'Dine-In', location: 'Table 08 · Seat 1', zone: 'Zone A · Main Hall',
    guest: 'Test guest', ageSeconds: 0, slaSeconds: 720,
    items: [{ id: `${id}-a`, name: 'Special Tibs', quantity: 1, prepMins: 15, station: 'Hot kitchen', checked: false }],
    notes: ['Extra spicy'],
  };
  state.orders.unshift(order);
  logActivity(`${id} received from Mobile App`);
  emit();
  return order;
}

export function simulateOrderModification() {
  const order = state.orders.find((item) => item.venueId === state.activeVenueId
    && ['SENT_TO_KITCHEN', 'PREPARING'].includes(item.status) && !item.changeType);
  if (!order) return false;
  const changedItem = order.items[0];
  return markOrderModified(order.id, order.items.map((item) => item.id === changedItem.id
    ? { ...item, quantity: item.quantity + 1, checked: false }
    : item));
}

export function markOrderModified(orderId, updatedItems) {
  const order = state.orders.find((item) => item.id === orderId && item.status !== 'CANCELLED');
  if (!order || !Array.isArray(updatedItems) || !updatedItems.length) return false;
  const previousItems = new Map(order.items.map((item) => [item.id, item]));
  state.orders = state.orders.map((item) => item.id === orderId ? {
    ...item,
    status: item.status === 'READY' ? 'PREPARING' : item.status,
    items: updatedItems.map((updatedItem) => {
      const previousItem = previousItems.get(updatedItem.id);
      const changed = !previousItem || Object.keys({ ...previousItem, ...updatedItem })
        .some((key) => key !== 'id' && key !== 'checked' && previousItem[key] !== updatedItem[key]);
      return {
        ...updatedItem,
        checked: changed ? false : updatedItem.checked ?? (previousItem ? previousItem.checked : false),
        prepMins: updatedItem.prepMins || defaultPrepMins(updatedItem),
      };
    }),
    changeType: 'MODIFIED',
    changeReason: 'guestModified',
    changedAt: Date.now(),
  } : item);
  signalOrderAlert(orderId, 'MODIFIED');
  return true;
}

export function simulateOrderCancellation() {
  const order = state.orders.find((item) => item.venueId === state.activeVenueId
    && item.status !== 'CANCELLED');
  if (!order) return false;
  return cancelOrder(order.id);
}

export function cancelOrder(orderId) {
  const order = state.orders.find((item) => item.id === orderId && item.status !== 'CANCELLED');
  if (!order) return false;
  state.orders = state.orders.map((item) => item.id === orderId ? {
    ...item,
    status: 'CANCELLED',
    items: item.items.map((orderItem) => ({ ...orderItem, checked: false })),
    changeType: 'CANCELLED',
    changeReason: 'guestCancelled',
    changedAt: Date.now(),
  } : item);
  signalOrderAlert(orderId, 'CANCELLED');
  return true;
}

function signalOrderAlert(orderId, type) {
  state.alertSequence += 1;
  state.lastAlert = { sequence: state.alertSequence, orderId, type, createdAt: Date.now() };
  logActivity(`${orderId} ${type.toLowerCase()} update received`);
  emit();
}

export function acknowledgeOrderUpdate(orderId) {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order?.changeType) return false;
  if (order.changeType === 'CANCELLED') {
    state.orders = state.orders.filter((item) => item.id !== orderId);
  } else {
    state.orders = state.orders.map((item) => item.id === orderId ? {
      ...item, changeType: null, changeReason: null, changedAt: null,
    } : item);
  }
  emit(false);
  return true;
}

export function toggleInventoryOut(id) {
  state.inventory = state.inventory.map((item) => item.id === id
    ? { ...item, out: !item.out, count: !item.out ? '0 units' : 'Restocked' }
    : item);
  emit();
}

export function markInventoryRead(id) {
  state.inventory = state.inventory.map((item) => item.id === id ? { ...item, read: true } : item);
  emit();
}

export function getOrderSla(order) {
  const elapsed = order.ageSeconds || 0;
  const remaining = order.slaSeconds - elapsed;
  return { elapsed, remaining, level: remaining < 0 ? 'overdue' : remaining < 180 ? 'dueSoon' : 'onTime' };
}

export function getActiveDishCounts(orders) {
  return orders.reduce((counts, order) => {
    if (order.status === 'COMPLETED' || order.status === 'CANCELLED') return counts;
    order.items.forEach((item) => { counts[item.name] = (counts[item.name] || 0) + item.quantity; });
    return counts;
  }, {});
}

export function resetLocalDemo() {
  state = structuredClone(initialState);
  emit();
}

export function startOrderClock() {
  if (intervalStarted) return () => {};
  intervalStarted = true;
  const timer = window.setInterval(() => {
    if (state) {
      state.orders = state.orders.map((order) => ({ ...order, ageSeconds: (order.ageSeconds || 0) + 1 }));
      listeners.forEach((listener) => listener());
    }

    function defaultPrepMins(item) {
      const byDish = {
        'Special Tibs': 15, Injera: 3, 'House salad': 5, 'Doro wat': 18,
        'Extra injera': 3, 'Lime soda': 4, 'Grilled lamb': 14,
        'Roasted vegetables': 10, Kitfo: 12, 'Mushroom tibs': 13,
        'Beef tenderloin': 18, 'Caesar salad': 6,
      };
      return byDish[item.name] || 8;
    }
  }, 1000);
  return () => {
    window.clearInterval(timer);
    intervalStarted = false;
  };
}
