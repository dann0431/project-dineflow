import { apiRequest } from '../api.js'

const AUTH_STORAGE_KEY = 'dineflow-customer-auth-v1'
export const foodCategories = [
  { id: 'traditional', labelKey: 'traditional' },
  { id: 'grill', labelKey: 'grill' },
  { id: 'mains', labelKey: 'mains' },
  { id: 'drinks', labelKey: 'drinks' },
  { id: 'desserts', labelKey: 'desserts' },
]
export const venues = []
export const menuItems = []
export const occupiedTables = []
export const venueTables = []

let state = {
  cart: [],
  orders: [],
  feedback: [],
  profile: { name: 'Guest', email: '', phone: '', dietaryNotes: '' },
  requests: [],
}
const listeners = new Set()
const emit = () => listeners.forEach((listener) => listener())
function commit(nextState) {
  state = typeof nextState === 'function' ? nextState(state) : nextState
  emit()
  return state
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function getSnapshot() { return state }

export function setVenues(rows) {
  venues.splice(0, venues.length, ...rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    type: String(row.type || 'restaurant').toLowerCase(),
    open: row.open !== false,
    address: row.address || '',
    serviceCharge: Number(row.service_charge_rate || 0) > 0,
    vatRate: Number(row.tax_rate || 0) / 100,
    serviceChargeRate: Number(row.service_charge_rate || 0) / 100,
    rating: null,
    hours: '',
  })))
  commit((current) => ({ ...current }))
}

const categoryIds = {
  traditional: 'traditional', grill: 'grill', main: 'mains', mains: 'mains',
  drink: 'drinks', drinks: 'drinks', dessert: 'desserts', desserts: 'desserts',
}
export function setMenuItems(rows) {
  menuItems.splice(0, menuItems.length, ...rows.map((row) => ({
    id: String(row.id),
    venueId: String(row.venue_id),
    category: categoryIds[String(row.category || '').toLowerCase()] || 'mains',
    name: row.name,
    nameAm: row.name_am || row.name,
    description: '',
    ingredients: '',
    price: Number(row.price_etb),
    prepMins: Number(row.prep_mins || 15),
    allergies: [],
    station: String(row.station || 'Hot kitchen').toUpperCase().replace(/[\s-]+/g, '_'),
    image: row.image_url || '',
    image_url: row.image_url || '',
    outOfStock: row.available === false,
  })))
  commit((current) => ({ ...current }))
}
export function setVenueTables(rows) {
  venueTables.splice(0, venueTables.length, ...rows)
  occupiedTables.splice(0, occupiedTables.length, ...rows.filter((row) => row.occupied).map((row) => String(row.name).replace(/^Table\s*/i, '').padStart(2, '0')))
  commit((current) => ({ ...current }))
}

export function setOrders(rows) {
  const status = { queued: 'SENT_TO_KITCHEN', sent_to_kitchen: 'SENT_TO_KITCHEN', preparing: 'PREPARING', ready: 'READY', completed: 'COMPLETED', served: 'COMPLETED', cancelled: 'CANCELLED' }
  commit((current) => ({
    ...current,
    orders: rows.map((row) => {
      const existing = current.orders.find((order) => order.id === String(row.id))
      const paymentStatus = String(row.payment_status || 'pending').toLowerCase()
      const kitchenStatus = String(row.kitchen_status || '').toLowerCase()
      const awaitingPayment = !['verified', 'paid'].includes(paymentStatus)
        && !['completed', 'served', 'cancelled'].includes(kitchenStatus)
      return {
        id: String(row.id),
        venueId: String(row.venue_id),
        venueName: venues.find((venue) => venue.id === String(row.venue_id))?.name || '',
        items: (Array.isArray(row.items) ? row.items : []).map((item) => ({
          ...item, id: String(item.id), name: item.name, nameAm: item.name_am || item.name,
          price: Number(item.price_etb ?? item.price), quantity: Number(item.quantity), note: item.note || '',
        })),
        total: Number(row.total_etb),
        location: row.location || {},
        status: awaitingPayment ? 'WAITING_PAYMENT' : status[kitchenStatus] || 'SENT_TO_KITCHEN',
        paymentStatus: paymentStatus.toUpperCase(),
        paymentMethod: row.payment_method,
        customer: { name: row.customer_name || '', email: '', phone: row.customer_contact || '' },
        createdAt: row.created_at,
        feedbackSubmitted: existing?.feedbackSubmitted || false,
        alerts: existing?.alerts || [],
      }
    }),
  }))
}

export function getAuthSession() {
  try {
    const stored = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (!stored) return null
    const session = JSON.parse(stored)
    const token = session?.accessToken || session?.token
    if (!token || !session.user) return null
    return { ...session, token, accessToken: token }
  } catch (error) {
    console.warn('Could not read the saved customer login session.', error)
    return null
  }
}
export function saveAuthSession(session) {
  const token = session?.accessToken || session?.token
  if (!token || !session.user || typeof session.user !== 'object') throw new Error('The server returned an invalid login response.')
  const saved = { token, accessToken: token, user: session.user }
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(saved))
  state.profile = { ...state.profile, ...session.user }
  return saved
}
export function clearAuthSession() { window.localStorage.removeItem(AUTH_STORAGE_KEY) }
export function getApiVenueId(venueId) {
  const parsed = Number(venueId)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}
export function getVenueMenu(venueId) {
  return menuItems.filter((item) => item.venueId === String(venueId))
}

export function getTotals(cart, venue, orderType = 'TAKEAWAY') {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const vat = Math.round(subtotal * (venue?.vatRate ?? 0))
  const serviceApplies = ['DINE_IN', 'ROOM_SERVICE'].includes(orderType)
  const service = venue?.serviceCharge && serviceApplies ? Math.round(subtotal * (venue.serviceChargeRate ?? 0)) : 0
  return { subtotal, vat, service, total: subtotal + vat + service }
}

export function setCart(cart) { return commit((current) => ({ ...current, cart })) }
export function addToCart(item, venueId) {
  return commit((current) => {
    const existing = current.cart.find((line) => line.id === item.id && line.venueId === venueId)
    return { ...current, cart: existing
      ? current.cart.map((line) => line.id === item.id && line.venueId === venueId ? { ...line, quantity: line.quantity + 1 } : line)
      : [...current.cart, { ...item, venueId, quantity: 1, note: '' }] }
  })
}
export function updateCartItem(itemId, patch, venueId) {
  return commit((current) => ({ ...current, cart: current.cart.map((item) => item.id === itemId && (!venueId || item.venueId === venueId) ? { ...item, ...patch } : item) }))
}
export function removeFromCart(itemId, venueId) {
  return commit((current) => ({ ...current, cart: current.cart.filter((item) => !(item.id === itemId && item.venueId === venueId)) }))
}
export function clearCart() { return commit((current) => ({ ...current, cart: [] })) }
export function saveProfile(profile) {
  state.profile = { ...state.profile, ...profile }
  emit()
  return state.profile
}

export function addConfirmedOrder(order) {
  const normalized = {
    id: String(order.id),
    venueId: String(order.venue_id),
    venueName: venues.find((venue) => venue.id === String(order.venue_id))?.name || '',
    items: order.items.map((item) => ({ ...item, id: String(item.id), nameAm: item.name_am || item.name, price: Number(item.price_etb ?? item.price) })),
    total: Number(order.total_etb),
    location: order.location || {},
    status: 'SENT_TO_KITCHEN',
    paymentStatus: String(order.payment_status || 'pending').toUpperCase(),
    paymentMethod: order.payment_method,
    customer: { name: order.customer_name || '', phone: order.customer_contact || '' },
    createdAt: order.created_at,
    feedbackSubmitted: false,
    alerts: [],
  }
  commit((current) => ({ ...current, orders: [normalized, ...current.orders], cart: [] }))
  return normalized
}
export function updateOrder(orderId, changes) {
  let updated
  commit((current) => ({
    ...current,
    orders: current.orders.map((order) => {
      if (order.id !== String(orderId)) return order
      updated = { ...order, ...changes }
      return updated
    }),
  }))
  return updated
}
export function submitFeedback(entry) {
  commit((current) => ({ ...current, feedback: [entry, ...current.feedback] }))
}
export function requestVenueAction() {
  throw new Error('Venue requests are not available through the live API.')
}

const request = (path, options = {}) => apiRequest(path, { ...options, token: getAuthSession()?.token })
export const restApi = {
  loginCustomer: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  registerCustomer: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload }),
  requestPasswordReset: (payload) => apiRequest('/api/auth/forgot-password', { method: 'POST', body: payload }),
  resetCustomerPassword: (payload) => apiRequest('/api/auth/reset-password', { method: 'POST', body: payload }),
  getVenues: () => apiRequest('/api/venues'),
  getMenu: (venueId) => apiRequest(`/api/menu${venueId ? `?venue_id=${encodeURIComponent(venueId)}` : ''}`),
  getTables: (venueId) => request(`/api/tables?venue_id=${encodeURIComponent(venueId)}`),
  getCustomerOrders: () => request('/api/orders/my'),
  createCustomerOrder: (payload) => request('/api/orders', { method: 'POST', body: payload }),
  modifyCustomerOrder: (orderId, payload) => request(`/api/orders/${encodeURIComponent(orderId)}/customer`, { method: 'PATCH', body: payload }),
  cancelCustomerOrder: (orderId) => request(`/api/orders/${encodeURIComponent(orderId)}/customer`, { method: 'PATCH', body: { cancel: true } }),
  createCustomerFeedback: (payload) => request('/api/feedback', { method: 'POST', body: payload }),
}
