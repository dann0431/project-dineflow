const listeners = new Set()
const emptyData = {
  venues: [],
  adminUsers: [],
  plans: [],
  subscriptions: [],
  payments: [],
  tickets: [],
  notifications: [],
  audit: [],
}

export function getData() {
  return structuredClone(emptyData)
}
export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function unavailable(resource) {
  throw new Error(`${resource} is not available from the live backend.`)
}
export const createVenue = () => unavailable('Venue creation')
export const updateVenue = () => unavailable('Venue updates')
export const setVenueStatus = () => unavailable('Venue status changes')
export const updateSubscriptionStatus = () => unavailable('Subscription updates')
export const deleteVenue = () => unavailable('Venue deletion')
export const recordPayment = () => unavailable('Billing')
export const updateTicket = () => unavailable('Support tickets')
export const addTicketMessage = () => unavailable('Support messaging')
export const saveSettings = () => unavailable('Platform settings')
export const savePlan = () => unavailable('Subscription plans')
export const deletePlan = () => unavailable('Subscription plans')
export const markNotificationRead = () => unavailable('Notifications')
export const markAllNotificationsRead = () => unavailable('Notifications')
export const resetDemoData = () => unavailable('Demo data reset')
export const resetAdminPassword = () => unavailable('Admin password reset')
