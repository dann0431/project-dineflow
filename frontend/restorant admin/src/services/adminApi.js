const STORAGE_KEY = 'dineflow-admin-state-v1'
const SESSION_KEY = 'dineflow-admin-session-v1'
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
export const ADMIN_ROLE = 'RESTAURANT_ADMIN'
export const KDS_STATIONS = ['Hot Kitchen', 'Grill', 'Cold & Bar', 'Bakery & Injera']

export function getApiVenueId(venueId) {
  const index = venues.findIndex((venue) => venue.venueId === venueId)
  if (index >= 0) return index + 1
  const parsed = Number(venueId)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (!response.ok) {
    const payload = await response.json()
    const message = typeof payload.error === 'string' && payload.error.trim()
      ? payload.error
      : `DineFlow API request failed (${response.status}).`
    throw new Error(message)
  }
  return response.status === 204 ? null : response.json()
}

const apiVenueKey = (venueId) => venues[Number(venueId) - 1]?.venueId || `venue-${venueId}`
const kitchenStatusMap = {
  waiting_payment: 'SENT_TO_KITCHEN',
  queued: 'SENT_TO_KITCHEN',
  sent_to_kitchen: 'SENT_TO_KITCHEN',
  preparing: 'PREPARING',
  ready: 'READY',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
}

export function mapApiMenuItem(item, venueId = apiVenueKey(item.venue_id)) {
  return {
    id: String(item.id),
    venueId,
    nameEn: item.name,
    nameAm: item.name_am || item.name,
    category: item.category || 'Main',
    price: Number(item.price_etb),
    station: item.station || KDS_STATIONS[0],
    prepMins: Number(item.prep_mins || 15),
    available: item.available !== false,
    imageUrl: typeof item.image_url === 'string' ? item.image_url : '',
  }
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
  const pickupReference = locationDetails.pickupReference
  const type = orderType === 'ROOM_SERVICE' ? 'Room Service'
    : orderType === 'TAKEAWAY' || !orderType && !order.table_number ? 'Takeaway' : 'Dine-In'
  const location = type === 'Room Service' ? `Room ${roomNumber || ''}`.trim()
    : type === 'Takeaway' ? `Pickup${pickupReference ? ` · ${pickupReference}` : ''}`
      : `Table ${tableNumber || ''}`.trim()
  return {
    id: String(order.id),
    venueId: apiVenueKey(order.venue_id),
    customer: order.customer_name || 'Guest',
    type,
    location,
    zone: locationDetails.zone || '',
    source: order.source === 'Customer' ? 'Mobile App' : order.source || 'QR Web',
    status: kitchenStatusMap[kitchenStatus] || 'SENT_TO_KITCHEN',
    payment: order.payment_method || (paymentStatus === 'verified' ? 'Verified' : 'Pending'),
    paymentStatus,
    total: Number(order.total_etb),
    items: items.map((item) => typeof item === 'string'
      ? item
      : `${item.name || 'Item'}${Number(item.quantity) > 1 ? ` ×${item.quantity}` : ''}`),
    orderDate: Number.isNaN(createdAt.getTime()) ? localDate() : createdAt.toISOString().slice(0, 10),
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
  getOrders: () => apiRequest('/api/orders'),
  verifyPayment: (id) => apiRequest(`/api/orders/${encodeURIComponent(id)}/verify-payment`, { method: 'PATCH' }),
  getMenu: () => apiRequest('/api/menu'),
  createMenuItem: (payload) => apiRequest('/api/menu', { method: 'POST', body: payload }),
  updateMenuItem: (id, payload) => apiRequest(`/api/menu/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  deleteMenuItem: (id) => apiRequest(`/api/menu/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getShifts: () => apiRequest('/api/shifts'),
  createShift: (payload) => apiRequest('/api/shifts', { method: 'POST', body: payload }),
  getFeedback: () => apiRequest('/api/feedback'),
}

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const venues = [
  { venueId: 'venue-daily-table', venueName: 'The Daily Table', type: 'restaurant', taxRate: 15, serviceCharge: 10, currency: 'ETB', slaMinutes: 25, criticalSlaMinutes: 40, kdsRequiresShift: true, shiftTimes: { Morning: '06:00 – 14:00', 'Afternoon / Evening': '14:00 – 22:00', 'Night shift': '22:00 – 06:00' } },
  { venueId: 'venue-skylight-grand', venueName: 'Skylight Grand Hotel', type: 'hotel', taxRate: 15, serviceCharge: 10, currency: 'ETB', slaMinutes: 30, criticalSlaMinutes: 45, kdsRequiresShift: true, shiftTimes: { Morning: '06:00 – 14:00', 'Afternoon / Evening': '14:00 – 22:00', 'Night shift': '22:00 – 06:00' } },
]

const menuSeed = [
  { id: 'm1', nameEn: 'Doro Wat', nameAm: 'ዶሮ ወጥ', category: 'Ethiopian', price: 680, station: 'Hot Kitchen', prepMins: 24, available: true },
  { id: 'm2', nameEn: 'Tibs Firfir', nameAm: 'ጥብስ ፍርፍር', category: 'Ethiopian', price: 520, station: 'Hot Kitchen', prepMins: 18, available: true },
  { id: 'm3', nameEn: 'Kitfo Special', nameAm: 'ክትፎ ልዩ', category: 'Ethiopian', price: 760, station: 'Grill', prepMins: 20, available: true },
  { id: 'm4', nameEn: 'Avocado Salad', nameAm: 'አቮካዶ ሰላጣ', category: 'Salads', price: 340, station: 'Cold & Bar', prepMins: 8, available: true },
  { id: 'm5', nameEn: 'Club Sandwich', nameAm: 'ክለብ ሳንድዊች', category: 'Lunch', price: 480, station: 'Grill', prepMins: 14, available: true },
  { id: 'm6', nameEn: 'Chocolate Cake', nameAm: 'ቸኮሌት ኬክ', category: 'Desserts', price: 260, station: 'Bakery & Injera', prepMins: 5, available: false },
  { id: 'm7', nameEn: 'Fresh Mango Juice', nameAm: 'ትኩስ ማንጎ ጭማቂ', category: 'Drinks', price: 190, station: 'Cold & Bar', prepMins: 4, available: true },
  { id: 'm8', nameEn: 'Injera Basket', nameAm: 'እንጀራ', category: 'Sides', price: 90, station: 'Bakery & Injera', prepMins: 3, available: true },
]

const initialOrders = [
  { id: 'DF-2048', venueId: 'venue-daily-table', customer: 'Marta Bekele', type: 'Dine-In', location: 'Table 04', zone: 'Garden', source: 'QR Web', status: 'READY', payment: 'Chapa', total: 1240, items: ['Doro Wat', 'Mango Juice'], createdAt: '12:42' },
  { id: 'DF-2047', venueId: 'venue-daily-table', customer: 'Samuel T.', type: 'Dine-In', location: 'Table 09', zone: 'Main Hall', source: 'Mobile App', status: 'READY', payment: 'Telebirr', total: 850, items: ['Kitfo Special'], createdAt: '12:38' },
  { id: 'DF-2046', venueId: 'venue-daily-table', customer: 'Liya Girma', type: 'Takeaway', location: 'Pickup 02', zone: 'Counter', source: 'Mobile App', status: 'PREPARING', payment: 'Cash', total: 520, items: ['Tibs Firfir'], createdAt: '12:44' },
  { id: 'DF-2045', venueId: 'venue-daily-table', customer: 'Abel K.', type: 'Room Service', location: 'Room 204', zone: 'East Wing', source: 'QR Web', status: 'SENT_TO_KITCHEN', payment: 'Chapa', total: 720, items: ['Club Sandwich', 'Mango Juice'], createdAt: '12:47' },
  { id: 'DF-2044', venueId: 'venue-daily-table', customer: 'Hana M.', type: 'Dine-In', location: 'Table 02', zone: 'Garden', source: 'QR Web', status: 'COMPLETED', payment: 'Cash', total: 610, items: ['Avocado Salad'], createdAt: '12:12' },
  { id: 'DF-2043', venueId: 'venue-daily-table', customer: 'Dawit A.', type: 'Takeaway', location: 'Pickup 01', zone: 'Counter', source: 'Mobile App', status: 'CANCELLED', payment: 'Telebirr', total: 260, items: ['Chocolate Cake'], createdAt: '11:58' },
  { id: 'DF-3048', venueId: 'venue-skylight-grand', customer: 'Guest 821', type: 'Room Service', location: 'Room 206', zone: 'North Wing', source: 'Mobile App', status: 'READY', payment: 'Chapa', total: 1820, items: ['Doro Wat', 'Club Sandwich'], createdAt: '12:36' },
  { id: 'DF-3047', venueId: 'venue-skylight-grand', customer: 'Guest 402', type: 'Dine-In', location: 'Table 03', zone: 'Lounge', source: 'QR Web', status: 'PREPARING', payment: 'Cash', total: 960, items: ['Kitfo Special'], createdAt: '12:40' },
]

const staffSeed = [
  { id: 's1', name: 'Hana Tesfaye', role: 'Kitchen staff', station: 'Hot Kitchen', shift: 'Morning', active: true },
  { id: 's2', name: 'Dawit Alemu', role: 'Kitchen staff', station: 'Grill', shift: 'Afternoon / Evening', active: true },
  { id: 's3', name: 'Mimi Kebede', role: 'Kitchen staff', station: 'Cold & Bar', shift: 'Morning', active: true },
  { id: 's4', name: 'Abel Worku', role: 'Floor staff', station: '', shift: 'Afternoon / Evening', active: true },
  { id: 's5', name: 'Liya Girma', role: 'Floor staff', station: '', shift: 'Night shift', active: false },
]

const initialFeedback = [
  { id: 'feedback-daily-1', venueId: 'venue-daily-table', name: 'Marta Bekele', contact: 'marta.bekele@example.com', message: 'The Doro Wat was excellent, and the team brought our order quickly. Thank you!', createdAt: '2026-12-13T12:18:00.000Z' },
  { id: 'feedback-daily-2', venueId: 'venue-daily-table', name: 'Samuel T.', contact: '+251 911 234 567', message: 'A wonderful lunch in the garden area. Please keep the mango juice on the menu.', createdAt: '2026-12-12T16:42:00.000Z' },
  { id: 'feedback-daily-3', venueId: 'venue-daily-table', name: '', contact: '', message: 'The QR menu was easy to use and payment was smooth.', createdAt: '2026-12-11T19:08:00.000Z' },
  { id: 'feedback-grand-1', venueId: 'venue-skylight-grand', name: 'Guest 402', contact: '', message: 'Room service arrived hot and earlier than expected. The service was very good.', createdAt: '2026-12-13T11:25:00.000Z' },
]

const initialSpaces = [
  ...[...Array(12)].map((_, index) => ({ id: `table-${String(index + 1).padStart(2, '0')}`, label: `Table ${String(index + 1).padStart(2, '0')}`, zone: index < 6 ? 'Garden' : 'Main Hall', type: 'table', occupied: [2, 4, 7, 9, 11].includes(index + 1) })),
  ...[...Array(10)].map((_, index) => ({ id: `room-${201 + index}`, label: `Room ${201 + index}`, zone: index < 5 ? 'East Wing' : 'West Wing', type: 'room', occupied: [204, 206, 209].includes(201 + index) })),
]

const baseState = () => ({
  venues: structuredClone(venues),
  items: venues.flatMap((venue) => menuSeed.map((item) => ({ ...structuredClone(item), id: `${venue.venueId}-${item.id}`, venueId: venue.venueId }))),
  orders: initialOrders.map((order) => ({ ...structuredClone(order), orderDate: localDate() })),
  feedback: structuredClone(initialFeedback),
  staff: venues.flatMap((venue) => staffSeed.map((person) => ({ ...structuredClone(person), id: `${venue.venueId}-${person.id}`, venueId: venue.venueId }))),
  spaces: venues.flatMap((venue) => initialSpaces.map((space) => ({ ...structuredClone(space), id: `${venue.venueId}-${space.id}`, venueId: venue.venueId }))),
})

let state
function loadState() {
  if (state) return state
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) {
      state = baseState()
    } else {
      const saved = JSON.parse(stored)
      const defaults = baseState()
      state = {
        ...defaults,
        ...saved,
        venues: defaults.venues.map((defaultVenue) => {
          const savedVenue = saved.venues?.find((entry) => entry.venueId === defaultVenue.venueId)
          return { ...defaultVenue, ...savedVenue }
        }),
        orders: (saved.orders || defaults.orders).map((order) => ({ ...order, orderDate: order.orderDate || localDate() })),
        feedback: saved.feedback || defaults.feedback,
      }
    }
  } catch (error) {
    console.error('Unable to load DineFlow admin data from localStorage.', error)
    state = baseState()
  }
  return state
}
function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}
function copy(value) {
  return structuredClone(value)
}
function update(mutator) {
  mutator(loadState())
  persist()
  return getSnapshot()
}

export function getSnapshot() {
  return copy(loadState())
}
export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
  } catch (error) {
    console.error('Unable to read DineFlow admin session.', error)
    return null
  }
}
export function login(email, password) {
  if (email.trim().toLowerCase() !== 'manager@dineflow.et' || password !== 'DineFlow2025!') {
    throw new Error('Invalid demo manager credentials.')
  }
  const session = {
    accessToken: `demo-${crypto.randomUUID()}`,
    user: { id: 'admin-001', name: 'Marta Bekele', email: 'manager@dineflow.et', role: ADMIN_ROLE },
    venueId: venues[0].venueId,
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return copy(session)
}
export function logout() {
  localStorage.removeItem(SESSION_KEY)
}
export function setActiveVenue(venueId) {
  if (!loadState().venues.some((venue) => venue.venueId === venueId)) throw new Error('Unknown venue.')
  const session = getSession()
  if (!session) throw new Error('An authenticated admin session is required.')
  const next = { ...session, venueId }
  localStorage.setItem(SESSION_KEY, JSON.stringify(next))
  return copy(next)
}
export function getActiveVenueId() {
  return getSession()?.venueId || venues[0].venueId
}
export function saveMenuItem(item, venueId) {
  return update((data) => {
    const normalized = { ...item, venueId, price: Number(item.price), prepMins: Number(item.prepMins) }
    if (item.id) {
      const exists = data.items.some((entry) => entry.id === item.id)
      data.items = exists
        ? data.items.map((entry) => entry.id === item.id ? normalized : entry)
        : [normalized, ...data.items]
    } else data.items.unshift({ ...normalized, id: `${venueId}-m-${crypto.randomUUID()}` })
  })
}
export function toggleMenuItem(id) {
  return update((data) => { data.items = data.items.map((item) => item.id === id ? { ...item, available: !item.available } : item) })
}
export function deleteMenuItem(id) {
  return update((data) => { data.items = data.items.filter((item) => item.id !== id) })
}
export function updateOrder(id, changes, { emitKitchenAlert = false } = {}) {
  return update((data) => {
    const updatedAt = new Date().toISOString()
    data.orders = data.orders.map((order) => order.id === id ? {
      ...order,
      ...changes,
      updatedAt,
      ...(emitKitchenAlert ? { kitchenAlert: { type: changes.status === 'CANCELLED' ? 'ORDER_CANCELLED' : 'ORDER_MODIFIED', createdAt: updatedAt } } : {}),
    } : order)
  })
}
export function replaceOrdersForVenue(venueId, orders) {
  return update((data) => {
    data.orders = [...data.orders.filter((order) => order.venueId !== venueId), ...orders]
  })
}
export function replaceMenuForVenue(venueId, items) {
  return update((data) => {
    data.items = [...data.items.filter((item) => item.venueId !== venueId), ...items]
  })
}
export function replaceFeedbackForVenue(venueId, feedback) {
  return update((data) => {
    data.feedback = [...data.feedback.filter((entry) => entry.venueId !== venueId), ...feedback]
  })
}
export function saveStaff(staffMember, venueId) {
  return update((data) => {
    const next = { ...staffMember, venueId }
    if (next.id) data.staff = data.staff.map((person) => person.id === next.id ? next : person)
    else data.staff.unshift({ ...next, id: `${venueId}-s-${crypto.randomUUID()}`, active: true })
  })
}
export function saveVenueSettings(venueId, changes) {
  return update((data) => { data.venues = data.venues.map((venue) => venue.venueId === venueId ? { ...venue, ...changes } : venue) })
}
export function getVenueSpaces(venueId) {
  return copy(loadState().spaces.filter((space) => space.venueId === venueId))
}

export const adminApiContract = {
  baseUrl: API_BASE_URL,
  role: ADMIN_ROLE,
  resources: ['/auth/session', '/venues', '/menu-items', '/orders', '/feedback', '/staff', '/reports'],
  venueFields: ['venueId', 'venueName', 'type', 'taxRate', 'serviceCharge', 'currency', 'slaMinutes', 'criticalSlaMinutes', 'kdsRequiresShift', 'shiftTimes'],
  orderStatuses: ['SENT_TO_KITCHEN', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'],
  orderFields: ['id', 'venueId', 'customer', 'type', 'location', 'zone', 'source', 'status', 'payment', 'total', 'items', 'orderDate', 'createdAt', 'updatedAt', 'kitchenAlert'],
  feedbackFields: ['id', 'venueId', 'name', 'contact', 'message', 'createdAt'],
  menuFields: ['id', 'venueId', 'nameEn', 'nameAm', 'category', 'price', 'station', 'prepMins', 'available', 'imageUrl'],
  staffFields: ['id', 'venueId', 'name', 'role', 'station', 'shift', 'active'],
  spaceFields: ['id', 'venueId', 'label', 'zone', 'type', 'occupied'],
}
