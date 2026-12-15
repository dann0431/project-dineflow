const STORAGE_KEY = 'dineflow-super-admin-data-v1';
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
let idSequence = 0;

function createId(prefix) {
  idSequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSequence.toString(36)}`;
}

const today = new Date();
const dateOffset = (days) => {
  const date = new Date(today);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

const seedData = () => ({
  venues: [
    { id: 'venue-daily-table', venueId: 'venue-daily-table', name: 'The Daily Table', type: 'Restaurant', initials: 'DT', owner: 'Mekdes Abebe', ownerEmail: 'mekdes@dailytable.et', adminName: 'Mekdes Abebe', adminEmail: 'admin@dailytable.et', phone: '+251 911 234 567', country: 'Ethiopia', city: 'Addis Ababa', location: 'Bole, Addis Ababa', plan: 'Standard', fee: 2499, billingCycle: 'Monthly', status: 'Active', registered: dateOffset(-138), nextPayment: dateOffset(9), users: 18, orders: 1240, orderValue: 248600, staffActivity: 86, adminLogins: 24, demo: true },
    { id: 'venue-skylight-grand', venueId: 'venue-skylight-grand', name: 'Skylight Grand Hotel', type: 'Hotel', initials: 'SG', owner: 'Dawit Bekele', ownerEmail: 'dawit@skylight.et', adminName: 'Dawit Bekele', adminEmail: 'admin@skylight.et', phone: '+251 911 987 654', country: 'Ethiopia', city: 'Addis Ababa', location: 'Airport Road, Addis Ababa', plan: 'Enterprise', fee: 5999, billingCycle: 'Annual', status: 'Active', registered: dateOffset(-213), nextPayment: dateOffset(17), users: 42, orders: 2870, orderValue: 920400, staffActivity: 94, adminLogins: 29, demo: true },
    { id: 'venue-copper-kettle', venueId: 'venue-copper-kettle', name: 'Copper Kettle Café', type: 'Restaurant', initials: 'CK', owner: 'Sara Tadesse', ownerEmail: 'sara@copperkettle.et', adminName: 'Sara Tadesse', adminEmail: 'admin@copperkettle.et', phone: '+251 922 444 110', country: 'Ethiopia', city: 'Adama', location: 'Main Road, Adama', plan: 'Basic', fee: 999, billingCycle: 'Monthly', status: 'Trial', registered: dateOffset(-20), nextPayment: dateOffset(6), users: 8, orders: 330, orderValue: 78200, staffActivity: 51, adminLogins: 13, demo: true },
    { id: 'venue-lakeview', venueId: 'venue-lakeview', name: 'Lakeview Bistro', type: 'Restaurant', initials: 'LB', owner: 'Yonas Girma', ownerEmail: 'yonas@lakeview.et', adminName: 'Yonas Girma', adminEmail: 'admin@lakeview.et', phone: '+251 911 604 322', country: 'Ethiopia', city: 'Bahir Dar', location: 'Lake Tana Avenue, Bahir Dar', plan: 'Standard', fee: 2499, billingCycle: 'Monthly', status: 'Suspended', registered: dateOffset(-82), nextPayment: dateOffset(-4), users: 12, orders: 560, orderValue: 105000, staffActivity: 12, adminLogins: 5, demo: true }
  ],
  adminUsers: [
    { id: 'admin-daily-table', venueId: 'venue-daily-table', name: 'Mekdes Abebe', email: 'admin@dailytable.et', role: 'Restaurant/Hotel Admin', status: 'Active' },
    { id: 'admin-skylight-grand', venueId: 'venue-skylight-grand', name: 'Dawit Bekele', email: 'admin@skylight.et', role: 'Restaurant/Hotel Admin', status: 'Active' },
    { id: 'admin-copper-kettle', venueId: 'venue-copper-kettle', name: 'Sara Tadesse', email: 'admin@copperkettle.et', role: 'Restaurant/Hotel Admin', status: 'Active' },
    { id: 'admin-lakeview', venueId: 'venue-lakeview', name: 'Yonas Girma', email: 'admin@lakeview.et', role: 'Restaurant/Hotel Admin', status: 'Suspended' }
  ],
  plans: [
    { id: 'basic', name: 'Basic', monthly: 999, annual: 9990, trialDays: 14, staffLimit: 10, adminLimit: 1, modules: 'Menu, Orders', analytics: false, support: 'Email', active: true },
    { id: 'standard', name: 'Standard', monthly: 2499, annual: 24990, trialDays: 14, staffLimit: 35, adminLimit: 3, modules: 'Menu, Orders, POS', analytics: true, support: 'Priority', active: true },
    { id: 'enterprise', name: 'Enterprise', monthly: 5999, annual: 59990, trialDays: 30, staffLimit: 150, adminLimit: 10, modules: 'All modules', analytics: true, support: 'Dedicated', active: true }
  ],
  subscriptions: [
    { id: 'sub-daily-table', venueId: 'venue-daily-table', plan: 'Standard', cycle: 'Monthly', status: 'Active', start: dateOffset(-138), nextPayment: dateOffset(9), fee: 2499 },
    { id: 'sub-skylight', venueId: 'venue-skylight-grand', plan: 'Enterprise', cycle: 'Annual', status: 'Active', start: dateOffset(-213), nextPayment: dateOffset(17), fee: 5999 },
    { id: 'sub-copper', venueId: 'venue-copper-kettle', plan: 'Basic', cycle: 'Monthly', status: 'Trial', start: dateOffset(-20), nextPayment: dateOffset(6), fee: 999 },
    { id: 'sub-lakeview', venueId: 'venue-lakeview', plan: 'Standard', cycle: 'Monthly', status: 'Suspended', start: dateOffset(-82), nextPayment: dateOffset(-4), fee: 2499 }
  ],
  payments: [
    { id: 'pay-1042', venueId: 'venue-daily-table', amount: 2499, method: 'Telebirr', status: 'Paid', date: dateOffset(-21), invoice: 'INV-2026-1042' },
    { id: 'pay-1038', venueId: 'venue-skylight-grand', amount: 5999, method: 'Bank Transfer', status: 'Paid', date: dateOffset(-30), invoice: 'INV-2026-1038' },
    { id: 'pay-1031', venueId: 'venue-copper-kettle', amount: 999, method: 'Chapa', status: 'Pending', date: dateOffset(-2), invoice: 'INV-2026-1031' },
    { id: 'pay-1020', venueId: 'venue-lakeview', amount: 2499, method: 'CBE Birr', status: 'Overdue', date: dateOffset(-34), invoice: 'INV-2026-1020' }
  ],
  tickets: [
    { id: 'TKT-2048', venueId: 'venue-daily-table', subject: 'POS terminal disconnects at checkout', from: 'Mekdes Abebe', category: 'Technical', priority: 'High', status: 'Open', assignee: 'Alex Morgan', updated: dateOffset(0), messages: [{ author: 'Mekdes Abebe', text: 'Our POS terminal has disconnected twice during checkout this morning.', date: 'Today, 9:42 AM', private: false }] },
    { id: 'TKT-2045', venueId: 'venue-skylight-grand', subject: 'Request: add a second admin account', from: 'Dawit Bekele', category: 'Account', priority: 'Medium', status: 'In Progress', assignee: 'Alex Morgan', updated: dateOffset(-1), messages: [{ author: 'Dawit Bekele', text: 'We need to add another admin for the night team.', date: 'Yesterday, 3:18 PM', private: false }] },
    { id: 'TKT-2039', venueId: 'venue-lakeview', subject: 'Invoice payment confirmation', from: 'Yonas Girma', category: 'Billing', priority: 'Low', status: 'Waiting for Restaurant', assignee: 'Unassigned', updated: dateOffset(-2), messages: [{ author: 'Yonas Girma', text: 'I sent the payment and attached the receipt.', date: 'Dec 6, 11:20 AM', private: false }] },
    { id: 'TKT-2032', venueId: 'venue-copper-kettle', subject: 'Menu import completed successfully', from: 'Sara Tadesse', category: 'Feedback', priority: 'Low', status: 'Resolved', assignee: 'Alex Morgan', updated: dateOffset(-5), messages: [{ author: 'Sara Tadesse', text: 'Thanks for your help with the menu import!', date: 'Dec 3, 10:15 AM', private: false }] }
  ],
  notifications: [
    { id: 'ntf-1', title: 'Payment received', body: 'The Daily Table paid ETB 2,499.', time: '12 min ago', read: false, type: 'payment' },
    { id: 'ntf-2', title: 'New support ticket', body: 'POS terminal disconnects at checkout.', time: '48 min ago', read: false, type: 'ticket' },
    { id: 'ntf-3', title: 'Venue trial ending soon', body: 'Copper Kettle Café trial ends in 6 days.', time: '2 hours ago', read: false, type: 'alert' }
  ],
  audit: [
    { id: 'AUD-1009', action: 'Payment recorded', target: 'The Daily Table', actor: 'Alex Morgan', date: dateOffset(0), time: '09:36 AM', detail: 'Telebirr · ETB 2,499' },
    { id: 'AUD-1008', action: 'Support ticket updated', target: 'TKT-2045', actor: 'Alex Morgan', date: dateOffset(-1), time: '04:12 PM', detail: 'Status changed to In Progress' },
    { id: 'AUD-1007', action: 'Venue suspended', target: 'Lakeview Bistro', actor: 'Alex Morgan', date: dateOffset(-2), time: '11:28 AM', detail: 'Overdue invoice INV-2026-1020' },
    { id: 'AUD-1006', action: 'Venue registered', target: 'Copper Kettle Café', actor: 'Alex Morgan', date: dateOffset(-20), time: '10:03 AM', detail: 'Basic plan · Trial' }
  ],
  settings: { currency: 'ETB', timezone: 'Africa/Addis_Ababa', gracePeriod: 7, reminderDays: '7, 3, 1', density: 'Comfortable', notifications: true, scoreWeights: { orders: 40, value: 30, staff: 20, logins: 10 }, thresholds: { high: 75, growing: 45, low: 20 } },
});

function readData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    const stored = JSON.parse(saved);
    if (!stored || !Array.isArray(stored.venues)) throw new Error('Stored venue data has an invalid shape.');
    if (!Array.isArray(stored.adminUsers)) {
      stored.adminUsers = stored.venues.map((venue) => ({
        id: `admin-${venue.id}`,
        venueId: venue.id,
        name: venue.adminName,
        email: venue.adminEmail,
        role: 'Restaurant/Hotel Admin',
        status: venue.status
      }));
    }
    return stored;
  } catch (error) {
    console.warn('Unable to read saved DineFlow data; loading demo records.', error);
    return null;
  }
}

let data = readData() || seedData();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Unable to persist DineFlow data.', error);
    throw new Error('Your browser could not save this update. Check local storage availability.');
  }
}

export function getData() {
  return structuredClone(data);
}

export function subscribe(listener) {
  window.addEventListener('dineflow-data-updated', listener);
  const handleStorage = (event) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener('dineflow-data-updated', listener);
    window.removeEventListener('storage', handleStorage);
  };
}

function notify() {
  persist();
  window.dispatchEvent(new Event('dineflow-data-updated'));
}

function addAudit(action, target, detail = '') {
  data.audit.unshift({ id: createId('AUD'), action, target, actor: 'Alex Morgan', date: dateOffset(0), time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), detail });
}

function addNotification(title, body, type = 'activity') {
  if (!data.settings.notifications) return;
  data.notifications.unshift({ id: createId('ntf'), title, body, time: 'Just now', read: false, type });
}

export function createVenue(form) {
  const emails = [form.adminEmail, form.ownerEmail].map((email) => email.toLowerCase());
  const duplicate = data.venues.some((venue) => emails.includes(venue.adminEmail.toLowerCase()) || emails.includes(venue.ownerEmail.toLowerCase()));
  if (duplicate) throw new Error('An account already uses that owner or admin email.');
  const id = createId('venue');
  const plan = data.plans.find((item) => item.name === form.plan);
  const venue = {
    id, venueId: id, name: form.name, type: form.type, initials: (form.logoInitials || form.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('')).toUpperCase(), logoUrl: form.logoUrl || '',
    owner: form.ownerName, ownerEmail: form.ownerEmail, ownerPhone: form.ownerPhone, adminName: form.adminName, adminEmail: form.adminEmail, phone: form.phone, contactEmail: form.contactEmail,
    description: form.description, country: form.country, city: form.city, location: form.location, plan: form.plan, fee: plan ? (form.billingCycle === 'Annual' ? plan.annual : plan.monthly) : 0,
    billingCycle: form.billingCycle, status: form.paymentStatus === 'Paid' ? 'Active' : 'Trial',
    tin_number: form.tin_number || '',
    license_number: form.license_number || '',
    verification_status: form.verification_status || 'pending',
    verified_at: form.verified_at || (form.verification_status === 'verified' ? new Date().toISOString() : null),
    registered: new Date().toISOString().slice(0, 10), nextPayment: form.expirationDate, users: 1, orders: 0, orderValue: 0, staffActivity: 0, adminLogins: 0, demo: false
  };
  data.venues.unshift(venue);
  data.adminUsers.unshift({ id: createId('user'), venueId: id, name: venue.adminName, email: venue.adminEmail, role: 'Restaurant/Hotel Admin', status: venue.status, credentialState: 'Temporary password issued' });
  data.subscriptions.unshift({ id: `sub-${id}`, venueId: id, plan: venue.plan, cycle: venue.billingCycle, status: venue.status, start: form.startDate, nextPayment: venue.nextPayment, fee: venue.fee });
  const paymentId = createId('pay');
  const invoiceId = `INV-${new Date().getFullYear()}-${paymentId.split('-').slice(1).join('').toUpperCase()}`;
  if (form.paymentStatus === 'Paid') {
    data.payments.unshift({ id: paymentId, venueId: id, amount: venue.fee, method: 'Bank Transfer', status: 'Paid', date: new Date().toISOString().slice(0, 10), invoice: invoiceId });
    addAudit('Initial payment recorded', venue.name, `Bank Transfer · ETB ${venue.fee.toLocaleString()}`);
  } else {
    data.payments.unshift({ id: paymentId, venueId: id, amount: venue.fee, method: 'Bank Transfer', status: 'Pending', date: new Date().toISOString().slice(0, 10), invoice: invoiceId });
  }
  addAudit('Venue registered', venue.name, `${venue.plan} plan · ${venue.status}`);
  addNotification('New venue registered', `${venue.name} joined on the ${venue.plan} plan.`, 'venue');
  notify();
  return venue;
}

export function updateVenue(id, changes) {
  const venue = data.venues.find((item) => item.id === id);
  if (!venue) throw new Error('Venue could not be found.');
  if (changes.adminEmail) {
    const updatedEmail = changes.adminEmail.toLowerCase();
    const duplicate = data.venues.some((item) => item.id !== id && [item.adminEmail, item.ownerEmail].some((email) => email.toLowerCase() === updatedEmail));
    if (duplicate) throw new Error('That admin email is already used by another venue.');
  }
  const previousVerifiedAt = venue.verified_at;
  Object.assign(venue, changes);
  if (changes.verification_status === 'verified') {
    venue.verified_at = changes.verified_at || previousVerifiedAt || new Date().toISOString();
  }
  const adminUser = data.adminUsers.find((item) => item.venueId === id);
  if (adminUser) Object.assign(adminUser, { name: venue.adminName, email: venue.adminEmail });
  if (changes.plan || changes.billingCycle) {
    const plan = data.plans.find((item) => item.name === venue.plan);
    if (plan) venue.fee = venue.billingCycle === 'Annual' ? plan.annual : plan.monthly;
    const subscription = data.subscriptions.find((item) => item.venueId === id);
    if (subscription) Object.assign(subscription, { plan: venue.plan, cycle: venue.billingCycle, fee: venue.fee });
  }
  addAudit('Venue updated', venue.name, Object.keys(changes).join(', '));
  notify();
}

export function setVenueStatus(id, status) {
  const venue = data.venues.find((item) => item.id === id);
  if (!venue) throw new Error('Venue could not be found.');
  venue.status = status;
  const adminUser = data.adminUsers.find((item) => item.venueId === id);
  if (adminUser) adminUser.status = status;
  const subscription = data.subscriptions.find((item) => item.venueId === id);
  if (subscription) subscription.status = status;
  addAudit(status === 'Suspended' ? 'Venue suspended' : 'Venue reactivated', venue.name);
  addNotification(`Venue ${status.toLowerCase()}`, `${venue.name} is now ${status.toLowerCase()}.`, 'venue');
  notify();
}

export function updateSubscriptionStatus(id, status) {
  const venue = data.venues.find((item) => item.id === id);
  const subscription = data.subscriptions.find((item) => item.venueId === id);
  if (!venue || !subscription) throw new Error('Subscription could not be found.');
  subscription.status = status;
  venue.status = status === 'Cancelled' ? 'Suspended' : 'Active';
  const adminUser = data.adminUsers.find((item) => item.venueId === id);
  if (adminUser) adminUser.status = venue.status;
  addAudit(status === 'Cancelled' ? 'Subscription cancelled' : 'Subscription renewed', venue.name, `Status: ${status}`);
  addNotification(status === 'Cancelled' ? 'Subscription cancelled' : 'Subscription updated', `${venue.name} subscription is ${status.toLowerCase()}.`, 'billing');
  notify();
}

export function deleteVenue(id) {
  const venue = data.venues.find((item) => item.id === id);
  if (!venue) throw new Error('Venue could not be found.');
  data.venues = data.venues.filter((item) => item.id !== id);
  data.adminUsers = data.adminUsers.filter((item) => item.venueId !== id);
  data.subscriptions = data.subscriptions.filter((item) => item.venueId !== id);
  addAudit('Venue deleted', venue.name, 'Tenant and subscription records removed');
  notify();
}

export function recordPayment(venueId, amount, method) {
  const venue = data.venues.find((item) => item.id === venueId);
  if (!venue) throw new Error('Venue could not be found.');
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) throw new Error('Payment amount must be greater than zero.');
  if (!['Cash', 'Bank Transfer', 'Telebirr', 'CBE Birr', 'Chapa'].includes(method)) throw new Error('Choose a supported payment method.');
  const id = createId('pay');
  data.payments.unshift({ id, venueId, amount: Number(amount), method, status: 'Paid', date: new Date().toISOString().slice(0, 10), invoice: `INV-${new Date().getFullYear()}-${id.split('-').slice(1).join('').toUpperCase()}` });
  const scheduledRenewal = new Date(`${venue.nextPayment}T00:00:00`);
  const renewalBase = scheduledRenewal > new Date() ? scheduledRenewal : new Date();
  renewalBase.setDate(renewalBase.getDate() + (venue.billingCycle === 'Annual' ? 365 : 30));
  venue.nextPayment = renewalBase.toISOString().slice(0, 10);
  const subscription = data.subscriptions.find((item) => item.venueId === venueId);
  if (subscription) subscription.nextPayment = venue.nextPayment;
  if (venue.status === 'Suspended' || venue.status === 'Trial') setVenueStatus(venueId, 'Active');
  addAudit('Payment recorded', venue.name, `${method} · ETB ${Number(amount).toLocaleString()}`);
  addNotification('Payment received', `${venue.name} paid ETB ${Number(amount).toLocaleString()}.`, 'payment');
  notify();
}

export function updateTicket(id, changes) {
  const ticket = data.tickets.find((item) => item.id === id);
  if (!ticket) throw new Error('Ticket could not be found.');
  Object.assign(ticket, changes, { updated: new Date().toISOString().slice(0, 10) });
  addAudit('Support ticket updated', ticket.id, `Status: ${ticket.status}`);
  if (ticket.status === 'Resolved') addNotification('Ticket resolved', `${ticket.id} · ${ticket.subject}`, 'ticket');
  notify();
}

export function addTicketMessage(id, text, isPrivate = false) {
  const ticket = data.tickets.find((item) => item.id === id);
  if (!ticket) throw new Error('Ticket could not be found.');
  ticket.messages.push({ author: 'Alex Morgan', text, date: 'Just now', private: isPrivate });
  addAudit(isPrivate ? 'Internal note added' : 'Support reply sent', ticket.id);
  notify();
}

export function saveSettings(settings) {
  data.settings = { ...data.settings, ...settings };
  addAudit('Settings updated', 'Platform settings');
  notify();
}

export function savePlan(plan) {
  const existing = data.plans.find((item) => item.id === plan.id);
  if (existing) {
    const previousName = existing.name;
    Object.assign(existing, plan);
    data.venues.filter((venue) => venue.plan === previousName).forEach((venue) => {
      venue.plan = existing.name;
      venue.fee = venue.billingCycle === 'Annual' ? existing.annual : existing.monthly;
      const subscription = data.subscriptions.find((item) => item.venueId === venue.id);
      if (subscription) Object.assign(subscription, { plan: existing.name, fee: venue.fee });
    });
  } else data.plans.push({ ...plan, id: createId('plan') });
  addAudit(existing ? 'Subscription plan updated' : 'Subscription plan created', plan.name);
  notify();
}

export function deletePlan(id) {
  const plan = data.plans.find((item) => item.id === id);
  if (!plan) throw new Error('Plan could not be found.');
  if (data.venues.some((venue) => venue.plan === plan.name)) throw new Error('This plan is assigned to one or more venues. Change their plans before deleting it.');
  data.plans = data.plans.filter((item) => item.id !== id);
  addAudit('Subscription plan deleted', plan.name);
  notify();
}

export function markNotificationRead(id) {
  const notification = data.notifications.find((item) => item.id === id);
  if (notification) notification.read = true;
  notify();
}

export function markAllNotificationsRead() {
  data.notifications.forEach((notification) => { notification.read = true; });
  notify();
}

export function resetDemoData() {
  data = seedData();
  addAudit('Demo data reset', 'Platform', 'Seed records restored');
  notify();
}

export function resetAdminPassword(id) {
  const venue = data.venues.find((item) => item.id === id);
  if (!venue) throw new Error('Venue could not be found.');
  const adminUser = data.adminUsers.find((item) => item.venueId === id);
  if (adminUser) adminUser.credentialState = 'Reset requested';
  addAudit('Admin password reset', venue.name, venue.adminEmail);
  addNotification('Password reset requested', `Temporary password generated for ${venue.name}'s admin.`, 'security');
  notify();
  return `DF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function logAdminLogin() {
  addAudit('Super Admin login', 'Platform', 'Demo authentication');
  notify();
}
