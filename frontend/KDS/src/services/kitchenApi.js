import { API_BASE_URL, apiRequest } from '../api.js'

export const API_ENDPOINTS = [
  { method: 'GET', name: 'Orders', path: '/api/orders' },
  { method: 'PATCH', name: 'Kitchen status', path: '/api/orders/:id' },
  { method: 'GET', name: 'My shift attendance', path: '/api/kds/attendance' },
  { method: 'POST', name: 'Shift check-in', path: '/api/kds/attendance/check-in' },
  { method: 'POST', name: 'Shift check-out', path: '/api/kds/attendance/check-out' },
]
export const STATIONS = ['Hot kitchen', 'Grill', 'Cold & Bar', 'Bakery & Injera']
export let SHIFT_SCHEDULE = []
export const venues = []
const listeners = new Set()
let state = {
  orders: [],
  activeVenueId: '',
  preferences: { sound: true, compact: false, language: 'en' },
  activeShiftId: '',
  shiftAssignments: {},
  attendance: { records: [], active: null, shift: null },
  handoverNotes: '',
  connectionStatus: 'ONLINE',
  pendingSync: [],
  inventory: [],
  activity: [],
  lastServed: null,
  alertSequence: 0,
  lastAlert: null,
}

function emit() { listeners.forEach((listener) => listener()) }
export function getState() { return state }
export function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) }
export function getApiBaseUrl() { return API_BASE_URL }
export function listVenues() { return venues }
export function setVenues(rows) {
  venues.splice(0, venues.length, ...rows.map((row) => ({
    id: String(row.id), name: row.name, initials: String(row.name || '').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
    address: row.address || '',
  })))
  if (!venues.some((venue) => venue.id === state.activeVenueId)) state.activeVenueId = venues[0]?.id || ''
  emit()
}
function formatShiftTime(value) {
  if (!value) return ''
  const timeMatch = String(value).match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:[+-]\d{2}(?::?\d{2})?)?$/)
  if (timeMatch) return `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}
export function setShifts(rows) {
  SHIFT_SCHEDULE = rows.map((row) => ({
    id: String(row.id),
    startTime: formatShiftTime(row.start_time),
    endTime: formatShiftTime(row.end_time),
    staff: [row.staff_name],
    stations: row.station ? [row.station] : STATIONS,
  }))
  if (!SHIFT_SCHEDULE.some((shift) => shift.id === state.activeShiftId)) {
    state.activeShiftId = SHIFT_SCHEDULE[0]?.id || ''
  }
  state.shiftAssignments = Object.fromEntries(SHIFT_SCHEDULE.map((shift) => [shift.id, {
    staff: shift.staff[0] || '', station: shift.stations[0] || '',
  }]))
  emit()
}
export function fetchShifts(venueId) {
  return apiRequest(`/api/shifts?venue_id=${encodeURIComponent(venueId)}`)
}
export function fetchAttendance() {
  return apiRequest('/api/kds/attendance')
}
export function setAttendance(value) {
  if (!value || !Array.isArray(value.records)) throw new Error('The attendance endpoint returned an unexpected response.')
  state.attendance = { records: value.records, active: value.active || null, shift: value.shift || null }
  emit()
}
export function checkIn() {
  return apiRequest('/api/kds/attendance/check-in', { method: 'POST', body: {} })
}
export function checkOut() {
  return apiRequest('/api/kds/attendance/check-out', { method: 'POST', body: {} })
}

export async function fetchOrders() {
  const rows = await apiRequest('/api/orders')
  if (!Array.isArray(rows)) throw new Error('The orders endpoint returned an unexpected response.')
  return rows
}
export function updateBackendKitchenStatus(orderId, kitchenStatus) {
  return apiRequest(`/api/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH', body: { kitchen_status: kitchenStatus },
  })
}

const apiVenueId = (id) => String(id)
const statusFromApi = (value) => ({
  waiting_payment: 'SENT_TO_KITCHEN', queued: 'SENT_TO_KITCHEN',
  sent_to_kitchen: 'SENT_TO_KITCHEN', preparing: 'PREPARING',
  ready: 'READY', completed: 'COMPLETED', cancelled: 'CANCELLED',
})[String(value || '').toLowerCase()] || 'SENT_TO_KITCHEN'
const stationFromApi = (value) => {
  const normalized = String(value || '').toLowerCase().replace(/[\s_-]+/g, '')
  if (normalized.includes('grill')) return 'Grill'
  if (normalized.includes('cold') || normalized === 'bar') return 'Cold & Bar'
  if (normalized.includes('bakery') || normalized.includes('injera') || normalized === 'pastry') return 'Bakery & Injera'
  return 'Hot kitchen'
}
function mapApiOrder(order) {
  const id = String(order.id)
  const location = order.location && typeof order.location === 'object' ? order.location : {}
  const items = (Array.isArray(order.items) ? order.items : []).map((item, index) => ({
    id: String(item.id ?? `${id}-${index + 1}`),
    name: item.name || String(item.item_name || item),
    quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
    prepMins: Number(item.prep_mins || item.prepMins) || 8,
    station: stationFromApi(item.station),
    checked: false,
    note: item.note || '',
  }))
  const tableNumber = location.tableNumber || order.table_number
  const roomNumber = location.roomNumber || (String(order.table_number || '').match(/^Room\s+(.+)$/i) || [])[1]
  const orderType = String(order.order_type || '').toUpperCase()
  const service = orderType === 'ROOM_SERVICE' ? 'Room Service'
    : orderType === 'TAKEAWAY' || !orderType && !order.table_number ? 'Takeaway' : 'Dine-In'
  const createdAt = new Date(order.created_at).getTime()
  return {
    id, venueId: apiVenueId(order.venue_id), status: statusFromApi(order.kitchen_status),
    source: order.source || 'Customer', service,
    location: service === 'Room Service' ? `Room ${roomNumber || ''}`.trim()
      : service === 'Takeaway' ? `Pickup${location.pickupReference ? ` · ${location.pickupReference}` : ''}`
        : `Table ${tableNumber || ''}`.trim(),
    zone: location.zone || '', guest: order.customer_name || 'Guest',
    ageSeconds: Number.isFinite(createdAt) ? Math.max(0, Math.floor((Date.now() - createdAt) / 1000)) : 0,
    slaSeconds: 720, items,
    notes: items.map((item) => item.note).filter(Boolean),
  }
}
export function replaceOrdersFromApi(rows, venueId) {
  const activeOrders = rows.filter((order) => String(order.venue_id) === String(venueId)
    && ['verified', 'paid'].includes(String(order.payment_status || '').toLowerCase())
    && !['completed', 'cancelled'].includes(String(order.kitchen_status || '').toLowerCase()))
    .map(mapApiOrder)
  state.orders = [...state.orders.filter((order) => order.venueId !== String(venueId)), ...activeOrders]
  emit()
}
export function setVenue(venueId) {
  if (!venues.some((venue) => venue.id === String(venueId))) throw new Error('Venue is unavailable from the live API.')
  state.activeVenueId = String(venueId)
  emit()
}
export function activateShift(shiftId) {
  if (!SHIFT_SCHEDULE.some((shift) => shift.id === String(shiftId))) throw new Error('Shift is unavailable from the live API.')
  state.activeShiftId = String(shiftId)
  emit()
}
export function setShiftAssignment(type, value) {
  const shift = SHIFT_SCHEDULE.find((item) => item.id === state.activeShiftId)
  if (!shift || !shift[type === 'staff' ? 'staff' : 'stations'].includes(value)) throw new Error(`Invalid ${type} assignment.`)
  state.shiftAssignments[shift.id] = { ...state.shiftAssignments[shift.id], [type]: value }
  emit()
}
export function setHandoverNotes(notes) { state.handoverNotes = String(notes).slice(0, 500); emit() }
export function setPreference(name, value) { state.preferences = { ...state.preferences, [name]: value }; emit() }
export function getOrderSla(order) {
  const elapsed = order.ageSeconds || 0
  const remaining = order.slaSeconds - elapsed
  return { elapsed, remaining, level: remaining < 0 ? 'overdue' : remaining < 180 ? 'dueSoon' : 'onTime' }
}
export function getActiveDishCounts(orders) {
  return orders.reduce((counts, order) => {
    if (['COMPLETED', 'CANCELLED'].includes(order.status)) return counts
    order.items.forEach((item) => { counts[item.name] = (counts[item.name] || 0) + item.quantity })
    return counts
  }, {})
}
export function startPreparing(id) { updateLocalOrder(id, (order) => ({ ...order, status: 'PREPARING', startedAt: Date.now() })) }
export function toggleItem(orderId, itemId) {
  updateLocalOrder(orderId, (order) => ({ ...order, items: order.items.map((item) => item.id === itemId ? { ...item, checked: !item.checked } : item) }))
}
export function markReady(id) {
  const order = state.orders.find((item) => item.id === String(id))
  if (!order || !order.items.every((item) => item.checked)) return false
  updateLocalOrder(id, (item) => ({ ...item, status: 'READY' }))
  return true
}
export function confirmServed(id) {
  const index = state.orders.findIndex((order) => order.id === String(id))
  if (index < 0) return false
  state.orders.splice(index, 1)
  emit()
  return true
}
export function recallLast() { return false }
export function acknowledgeOrderUpdate() { return false }
export function addTestOrder() { return false }
export function simulateOrderModification() { return false }
export function simulateOrderCancellation() { return false }
export function toggleInventoryOut() {}
export function markInventoryRead() {}
function updateLocalOrder(id, transform) {
  state.orders = state.orders.map((order) => order.id === String(id) ? transform(order) : order)
  emit()
}
export function startConnectionMonitor() { return () => {} }
export function startOrderClock() { return () => {} }
