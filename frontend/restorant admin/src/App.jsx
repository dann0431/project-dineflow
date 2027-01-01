import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { SESSION_EXPIRED_EVENT } from './api.js'
import {
  Activity, ArrowUpRight, Bell, ChefHat, ChevronDown, ChevronLeft,
  ChevronRight, CircleDollarSign, Clock3, CookingPot, Download, Ellipsis, Eye,
  FileChartColumnIncreasing, LayoutDashboard, LogOut, MapPin, Package,
  Plus, Search, Settings, ShoppingBag, SlidersHorizontal, Sparkles, Users, Utensils, MessageSquare,
  X, Check, QrCode,
} from 'lucide-react'
import {
  deleteMenuItem, getActiveVenueId, getSession, getSnapshot, login, logout,
  mapApiFeedback, mapApiMenuItem, mapApiOrder, replaceFeedbackForVenue, replaceMenuForVenue,
  replaceOrdersForVenue, replaceVenues, replaceShiftsForVenue, replaceTablesForVenue, restaurantApi, saveMenuItem, saveStaff, saveVenueSettings,
  setActiveVenue, toggleMenuItem, updateOrder, getApiVenueId, KDS_STATIONS, getVenueSpaces,
} from './services/adminApi.js'
import { t } from './i18n/translations.js'

const money = (amount) => `ETB ${Number(amount || 0).toLocaleString('en-ET', { maximumFractionDigits: 0 })}`
const NEW_CATEGORY_OPTION = '__new_category__'
const stationKey = (station) => ({ 'Hot Kitchen': 'hotKitchen', Grill: 'grill', 'Cold & Bar': 'coldBar', 'Bakery & Injera': 'bakery' })[station] || station
const statusClass = (status) => status.toLowerCase().replaceAll('_', '-')
const statusKey = (status) => ({ WAITING_PAYMENT: 'statusAwaitingPayment', SENT_TO_KITCHEN: 'statusSent', PREPARING: 'statusPreparing', READY: 'statusReady', COMPLETED: 'statusCompleted', CANCELLED: 'statusCancelled' })[status]
const orderTypeKey = (type) => ({ 'Dine-In': 'dineIn', 'Room Service': 'roomService', Takeaway: 'takeaway' })[type]
const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function App() {
  const [session, setSession] = useState(getSession)
  const [data, setData] = useState(getSnapshot)
  const [activeVenueId, setActiveVenueId] = useState(getActiveVenueId)
  const [venuesLoaded, setVenuesLoaded] = useState(false)
  const [venueLoadMessage, setVenueLoadMessage] = useState('')
  const [language, setLanguage] = useState('EN')
  const [page, setPage] = useState('dashboard')
  const [notice, setNotice] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [modal, setModal] = useState(null)
  const [stockNotifications, setStockNotifications] = useState([])
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [dashboardDate, setDashboardDate] = useState(localDate)
  const [shifts, setShifts] = useState([])
  const tr = (key) => t(language, key)
  const venue = data.venues.find((entry) => entry.venueId === activeVenueId) || data.venues[0]
  const orders = data.orders.filter((order) => order.venueId === activeVenueId)
  const dashboardOrders = orders.filter((order) => (order.orderDate || localDate()) === dashboardDate)
  const notify = (message) => { setNotice(message); window.setTimeout(() => setNotice(''), 2800) }
  const refresh = () => setData(getSnapshot())

  useEffect(() => {
    const handleSessionExpired = () => setSession(null)
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [])

  useEffect(() => {
    if (!session) return undefined
    let active = true
    setVenuesLoaded(false)
    setVenueLoadMessage('')
    const apiVenueId = getApiVenueId(activeVenueId)
    const validApiVenueId = Number.isFinite(apiVenueId) && apiVenueId > 0
    const requests = [restaurantApi.getVenues()]
    if (validApiVenueId) {
      requests.push(
        restaurantApi.getOrders(apiVenueId),
        restaurantApi.getMenu(apiVenueId),
        restaurantApi.getShifts(apiVenueId),
        restaurantApi.getFeedback(apiVenueId),
        restaurantApi.getTables(apiVenueId),
      )
    }
    Promise.allSettled(requests).then((results) => {
      if (!active) return
      const failures = []
      const [venuesResult, ...scopedResults] = results
      if (venuesResult.status === 'fulfilled') {
        const userVenueId = session.user?.venue_id ?? session.user?.venueId ?? session.venueId
        const assignedVenueId = userVenueId == null ? '' : String(userVenueId)
        const venueRows = Array.isArray(venuesResult.value) ? venuesResult.value : []
        const availableVenues = assignedVenueId
          ? venueRows.filter((entry) => String(entry.id) === assignedVenueId)
          : []
        replaceVenues(availableVenues)
        const savedVenueId = String(getActiveVenueId())
        const availableVenue = availableVenues.some((entry) => String(entry.venueId) === savedVenueId)
          ? savedVenueId
          : availableVenues[0]?.venueId
        if (availableVenue && availableVenue !== activeVenueId) setActiveVenueId(availableVenue)
        if (!availableVenues.length) {
          const message = venueRows.length ? 'No venue is assigned to this admin account.' : 'The venues endpoint returned no venues.'
          failures.push(message)
          setVenueLoadMessage(message)
        }
      } else {
        failures.push(venuesResult.reason.message)
        setVenueLoadMessage(`Unable to load assigned venue: ${venuesResult.reason.message}`)
      }
      setVenuesLoaded(true)
      if (validApiVenueId) {
        const [ordersResult, menuResult, shiftsResult, feedbackResult, tablesResult] = scopedResults
        if (ordersResult.status === 'fulfilled') {
          const venueOrders = ordersResult.value
            .filter((order) => Number(order.venue_id) === apiVenueId)
            .map(mapApiOrder)
          replaceOrdersForVenue(activeVenueId, venueOrders)
        } else failures.push(ordersResult.reason.message)
        if (menuResult.status === 'fulfilled') {
          const venueItems = menuResult.value
            .filter((item) => Number(item.venue_id) === apiVenueId)
            .map((item) => mapApiMenuItem(item, activeVenueId))
          replaceMenuForVenue(activeVenueId, venueItems)
        } else failures.push(menuResult.reason.message)
        if (shiftsResult.status === 'fulfilled') {
          replaceShiftsForVenue(activeVenueId, shiftsResult.value.filter((shift) => Number(shift.venue_id) === apiVenueId))
          setShifts(shiftsResult.value.filter((shift) => Number(shift.venue_id) === apiVenueId))
        } else failures.push(shiftsResult.reason.message)
        if (feedbackResult.status === 'fulfilled') {
          const venueFeedback = feedbackResult.value
            .filter((entry) => Number(entry.venue_id) === apiVenueId)
            .map(mapApiFeedback)
          replaceFeedbackForVenue(activeVenueId, venueFeedback)
        } else failures.push(feedbackResult.reason.message)
        if (tablesResult.status === 'fulfilled') replaceTablesForVenue(activeVenueId, tablesResult.value)
        else failures.push(tablesResult.reason.message)
      }
      refresh()
      if (failures.length) notify(`Live data sync failed: ${failures[0]}`)
    })
    return () => { active = false }
  }, [session, activeVenueId])

  useEffect(() => {
    const apiVenueId = getApiVenueId(activeVenueId)
    if (!session || !Number.isFinite(apiVenueId) || apiVenueId <= 0) return undefined
    let active = true
    let lastError = ''
    const syncOrders = async () => {
      try {
        const rows = await restaurantApi.getOrders(apiVenueId)
        if (!Array.isArray(rows)) throw new Error('The orders endpoint returned an unexpected response.')
        if (!active) return
        replaceOrdersForVenue(activeVenueId, rows
          .filter((order) => Number(order.venue_id) === apiVenueId)
          .map(mapApiOrder))
        refresh()
        lastError = ''
      } catch (error) {
        if (error.status === 401) return
        if (active && lastError !== error.message) {
          lastError = error.message
          notify(`Live order sync failed: ${error.message}`)
        }
      }
    }
    const interval = window.setInterval(syncOrders, 5000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [session, activeVenueId])

  useEffect(() => {
    const apiVenueId = getApiVenueId(activeVenueId)
    if (!session || !Number.isFinite(apiVenueId) || apiVenueId <= 0) {
      setStockNotifications([])
      return undefined
    }
    setStockNotifications([])
    let active = true
    let lastError = ''
    const syncStockAlerts = async () => {
      try {
        const alerts = await restaurantApi.getStockAlerts(apiVenueId)
        if (!Array.isArray(alerts)) throw new Error('The stock alerts endpoint returned an unexpected response.')
        if (active) {
          setStockNotifications(alerts)
          lastError = ''
        }
      } catch (error) {
        if (error.status === 401) return
        if (active && lastError !== error.message) {
          lastError = error.message
          notify(`Stock notifications unavailable: ${error.message}`)
        }
      }
    }
    syncStockAlerts()
    const interval = window.setInterval(syncStockAlerts, 10000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [session, activeVenueId])

  const acknowledgeStockAlert = async (alertId) => {
    try {
      const apiVenueId = getApiVenueId(activeVenueId)
      if (!Number.isFinite(apiVenueId) || apiVenueId <= 0) throw new Error('A valid venue is required to acknowledge this alert.')
      await restaurantApi.acknowledgeStockAlert(alertId, apiVenueId)
      setStockNotifications((current) => current.filter((alert) => String(alert.id) !== String(alertId)))
      setModal((current) => current?.type === 'notifications'
        ? { ...current, stockAlerts: (current.stockAlerts || []).filter((alert) => String(alert.id) !== String(alertId)) }
        : current)
      notify(tr('alertAcknowledged'))
    } catch (error) {
      notify(`Stock alert was not acknowledged: ${error.message}`)
    }
  }

  const onLogin = async (email, password) => {
    try {
      const loggedIn = await login(email, password)
      setSession(loggedIn); setActiveVenueId(loggedIn.venueId); refresh()
      return true
    } catch (error) {
      notify(error.message || tr('loginError'))
      return false
    }
  }
  const changeVenue = (id) => {
    try {
      const updated = setActiveVenue(id)
      setActiveVenueId(updated.venueId); refresh()
      notify(tr('saved'))
    } catch (error) { notify(error.message) }
  }
  const signOut = () => { logout(); setSession(null); setModal(null) }
  const updateOneOrder = async (orderId, changes) => {
    if (!changes.status) {
      notify('Order edits are not supported by the live API.')
      return
    }
    try {
      const status = ({ SENT_TO_KITCHEN: 'queued', PREPARING: 'preparing', READY: 'ready', COMPLETED: 'completed', CANCELLED: 'cancelled' })[changes.status]
      const updated = await restaurantApi.updateOrderStatus(orderId, status)
      updateOrder(orderId, mapApiOrder(updated)); refresh()
      notify(changes.status === 'COMPLETED' ? tr('served') : tr('orderUpdated'))
    } catch (error) {
      notify(`Order status was not updated: ${error.message}`)
    }
  }
  const verifyPayment = async (order) => {
    let updated
    try {
      updated = await restaurantApi.verifyPayment(order.id)
    } catch (error) {
      notify(`Payment verification failed: ${error.message}`)
      return
    }
    updateOrder(order.id, mapApiOrder(updated))
    const apiVenueId = getApiVenueId(order.venueId)
    if (!Number.isFinite(apiVenueId) || apiVenueId <= 0) {
      refresh()
      notify('Payment was verified, but stock refresh failed: A valid venue is required.')
      return
    }
    try {
      const menuRows = await restaurantApi.getMenu(apiVenueId)
      if (!Array.isArray(menuRows)) throw new Error('The menu endpoint returned an unexpected response.')
      replaceMenuForVenue(order.venueId, menuRows
        .filter((entry) => Number(entry.venue_id) === apiVenueId)
        .map((entry) => mapApiMenuItem(entry, order.venueId)))
      refresh()
      notify(tr('saved'))
    } catch (error) {
      refresh()
      notify(`Payment was verified, but stock refresh failed: ${error.message}`)
    }
  }
  const saveMenuEntry = async (form, item, venueId, close) => {
    const apiVenueId = getApiVenueId(venueId)
    if (!Number.isFinite(apiVenueId) || apiVenueId <= 0) {
      notify('A valid venue is required to save this menu item.')
      return
    }
    const payload = {
      venue_id: apiVenueId,
      name: form.nameEn,
      name_am: form.nameAm,
      category: form.category,
      station: form.station,
      price_etb: Number(form.price),
      prep_mins: Number(form.prepMins),
      available: form.available,
      image_url: form.imageUrl.trim() || null,
    }
    try {
      const saved = item?.id && /^\d+$/.test(String(item.id))
        ? await restaurantApi.updateMenuItem(item.id, payload)
        : await restaurantApi.createMenuItem(payload)
      saveMenuItem(mapApiMenuItem(saved, venueId, item || {}), venueId)
      refresh()
      notify(tr('saved'))
    } catch (error) {
      notify(`Menu item was not saved: ${error.message}`)
      return
    }
    close()
  }
  const toggleMenuEntry = async (item) => {
    const available = !item.available
    try {
      await restaurantApi.updateMenuItem(item.id, { available })
      toggleMenuItem(item.id)
      refresh()
      notify(tr('saved'))
    } catch (error) {
      notify(`Availability was not updated: ${error.message}`)
    }
  }
  const removeMenuEntry = async (item) => {
    try {
      await restaurantApi.deleteMenuItem(item.id)
      deleteMenuItem(item.id)
      refresh()
      notify(tr('saved'))
    } catch (error) {
      notify(`Menu item was not removed: ${error.message}`)
    }
  }
  const restockMenuEntry = async (item) => {
    const entered = window.prompt(tr('restockPrompt'), '1')
    if (entered === null) return
    if (!/^[1-9]\d*$/.test(entered) || !Number.isSafeInteger(Number(entered)) || Number(entered) > 2147483647) {
      notify(tr('invalidRestock'))
      return
    }
    const apiVenueId = getApiVenueId(item.venueId)
    if (!Number.isFinite(apiVenueId) || apiVenueId <= 0) {
      notify('A valid venue is required to restock this item.')
      return
    }
    try {
      await restaurantApi.restockMenuItem(item.id, Number(entered))
      const menuRows = await restaurantApi.getMenu(apiVenueId)
      replaceMenuForVenue(item.venueId, menuRows
        .filter((entry) => Number(entry.venue_id) === apiVenueId)
        .map((entry) => mapApiMenuItem(entry, item.venueId)))
      refresh()
      notify(tr('restocked'))
    } catch (error) {
      notify(`Stock restock failed: ${error.message}`)
    }
  }
  const saveStaffMember = async (person, venueId) => {
    const apiVenueId = getApiVenueId(venueId)
    if (!Number.isFinite(apiVenueId) || apiVenueId <= 0) {
      notify('A valid venue is required to save this shift.')
      return
    }
    const shiftVenue = data.venues.find((entry) => entry.venueId === venueId) || venue
    const defaultTimes = { Morning: '06:00 – 14:00', 'Afternoon / Evening': '14:00 – 22:00', 'Night shift': '22:00 – 06:00' }
    const [start, end] = (shiftVenue.shiftTimes?.[person.shift] || defaultTimes[person.shift]).split('–').map((time) => time.trim())
    const toDate = (time) => {
      const [hour, minute] = time.split(':').map(Number)
      const date = new Date()
      date.setHours(hour, minute, 0, 0)
      return date
    }
    const startTime = toDate(start)
    const endTime = toDate(end)
    if (endTime <= startTime) endTime.setDate(endTime.getDate() + 1)
    try {
      const payload = {
        venue_id: apiVenueId,
        staff_name: person.name,
        role: person.role,
        station: person.station || null,
        start_time: startTime.toISOString(),
        end_time: endTime.toISOString(),
        status: person.active === false ? 'inactive' : 'active',
      }
      const savedShift = person.id
        ? await restaurantApi.updateShift(person.id, payload)
        : await restaurantApi.createShift(payload)
      setShifts((current) => [...current.filter((entry) => String(entry.id) !== String(savedShift.id)), savedShift])
      replaceShiftsForVenue(venueId, [...shifts.filter((entry) => Number(entry.venue_id) === apiVenueId && String(entry.id) !== String(savedShift.id)), savedShift])
      refresh()
      notify(tr('saved'))
    } catch (error) {
      notify(`Shift was not saved: ${error.message}`)
    }
  }
  const readyOrders = dashboardOrders.filter((order) => order.status === 'READY')
  const activeOrders = dashboardOrders.filter((order) => ['SENT_TO_KITCHEN', 'PREPARING', 'READY'].includes(order.status))
  const revenue = dashboardOrders
    .filter((order) => ['verified', 'paid'].includes(order.paymentStatus) && order.status !== 'CANCELLED')
    .reduce((sum, order) => sum + Number(order.total), 0)
  const alerts = data.items.filter((item) => item.venueId === activeVenueId && ['low', 'out'].includes(item.stockStatus))

  if (!session) return <Login language={language} setLanguage={setLanguage} tr={tr} onLogin={onLogin} notice={notice} />
  if (!venue) return <div className="login-screen"><div className="login-panel">
    <h2>{venuesLoaded ? venueLoadMessage || 'No venue is available for this admin account.' : 'Loading live venues…'}</h2>
    {venuesLoaded && <button className="button secondary full-button" onClick={signOut}>Sign out</button>}
    {notice && <p className="login-error">{notice}</p>}
  </div></div>

  const nav = [
    { id: 'dashboard', label: tr('dashboard'), icon: LayoutDashboard, section: 'WORKSPACE' },
    { id: 'menu', label: tr('menu'), icon: Utensils },
    { id: 'orders', label: tr('orders'), icon: ShoppingBag },
    { id: 'feedback', label: tr('feedback'), icon: MessageSquare },
    { id: 'staff', label: tr('staff'), icon: Users, section: 'OPERATIONS' },
    { id: 'reports', label: tr('reports'), icon: FileChartColumnIncreasing },
    { id: 'settings', label: tr('settings'), icon: Settings, section: 'CONFIGURATION' },
  ]

  return (
    <div className={`app-shell ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><ChefHat size={20} /></div><span>DineFlow<span className="brand-light">.admin</span></span></div>
        <button className="venue-switch" onClick={() => setModal({ type: 'venue' })}>
          <div className="venue-avatar">{venue.type === 'hotel' ? 'H' : 'D'}</div>
          <span className="venue-copy"><strong>{venue.venueName}</strong><small>{tr('profile')}</small></span><ChevronDown size={16} />
        </button>
        <nav className="side-nav">
          {nav.map(({ id, label, icon: Icon, section }) => (
            <div key={id}>
              {section && <div className="nav-section">{section}</div>}
              <button className={`nav-link ${page === id ? 'selected' : ''}`} onClick={() => { setPage(id); setSearch('') }}>
                <Icon size={18} /><span>{label}</span>{id === 'orders' && activeOrders.length > 0 && <span className="nav-count">{activeOrders.length}</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="sidebar-help" onClick={() => setModal({ type: 'help' })}><span className="help-icon"><Sparkles size={16} /></span><span><strong>Need a hand?</strong><small>Explore DineFlow help</small></span><ChevronRight size={15} /></button>
          <div className="user-profile">
            <div className="user-avatar">MB</div><div className="user-copy"><strong>{session.user.name}</strong><small>{tr('manager')}</small></div>
            <button className="icon-button light-icon" title={tr('signOut')} onClick={signOut}><LogOut size={17} /></button>
          </div>
        </div>
        <button className="collapse-toggle" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle sidebar"><ChevronLeft size={16} /></button>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="breadcrumb"><span>{venue.venueName}</span><ChevronRight size={14} /><strong>{nav.find((item) => item.id === page)?.label}</strong></div>
          <div className="topbar-actions">
            <div className="language-toggle"><button className={language === 'EN' ? 'active' : ''} onClick={() => setLanguage('EN')}>EN</button><button className={language === 'AM' ? 'active' : ''} onClick={() => setLanguage('AM')}>አማ</button></div>
            <button className="icon-button notification-button" title={tr('notifications')} onClick={() => setModal({ type: 'notifications', orders: orders.filter((order) => ['READY', 'CANCELLED'].includes(order.status)), stockAlerts: stockNotifications })}><Bell size={18} />{stockNotifications.length > 0 && <span className="notification-count">{stockNotifications.length}</span>}</button>
            <span className="topbar-divider" />
            <button className="top-user" onClick={signOut}><span className="user-avatar small">MB</span><span>{session.user.name}</span><ChevronDown size={15} /></button>
          </div>
        </header>
        <main className="content">
          {page === 'dashboard' && <Dashboard tr={tr} venue={venue} orders={dashboardOrders} readyOrders={readyOrders} activeOrders={activeOrders} revenue={revenue} alerts={alerts} dashboardDate={dashboardDate} onPickDate={() => setModal({ type: 'date-picker', date: dashboardDate, onSelect: setDashboardDate })} onServe={(id) => updateOneOrder(id, { status: 'COMPLETED' })} setPage={setPage} />}
          {page === 'menu' && <MenuPage tr={tr} language={language} items={data.items.filter((item) => item.venueId === activeVenueId)} venueId={activeVenueId} search={search} setSearch={setSearch} refresh={refresh} notify={notify} setModal={setModal} onToggle={toggleMenuEntry} onDelete={removeMenuEntry} onRestock={restockMenuEntry} />}
          {page === 'orders' && <OrdersPage tr={tr} orders={orders} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} updateOrder={updateOneOrder} verifyPayment={verifyPayment} setModal={setModal} />}
          {page === 'feedback' && <FeedbackPage tr={tr} language={language} feedback={data.feedback.filter((entry) => entry.venueId === activeVenueId)} search={search} setSearch={setSearch} />}
          {page === 'staff' && <StaffPage tr={tr} staff={data.staff.filter((person) => person.venueId === activeVenueId)} shifts={shifts.filter((shift) => Number(shift.venue_id) === getApiVenueId(activeVenueId))} venue={venue} venueId={activeVenueId} setModal={setModal} />}
          {page === 'reports' && <ReportsPage tr={tr} orders={orders} />}
          {page === 'settings' && <SettingsPage key={venue.venueId} tr={tr} venue={venue} staff={data.staff.filter((person) => person.venueId === activeVenueId)} onSave={async (settings) => { await saveVenueSettings(venue.venueId, settings); refresh(); notify(tr('saved')) }} onStaffChange={() => { throw new Error('Staff activation is not available through the live API.') }} onManageRoster={() => setPage('staff')} />}
        </main>
      </div>
      {modal && <Modal modal={modal} setModal={setModal} data={data} tr={tr} activeVenueId={activeVenueId} changeVenue={changeVenue} refresh={refresh} notify={notify} updateOrder={updateOneOrder} saveMenuEntry={saveMenuEntry} saveStaffMember={saveStaffMember} saveVenueSettings={saveVenueSettings} setPage={setPage} setFilter={setFilter} onAcknowledgeStockAlert={acknowledgeStockAlert} />}
      {notice && <div className="toast"><span className="toast-check"><Check size={14} /></span>{notice}</div>}
    </div>
  )
}

function Login({ language, setLanguage, tr, onLogin, notice }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [resetMode, setResetMode] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const submitLogin = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setSubmitError('')
    try {
      await onLogin(email, password)
    } catch (error) {
      setSubmitError(error.message || tr('loginError'))
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <div className="login-screen">
      <div className="login-visual">
        <div className="login-brand"><span className="brand-mark"><ChefHat size={20} /></span>DineFlow</div>
        <div className="login-hero">
          <span className="eyebrow"><span className="pulse-dot" /> RESTAURANT OPERATIONS, IN SYNC</span>
          <h1>Every service,<br /><span>beautifully</span> managed.</h1>
          <p>One calm, clear view of your restaurant or hotel—from the first order to the final service.</p>
        </div>
        <div className="login-visual-bottom"><div className="mini-avatars"><span>MT</span><span>DA</span><span>LG</span></div><div><strong>Made for your whole team</strong><small>Admin · Kitchen · Guest</small></div><span className="login-version">DINEFLOW · 01</span></div>
      </div>
      <div className="login-panel">
        <div className="login-panel-top"><span className="login-mobile-brand"><span className="brand-mark"><ChefHat size={18} /></span>DineFlow</span><div className="language-toggle"><button className={language === 'EN' ? 'active' : ''} onClick={() => setLanguage('EN')}>EN</button><button className={language === 'AM' ? 'active' : ''} onClick={() => setLanguage('AM')}>አማ</button></div></div>
        <div className="login-form-wrap">
          <div className="login-icon"><ChefHat size={23} /></div><div className="eyebrow blue-eyebrow">{tr('adminOnly')}</div>
          {!resetMode ? <>
            <h2>{tr('loginTitle')}</h2><p className="muted">{tr('loginSubtitle')}</p>
            <form onSubmit={submitLogin} aria-busy={submitting}>
              <label>{tr('email')}<input type="email" placeholder="name@yourvenue.com" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
              <label>{tr('password')}<div className="password-field"><input type={showPassword ? 'text' : 'password'} placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" className="show-password" onClick={() => setShowPassword(!showPassword)}><Eye size={16} /></button></div></label>
              <button type="button" className="forgot-password-link" onClick={() => setResetMode(true)}>{tr('forgotPassword')}</button>
              <button type="submit" className="button primary full-button" disabled={submitting}>{submitting ? 'Signing in…' : tr('signIn')}<ArrowUpRight size={17} /></button>
            </form>
            <div className="actor-note"><span className="actor-dot" /> Secure workspace for Restaurant &amp; Hotel Admins</div>
          </> : <AdminPasswordReset
            email={email}
            setEmail={setEmail}
            tr={tr}
            onBack={() => setResetMode(false)}
            onLogin={onLogin}
          />}
          {(submitError || notice) && <div className="login-error" role="alert">{submitError || notice}</div>}
        </div>
        <div className="login-footer"><span>© 2025 DineFlow</span><span>Support <span className="footer-dot">·</span> Privacy</span></div>
      </div>
    </div>
  )
}

function AdminPasswordReset({ email, setEmail, tr, onBack, onLogin }) {
  const [step, setStep] = useState(1)
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const sendCode = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await restaurantApi.requestAdminPasswordReset(email)
      setCode('')
      setStep(2)
    } catch {
      setError(tr('resetRequestFailed'))
    } finally {
      setBusy(false)
    }
  }
  const verifyCode = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await restaurantApi.verifyAdminPasswordResetCode(email, code)
      setStep(3)
    } catch {
      setError(tr('invalidVerificationCode'))
    } finally {
      setBusy(false)
    }
  }
  const updatePassword = async (event) => {
    event.preventDefault()
    if (newPassword !== confirmPassword) {
      setError(tr('passwordsDoNotMatch'))
      return
    }
    if (newPassword.trim().length < 8) {
      setError(tr('passwordTooShort'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await restaurantApi.resetAdminPassword(email, code, newPassword)
      const signedIn = await onLogin(email, newPassword)
      if (!signedIn) onBack()
    } catch (reason) {
      setError(reason.message?.includes('Password must be at least 8')
        ? tr('passwordTooShort')
        : reason.message?.includes('Invalid or expired')
          ? tr('invalidVerificationCode')
          : tr('resetRequestFailed'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="admin-password-reset">
    <button className="reset-back-link" type="button" onClick={onBack}>{tr('backToSignIn')}</button>
    <h2>{step === 1 ? tr('resetYourPassword') : step === 2 ? tr('enterVerificationCode') : tr('createNewPassword')}</h2>
    {step === 1 && <>
      <p className="muted">{tr('resetEmailPrompt')}</p>
      <form onSubmit={sendCode}>
        <label>{tr('email')}<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <button type="submit" className="button primary full-button" disabled={busy}>{busy ? '…' : tr('sendVerificationCode')}</button>
      </form>
    </>}
    {step === 2 && <>
      <p className="muted">{tr('verificationCodeSent')}</p>
      <form onSubmit={verifyCode}>
        <label>{tr('enterVerificationCode')}<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required /></label>
        <button type="submit" className="button primary full-button" disabled={busy || code.length !== 6}>{busy ? '…' : tr('verifyCode')}</button>
      </form>
      <button type="button" className="reset-resend-link" onClick={sendCode} disabled={busy}>{tr('resendCode')}</button>
    </>}
    {step === 3 && <form onSubmit={updatePassword}>
      <label>{tr('newPassword')}<input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
      <label>{tr('confirmPassword')}<input type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
      <button type="submit" className="button primary full-button" disabled={busy}>{busy ? '…' : tr('updatePasswordSignIn')}</button>
    </form>}
    {error && <div className="login-error" role="alert">{error}</div>}
  </section>
}

function PageHeading({ eyebrow, title, subtitle, action }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}
function Dashboard({ tr, venue, orders, readyOrders, activeOrders, revenue, alerts, dashboardDate, onPickDate, onServe, setPage }) {
  const completed = orders.filter((order) => order.status === 'COMPLETED').length
  const top = [...new Set(orders.flatMap((order) => order.items))].slice(0, 4)
  const paymentCounts = ['Chapa', 'Telebirr', 'Cash'].map((method) => ({ method, count: orders.filter((order) => order.payment === method).length }))
  const maxPayment = Math.max(1, ...paymentCounts.map((entry) => entry.count))
  return (
    <>
      <PageHeading eyebrow={`${tr('overview')}  /  ${tr('today')}`} title={`${tr('dashboard')} · ${venue.venueName}`} subtitle={tr('dashboardHint')} action={<button className="button secondary date-button" onClick={onPickDate} title={tr('dateLabel')}><Clock3 size={16} /> {dashboardDate === localDate() ? tr('today') : dashboardDate} <ChevronDown size={15} /></button>} />
      <div className="kpi-grid">
        <Kpi icon={CircleDollarSign} label={`${tr('revenue')} · ETB`} value={money(revenue).replace('ETB ', '')} trend="+12.8%" sub="vs. yesterday" tone="blue" />
        <Kpi icon={ShoppingBag} label={tr('activeOrders')} value={activeOrders.length} trend="Live" sub="Across all channels" tone="violet" />
        <Kpi icon={CookingPot} label={tr('readyServe')} value={readyOrders.length} trend={readyOrders.length ? 'Action needed' : 'All caught up'} sub="Waiting for service" tone="green" />
        <Kpi icon={Activity} label={tr('stockAlerts')} value={alerts.length.toString().padStart(2, '0')} trend={alerts.length ? 'Needs attention' : 'All in stock'} sub="Menu items unavailable" tone="amber" />
      </div>
      <div className="dashboard-grid">
        <section className="panel ready-panel">
          <div className="panel-heading"><div><span className="panel-icon green-panel-icon"><CookingPot size={17} /></span><div><h2>{tr('liveReady')}</h2><p>Orders prepared by your kitchen team</p></div></div><button className="text-button" onClick={() => setPage('orders')}>{tr('viewOrders')} <ArrowUpRight size={15} /></button></div>
          {readyOrders.length ? <div className="ready-list">{readyOrders.slice(0, 4).map((order) => <div className="ready-row" key={order.id}><div className="order-avatar"><Utensils size={16} /></div><div className="ready-order-main"><strong>{order.location}</strong><span>{order.customer} · {order.items.join(', ')}</span></div><div className="ready-order-meta"><strong>{money(order.total)}</strong><span><MapPin size={12} />{order.zone}</span></div><button className="button serve-button" onClick={() => onServe(order.id)}><Check size={14} />{tr('serve')}</button></div>)}</div> : <EmptyState text={tr('noOrders')} />}
          <div className="ready-foot"><span><span className="pulse-dot green-pulse" /> Connected to Kitchen Display</span><span>{activeOrders.length} active orders</span></div>
        </section>
        <section className="panel payment-panel">
          <div className="panel-heading"><div><span className="panel-icon blue-panel-icon"><CircleDollarSign size={17} /></span><div><h2>{tr('paymentMix')}</h2><p>Transactions processed today</p></div></div><button className="icon-button" title={tr('reports')} onClick={() => setPage('reports')}><Ellipsis size={18} /></button></div>
          <div className="payment-total">{money(revenue)}<span>total processed</span></div>
          <div className="payment-bars">{paymentCounts.map((entry, index) => <div className="payment-line" key={entry.method}><div className="payment-label"><span className={`payment-dot payment-${index}`} />{entry.method}<strong>{entry.count}</strong></div><div className="progress-track"><span className={`progress-fill fill-${index}`} style={{ width: `${(entry.count / maxPayment) * 100}%` }} /></div></div>)}</div>
          <button className="panel-link" onClick={() => setPage('reports')}>View financial report <ChevronRight size={15} /></button>
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading"><div><span className="panel-icon violet-panel-icon"><Activity size={17} /></span><div><h2>{tr('recentActivity')}</h2><p>Real-time updates from your venue</p></div></div><span className="live-tag"><i /> LIVE</span></div>
          <div className="activity-list">{orders.slice(0, 4).map((order, index) => <div className="activity-row" key={order.id}><div className={`activity-icon activity-${statusClass(order.status)}`}>{index === 0 ? <Check size={15} /> : <ShoppingBag size={15} />}</div><div className="activity-copy"><strong>{order.status === 'READY' ? `${order.location} · ${tr('statusReady')}` : `${order.id} · ${tr(statusKey(order.status))}`}</strong><span>{order.customer} · {order.items.join(', ')}</span></div><time>{order.createdAt}</time></div>)}</div>
        </section>
        <section className="panel dishes-panel">
          <div className="panel-heading"><div><span className="panel-icon amber-panel-icon"><Utensils size={17} /></span><div><h2>{tr('topDishes')}</h2><p>Popular picks from today</p></div></div><button className="icon-button" title={tr('menu')} onClick={() => setPage('menu')}><Ellipsis size={18} /></button></div>
          <div className="dish-list">{top.map((dish, index) => <div className="dish-row" key={dish}><span className={`dish-rank rank-${index}`}>0{index + 1}</span><span className="dish-emoji">{['🍲', '🥘', '🥗', '🥪'][index]}</span><strong>{dish}</strong><span className="dish-count">{Math.max(1, 8 - index * 2)} orders</span></div>)}</div>
          <button className="panel-link" onClick={() => setPage('menu')}>Explore menu performance <ChevronRight size={15} /></button>
        </section>
      </div>
      <div className="dashboard-bottom-note"><span><Sparkles size={15} /> Your team is doing great today.</span><span>{completed} completed orders · Updated just now</span></div>
    </>
  )
}
function Kpi({ icon: Icon, label, value, trend, sub, tone }) {
  return <div className={`kpi-card kpi-${tone}`}><div className="kpi-top"><span className="kpi-icon"><Icon size={18} /></span><span className={`kpi-trend ${trend.includes('%') ? 'up' : ''}`}>{trend.includes('%') && <ArrowUpRight size={13} />}{trend}</span></div><div className="kpi-value tabular">{value}</div><div className="kpi-label">{label}</div><div className="kpi-sub">{sub}</div></div>
}
function EmptyState({ text }) { return <div className="empty-state"><span><ShoppingBag size={19} /></span>{text}</div> }

function MenuPage({ tr, language, items, venueId, search, setSearch, refresh, notify, setModal, onToggle, onDelete, onRestock }) {
  const [availabilityFilter, setAvailabilityFilter] = useState('all')
  const [stockMovements, setStockMovements] = useState([])
  const [stockSyncError, setStockSyncError] = useState('')
  useEffect(() => {
    const apiVenueId = getApiVenueId(venueId)
    if (!Number.isFinite(apiVenueId) || apiVenueId <= 0) {
      setStockSyncError('A valid venue is required to load stock data.')
      return undefined
    }
    let active = true
    let lastError = ''
    const syncStock = async () => {
      try {
        const [menuRows, movements] = await Promise.all([
          restaurantApi.getMenu(apiVenueId),
          restaurantApi.getStockMovements(apiVenueId),
        ])
        if (!Array.isArray(menuRows) || !Array.isArray(movements)) {
          throw new Error('The inventory endpoint returned an unexpected response.')
        }
        if (!active) return
        replaceMenuForVenue(venueId, menuRows
          .filter((entry) => Number(entry.venue_id) === apiVenueId)
          .map((entry) => mapApiMenuItem(entry, venueId)))
        setStockMovements(movements)
        setStockSyncError('')
        refresh()
        lastError = ''
      } catch (error) {
        if (error.status === 401) return
        if (active && lastError !== error.message) {
          lastError = error.message
          setStockSyncError(error.message)
        }
      }
    }
    syncStock()
    const interval = window.setInterval(syncStock, 10000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [venueId])
  const filtered = items.filter((item) => {
    const matchesSearch = `${item.nameEn} ${item.nameAm} ${item.category} ${item.station}`.toLowerCase().includes(search.toLowerCase())
    const matchesAvailability = availabilityFilter === 'all' || (availabilityFilter === 'available' ? item.orderable : !item.orderable)
    return matchesSearch && matchesAvailability
  })
  const stockAlerts = items.filter((item) => ['low', 'out'].includes(item.stockStatus))
  const edit = (item) => setModal({ type: 'menu-form', item, venueId })
  const toggleAvailabilityFilter = () => setAvailabilityFilter((current) => ({ all: 'available', available: 'unavailable', unavailable: 'all' })[current])
  const filterLabel = { all: tr('menuFilter'), available: tr('showAvailable'), unavailable: tr('showUnavailable') }[availabilityFilter]
  const stockLabel = (status) => ({
    full: tr('fullStock'),
    low: tr('lowStock'),
    out: tr('outOfStock'),
    untracked: tr('notTracked'),
  })[status] || tr('notTracked')
  const movementDate = (value) => new Date(value).toLocaleString(language === 'AM' ? 'am-ET' : 'en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
  return <>
    <PageHeading eyebrow="CATALOG & ROUTING" title={tr('menu')} subtitle="Manage your menu and send every dish to the right kitchen station." action={<button className="button primary" onClick={() => edit(null)}><Plus size={17} />{tr('addItem')}</button>} />
    <div className="menu-summary"><div><span className="summary-icon"><Utensils size={17} /></span><span><strong>{items.length}</strong><small>Total menu items</small></span></div><div><span className="summary-icon summary-green"><Check size={17} /></span><span><strong>{items.filter((item) => item.orderable).length}</strong><small>Available to order</small></span></div><div><span className="summary-icon summary-amber"><Activity size={17} /></span><span><strong>{stockAlerts.length}</strong><small>{tr('lowStockAlerts')}</small></span></div><div className="routing-note"><span className="pulse-dot green-pulse" /> KDS station routing is active</div></div>
    <section className="panel table-panel">
      <div className="table-toolbar"><div><h2>Menu items</h2><span>{filtered.length} items configured for your venue</span></div><div className="toolbar-actions"><div className="search-box"><Search size={16} /><input placeholder={tr('search')} value={search} onChange={(event) => setSearch(event.target.value)} /></div><button className={`button secondary compact ${availabilityFilter !== 'all' ? 'filter-active' : ''}`} onClick={toggleAvailabilityFilter} title={tr('menuFilter')}><SlidersHorizontal size={15} />{filterLabel}</button></div></div>
      <div className="responsive-table"><table><thead><tr><th>ITEM</th><th>{tr('category').toUpperCase()}</th><th>{tr('price').toUpperCase()}</th><th>{tr('station').toUpperCase()}</th><th>{tr('stockQuantity').toUpperCase()}</th><th>{tr('stockStatus').toUpperCase()}</th><th>{tr('status').toUpperCase()}</th><th /></tr></thead><tbody>
        {filtered.map((item) => <tr key={item.id}><td><div className="menu-item-cell"><span className="item-thumbnail">{item.nameEn.slice(0, 1)}</span><span><strong>{language === 'AM' ? item.nameAm : item.nameEn}</strong><small>{language === 'AM' ? item.nameEn : item.nameAm}</small></span></div></td><td><span className="category-tag">{item.category}</span></td><td className="tabular"><strong>{money(item.price)}</strong></td><td><span className="station-cell"><span className="station-indicator" />{tr(stationKey(item.station))}</span></td><td className="tabular">{item.stockQuantity === null ? tr('notTracked') : item.stockQuantity}</td><td><span className={`stock-badge stock-${item.stockStatus}`}>{stockLabel(item.stockStatus)}</span></td><td><span className={`status-pill ${item.orderable ? 'status-available' : 'status-unavailable'}`}><i />{item.orderable ? tr('available') : tr('unavailable')}</span></td><td><div className="row-actions"><button className="stock-restock-button" title={tr('restock')} onClick={() => onRestock(item)}>{tr('restock')}</button><button title={item.available ? tr('unavailable') : tr('available')} onClick={() => onToggle(item)}><Activity size={16} /></button><button title={tr('edit')} onClick={() => edit(item)}><Settings size={16} /></button><button title={tr('delete')} onClick={() => { if (window.confirm(tr('deleteConfirm'))) onDelete(item) }}><X size={16} /></button></div></td></tr>)}
      </tbody></table>{filtered.length === 0 && <EmptyState text={tr('noItems')} />}</div>
      <div className="table-footer"><span>Showing <strong>{filtered.length}</strong> of <strong>{items.length}</strong> items</span><div className="pagination"><button disabled aria-label="Previous page"><ChevronLeft size={15} /></button><button className="current-page" disabled aria-current="page">1</button><button disabled aria-label="Next page"><ChevronRight size={15} /></button></div></div>
    </section>
    <section className="panel content-panel stock-summary-panel">
      <div className="panel-heading"><div><h2>{tr('lowStockAlerts')}</h2></div><span className="subtle-count">{stockAlerts.length}</span></div>
      {stockSyncError && <p className="form-error" role="alert">{tr('stockSyncFailed')}: {stockSyncError}</p>}
      {stockAlerts.length
        ? <div className="stock-alert-list">{stockAlerts.map((item) => <div className="stock-alert-row" key={item.id}><strong>{language === 'AM' ? item.nameAm : item.nameEn}</strong><span className={`stock-badge stock-${item.stockStatus}`}>{stockLabel(item.stockStatus)}</span><span>{item.stockQuantity === null ? tr('notTracked') : `${tr('stockQuantity')}: ${item.stockQuantity}`}</span><button className="button secondary compact" onClick={() => onRestock(item)}>{tr('restock')}</button></div>)}</div>
        : <p className="empty-state">{tr('noStockAlerts')}</p>}
    </section>
    <section className="panel content-panel stock-summary-panel">
      <div className="panel-heading"><div><h2>{tr('recentDeductions')}</h2></div><span className="subtle-count">{stockMovements.length}</span></div>
      {stockMovements.length
        ? <div className="stock-alert-list">{stockMovements.map((movement) => <div className="stock-alert-row" key={movement.id}><strong>{movement.menu_item_name}</strong><span>{tr('deducted')} {Math.abs(Number(movement.quantity_change))}</span><span>{tr('remaining')}: {movement.quantity_after ?? '—'}</span><span>#{movement.order_id} · {movementDate(movement.created_at)}</span></div>)}</div>
        : <p className="empty-state">{tr('noDeductions')}</p>}
    </section>
    <div className="info-banner"><div className="info-banner-icon"><ChefHat size={18} /></div><div><strong>Connected to DineFlow Kitchen Display</strong><span>Menu availability, prep time and station assignments sync to KDS order tickets.</span></div><span className="connected-label"><i /> CONNECTED</span></div>
  </>
}

const orderFilters = ['All', 'WAITING_PAYMENT', 'SENT_TO_KITCHEN', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED']
function OrdersPage({ tr, orders, filter, setFilter, search, setSearch, updateOrder, verifyPayment, setModal }) {
  const filtered = orders.filter((order) => (filter === 'All' || order.status === filter) && `${order.id} ${order.customer} ${order.location} ${order.type} ${order.source}`.toLowerCase().includes(search.toLowerCase()))
  const filterLabels = { All: tr('all'), WAITING_PAYMENT: tr('statusAwaitingPayment'), SENT_TO_KITCHEN: tr('sent'), PREPARING: tr('preparing'), READY: tr('ready'), COMPLETED: tr('completed'), CANCELLED: tr('cancelled') }
  return <>
    <PageHeading eyebrow="SERVICE OPERATIONS" title={tr('orders')} subtitle="Track every order from the kitchen pass to the table or guest room." action={<button className="button secondary" onClick={() => setModal({ type: 'floor' })}><MapPin size={16} />{tr('tablesRooms')}</button>} />
    <div className="order-stats"><div><span className="stat-label">IN PROGRESS</span><strong>{orders.filter((item) => ['SENT_TO_KITCHEN', 'PREPARING'].includes(item.status)).length}</strong></div><div><span className="stat-label">READY TO SERVE</span><strong className="green-text">{orders.filter((item) => item.status === 'READY').length}</strong></div><div><span className="stat-label">COMPLETED TODAY</span><strong>{orders.filter((item) => item.status === 'COMPLETED').length}</strong></div><div><span className="stat-label">CANCELLED</span><strong className="red-text">{orders.filter((item) => item.status === 'CANCELLED').length}</strong></div></div>
    <section className="panel table-panel orders-panel">
      <div className="order-filter-row"><div className="filter-tabs">{orderFilters.map((entry) => <button key={entry} className={filter === entry ? 'active' : ''} onClick={() => setFilter(entry)}>{filterLabels[entry]}</button>)}</div><div className="search-box order-search"><Search size={16} /><input placeholder={tr('search')} value={search} onChange={(event) => setSearch(event.target.value)} /></div></div>
      <div className="responsive-table"><table><thead><tr><th>{tr('orderId').toUpperCase()}</th><th>{tr('customer').toUpperCase()}</th><th>{tr('orderType').toUpperCase()}</th><th>TABLE / ROOM</th><th>{tr('source').toUpperCase()}</th><th>{tr('total').toUpperCase()}</th><th>{tr('status').toUpperCase()}</th><th>{tr('actions').toUpperCase()}</th></tr></thead><tbody>
        {filtered.map((order) => <tr key={order.id}><td><strong className="order-number">{order.id}</strong><small className="cell-sub">{order.createdAt} · {order.items.length} item{order.items.length !== 1 ? 's' : ''}</small></td><td><div className="customer-cell"><span className="customer-avatar">{order.customer.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>{order.customer}</div></td><td><span className={`type-tag type-${order.type.toLowerCase().replace(' ', '-')}`}>{tr(orderTypeKey(order.type))}</span></td><td><strong>{order.location}</strong><small className="cell-sub">{order.zone}</small></td><td>{order.source === 'QR Web' ? tr('qrWeb') : tr('mobileApp')}</td><td className="tabular"><strong>{money(order.total)}</strong></td><td><span className={`status-pill order-status ${statusClass(order.status)}`}><i />{tr(statusKey(order.status))}</span></td><td><div className="row-actions">{order.paymentStatus === 'pending' && <button title={tr('verifyPayment')} onClick={() => verifyPayment(order)}><CircleDollarSign size={16} /></button>}{order.status === 'READY' && <button className="mini-serve" title={tr('serve')} onClick={() => updateOrder(order.id, { status: 'COMPLETED' })}><Check size={15} /></button>}{order.status !== 'WAITING_PAYMENT' && <button title={tr('editOrder')} onClick={() => setModal({ type: 'order-edit', order })}><Settings size={16} /></button>}{!['COMPLETED', 'CANCELLED'].includes(order.status) && <button title={tr('markCancelled')} onClick={() => updateOrder(order.id, { status: 'CANCELLED' })}><X size={16} /></button>}</div></td></tr>)}
      </tbody></table>{filtered.length === 0 && <EmptyState text={tr('noOrders')} />}</div>
      <div className="table-footer"><span>Showing <strong>{filtered.length}</strong> order{filtered.length !== 1 ? 's' : ''}</span><span className="kds-connected"><i /> Syncing with Kitchen Display</span></div>
    </section>
    <FloorGrid tr={tr} setModal={setModal} compact />
  </>
}

function FloorGrid({ tr, setModal, compact = false, venueId }) {
  const [zone, setZone] = useState('All areas')
  const spaces = getVenueSpaces(venueId || getActiveVenueId())
  const visible = spaces.filter((space) => zone === 'All areas' || space.zone === zone)
  return <section className="panel floor-panel"><div className="table-toolbar"><div><h2>{tr('tablesRooms')}</h2><span>Live floor and room occupancy · QR ordering</span></div><div className="toolbar-actions"><select className="select-compact" value={zone} onChange={(event) => setZone(event.target.value)}><option>All areas</option><option>Garden</option><option>Main Hall</option><option>East Wing</option><option>West Wing</option></select><button className="button secondary compact" onClick={() => setModal({ type: 'qr-list', spaces })}><QrCode size={15} /> QR codes</button></div></div><div className={`space-grid ${compact ? 'compact-space-grid' : ''}`}>{visible.map((space) => <button className={`space-card ${space.occupied ? 'occupied-space' : ''}`} key={space.id} onClick={() => setModal({ type: 'qr', space, occupied: space.occupied })}><span className="space-number">{space.type === 'table' ? 'T' : 'R'}</span><span className="space-info"><strong>{space.label}</strong><small>{space.zone}</small></span><span className="space-state"><i />{space.occupied ? tr('occupied') : tr('availableSpace')}</span><QrCode size={15} className="space-qr" /></button>)}</div></section>
}

function FeedbackPage({ tr, language, feedback, search, setSearch }) {
  const filtered = feedback.filter((entry) => `${entry.name || ''} ${entry.contact || ''} ${entry.message || ''}`.toLowerCase().includes(search.toLowerCase()))
  const formatDate = (value) => new Intl.DateTimeFormat(language === 'AM' ? 'am-ET' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))

  return <>
    <PageHeading eyebrow="GUEST EXPERIENCE" title={tr('customerFeedback')} subtitle={tr('feedbackSubtitle')} />
    <section className="panel table-panel feedback-panel">
      <div className="table-toolbar">
        <div><h2>{tr('customerFeedback')}</h2><span>{feedback.length} {tr('feedbackCount')}</span></div>
        <div className="toolbar-actions"><div className="search-box"><Search size={16} /><input placeholder={tr('search')} value={search} onChange={(event) => setSearch(event.target.value)} /></div></div>
      </div>
      <div className="responsive-table">
        <table>
          <thead><tr><th>{tr('feedbackSender').toUpperCase()}</th><th>{tr('feedbackContact').toUpperCase()}</th><th>{tr('feedbackMessage').toUpperCase()}</th><th>{tr('feedbackSubmitted').toUpperCase()}</th></tr></thead>
          <tbody>{filtered.map((entry) => <tr key={entry.id}>
            <td><div className="customer-cell"><span className="customer-avatar">{(entry.name || 'G').split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><strong>{entry.name || tr('feedbackAnonymous')}</strong></div></td>
            <td>{entry.contact || <span className="muted">—</span>}</td>
            <td><div className="feedback-message">{entry.message}</div></td>
            <td><span className="feedback-date">{formatDate(entry.createdAt)}</span></td>
          </tr>)}</tbody>
        </table>
        {filtered.length === 0 && <EmptyState text={feedback.length ? tr('noFeedbackMatches') : tr('noFeedback')} />}
      </div>
      <div className="table-footer"><span>{tr('showingFeedback')} <strong>{filtered.length}</strong> {tr('ofFeedback')} <strong>{feedback.length}</strong></span></div>
    </section>
  </>
}

function StaffPage({ tr, staff, shifts, venue, venueId, setModal }) {
  const shiftLabel = (shift) => {
    const hour = new Date(shift.start_time).getHours()
    return hour >= 22 || hour < 6 ? 'Night shift' : hour < 14 ? 'Morning' : 'Afternoon / Evening'
  }
  return <>
    <PageHeading eyebrow="TEAM & SCHEDULING" title={tr('staff')} subtitle="Coordinate the kitchen and floor team across KDS-synced shifts." action={<button className="button primary" onClick={() => setModal({ type: 'staff-form', venueId })}><Plus size={17} />{tr('addStaff')}</button>} />
    <div className="shift-summary">{['Morning', 'Afternoon / Evening', 'Night shift'].map((shift, index) => {
      const shiftRecords = shifts.filter((record) => record.status === 'active' && shiftLabel(record) === shift)
      const formatTime = (value) => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : ''
      const actualTimes = shiftRecords.length
        ? `${formatTime(shiftRecords[0].start_time)} – ${formatTime(shiftRecords[0].end_time)}`
        : 'No scheduled shifts'
      return <div className="shift-card" key={shift}><div className={`shift-icon shift-${index}`}><Clock3 size={18} /></div><span><small>{tr(shift === 'Afternoon / Evening' ? 'afternoon' : shift === 'Night shift' ? 'night' : 'morning')}</small><strong>{shiftRecords.length} on shift</strong></span><span className="shift-time">{actualTimes}</span></div>
    })}</div>
    <section className="panel table-panel"><div className="table-toolbar"><div><h2>{tr('staffRoster')}</h2><span>{staff.length} team members · roles and stations synced with KDS</span></div><span className="kds-connected"><i /> Shift sync active</span></div><div className="responsive-table"><table><thead><tr><th>TEAM MEMBER</th><th>{tr('role').toUpperCase()}</th><th>{tr('primaryStation').toUpperCase()}</th><th>{tr('shift').toUpperCase()}</th><th>ACCOUNT</th><th /></tr></thead><tbody>{staff.map((person) => <tr key={person.id}><td><div className="customer-cell"><span className={`staff-avatar avatar-${person.role === 'Floor staff' ? 'floor' : 'kitchen'}`}>{person.name.split(' ').map((part) => part[0]).join('')}</span><div><strong>{person.name}</strong><small className="cell-sub">{person.role === 'Floor staff' ? 'Front of house' : 'Kitchen team'}</small></div></div></td><td><span className={`role-tag ${person.role === 'Floor staff' ? 'floor-role' : ''}`}>{tr(person.role === 'Floor staff' ? 'floorStaff' : 'staffKitchen')}</span></td><td>{person.station ? tr(stationKey(person.station)) : <span className="muted">—</span>}</td><td>{tr(person.shift === 'Afternoon / Evening' ? 'afternoon' : person.shift === 'Night shift' ? 'night' : 'morning')}</td><td><span className={`status-pill ${person.active ? 'status-available' : 'status-unavailable'}`}><i />{person.active ? tr('active') : 'Inactive'}</span></td><td><button className="row-action-alone" onClick={() => setModal({ type: 'staff-form', person })}><Settings size={16} /></button></td></tr>)}</tbody></table></div><div className="table-footer"><span>Kitchen and floor staff share one venue roster</span><button className="text-button" onClick={() => setModal({ type: 'shift-templates', venue })}>{tr('manageShiftTemplates')} <ArrowUpRight size={15} /></button></div></section>
    <div className="info-banner"><div className="info-banner-icon"><Users size={18} /></div><div><strong>One team, connected service</strong><span>Floor staff serve READY orders and manage table or room service—no separate waiter login required.</span></div></div>
  </>
}

function ReportsPage({ tr, orders }) {
  const completed = orders.filter((order) => !['CANCELLED'].includes(order.status))
  const total = completed.reduce((sum, order) => sum + order.total, 0)
  const channels = ['QR Web', 'Mobile App'].map((source) => ({ source, amount: completed.filter((order) => order.source === source).reduce((sum, order) => sum + order.total, 0) }))
  const payments = ['Chapa', 'Telebirr', 'Cash'].map((method) => ({ method, amount: completed.filter((order) => order.payment === method).reduce((sum, order) => sum + order.total, 0), count: completed.filter((order) => order.payment === method).length }))
  const downloadCsv = () => {
    const rows = [['Order ID', 'Date', 'Customer', 'Type', 'Channel', 'Payment', 'Status', 'Total ETB'], ...orders.map((order) => [order.id, order.createdAt, order.customer, order.type, order.source, order.payment, order.status, order.total])]
    const csv = rows.map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'dineflow-sales-report.csv'; link.click(); URL.revokeObjectURL(url)
  }
  return <>
    <PageHeading eyebrow="INSIGHTS & FINANCE" title={tr('reports')} subtitle="Understand your sales, payment mix, and service performance." action={<button className="button primary" onClick={downloadCsv}><Download size={16} />{tr('exportCsv')}</button>} />
    <div className="report-highlight"><div><span className="report-highlight-label">NET REVENUE · TODAY</span><strong>{money(total)}</strong><span className="report-highlight-foot"><span><ArrowUpRight size={14} /> 12.8%</span> compared to yesterday</span></div><div className="report-highlight-chart"><div className="chart-labels"><span>12:00</span><span>15:00</span><span>18:00</span><span>21:00</span></div><div className="chart-bars">{[24, 37, 31, 51, 42, 66, 49, 79, 58, 72, 90, 68, 96, 78, 100, 82, 71, 92, 63, 84].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</div></div></div>
    <div className="report-grid"><section className="panel report-panel"><div className="panel-heading"><div><span className="panel-icon blue-panel-icon"><ShoppingBag size={17} /></span><div><h2>{tr('channelRevenue')}</h2><p>Digital ordering sources</p></div></div></div>{channels.map((channel, index) => <div className="report-metric" key={channel.source}><div className="report-metric-heading"><span><i className={`payment-dot payment-${index}`} />{channel.source === 'QR Web' ? tr('qrWeb') : tr('mobileApp')}</span><strong>{money(channel.amount)}</strong></div><div className="progress-track"><span className={`progress-fill fill-${index}`} style={{ width: `${total ? (channel.amount / total) * 100 : 0}%` }} /></div><small>{total ? Math.round((channel.amount / total) * 100) : 0}% of revenue</small></div>)}</section>
      <section className="panel report-panel"><div className="panel-heading"><div><span className="panel-icon green-panel-icon"><CircleDollarSign size={17} /></span><div><h2>{tr('paymentMix')}</h2><p>Collected payments</p></div></div></div>{payments.map((entry, index) => <div className="payment-report-row" key={entry.method}><span className={`payment-dot payment-${index}`} /><div><strong>{entry.method}</strong><small>{entry.count} transactions</small></div><strong className="tabular">{money(entry.amount)}</strong></div>)}</section>
      <section className="panel report-panel prep-panel"><div className="panel-heading"><div><span className="panel-icon amber-panel-icon"><ChefHat size={17} /></span><div><h2>{tr('prepPerformance')}</h2><p>Kitchen team · today's tickets</p></div></div></div><div className="prep-stats"><div><strong>18<span>m</span></strong><small>Average prep time</small></div><div><strong>92<span>%</span></strong><small>Within SLA target</small></div><div><strong>{completed.length}</strong><small>Orders handled</small></div></div><div className="prep-progress-label"><span>Kitchen SLA health</span><strong>On track</strong></div><div className="progress-track"><span className="progress-fill fill-green" style={{ width: '92%' }} /></div></section></div>
    <div className="report-footnote"><span><Activity size={15} /> Reports reflect this venue's local order data.</span><span>CSV export includes order-level details.</span></div>
  </>
}

function SettingsPage({ tr, venue, staff, onSave, onStaffChange, onManageRoster }) {
  const [tab, setTab] = useState('general')
  const [saved, setSaved] = useState(false)
  const [form, setForm] = useState({
    venueName: venue.venueName,
    taxRate: venue.taxRate,
    serviceCharge: venue.serviceCharge,
    currency: venue.currency,
    slaMinutes: venue.slaMinutes,
    criticalSlaMinutes: venue.criticalSlaMinutes || venue.slaMinutes + 15,
    kdsRequiresShift: venue.kdsRequiresShift ?? true,
  })
  const tabs = [
    { id: 'general', label: tr('generalService'), icon: Settings },
    { id: 'taxes', label: tr('taxesCharges'), icon: CircleDollarSign },
    { id: 'sla', label: tr('kitchenSla'), icon: ChefHat },
    { id: 'team', label: tr('teamAccess'), icon: Users },
  ]
  const section = {
    general: { title: tr('venueDetails'), hint: tr('venueDetailsHint'), icon: MapPin },
    taxes: { title: tr('servicePricing'), hint: tr('taxChargeHint'), icon: CircleDollarSign },
    sla: { title: tr('kitchenSla'), hint: tr('slaSettingsHint'), icon: Clock3 },
    team: { title: tr('teamAccess'), hint: tr('accessRoleHint'), icon: Users },
  }[tab]
  const change = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }
  const [error, setError] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    try {
      await onSave({
      ...form,
      taxRate: Number(form.taxRate),
      serviceCharge: Number(form.serviceCharge),
      slaMinutes: Number(form.slaMinutes),
      criticalSlaMinutes: Number(form.criticalSlaMinutes),
      })
      setSaved(true)
    } catch (saveError) {
      setSaved(false)
      setError(saveError.message || tr('saveFailed'))
    }
  }
  const Icon = section.icon
  return <>
    <PageHeading eyebrow="VENUE CONFIGURATION" title={tr('settings')} subtitle="Tune the service, tax and kitchen timing for this location." />
    <div className="settings-layout">
      <div className="settings-nav" role="tablist" aria-label={tr('settings')}>
        {tabs.map(({ id, label, icon: TabIcon }) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'selected' : ''} onClick={() => setTab(id)}><TabIcon size={16} />{label}</button>)}
      </div>
      <section className="panel settings-panel">
        <div className="settings-section-head"><div className={`settings-section-icon setting-icon-${tab}`}><Icon size={18} /></div><div><h2>{section.title}</h2><p>{section.hint}</p></div></div>
        <form className="settings-form" onSubmit={submit}>
          {tab === 'general' && <>
            <label>{tr('venueName')}<input required maxLength="80" value={form.venueName} onChange={(event) => change('venueName', event.target.value)} /></label>
            <div className="field-row settings-general-fields"><label>VENUE ID<input value={venue.venueId} disabled /></label><label>VENUE TYPE<input value={venue.type === 'hotel' ? 'Hotel' : 'Restaurant'} disabled /></label></div>
            <label>{tr('currency')}<select value={form.currency} onChange={(event) => change('currency', event.target.value)}><option value="ETB">ETB · Ethiopian birr</option></select></label>
          </>}
          {tab === 'taxes' && <>
            <p className="settings-intro">{tr('servicePricingHint')}</p>
            <div className="field-row settings-two-fields">
              <label>{tr('tax')}<div className="input-suffix"><input type="number" min="0" max="100" step="0.1" required value={form.taxRate} onChange={(event) => change('taxRate', event.target.value)} /><span>%</span></div></label>
              <label>{tr('serviceCharge')}<div className="input-suffix"><input type="number" min="0" max="100" step="0.1" required value={form.serviceCharge} onChange={(event) => change('serviceCharge', event.target.value)} /><span>%</span></div></label>
            </div>
            <div className="settings-info-card"><CircleDollarSign size={17} /><span><strong>{tr('currency')}: {form.currency}</strong><small>These rates are saved to this venue and included in the shared venue configuration.</small></span></div>
          </>}
          {tab === 'sla' && <>
            <p className="settings-intro">{tr('slaSettingsHint')}</p>
            <div className="field-row settings-two-fields">
              <label>{tr('warningThreshold')}<div className="input-suffix"><input type="number" min="1" max="240" required value={form.slaMinutes} onChange={(event) => change('slaMinutes', event.target.value)} /><span>min</span></div></label>
              <label>{tr('criticalThreshold')}<div className="input-suffix"><input type="number" min={Number(form.slaMinutes) || 1} max="360" required value={form.criticalSlaMinutes} onChange={(event) => change('criticalSlaMinutes', event.target.value)} /><span>min</span></div></label>
            </div>
            <div className="sla-preview"><span className="sla-preview-dot warning-dot" />{tr('warningThreshold')}<strong>{form.slaMinutes} min</strong><span className="sla-preview-dot critical-dot" />{tr('criticalThreshold')}<strong>{form.criticalSlaMinutes} min</strong></div>
          </>}
          {tab === 'team' && <>
            <label className="access-toggle"><input type="checkbox" checked={Boolean(form.kdsRequiresShift)} onChange={(event) => change('kdsRequiresShift', event.target.checked)} /><span><strong>{tr('shiftRequirement')}</strong><small>{tr('shiftRequirementHint')}</small></span></label>
            <div className="team-access-heading"><div><h3>{tr('teamMembers')}</h3><span>{staff.length} accounts · This venue</span></div><button type="button" className="button secondary compact" onClick={onManageRoster}><Users size={14} />{tr('manageRoster')}</button></div>
            <div className="team-access-list">{staff.map((person) => <div className="team-access-row" key={person.id}><span className="staff-avatar">{person.name.split(' ').map((part) => part[0]).join('')}</span><span className="team-access-person"><strong>{person.name}</strong><small>{tr(person.role === 'Floor staff' ? 'floorStaff' : 'staffKitchen')}</small></span><button type="button" disabled title="Staff activation is not available through the live API" className={`access-state ${person.active ? 'enabled' : ''}`}><i />{tr(person.active ? 'teamEnabled' : 'teamDisabled')}</button></div>)}</div>
          </>}
          <div className="settings-footer">
            <span className={saved ? 'saved-indicator' : ''}>{error ? <span className="form-error">{error}</span> : <><span className={`pulse-dot ${saved ? 'green-pulse' : ''}`} />{saved ? tr('savedIndicator') : tr('settingsNote')}</>}</span>
            <button className="button primary" type="submit"><Check size={16} />{tr('saveSettings')}</button>
          </div>
        </form>
      </section>
    </div>
  </>
}

function Modal({ modal, setModal, data, tr, activeVenueId, changeVenue, refresh, notify, updateOrder, saveMenuEntry, saveStaffMember, saveVenueSettings, setPage, setFilter, onAcknowledgeStockAlert }) {
  const close = () => setModal(null)
  if (modal.type === 'venue') return <ModalFrame close={close} title={tr('switchVenue')}><div className="venue-options">{data.venues.map((venue) => <button className={`venue-option ${venue.venueId === activeVenueId ? 'selected' : ''}`} key={venue.venueId} onClick={() => { changeVenue(venue.venueId); close() }}><span className="venue-avatar">{venue.type === 'hotel' ? 'H' : 'D'}</span><span><strong>{venue.venueName}</strong><small>{venue.type === 'hotel' ? 'Hotel' : 'Restaurant'} · {venue.venueId}</small></span>{venue.venueId === activeVenueId && <Check size={18} />}</button>)}</div></ModalFrame>
  if (modal.type === 'date-picker') return <DatePickerModal date={modal.date} onSelect={modal.onSelect} close={close} tr={tr} />
  if (modal.type === 'notifications') {
    const stockAlerts = modal.stockAlerts || []
    const orders = modal.orders || []
    return <ModalFrame close={close} title={tr('notificationsTitle')}><div className="notification-list">
      {stockAlerts.length > 0 && <section className="notification-group"><h3>{tr('stockNotifications')}</h3>{stockAlerts.map((alert) => <button className="notification-row" key={`stock-${alert.id}`} onClick={() => onAcknowledgeStockAlert(alert.id)}><span className={`notification-mark ${alert.alert_type === 'out' ? 'cancelled' : 'preparing'}`}><Package size={15} /></span><span><strong>{alert.menu_item_name} · {tr(alert.alert_type === 'out' ? 'outOfStock' : 'lowStock')}</strong><small>{alert.stock_quantity === null ? tr('notTracked') : `${tr('remaining')}: ${alert.stock_quantity}`} · {new Date(alert.created_at).toLocaleString()}</small></span><span className="notification-acknowledge">{tr('acknowledgeAlert')}</span></button>)}</section>}
      {orders.length > 0 && <section className="notification-group"><h3>{tr('orderNotifications')}</h3>{orders.map((order) => <button className="notification-row" key={order.id} onClick={() => { setPage('orders'); setFilter(order.status); close() }}><span className={`notification-mark ${statusClass(order.status)}`}><Bell size={15} /></span><span><strong>{order.status === 'READY' ? `${order.location} · ${tr('statusReady')}` : `${order.id} · ${tr(statusKey(order.status))}`}</strong><small>{order.customer} · {order.createdAt}</small></span><ChevronRight size={15} /></button>)}</section>}
      {!stockAlerts.length && !orders.length && <EmptyState text={tr('noNotifications')} />}
    </div></ModalFrame>
  }
  if (modal.type === 'help') return <ModalFrame close={close} title={tr('helpTitle')}><div className="help-modal-content"><div className="help-modal-icon"><Sparkles size={20} /></div><p>{tr('helpBody')}</p><button className="button primary" onClick={close}>{tr('close')}</button></div></ModalFrame>
  if (modal.type === 'qr-list') return <ModalFrame close={close} title={tr('qrCodes')}><div className="qr-list">{modal.spaces.map((space) => <button key={space.id} onClick={() => setModal({ type: 'qr', space, occupied: space.occupied })}><QrCode size={16} /><span><strong>{space.label}</strong><small>{space.zone}</small></span><ChevronRight size={15} /></button>)}</div></ModalFrame>
  if (modal.type === 'menu-form') return <MenuForm item={modal.item} categories={data.items.filter((entry) => String(entry.venueId) === String(modal.venueId || activeVenueId)).map((entry) => entry.category)} venueId={modal.venueId || activeVenueId} close={close} tr={tr} onSave={saveMenuEntry} />
  if (modal.type === 'staff-form') return <StaffForm person={modal.person} venueId={modal.venueId || activeVenueId} close={close} tr={tr} onSave={saveStaffMember} />
  if (modal.type === 'order-edit') return <OrderEditForm order={modal.order} close={close} tr={tr} updateOrder={updateOrder} />
  if (modal.type === 'floor') return <ModalFrame close={close} title={tr('tablesRooms')} wide><FloorGrid tr={tr} setModal={setModal} venueId={activeVenueId} /></ModalFrame>
  if (modal.type === 'qr') return <ModalFrame close={close} title={`${tr('showQr')} · ${modal.space.label}`}><div className="qr-preview"><div className="qr-graphic"><QRCodeSVG value={`${window.location.origin}/order?venueId=${encodeURIComponent(activeVenueId)}&spaceId=${encodeURIComponent(modal.space.id)}`} size={132} bgColor="#ffffff" fgColor="#0f172a" level="M" /></div><strong>{modal.space.label}</strong><span>{modal.space.zone} · {modal.occupied ? tr('occupied') : tr('availableSpace')}</span><small>Guests scan to browse the menu and order.</small><button className="button secondary full-button" onClick={close}>{tr('close')}</button></div></ModalFrame>
  return null
}

function ModalFrame({ close, title, children, wide = false }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><section className={`modal-card ${wide ? 'wide-modal' : ''}`}><div className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={close}><X size={19} /></button></div>{children}</section></div>
}
function DatePickerModal({ date, onSelect, close, tr }) {
  const [selectedDate, setSelectedDate] = useState(date)
  return <ModalFrame close={close} title={tr('dateLabel')}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSelect(selectedDate); close() }}><label>{tr('dateLabel')}<input type="date" max={localDate()} value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} required /></label><p className="form-hint">{tr('todayOrders')}</p><div className="modal-form-actions"><button type="button" className="button secondary" onClick={close}>{tr('cancel')}</button><button type="submit" className="button primary"><Check size={15} />{tr('apply')}</button></div></form></ModalFrame>
}
function OrderEditForm({ order, close, tr, updateOrder }) {
  const [status, setStatus] = useState(order.status)
  const submit = (event) => {
    event.preventDefault()
    updateOrder(order.id, { status })
    close()
  }
  return <ModalFrame close={close} title={`${tr('editOrder')} · ${order.id}`}><form className="modal-form" onSubmit={submit}>
    <p className="modal-description">Update the order status in the live platform database.</p>
    <label>{tr('status')}<select value={status} onChange={(event) => setStatus(event.target.value)}>{['SENT_TO_KITCHEN', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'].map((value) => <option key={value} value={value}>{tr(statusKey(value))}</option>)}</select></label>
    <div className="modal-form-actions"><button type="button" className="button secondary" onClick={close}>{tr('cancel')}</button><button className="button primary" type="submit"><Check size={15} />{tr('save')}</button></div>
  </form></ModalFrame>
}
function MenuForm({ item, categories, venueId, close, tr, onSave }) {
  const categoryOptions = [...new Set([...categories, item?.category]
    .filter((category) => typeof category === 'string' && category.trim())
    .map((category) => category.trim()))]
  const currentCategory = typeof item?.category === 'string' ? item.category.trim() : ''
  const initialCategorySelection = categoryOptions.find((category) => category === currentCategory) || ''
  const [form, setForm] = useState(item
    ? { ...item, imageUrl: item.imageUrl || '' }
    : { nameEn: '', nameAm: '', category: '', price: '', station: KDS_STATIONS[0], prepMins: 15, available: true, imageUrl: '' })
  const [categorySelection, setCategorySelection] = useState(initialCategorySelection)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [imageSource, setImageSource] = useState('upload')
  const [saving, setSaving] = useState(false)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [previewUrl, setPreviewUrl] = useState('')
  const [selectedFileName, setSelectedFileName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [uploadError, setUploadError] = useState('')
  const fileInputRef = useRef(null)
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  useEffect(() => {
    if (!previewUrl.startsWith('blob:')) return undefined
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])
  const uploadImage = async (file) => {
    setUploadError('')
    setUploadStatus('')
    setPreviewFailed(false)
    const extension = file.name.split('.').pop()?.toLowerCase()
    const allowedExtensions = {
      'image/png': ['png'],
      'image/jpeg': ['jpg', 'jpeg'],
      'image/webp': ['webp'],
    }
    if (!allowedExtensions[file.type]?.includes(extension)) {
      setUploadError('Choose a PNG, JPG, or WEBP image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Image must be 5 MB or smaller.')
      return
    }
    setSelectedFileName(file.name)
    setPreviewUrl(URL.createObjectURL(file))
    setUploading(true)
    setUploadStatus('Uploading image…')
    try {
      const body = new FormData()
      body.append('file', file)
      body.append('upload_preset', import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'dineflow_menu')
      const response = await fetch('https://api.cloudinary.com/v1_1/fteckj4h/image/upload', {
        method: 'POST',
        body,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error?.message || `Cloudinary upload failed (${response.status}).`)
      if (typeof payload?.secure_url !== 'string' || !payload.secure_url) {
        throw new Error('Cloudinary did not return a secure image URL.')
      }
      change('imageUrl', payload.secure_url)
      setUploadStatus('Image uploaded successfully.')
    } catch (error) {
      setUploadError(error.message)
    } finally {
      setUploading(false)
    }
  }
  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      await onSave({ ...form, category: form.category.trim() }, item, venueId, close)
    } finally {
      setSaving(false)
    }
  }
  const imagePreview = imageSource === 'upload' ? previewUrl || form.imageUrl.trim() : form.imageUrl.trim()
  return <ModalFrame close={close} title={item ? `${tr('edit')} menu item` : tr('addItem')}>
    <form className="modal-form" onSubmit={submit}>
      <div className="field-row">
        <label>{tr('nameEn')}<input required value={form.nameEn} onChange={(event) => change('nameEn', event.target.value)} /></label>
        <label>{tr('nameAm')}<input required value={form.nameAm} onChange={(event) => change('nameAm', event.target.value)} /></label>
      </div>
      <div className="field-row">
        <div>
          <label>{tr('category')}<select required value={categorySelection} onChange={(event) => {
            const value = event.target.value
            setCategorySelection(value)
            setNewCategoryName('')
            change('category', value === NEW_CATEGORY_OPTION ? '' : value)
          }}>
            <option value="" disabled>Select category</option>
            {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
            <option value={NEW_CATEGORY_OPTION}>+ Add new category</option>
          </select></label>
          {categorySelection === NEW_CATEGORY_OPTION && <label className="new-category-field">New category<input required value={newCategoryName} onChange={(event) => {
            setNewCategoryName(event.target.value)
            change('category', event.target.value)
          }} /></label>}
        </div>
        <label>{tr('price')}<input type="number" min="0" required value={form.price} onChange={(event) => change('price', event.target.value)} /></label>
      </div>
      <label>{tr('station')}<select value={form.station} onChange={(event) => change('station', event.target.value)}>{KDS_STATIONS.map((station) => <option key={station}>{station}</option>)}</select></label>
      <div className="field-row">
        <label>{tr('prepMins')}<input type="number" min="1" required value={form.prepMins} onChange={(event) => change('prepMins', event.target.value)} /></label>
        <label>AVAILABILITY<select value={String(form.available)} onChange={(event) => change('available', event.target.value === 'true')}><option value="true">{tr('available')}</option><option value="false">{tr('unavailable')}</option></select></label>
      </div>
      <div className="image-source-field">
        <span className="image-source-label">IMAGE SOURCE</span>
        <div className="image-source-toggle" role="group" aria-label="Image source">
          {['upload', 'url'].map((source) => (
            <button
              key={source}
              type="button"
              className={imageSource === source ? 'selected' : ''}
              aria-pressed={imageSource === source}
              disabled={uploading}
              onClick={() => {
                setImageSource(source)
                setUploadError('')
                setUploadStatus('')
              }}
            >{source === 'upload' ? 'Upload file' : 'Image URL'}</button>
          ))}
        </div>
        {imageSource === 'upload' ? <div className="image-upload-panel">
          <div className="image-upload-controls">
            <input
              ref={fileInputRef}
              className="image-file-input"
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) uploadImage(file)
              }}
            />
            <button type="button" className="button secondary" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
              Choose file
            </button>
            <span>{selectedFileName || 'PNG, JPG, or WEBP · max 5 MB'}</span>
          </div>
          {uploadStatus && <p className="image-upload-status" role="status">{uploadStatus}</p>}
          {uploadError && <p className="image-upload-error" role="alert">{uploadError}</p>}
        </div> : <label>IMAGE URL<input type="text" inputMode="url" value={form.imageUrl} placeholder="https://..." onChange={(event) => { change('imageUrl', event.target.value); setPreviewFailed(false) }} /></label>}
      </div>
      {imagePreview && <div className="menu-image-preview">{previewFailed ? <span>Image preview unavailable</span> : <img src={imagePreview} alt={`${form.nameEn || 'Menu item'} preview`} onError={() => setPreviewFailed(true)} />}</div>}
      <div className="modal-form-actions">
        <button type="button" className="button secondary" onClick={close}>{tr('cancel')}</button>
        <button className="button primary" type="submit" disabled={saving || uploading || imageSource === 'upload' && Boolean(uploadError)}><Check size={15} />{tr('save')}</button>
      </div>
    </form>
  </ModalFrame>
}
function StaffForm({ person, venueId, close, tr, onSave }) {
  const [form, setForm] = useState(person || { name: '', role: 'Kitchen staff', station: KDS_STATIONS[0], shift: 'Morning', active: true })
  const [saving, setSaving] = useState(false)
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      await onSave({ ...form, station: form.role === 'Floor staff' ? '' : form.station }, venueId)
      close()
    } finally {
      setSaving(false)
    }
  }
  return <ModalFrame close={close} title={person ? `${tr('edit')} staff member` : tr('addNewStaff')}><form className="modal-form" onSubmit={submit}><label>{tr('name')}<input required value={form.name} onChange={(event) => change('name', event.target.value)} /></label><label>{tr('role')}<select value={form.role} onChange={(event) => change('role', event.target.value)}><option value="Kitchen staff">{tr('roleKitchen')}</option><option value="Floor staff">{tr('roleFloor')}</option></select></label>{form.role === 'Kitchen staff' && <label>{tr('primaryStation')}<select value={form.station || KDS_STATIONS[0]} onChange={(event) => change('station', event.target.value)}>{KDS_STATIONS.map((station) => <option key={station} value={station}>{tr(stationKey(station))}</option>)}</select></label>}<label>{tr('shift')}<select value={form.shift} onChange={(event) => change('shift', event.target.value)}><option value="Morning">{tr('morning')}</option><option value="Afternoon / Evening">{tr('afternoon')}</option><option value="Night shift">{tr('night')}</option></select></label><div className="modal-form-actions"><button type="button" className="button secondary" onClick={close}>{tr('cancel')}</button><button className="button primary" type="submit" disabled={saving}><Check size={15} />{tr('save')}</button></div></form></ModalFrame>
}

export default App
