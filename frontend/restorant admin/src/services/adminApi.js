import { apiRequest, clearSession, getSession as readSession, saveSession } from '../api.js'

export const ADMIN_ROLE = 'RESTAURANT_ADMIN'
export const KDS_STATIONS = ['Hot Kitchen', 'Grill', 'Cold & Bar', 'Bakery & Injera']

const state = { venues: [], items: [], orders: [], feedback: [], staff: [], spaces: [] }
const dateString = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}
const venueRequest = (venueId, path, options) => Number.isFinite(venueId) && venueId > 0
  ? apiRequest(path, options)
  : Promise.reject(new Error('A valid venue id is required.'))

export function getApiVenueId(venueId) {
  const id = Number(venueId)
  if (Number.isFinite(id) && Number.isInteger(id) && id > 0) return id
  const fallbackId = Number(state.venues.find((venue) => venue.venueId === venueId)?.id)
  return Number.isFinite(fallbackId) && Number.isInteger(fallbackId) && fallbackId > 0 ? fallbackId : null
}
const apiVenueKey = (venueId) => String(venueId)

export function mapApiVenue(venue) {
  return {
    id: String(venue.id),
    venueId: String(venue.id),
    venueName: venue.name,
    name: venue.name,
    type: venue.type || 'restaurant',
    address: venue.address || '',
    taxRate: Number(venue.tax_rate ?? 15),
    serviceCharge: Number(venue.service_charge_rate ?? 10),
    currency: venue.currency || 'ETB',
    slaMinutes: Number(venue.sla_minutes ?? 25),
    criticalSlaMinutes: Number(venue.critical_sla_minutes ?? 40),
    kdsRequiresShift: venue.kds_requires_shift !== false,
  }
}

export function mapApiMenuItem(item, venueId = apiVenueKey(item.venue_id), previous = {}) {
  const stockStatus = ['full', 'low', 'out', 'untracked'].includes(String(item.stock_status))
    ? String(item.stock_status)
    : previous.stockStatus || 'untracked'
  const stockQuantity = item.stock_quantity === undefined
    ? previous.stockQuantity ?? null
    : item.stock_quantity === null ? null : Number(item.stock_quantity)
  const available = item.menu_available === undefined ? item.available !== false : item.menu_available !== false
  const orderable = item.available === undefined
    ? previous.orderable ?? available
    : item.menu_available === undefined
      ? available && stockStatus !== 'out' && stockQuantity !== 0
      : item.available !== false
  return {
    id: String(item.id),
    venueId: String(venueId),
    nameEn: item.name,
    nameAm: item.name_am || item.name,
    category: item.category || 'Main',
    price: Number(item.price_etb),
    station: item.station || KDS_STATIONS[0],
    prepMins: Number(item.prep_mins || 15),
    available,
    orderable,
    stockQuantity,
    lowThreshold: Number(item.low_threshold ?? previous.lowThreshold ?? 5),
    stockStatus,
    imageUrl: typeof item.image_url === 'string' ? item.image_url : '',
  }
}

const kitchenStatusMap = {
  waiting_payment: 'SENT_TO_KITCHEN',
  queued: 'SENT_TO_KITCHEN',
  sent_to_kitchen: 'SENT_TO_KITCHEN',
  preparing: 'PREPARING',
  ready: 'READY',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
}

export function mapApiOrder(order) {
  const createdAt = new Date(order.created_at)
  const items = Array.isArray(order.items) ? order.items : []
  const locationDetails = order.location && typeof order.location === 'object' ? order.location : {}
  const paymentStatus = String(order.payment_status || 'pending').toLowerCase()
  const kitchenStatus = String(order.kitchen_status || 'waiting_payment').toLowerCase()
  const orderType = String(order.order_type || '').toUpperCase()
  const tableNumber = locationDetails.tableNumber || order.table_number
  const roomNumber = locationDetails.roomNumber || (String(order.table_number || '').match(/^Room\s+(.+)$/i) || [])[1]
  const type = orderType === 'ROOM_SERVICE' ? 'Room Service'
    : orderType === 'TAKEAWAY' || !orderType && !order.table_number ? 'Takeaway' : 'Dine-In'
  const location = type === 'Room Service' ? `Room ${roomNumber || ''}`.trim()
    : type === 'Takeaway' ? `Pickup${locationDetails.pickupReference ? ` · ${locationDetails.pickupReference}` : ''}`
      : `Table ${tableNumber || ''}`.trim()
  const awaitingPayment = !['verified', 'paid'].includes(paymentStatus)
    && !['completed', 'cancelled'].includes(kitchenStatus)
  const status = awaitingPayment ? 'WAITING_PAYMENT' : kitchenStatusMap[kitchenStatus] || 'SENT_TO_KITCHEN'
  return {
    id: String(order.id),
    venueId: apiVenueKey(order.venue_id),
    customer: order.customer_name || 'Guest',
    type,
    location,
    zone: locationDetails.zone || '',
    source: order.source === 'Customer' ? 'Mobile App' : order.source || 'QR Web',
    status,
    payment: order.payment_method || (paymentStatus === 'verified' ? 'Verified' : 'Pending'),
    paymentStatus,
    total: Number(order.total_etb),
    items: items.map((item) => typeof item === 'string'
      ? item
      : `${item.name || 'Item'}${Number(item.quantity) > 1 ? ` ×${item.quantity}` : ''}`),
    orderDate: dateString(order.created_at),
    createdAt: Number.isNaN(createdAt.getTime()) ? '' : createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }
}

export function mapApiFeedback(entry) {
  return {
    id: String(entry.id),
    venueId: apiVenueKey(entry.venue_id),
    name: entry.customer_name || '',
    contact: entry.contact_info || '',
    message: entry.message,
    createdAt: entry.created_at,
  }
}

export const restaurantApi = {
  login: (email, password) => apiRequest('/api/auth/login/admin', { method: 'POST', body: { email, password } }),
  requestAdminPasswordReset: (email) => apiRequest('/api/auth/forgot-password', {
    method: 'POST',
    body: { email, role: ADMIN_ROLE },
  }),
  verifyAdminPasswordResetCode: (email, code) => apiRequest('/api/auth/verify-reset-code', {
    method: 'POST',
    body: { email, code, role: ADMIN_ROLE },
  }),
  resetAdminPassword: (email, code, password) => apiRequest('/api/auth/reset-password', {
    method: 'POST',
    body: { email, code, password, role: ADMIN_ROLE },
  }),
  getVenues: () => apiRequest('/api/venues'),
  getOrders: (venueId) => apiRequest(`/api/orders${venueId ? `?venue_id=${encodeURIComponent(venueId)}` : ''}`),
  updateOrderStatus: (id, status) => apiRequest(`/api/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: { kitchen_status: status.toLowerCase() } }),
  verifyPayment: (id) => apiRequest(`/api/orders/${encodeURIComponent(id)}/verify-payment`, { method: 'PATCH' }),
  getMenu: (venueId) => apiRequest(`/api/menu${venueId ? `?venue_id=${encodeURIComponent(venueId)}` : ''}`),
  createMenuItem: (payload) => apiRequest('/api/menu', { method: 'POST', body: payload }),
  updateMenuItem: (id, payload) => apiRequest(`/api/menu/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  restockMenuItem: (id, quantity, lowThreshold) => apiRequest(`/api/inventory/${encodeURIComponent(id)}/restock`, {
    method: 'POST',
    body: { quantity, ...(lowThreshold === undefined ? {} : { low_threshold: lowThreshold }) },
  }),
  getStockAlerts: (venueId) => venueRequest(venueId, `/api/inventory/alerts?venue_id=${encodeURIComponent(venueId)}`),
  acknowledgeStockAlert: (id, venueId) => venueRequest(venueId, `/api/inventory/alerts/${encodeURIComponent(id)}/acknowledge`, {
    method: 'PATCH',
    body: { venue_id: venueId },
  }),
  getStockMovements: (venueId) => venueRequest(venueId, `/api/inventory/movements?venue_id=${encodeURIComponent(venueId)}`),
  updateVenue: (id, payload) => apiRequest(`/api/venues/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  deleteMenuItem: (id) => apiRequest(`/api/menu/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getShifts: (venueId) => apiRequest(`/api/shifts${venueId ? `?venue_id=${encodeURIComponent(venueId)}` : ''}`),
  createShift: (payload) => apiRequest('/api/shifts', { method: 'POST', body: payload }),
  updateShift: (id, payload) => apiRequest(`/api/shifts/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  getFeedback: (venueId) => apiRequest(`/api/feedback${venueId ? `?venue_id=${encodeURIComponent(venueId)}` : ''}`),
  getTables: (venueId) => venueRequest(venueId, `/api/tables?venue_id=${encodeURIComponent(venueId)}`),
}

export function getSnapshot() {
  return structuredClone(state)
}
export function getSession() {
  return readSession()
}
export async function login(email, password) {
  const response = await restaurantApi.login(email, password)
  const session = saveSession(response)
  const assignedVenueId = session.user.venueId ?? session.user.venue_id ?? session.user.restaurantId
  const venueId = assignedVenueId == null || assignedVenueId === '' ? '' : String(assignedVenueId)
  const saved = { ...session, venueId }
  localStorage.setItem('dineflow-admin-session-v1', JSON.stringify(saved))
  return saved
}
export function logout() { clearSession() }
export function setActiveVenue(venueId) {
  if (!state.venues.some((venue) => venue.venueId === venueId)) throw new Error('Venue is not available from the live API.')
  const session = getSession()
  if (!session) throw new Error('An authenticated admin session is required.')
  const saved = { ...session, venueId }
  localStorage.setItem('dineflow-admin-session-v1', JSON.stringify(saved))
  return saved
}
export function getActiveVenueId() {
  const session = getSession()
  const venueId = session?.user?.venue_id ?? session?.user?.venueId ?? session?.venueId
  return venueId == null ? '' : String(venueId)
}
export function replaceVenues(venues) { state.venues = venues.map(mapApiVenue) }
export function replaceOrdersForVenue(venueId, orders) { state.orders = [...state.orders.filter((item) => item.venueId !== venueId), ...orders] }
export function replaceMenuForVenue(venueId, items) { state.items = [...state.items.filter((item) => item.venueId !== venueId), ...items] }
export function replaceFeedbackForVenue(venueId, entries) { state.feedback = [...state.feedback.filter((item) => item.venueId !== venueId), ...entries] }
export function replaceShiftsForVenue(venueId, shifts) {
  state.staff = [...state.staff.filter((person) => person.venueId !== venueId), ...shifts.map((shift) => ({
    id: String(shift.id), venueId: String(shift.venue_id), name: shift.staff_name, role: shift.role || '',
    station: shift.station || '', shift: shiftLabel(shift.start_time), active: shift.status === 'active',
  }))]
}
function shiftLabel(startTime) {
  const hour = startTime ? new Date(startTime).getHours() : 0
  return hour >= 22 || hour < 6 ? 'Night shift' : hour >= 14 ? 'Afternoon / Evening' : 'Morning'
}
export function replaceTablesForVenue(venueId, spaces) {
  state.spaces = [...state.spaces.filter((space) => space.venueId !== venueId), ...spaces.map((table) => ({
    id: String(table.id), venueId: String(table.venue_id), label: table.name, zone: table.zone || '',
    type: table.type, occupied: Boolean(table.occupied),
  }))]
}
export function updateOrder(id, changes) {
  state.orders = state.orders.map((order) => order.id === String(id) ? { ...order, ...changes } : order)
}
export function saveMenuItem(item, venueId) {
  const normalized = { ...item, venueId: String(venueId) }
  state.items = [normalized, ...state.items.filter((entry) => entry.id !== normalized.id)]
}
export function toggleMenuItem(id) {
  state.items = state.items.map((item) => item.id === String(id) ? {
    ...item,
    available: !item.available,
    orderable: !item.available && item.stockStatus !== 'out',
  } : item)
}
export function deleteMenuItem(id) { state.items = state.items.filter((item) => item.id !== String(id)) }
export function getVenueSpaces(venueId) { return state.spaces.filter((item) => item.venueId === String(venueId)) }
export function saveStaff() { throw new Error('Staff records must be created through the live shift API.') }
export async function saveVenueSettings(venueId, settings) {
  const updated = await restaurantApi.updateVenue(venueId, {
    name: settings.venueName,
    tax_rate: settings.taxRate,
    service_charge_rate: settings.serviceCharge,
    currency: settings.currency,
    sla_minutes: settings.slaMinutes,
    critical_sla_minutes: settings.criticalSlaMinutes,
    kds_requires_shift: settings.kdsRequiresShift,
  })
  state.venues = state.venues.map((venue) => venue.venueId === String(venueId) ? mapApiVenue(updated) : venue)
  return updated
}
