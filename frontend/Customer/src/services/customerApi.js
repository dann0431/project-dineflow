const STORAGE_KEY = 'dineflow-customer-state-v1';
const AUTH_STORAGE_KEY = 'dineflow-customer-auth-v1';
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://project-dineflow.onrender.com';
export const TAX_RATE = 0.15;
export const SERVICE_RATE = 0.10;

const categories = [
  { id: 'traditional', labelKey: 'traditional' },
  { id: 'grill', labelKey: 'grill' },
  { id: 'mains', labelKey: 'mains' },
  { id: 'drinks', labelKey: 'drinks' },
  { id: 'desserts', labelKey: 'desserts' },
];

const menu = [
  { id: 'td-01', venueId: 'venue-daily-table', category: 'traditional', name: 'Doro Wat & Injera', nameAm: 'ዶሮ ወጥ ከእንጀራ', description: 'Slow-simmered chicken, berbere, egg, and soft injera.', ingredients: 'chicken, egg, berbere, teff', price: 520, prepMins: 25, allergies: ['Egg'], station: 'HOT_LINE', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'td-02', venueId: 'venue-daily-table', category: 'traditional', name: 'Veggie Bayenetu', nameAm: 'የጾም በያይነት', description: 'A colorful spread of five seasonal vegan favorites.', ingredients: 'chickpeas, lentils, greens, teff', price: 410, prepMins: 18, allergies: [], station: 'COLD_PREP', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'td-03', venueId: 'venue-daily-table', category: 'grill', name: 'Awaze Tibs', nameAm: 'አዋዜ ጥብስ', description: 'Sizzling beef with awaze, rosemary, and onions.', ingredients: 'beef, awaze, onion, rosemary', price: 640, prepMins: 20, allergies: ['Mustard'], station: 'GRILL', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'td-04', venueId: 'venue-daily-table', category: 'mains', name: 'Kitfo Special', nameAm: 'ልዩ ክትፎ', description: 'Hand-minced beef, mitmita, and house ayib.', ingredients: 'beef, mitmita, butter, cheese', price: 690, prepMins: 15, allergies: ['Dairy'], station: 'COLD_PREP', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'td-05', venueId: 'venue-daily-table', category: 'drinks', name: 'Fresh Guava Juice', nameAm: 'ትኩስ ጓቫ ጭማቂ', description: 'Fresh-pressed guava with a hint of lime.', ingredients: 'guava, lime', price: 140, prepMins: 5, allergies: [], station: 'BAR', image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=800&q=85', outOfStock: true },
  { id: 'td-06', venueId: 'venue-daily-table', category: 'desserts', name: 'Honey Tej Cake', nameAm: 'የጠጅ ኬክ', description: 'Golden honey cake with a delicate tej glaze.', ingredients: 'honey, wheat, butter', price: 210, prepMins: 8, allergies: ['Gluten', 'Dairy'], station: 'PASTRY', image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'sg-01', venueId: 'venue-skylight-grand', category: 'traditional', name: 'Skylight Beyaynetu', nameAm: 'ስካይላይት በያይነት', description: 'A refined selection of Ethiopian fasting dishes.', ingredients: 'lentils, chickpeas, teff, vegetables', price: 580, prepMins: 20, allergies: [], station: 'HOT_LINE', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'sg-02', venueId: 'venue-skylight-grand', category: 'grill', name: 'Grand Hotel Mixed Grill', nameAm: 'የሆቴሉ ልዩ ጥብስ', description: 'Chef’s selection of grilled beef, chicken, and vegetables.', ingredients: 'beef, chicken, pepper, onion', price: 980, prepMins: 28, allergies: [], station: 'GRILL', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'sg-03', venueId: 'venue-skylight-grand', category: 'mains', name: 'Herb Butter Salmon', nameAm: 'ሳልሞን ከቅቤ ጋር', description: 'Pan-seared salmon, herb butter, and seasonal sides.', ingredients: 'salmon, butter, herbs, potato', price: 1250, prepMins: 24, allergies: ['Fish', 'Dairy'], station: 'HOT_LINE', image: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'sg-04', venueId: 'venue-skylight-grand', category: 'drinks', name: 'Signature Macchiato', nameAm: 'ልዩ ማኪያቶ', description: 'Ethiopian espresso layered with silky steamed milk.', ingredients: 'coffee, milk', price: 180, prepMins: 6, allergies: ['Dairy'], station: 'BAR', image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=85', outOfStock: false },
  { id: 'sg-05', venueId: 'venue-skylight-grand', category: 'desserts', name: 'Chocolate Torte', nameAm: 'ቸኮሌት ቶርት', description: 'Decadent dark chocolate with a berry compote.', ingredients: 'chocolate, wheat, egg, berries', price: 390, prepMins: 10, allergies: ['Gluten', 'Egg', 'Dairy'], station: 'PASTRY', image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=85', outOfStock: false },
];

export const seedVenues = [
  { id: 'venue-daily-table', name: 'The Daily Table', type: 'restaurant', open: true, serviceCharge: true, vatRate: TAX_RATE, serviceChargeRate: SERVICE_RATE, address: 'Bole, Addis Ababa', rating: 4.8, hours: 'Open until 10:00 PM' },
  { id: 'venue-skylight-grand', name: 'Skylight Grand Hotel', type: 'hotel', open: true, serviceCharge: true, vatRate: TAX_RATE, serviceChargeRate: SERVICE_RATE, address: 'Airport Road, Addis Ababa', rating: 4.9, hours: 'Open 24 hours' },
  { id: 'venue-closed-demo', name: 'Garden Terrace (Closed)', type: 'restaurant', open: false, serviceCharge: true, vatRate: TAX_RATE, serviceChargeRate: SERVICE_RATE, address: 'Old Airport, Addis Ababa', rating: 4.6, hours: 'Opens tomorrow' },
];

const initialState = {
  cart: [],
  orders: [],
  feedback: [],
  profile: { name: 'Guest', email: '', phone: '', dietaryNotes: '' },
  requests: [],
};

function readState() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return initialState;
    const parsed = JSON.parse(stored);
    return {
      ...initialState,
      ...parsed,
      profile: { ...initialState.profile, ...parsed.profile },
    };
  } catch (error) {
    console.warn('Could not read saved customer data; starting with an empty session.', error);
    return initialState;
  }
}

let state = readState();
const listeners = new Set();

function commit(nextState) {
  state = typeof nextState === 'function' ? nextState(state) : nextState;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('Could not persist customer data to this device.', error);
  }
  listeners.forEach((listener) => listener());
  return state;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot() {
  return state;
}

export function getAuthSession() {
  try {
    const stored = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored);
    const token = session?.accessToken || session?.token;
    if (!token || !session.user) return null;
    return { ...session, token, accessToken: token };
  } catch (error) {
    console.warn('Could not read the saved customer login session.', error);
    return null;
  }
}

export function saveAuthSession(session) {
  const token = session?.accessToken || session?.token;
  if (!token || !session.user || typeof session.user !== 'object') {
    throw new Error('The server returned an invalid login response.');
  }
  const saved = { token, accessToken: token, user: session.user };
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(saved));
  return saved;
}

export function clearAuthSession() {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}

export const venues = seedVenues;
export const foodCategories = categories;
export const menuItems = menu;
export const occupiedTables = ['04', '09'];

export function getApiVenueId(venueId) {
  const parsed = Number(venueId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function getVenueMenu(venueId, apiItems = null) {
  const localItems = menu.filter((item) => item.venueId === venueId);
  if (!Array.isArray(apiItems)) return localItems;

  const venueIndex = venues.findIndex((venue) => venue.id === venueId);
  const matchingItems = apiItems.filter((item) => Number(item.venue_id) === venueIndex + 1);
  if (!matchingItems.length) return localItems;

  const categoryIds = {
    traditional: 'traditional',
    grill: 'grill',
    main: 'mains',
    mains: 'mains',
    drink: 'drinks',
    drinks: 'drinks',
    dessert: 'desserts',
    desserts: 'desserts',
  };
  return matchingItems.map((item) => {
    const fallback = menu.find((dish) => dish.name.toLowerCase() === String(item.name || '').toLowerCase());
    const category = String(item.category || '').toLowerCase();
    const price = Number(item.price_etb);
    return {
      ...fallback,
      id: String(item.id),
      venueId,
      name: item.name,
      nameAm: fallback?.nameAm || item.name,
      description: fallback?.description || '',
      ingredients: fallback?.ingredients || '',
      category: categoryIds[category] || fallback?.category || 'mains',
      price: Number.isFinite(price) ? price : fallback?.price || 0,
      prepMins: fallback?.prepMins || 15,
      allergies: fallback?.allergies || [],
      station: String(item.station || fallback?.station || 'HOT_LINE').toUpperCase().replace(/[\s-]+/g, '_'),
      image: fallback?.image || menu[0].image,
      image_url: typeof item.image_url === 'string' ? item.image_url.trim() : '',
      outOfStock: item.available === false || item.available === 'false',
    };
  });
}

export function getTotals(cart, venue, orderType = 'TAKEAWAY') {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const vat = Math.round(subtotal * (venue?.vatRate ?? TAX_RATE));
  const serviceApplies = ['DINE_IN', 'ROOM_SERVICE'].includes(orderType);
  const service = venue?.serviceCharge && serviceApplies ? Math.round(subtotal * (venue.serviceChargeRate ?? SERVICE_RATE)) : 0;
  return { subtotal, vat, service, total: subtotal + vat + service };
}

export function setCart(cart) {
  return commit((current) => ({ ...current, cart }));
}

export function addToCart(item, venueId) {
  return commit((current) => {
    const existing = current.cart.find((line) => line.id === item.id && line.venueId === venueId);
    const cart = existing
      ? current.cart.map((line) => line.id === item.id && line.venueId === venueId ? { ...line, quantity: line.quantity + 1 } : line)
      : [...current.cart, { ...item, venueId, quantity: 1, note: '' }];
    return { ...current, cart };
  });
}

export function updateCartItem(itemId, patch, venueId) {
  return commit((current) => ({
    ...current,
    cart: current.cart.map((item) => item.id === itemId && (!venueId || item.venueId === venueId) ? { ...item, ...patch } : item),
  }));
}

export function removeFromCart(itemId, venueId) {
  return commit((current) => ({ ...current, cart: current.cart.filter((item) => !(item.id === itemId && item.venueId === venueId)) }));
}

export function clearCart() {
  return commit((current) => ({ ...current, cart: [] }));
}

export function saveProfile(profile) {
  return commit((current) => ({ ...current, profile: { ...current.profile, ...profile } }));
}

export function createOrder({ venue, cart, location, paymentMethod, paymentStatus, customer, id }) {
  const totals = getTotals(cart, venue, location.orderType);
  const order = {
    id: id || `DF-${Date.now().toString().slice(-7)}`,
    venueId: venue.id,
    venueName: venue.name,
    items: cart.map(({ id, name, nameAm, price, quantity, note, station }) => ({ id, name, nameAm, price, quantity, note, station })),
    location: {
      orderType: location.orderType,
      venueId: venue.id,
      zone: location.zone || '',
      tableNumber: location.tableNumber || '',
      seatNumber: location.seatNumber || '',
      roomNumber: location.roomNumber || '',
      locationNote: location.locationNote || '',
      pickupTime: location.pickupTime || '',
      pickupReference: location.pickupReference || '',
    },
    ...totals,
    status: 'SENT_TO_KITCHEN',
    paymentStatus,
    paymentMethod,
    customer: customer || state.profile,
    createdAt: new Date().toISOString(),
    alerts: [],
  };
  commit((current) => ({ ...current, orders: [order, ...current.orders], cart: [] }));
  return order;
}

export function updateOrder(orderId, changes) {
  let updated;
  commit((current) => ({
    ...current,
    orders: current.orders.map((order) => {
      if (order.id !== orderId) return order;
      updated = { ...order, ...changes, updatedAt: new Date().toISOString() };
      return updated;
    }),
  }));
  return updated;
}

export function modifyOrder(orderId, items) {
  const currentOrder = state.orders.find((order) => order.id === orderId);
  if (!currentOrder || currentOrder.status !== 'SENT_TO_KITCHEN') {
    throw new Error('Orders can only be modified before preparation starts.');
  }
  const venue = venues.find((item) => item.id === currentOrder.venueId);
  const totals = getTotals(items, venue, currentOrder.location.orderType);
  return updateOrder(orderId, {
    items: items.map(({ id, name, nameAm, price, quantity, note, station }) => ({ id, name, nameAm, price, quantity, note, station })),
    ...totals,
    alerts: [...currentOrder.alerts, { type: 'MODIFIED', createdAt: new Date().toISOString() }],
  });
}

export function cancelOrder(orderId) {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order || order.status !== 'SENT_TO_KITCHEN') {
    throw new Error('Orders can only be cancelled before preparation starts.');
  }
  return updateOrder(orderId, {
    status: 'CANCELLED',
    refundStatus: order.paymentStatus === 'PAID' ? 'REFUND_INITIATED' : 'NOT_REQUIRED',
    alerts: [...order.alerts, { type: 'CANCELLED', createdAt: new Date().toISOString() }],
  });
}

export function submitFeedback(feedback) {
  const entry = { ...feedback, id: `FB-${Date.now()}`, createdAt: new Date().toISOString() };
  commit((current) => ({ ...current, feedback: [entry, ...current.feedback] }));
  return entry;
}

export function requestVenueAction(orderId, action) {
  const request = { id: `REQ-${Date.now()}`, orderId, action, createdAt: new Date().toISOString() };
  commit((current) => ({ ...current, requests: [request, ...current.requests] }));
  return request;
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const token = getAuthSession()?.token;
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const payload = await response.json();
    const message = typeof payload.error === 'string' && payload.error.trim()
      ? payload.error
      : `DineFlow API request failed (${response.status}).`;
    throw new Error(message);
  }
  return response.status === 204 ? null : response.json();
}

export const restApi = {
  loginCustomer: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  registerCustomer: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload }),
  getVenues: () => apiRequest('/api/venues'),
  getMenu: () => apiRequest('/api/menu'),
  getCustomerOrders: () => apiRequest('/api/orders/my'),
  createCustomerOrder: (payload) => apiRequest('/api/orders', { method: 'POST', body: payload }),
  modifyCustomerOrder: (orderId, payload) => apiRequest(`/api/customer/orders/${encodeURIComponent(orderId)}`, { method: 'PATCH', body: payload }),
  cancelCustomerOrder: (orderId) => apiRequest(`/api/customer/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' }),
  createCustomerFeedback: (payload) => apiRequest('/api/feedback', { method: 'POST', body: payload }),
  createVenueRequest: (payload) => apiRequest('/api/customer/venue-requests', { method: 'POST', body: payload }),
};
