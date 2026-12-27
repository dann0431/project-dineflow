import { useEffect, useMemo, useState } from 'react';
import ProtectedSuperAdminRoute from './routes/ProtectedSuperAdminRoute.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { getData, subscribe, createVenue as createLocalVenue, updateVenue as updateLocalVenue, setVenueStatus, updateSubscriptionStatus, deleteVenue, recordPayment, updateTicket, addTicketMessage, saveSettings, savePlan, deletePlan, markNotificationRead, markAllNotificationsRead, resetDemoData, resetAdminPassword } from './services/localDataService.js';
import { API_BASE_URL, createPlatformVenue, deletePlatformVenue, getPlatformBilling, getPlatformData, getPlatformSettings, updatePlatformSettings, updatePlatformVenue, updateVenueSubscription } from './services/platformApi.js';
import { getSavedLanguage, getTranslation, saveLanguage } from './i18n/translations.js';
import StatusBadge from './components/common/StatusBadge.jsx';
import VenueAvatar from './components/common/VenueAvatar.jsx';
import MetricCard from './components/dashboard/MetricCard.jsx';
import NotificationDropdown from './components/notifications/NotificationDropdown.jsx';

const navigation = [
  ['overview', 'Platform Overview', '◫'],
  ['venues', 'Restaurants & Hotels', '⌂'],
  ['billing', 'Subscriptions & Billing', '▤'],
  ['analytics', 'Top Active Analytics', '↗'],
  ['support', 'Support & Feedback Center', '◌'],
  ['settings', 'System Settings', '⚙'],
  ['audit', 'Audit Logs', '≡']
];

const currency = (value) => `ETB ${Math.round(Number(value || 0)).toLocaleString('en-US')}`;
const niceDate = (date) => date ? new Date(`${date}T00:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
const initials = (name = '') => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
const verificationLabel = (status) => ({ verified: 'Verified', rejected: 'Rejected' })[status] || 'Pending';
const formatVerifiedAt = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
};
const platformVenuePayload = ({ name, type, phone, location, city, country, tin_number, license_number, verification_status, email, contactEmail, ownerName, ownerEmail, ownerPhone, adminName, adminEmail, password }) => {
  const normalizeEmail = (value) => typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null;
  const normalizedEmail = normalizeEmail(email);
  return {
    name,
    type: String(type || 'restaurant').toLowerCase(),
    phone: phone || null,
    address: location || [city, country].filter(Boolean).join(', ') || null,
    tin_number: tin_number || null,
    license_number: license_number || null,
    verification_status: verification_status || 'pending',
    email: normalizedEmail,
    owner_name: ownerName || null,
    owner_phone: ownerPhone || null,
    admin_name: adminName || null,
    admin_password: password || null,
    ...(!normalizedEmail ? {
      contact_email: normalizeEmail(contactEmail),
      owner_email: normalizeEmail(ownerEmail),
      admin_email: normalizeEmail(adminEmail),
    } : {}),
  };
};
function App() {
  const { user } = useAuth();
  const [data, setData] = useState(getData);
  const [activePage, setActivePage] = useState('overview');
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState(getSavedLanguage);
  const [dateRange, setDateRange] = useState('Last 30 Days');
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [flash, setFlash] = useState('');
  const [platformData, setPlatformData] = useState(null);
  const t = (key) => getTranslation(language, key);

  useEffect(() => subscribe(() => setData(getData())), []);
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    getPlatformData().then((result) => {
      if (!active) return;
      setPlatformData(result);
      if (result.errors.length) setFlash(`Backend sync incomplete: ${result.errors[0]}`);
    }).catch((error) => {
      if (active) setFlash(`Backend sync failed: ${error.message}`);
    });
    return () => { active = false; };
  }, [user]);
  useEffect(() => {
    const expectedPath = user ? '/super-admin' : '/super-admin/login';
    if (window.location.pathname !== expectedPath) window.history.replaceState({}, '', expectedPath);
  }, [user]);
  useEffect(() => {
    if (!flash) return undefined;
    const timer = window.setTimeout(() => setFlash(''), 3500);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const unread = data.notifications.filter((item) => !item.read).length;
  const pageTitle = t(navigation.find(([id]) => id === activePage)?.[0] || 'overview');
  const findVenue = (id) => data.venues.find((venue) => venue.id === id);
  const flashError = (error) => setFlash(error?.message || 'Something went wrong. Please try again.');
  const goTo = (page) => { setActivePage(page); setMobileNav(false); setQuery(''); };
  const liveVenues = platformData?.venues
    ? platformData.venues.map((row) => {
      const databaseId = Number(row.id);
      const venueOrders = platformData.orders?.filter((order) => Number(order.venue_id) === databaseId) || [];
      const venueAdmin = platformData.users?.find((userRow) => Number(userRow.venue_id) === databaseId && userRow.role === 'RESTAURANT_ADMIN');
      return {
        id: String(row.id),
        venueId: String(row.id),
        databaseId,
        name: row.name,
        type: row.type || 'Venue',
        initials: initials(row.name),
        owner: row.owner_name || '',
        ownerEmail: row.owner_email || '',
        adminName: venueAdmin?.name || '',
        adminEmail: venueAdmin?.email || '',
        phone: row.phone || '',
        contactEmail: row.contact_email || '',
        tin_number: row.tin_number || '',
        license_number: row.license_number || '',
        verification_status: row.verification_status || 'pending',
        verified_at: row.verified_at || null,
        country: '',
        city: row.address || '',
        location: row.address || '',
        plan: '',
        fee: 0,
        billingCycle: '',
        status: row.open === false ? 'Suspended' : 'Active',
        registered: row.created_at ? row.created_at.slice(0, 10) : '',
        nextPayment: '',
        users: platformData.users?.filter((userRow) => Number(userRow.venue_id) === databaseId).length || 0,
        orders: venueOrders.length,
        orderValue: venueOrders.reduce((sum, order) => sum + Number(order.total_etb || 0), 0),
        staffActivity: 0,
        adminLogins: 0,
        demo: false,
      };
    })
    : [];
  const platformVenues = liveVenues;
  const liveAudit = Array.isArray(platformData?.audit) ? platformData.audit.map((entry) => ({
    id: String(entry.id),
    action: entry.action,
    target: entry.entity_id || entry.entity_type || '',
    actor: entry.actor_name || String(entry.actor_user_id || 'System'),
    date: entry.created_at ? String(entry.created_at).slice(0, 10) : '',
    time: entry.created_at ? new Date(entry.created_at).toLocaleTimeString() : '',
    detail: typeof entry.details === 'string' ? entry.details : JSON.stringify(entry.details || {}),
  })) : null;
  const platformView = { ...data, venues: platformVenues, audit: liveAudit };

  return (
    <ProtectedSuperAdminRoute>
      <div className="app-shell">
        <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
          <div className="sidebar-brand"><span className="brand-mark">d</span><div><strong>DineFlow</strong><small>PLATFORM ADMIN</small></div><button className="mobile-close icon-button" onClick={() => setMobileNav(false)}>×</button></div>
          <div className="workspace-switch"><span className="workspace-symbol">✳</span><span><b>Platform workspace</b><small>Super Admin</small></span><span className="chevron">⌄</span></div>
          <div className="sidebar-label">WORKSPACE</div>
          <nav className="main-nav">
            {navigation.map(([id, label, icon]) => <button key={id} onClick={() => goTo(id)} className={`nav-item ${activePage === id ? 'selected' : ''}`}><span className="nav-icon">{icon}</span><span>{t(id)}</span>{id === 'support' && data.tickets.filter((ticket) => ['Open', 'In Progress'].includes(ticket.status)).length > 0 && <span className="nav-count">{data.tickets.filter((ticket) => ['Open', 'In Progress'].includes(ticket.status)).length}</span>}</button>)}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-help"><div className="help-mark">?</div><b>Need a hand?</b><p>Visit the platform help center.</p><button onClick={() => goTo('support')}>Get support <span>↗</span></button></div>
            <button className="nav-item logout-item" onClick={() => setModal({ type: 'logout' })}><span className="nav-icon">⇥</span><span>{t('logout')}</span></button>
            <div className="sidebar-version"><span className={`status-dot ${platformData?.errors?.length ? 'amber-dot' : 'green-dot'}`} /> {platformData?.errors?.length ? 'Backend sync incomplete' : platformData ? 'Live backend connected' : 'Connecting to backend'} <span>v1.0.0</span></div>
          </div>
        </aside>
        {mobileNav && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
        <main className="main-panel">
          <header className="topbar">
            <div className="topbar-left"><button className="mobile-menu icon-button" onClick={() => setMobileNav(true)}>☰</button><div className="breadcrumbs">Workspace <span>/</span> <b>{pageTitle}</b></div></div>
            <div className="topbar-actions">
              <div className="global-search"><span>⌕</span><input aria-label="Global search" placeholder={t('search')} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && query) goTo('venues'); }} /><kbd>⌘ K</kbd></div>
              <div className="notification-wrap"><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setNotificationOpen(!notificationOpen)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{unread > 0 && <i>{unread}</i>}</button>{notificationOpen && <NotificationDropdown data={data} onRead={(id) => markNotificationRead(id)} onReadAll={markAllNotificationsRead} onClose={() => setNotificationOpen(false)} />}</div>
              <button className="language-toggle" onClick={() => { const next = language === 'en' ? 'am' : 'en'; setLanguage(next); saveLanguage(next); }} title={t('language')}>{language === 'en' ? <><b>EN</b><span>|</span> አማ</> : <>EN <span>|</span><b>አማ</b></>}</button>
              <button className="profile-chip" onClick={() => setModal({ type: 'profile' })}><span className="avatar">{initials(user?.user?.name || user?.name || 'Super Admin')}</span><span className="profile-name"><b>{user?.user?.name || user?.name || 'Super Admin'}</b><small>Super Admin</small></span><span className="chevron">⌄</span></button>
            </div>
          </header>
          <div className="page-scroll"><div className="page-content">
            {activePage === 'overview' && <Overview data={platformView} platformOrders={platformData?.orders} greetingName={user?.user?.name?.trim() || user?.name?.trim() || 'Super Admin'} t={t} language={language} dateRange={dateRange} setDateRange={setDateRange} onNavigate={goTo} onRegister={() => setModal({ type: 'register' })} />}
            {activePage === 'venues' && <Venues data={platformView} t={t} query={query} setQuery={setQuery} onCreate={() => setModal({ type: 'register' })} onSelect={(venue) => { setSelected(venue); setModal({ type: 'venue' }); }} />}
            {activePage === 'billing' && <BillingPage />}
            {activePage === 'analytics' && <LiveAnalytics data={platformView} orders={platformData?.orders || []} t={t} onSelect={(venue) => { setSelected(venue); setModal({ type: 'venue' }); }} />}
            {activePage === 'support' && <LiveFeedback data={platformView} feedback={platformData?.feedback} t={t} query={query} setQuery={setQuery} />}
            {activePage === 'settings' && <SettingsPage />}
            {activePage === 'audit' && <Audit data={platformView} t={t} query={query} setQuery={setQuery} />}
          </div></div>
          <footer className="page-footer"><span>© {new Date().getFullYear()} DineFlow Technologies</span><span><i className={`status-dot ${platformData?.errors?.length ? 'amber-dot' : 'green-dot'}`} /> {platformData?.errors?.length ? 'Backend sync incomplete' : 'Live backend data'}</span><span>Platform administration</span></footer>
        </main>
        {flash && <div className="toast"><span className="toast-check">✓</span>{flash}<button onClick={() => setFlash('')}>×</button></div>}
        {modal && <Modal type={modal.type} selected={selected} data={data} user={user} onClose={() => { setModal(null); setSelected(null); }} onSuccess={(message) => { setFlash(message); setModal(null); setSelected(null); getPlatformData().then(setPlatformData).catch(flashError); }} onError={flashError} />}
      </div>
    </ProtectedSuperAdminRoute>
  );
}

function SectionHeading({ eyebrow, title, subtitle, action, t = (value) => value }) {
  return <div className="section-heading"><div><p className="eyebrow">{t(eyebrow)}</p><h1>{t(title)}</h1>{subtitle && <p className="section-subtitle">{t(subtitle)}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
}

function buildTrend(data, range, orders = []) {
  const now = new Date();
  let buckets = [];
  let bucketForDate = () => -1;
  if (range === 'Today') {
    buckets = [{ label: 'Today', revenue: 0, venues: 0 }];
    bucketForDate = (date) => date === now.toISOString().slice(0, 10) ? 0 : -1;
  } else if (range === 'Last 7 Days') {
    buckets = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setDate(now.getDate() - (6 - index));
      return { label: date.toLocaleDateString('en', { weekday: 'short' }), date: date.toISOString().slice(0, 10), revenue: 0, venues: 0 };
    });
    const indexes = new Map(buckets.map((item, index) => [item.date, index]));
    bucketForDate = (date) => indexes.has(date) ? indexes.get(date) : -1;
  } else if (range === 'Last 30 Days') {
    buckets = ['26–30d', '21–25d', '16–20d', '11–15d', '6–10d', '0–5d'].map((label) => ({ label, revenue: 0, venues: 0 }));
    bucketForDate = (date) => {
      const daysAgo = (now - new Date(`${date}T00:00:00`)) / 86400000;
      return daysAgo >= 0 && daysAgo < 30 ? Math.min(5, 5 - Math.floor(daysAgo / 5)) : -1;
    };
  } else {
    const months = range === 'Last 3 Months' ? 3 : 12;
    buckets = Array.from({ length: months }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - months + index + 1, 1);
      return { label: date.toLocaleDateString('en', { month: 'short' }), key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`, revenue: 0, venues: 0 };
    });
    const indexes = new Map(buckets.map((item, index) => [item.key, index]));
    bucketForDate = (date) => indexes.get(date.slice(0, 7)) ?? -1;
  }
  orders.forEach((order) => {
    const date = String(order.created_at || '').slice(0, 10);
    const index = bucketForDate(date);
    if (index >= 0) buckets[index].revenue += Number(order.total_etb || 0);
  });
  data.venues.forEach((venue) => {
    const index = bucketForDate(venue.registered);
    if (index >= 0) buckets[index].venues += 1;
  });
  const maxRevenue = Math.max(1, ...buckets.map((item) => item.revenue));
  const maxVenues = Math.max(1, ...buckets.map((item) => item.venues));
  return buckets.map((item) => ({ ...item, revenueHeight: item.revenue ? Math.max(8, item.revenue / maxRevenue * 100) : 3, venueHeight: item.venues ? Math.max(8, item.venues / maxVenues * 100) : 3 }));
}

function usageScore(venue, venues, weights) {
  const maximum = {
    orders: Math.max(1, ...venues.map((item) => item.orders)),
    value: Math.max(1, ...venues.map((item) => item.orderValue)),
    staff: Math.max(1, ...venues.map((item) => item.staffActivity)),
    logins: Math.max(1, ...venues.map((item) => item.adminLogins))
  };
  return Math.round(
    venue.orders / maximum.orders * weights.orders +
    venue.orderValue / maximum.value * weights.value +
    venue.staffActivity / maximum.staff * weights.staff +
    venue.adminLogins / maximum.logins * weights.logins
  );
}

function Overview({ data, platformOrders, greetingName, t, language, dateRange, setDateRange, onNavigate, onRegister }) {
  const total = data.venues.length;
  const active = data.venues.filter((venue) => venue.status === 'Active').length;
  const orders = Array.isArray(platformOrders) ? platformOrders : [];
  const orderValue = orders.reduce((sum, order) => sum + Number(order.total_etb || 0), 0);
  const users = data.venues.reduce((sum, venue) => sum + Number(venue.users || 0), 0);
  const kpis = [
    { label: 'Live venues', value: total, icon: '⌂', tone: 'blue', note: 'From the platform API', trend: 'neutral' },
    { label: 'Open venues', value: active, icon: '✓', tone: 'green', note: 'Current backend status', trend: 'neutral' },
    { label: 'Live orders', value: orders.length, icon: '↗', tone: 'purple', note: 'Across connected venues', trend: 'neutral' },
    { label: 'Order value', value: currency(orderValue), icon: '◉', tone: 'blue', note: 'Sum of live order totals', trend: 'neutral' },
    { label: 'Registered users', value: users, icon: '♙', tone: 'purple', note: 'From live user records', trend: 'neutral' },
  ];
  return <>
    <SectionHeading t={t} eyebrow={new Date().toLocaleDateString(language === 'am' ? 'am-ET' : 'en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()} title={`${t('welcome')}, ${greetingName}`} subtitle="Live platform activity from the Render API and Neon database." action={<button className="button button-primary" onClick={onRegister}>＋ {t('register')}</button>} />
    <div className="kpi-grid">{kpis.map((item) => <MetricCard item={item} key={item.label} />)}</div>
    <section className="panel data-panel"><div className="table-toolbar"><div><h2>Recent platform orders</h2><p>Latest orders returned by the live API</p></div><button className="text-link" onClick={() => onNavigate('venues')}>View venues →</button></div>{!platformOrders && <div className="empty-state"><b>Orders are unavailable</b><p>Check the backend sync error above.</p></div>}{orders.length > 0 && <div className="table-scroll"><table><thead><tr><th>ORDER</th><th>VENUE</th><th>CUSTOMER</th><th>STATUS</th><th>TOTAL</th><th>CREATED</th></tr></thead><tbody>{orders.slice(0, 10).map((order) => <tr key={order.id}><td>#{order.id}</td><td>{data.venues.find((venue) => venue.databaseId === Number(order.venue_id))?.name || `Venue ${order.venue_id}`}</td><td>{order.customer_name || 'Customer'}</td><td>{order.kitchen_status || '—'}</td><td>{currency(order.total_etb)}</td><td>{order.created_at ? new Date(order.created_at).toLocaleString() : '—'}</td></tr>)}</tbody></table></div>}{platformOrders && !orders.length && <div className="empty-state"><b>No live orders found</b></div>}</section>
  </>;
}

function Venues({ data, t, query, setQuery, onCreate, onSelect }) {
  const [filter, setFilter] = useState('All venues');
  const [sort, setSort] = useState('Newest first');
  const [page, setPage] = useState(1);
  const pageSize = 6;
  const filtered = useMemo(() => {
    const term = query.toLowerCase();
    const rows = data.venues.filter((venue) => (filter === 'All venues' || venue.status === filter) && `${venue.name} ${venue.id} ${venue.adminEmail} ${venue.owner} ${venue.city} ${venue.tin_number || ''} ${venue.license_number || ''}`.toLowerCase().includes(term));
    if (sort === 'Name A–Z') rows.sort((a, b) => a.name.localeCompare(b.name));
    else rows.sort((a, b) => String(b.registered || '').localeCompare(String(a.registered || '')));
    return rows;
  }, [data.venues, filter, query, sort]);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  return <>
    <SectionHeading t={t} eyebrow="TENANT MANAGEMENT" title="Restaurants & Hotels" subtitle="Manage live venue records connected to DineFlow." action={<button className="button button-primary" onClick={onCreate}>＋ {t('Register new venue')}</button>} />
    <div className="summary-strip"><div><span className="summary-icon blue">⌂</span><span><small>Total venues</small><b>{data.venues.length}</b></span></div><div><span className="summary-icon green">✓</span><span><small>Active</small><b>{data.venues.filter((venue) => venue.status === 'Active').length}</b></span></div><div><span className="summary-icon amber">◷</span><span><small>On trial</small><b>{data.venues.filter((venue) => venue.status === 'Trial').length}</b></span></div><div><span className="summary-icon red">⊘</span><span><small>Suspended</small><b>{data.venues.filter((venue) => venue.status === 'Suspended').length}</b></span></div><div className="summary-extra"><small>Platform occupancy</small><div className="occupancy"><i style={{ width: `${data.venues.length ? Math.min(100, data.venues.filter((venue) => venue.status === 'Active').length / data.venues.length * 100) : 0}%` }} /></div><span>{data.venues.length ? Math.round(data.venues.filter((venue) => venue.status === 'Active').length / data.venues.length * 100) : 0}% active</span></div></div>
    <section className="panel data-panel"><div className="table-toolbar"><div><h2>All venues <span className="count-badge">{filtered.length}</span></h2><p>Live venue records</p></div><div className="table-filters"><div className="table-search"><span>⌕</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search venues..." /></div><select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}><option value="All venues">All venues</option><option value="Active">Open</option><option value="Suspended">Closed</option></select><select value={sort} onChange={(event) => setSort(event.target.value)}><option>Newest first</option><option>Name A–Z</option></select></div></div>
      <div className="table-scroll"><table><thead><tr><th>VENUE</th><th>OWNER / ADMIN</th><th>LOCATION</th><th>SUBSCRIPTION</th><th>STATUS</th><th>LEGAL VERIFICATION</th><th>REGISTERED</th><th>NEXT PAYMENT</th><th></th></tr></thead><tbody>{visible.map((venue) => <tr key={venue.id} onClick={() => onSelect(venue)}><td><div className="venue-cell"><VenueAvatar venue={venue} /><span><b>{venue.name}</b><small>{venue.venueId} · Live record</small></span></div></td><td><b>{venue.owner || '—'}</b><small>{venue.adminEmail || '—'}</small></td><td><b>{venue.city || '—'}</b><small>{venue.phone || '—'}</small></td><td><span>Not configured</span></td><td><StatusBadge status={venue.status} /></td><td><StatusBadge status={verificationLabel(venue.verification_status)} />{venue.tin_number && <small className="verification-table-detail">TIN: {venue.tin_number}</small>}{venue.license_number && <small className="verification-table-detail">License: {venue.license_number}</small>}{venue.verification_status === 'verified' && venue.verified_at && <small className="verification-table-detail">{formatVerifiedAt(venue.verified_at)}</small>}</td><td>{niceDate(venue.registered)}</td><td>—</td><td><button className="row-more" aria-label={`Open ${venue.name}`} onClick={(event) => { event.stopPropagation(); onSelect(venue); }}>•••</button></td></tr>)}</tbody></table></div>
      {visible.length === 0 && <div className="empty-state"><span>⌕</span><b>No venues found</b><p>Try adjusting your search or filters.</p></div>}
      <div className="table-pagination"><span>Showing <b>{filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)}</b> of <b>{filtered.length}</b> venues</span><div><button disabled={page === 1} onClick={() => setPage(page - 1)}>← Previous</button><span className="page-current">{page}</span><button disabled={page * pageSize >= filtered.length} onClick={() => setPage(page + 1)}>Next →</button></div></div>
    </section>
  </>;
}

function Billing({ data, t, onPay, onPlan }) {
  const [tab, setTab] = useState('Billing overview');
  const mrr = data.venues.filter((venue) => venue.status === 'Active').reduce((sum, venue) => sum + (venue.billingCycle === 'Annual' ? venue.fee / 12 : venue.fee), 0);
  const paidPayments = data.payments.filter((payment) => payment.status === 'Paid');
  const monthKey = new Date().toISOString().slice(0, 7);
  const collected = paidPayments.reduce((sum, payment) => sum + payment.amount, 0);
  const thisMonth = paidPayments.filter((payment) => payment.date.startsWith(monthKey)).reduce((sum, payment) => sum + payment.amount, 0);
  const pendingAmount = data.payments.filter((payment) => payment.status === 'Pending').reduce((sum, payment) => sum + payment.amount, 0);
  const overdueAmount = data.payments.filter((payment) => payment.status === 'Overdue').reduce((sum, payment) => sum + payment.amount, 0);
  const todayKey = new Date().toISOString().slice(0, 10);
  const renewalLimit = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const upcoming = data.subscriptions.filter((subscription) => ['Active', 'Trial'].includes(subscription.status) && subscription.nextPayment >= todayKey && subscription.nextPayment <= renewalLimit).length;
  const upcomingVenues = data.venues.filter((venue) => {
    const subscription = data.subscriptions.find((item) => item.venueId === venue.id);
    return ['Active', 'Trial'].includes(subscription?.status) && venue.nextPayment >= todayKey && venue.nextPayment <= renewalLimit;
  }).sort((a, b) => a.nextPayment.localeCompare(b.nextPayment));
  const billingKpis = [
    ['Monthly recurring revenue', currency(mrr), 'Based on active subscriptions', 'blue'],
    ['Annual recurring revenue', currency(mrr * 12), 'Run-rate projection', 'purple'],
    ['Revenue this month', currency(thisMonth), 'Paid invoices this month', 'green'],
    ['Total collected', currency(collected), 'Across recorded payments', 'green'],
    ['Pending payments', currency(pendingAmount), 'Awaiting payment', 'amber'],
    ['Overdue payments', currency(overdueAmount), `${data.payments.filter((payment) => payment.status === 'Overdue').length} overdue invoices`, 'red'],
    ['Upcoming renewals', upcoming, 'Within the next 30 days', 'blue'],
    ['Cancelled subscriptions', data.subscriptions.filter((subscription) => subscription.status === 'Cancelled').length, 'Across all plans', 'purple']
  ];
  return <>
    <SectionHeading t={t} eyebrow="REVENUE OPERATIONS" title="Subscriptions & Billing" subtitle="Plan management, invoices, and payment health across your venues." action={<button className="button button-secondary" onClick={() => onPlan(null)}>＋ {t('Create plan')}</button>} />
    <div className="billing-kpi-grid">{billingKpis.map(([label, value, note, tone]) => <div className="billing-kpi panel" key={label}><span className={`kpi-icon ${tone}`}>{tone === 'green' ? '◉' : tone === 'amber' ? '◷' : '↗'}</span><small>{t(label)}</small><b>{value}</b><span className="small-note">{t(note)}</span></div>)}</div>
    <div className="tabs-row">{['Billing overview', 'Plans & pricing', 'Invoices & payments'].map((item) => <button className={tab === item ? 'tab-active' : ''} key={item} onClick={() => setTab(item)}>{t(item)}</button>)}<span className="billing-sync">● {t('Live data · Local demo')}</span></div>
    {tab === 'Billing overview' && <div className="billing-columns"><section className="panel"><div className="panel-heading"><div><h2>{t('Venue billing')}</h2><p>{t('Subscription status and next payment')}</p></div><button className="text-link" onClick={() => setTab('Invoices & payments')}>{t('Payment history')} →</button></div><div className="compact-table billing-table"><div className="compact-row table-head"><span>{t('VENUE')}</span><span>{t('PLAN')}</span><span>{t('NEXT PAYMENT')}</span><span>{t('STATUS')}</span><span></span></div>{data.venues.map((venue) => <div className="compact-row" key={venue.id}><div className="venue-cell"><span className="venue-avatar">{venue.initials}</span><span><b>{venue.name}</b><small>{venue.venueId}</small></span></div><span>{venue.plan}<small className="table-subtext">{currency(venue.fee)}/{venue.billingCycle === 'Annual' ? 'yr' : 'mo'}</small></span><span>{niceDate(venue.nextPayment)}</span><span><StatusBadge status={data.payments.find((payment) => payment.venueId === venue.id)?.status || venue.status} /></span><button className="mini-button" onClick={() => onPay(venue)}>{t('Record payment')}</button></div>)}</div></section><section className="panel renewal-panel"><div className="panel-heading"><div><h2>{t('Renewals coming up')}</h2><p>{t('Next 30 days')}</p></div><span className="count-badge">{upcomingVenues.length}</span></div>{upcomingVenues.map((venue) => <div className="renewal-row" key={venue.id}><span className="renewal-date">{new Date(`${venue.nextPayment}T00:00:00`).toLocaleDateString('en', { day: '2-digit', month: 'short' })}</span><span className="venue-avatar small-avatar">{venue.initials}</span><span><b>{venue.name}</b><small>{venue.plan} plan</small></span><b>{currency(venue.fee)}</b></div>)}{upcomingVenues.length === 0 && <div className="empty-state"><b>{t('No upcoming renewals')}</b></div>}<div className="grace-note"><span>ⓘ</span> {data.settings.gracePeriod}-day {t('grace period is configured for overdue renewals')}</div></section></div>}
    {tab === 'Plans & pricing' && <div className="plans-grid">{data.plans.map((plan) => <div className="plan-card panel" key={plan.id}><div className="plan-card-top"><span className={`plan-symbol ${plan.name.toLowerCase()}`}>{plan.name === 'Basic' ? '✳' : plan.name === 'Standard' ? '✦' : '✹'}</span><button className="row-more" onClick={() => onPlan(plan)}>•••</button></div><h2>{plan.name}</h2><p className="plan-description">{plan.name === 'Basic' ? 'Everything to get started.' : plan.name === 'Standard' ? 'For teams ready to grow.' : 'Powerful tools at every scale.'}</p><div className="plan-price">{currency(plan.monthly)}<small> / month</small></div><div className="annual-price">{currency(plan.annual)} billed annually</div><div className="plan-divider" /><ul><li>{plan.staffLimit} staff accounts</li><li>{plan.adminLimit} admin accounts</li><li>{plan.modules}</li><li>{plan.analytics ? 'Advanced analytics' : 'Essential reports'}</li><li>{plan.support} support</li></ul><div className="plan-card-footer"><StatusBadge status={plan.active ? 'Active' : 'Suspended'} /><button className="text-link" onClick={() => onPlan(plan)}>Edit plan →</button></div></div>)}<button className="add-plan-card" onClick={() => onPlan(null)}><span>＋</span><b>Create a custom plan</b><small>Set fees, limits, and platform features</small></button></div>}
    {tab === 'Invoices & payments' && <section className="panel data-panel"><div className="table-toolbar"><div><h2>{t('Invoices & payments')} <span className="count-badge">{data.payments.length}</span></h2><p>{t('All billing activity across your platform')}</p></div><button className="button button-secondary" onClick={() => window.print()}>⇩ {t('Export invoices')}</button></div><div className="table-scroll"><table><thead><tr><th>{t('INVOICE')}</th><th>{t('VENUE')}</th><th>{t('ISSUE DATE')}</th><th>{t('PAYMENT METHOD')}</th><th>{t('AMOUNT')}</th><th>{t('STATUS')}</th><th>{t('ACTION')}</th></tr></thead><tbody>{data.payments.map((payment) => <tr key={payment.id}><td><b>{payment.invoice}</b></td><td>{findVenueName(data, payment.venueId)}</td><td>{niceDate(payment.date)}</td><td>{payment.method}</td><td className="amount-cell">{currency(payment.amount)}</td><td><StatusBadge status={payment.status} /></td><td><button className="text-link" onClick={() => downloadInvoice(payment, findVenueName(data, payment.venueId))}>{t('Download invoice')} ↓</button></td></tr>)}</tbody></table></div></section>}
    <div className="billing-footer-note"><span>ⓘ</span><span><b>{t('Reminder rules & grace period')}</b><small>{t('Payment reminders go out')} {data.settings.reminderDays} {t('days before renewal. Update rules in System Settings.')}</small></span><span className="reminder-chip">{data.settings.gracePeriod}-{t('day grace period')}</span></div>
  </>;
}

function findVenue(data, id) { return data.venues.find((venue) => venue.id === id); }
function findVenueName(data, id) { return findVenue(data, id)?.name || 'Deleted venue'; }
function downloadInvoice(payment, venueName) {
  const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const invoice = `<!doctype html><html><head><meta charset="utf-8"><title>${escape(payment.invoice)}</title><style>body{font:15px Arial,sans-serif;color:#17243a;max-width:680px;margin:60px auto;padding:32px;border:1px solid #e2e8f0}h1{color:#2563eb}small{color:#64748b}table{width:100%;margin-top:30px;border-collapse:collapse}td{padding:14px 8px;border-bottom:1px solid #e2e8f0}.total{font-weight:bold;font-size:20px;text-align:right}</style></head><body><h1>DineFlow</h1><p>Payment invoice</p><p><b>${escape(payment.invoice)}</b><br><small>Issued ${escape(niceDate(payment.date))}</small></p><table><tr><td>Venue</td><td>${escape(venueName)}</td></tr><tr><td>Payment method</td><td>${escape(payment.method)}</td></tr><tr><td>Status</td><td>${escape(payment.status)}</td></tr><tr><td class="total">Total</td><td class="total">${escape(currency(payment.amount))}</td></tr></table><p><small>Generated from the DineFlow Super Admin demo.</small></p></body></html>`;
  const url = URL.createObjectURL(new Blob([invoice], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${payment.invoice}.html`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Analytics({ data, t, onSelect }) {
  const [filter, setFilter] = useState('All plans');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [dateFilter, setDateFilter] = useState('All time');
  const weights = data.settings.scoreWeights;
  const minimumDate = dateFilter === 'All time' ? null : new Date(Date.now() - Number(dateFilter.match(/\d+/)?.[0] || 0) * (dateFilter.includes('Months') ? 30 : 1) * 86400000).toISOString().slice(0, 10);
  const ranked = data.venues.filter((venue) => (filter === 'All plans' || venue.plan === filter) && (statusFilter === 'All statuses' || venue.status === statusFilter) && (!minimumDate || venue.registered >= minimumDate)).map((venue) => {
    const score = usageScore(venue, data.venues, weights);
    const category = score >= data.settings.thresholds.high ? 'High Usage' : score >= data.settings.thresholds.growing ? 'Growing' : score >= data.settings.thresholds.low ? 'Low Activity' : 'Inactive';
    return { ...venue, score, category };
  }).sort((a, b) => b.score - a.score);
  return <>
    <SectionHeading t={t} eyebrow="PLATFORM INTELLIGENCE" title="Top Active Analytics" subtitle="Understand engagement and identify venues that need support." action={<><select className="select-control" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>{['All time', 'Last 7 days', 'Last 30 days', 'Last 3 months', 'Last 12 months'].map((value) => <option key={value} value={value}>{t(value)}</option>)}</select><select className="select-control" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="All plans">{t('All plans')}</option>{data.plans.map((plan) => <option key={plan.id} value={plan.name}>{plan.name}</option>)}</select><select className="select-control" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All statuses">{t('All statuses')}</option>{['Active', 'Trial', 'Suspended'].map((status) => <option key={status} value={status}>{t(status)}</option>)}</select></>} />
    <div className="analytics-intro panel"><div><span className="analytics-symbol">↗</span><span><b>{t('Usage score methodology')}</b><small>{t('Scores combine order activity, POS value, staff activity, and admin engagement.')}</small></span></div><div className="weight-pills"><span>{t('Order volume')} <b>{weights.orders}%</b></span><span>{t('POS value')} <b>{weights.value}%</b></span><span>{t('Staff activity')} <b>{weights.staff}%</b></span><span>{t('Admin logins')} <b>{weights.logins}%</b></span></div></div>
    <div className="analytics-overview-grid"><div className="panel usage-chart-panel"><div className="panel-heading"><div><h2>{t('Venue engagement comparison')}</h2><p>{t('Weighted activity score · higher is more active')}</p></div><span className="chart-period">{t('This month')} ⌄</span></div><div className="horizontal-chart">{ranked.slice(0, 6).map((venue, index) => <button className="horizontal-bar-row" key={venue.id} onClick={() => onSelect(venue)}><span>{venue.name}</span><span className="horizontal-bar-track"><i className={`bar-tone-${index % 4}`} style={{ width: `${venue.score}%` }} /></span><b>{venue.score}</b></button>)}</div><div className="chart-scale"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div></div><div className="panel category-panel"><div className="panel-heading"><div><h2>{t('Engagement health')}</h2><p>{t('Venue activity distribution')}</p></div></div>{['High Usage', 'Growing', 'Low Activity', 'Inactive'].map((category, index) => { const count = ranked.filter((venue) => venue.category === category).length; return <div className="category-row" key={category}><span className={`category-dot category-${index}`} /><span>{t(category)}</span><b>{count}</b><div className="category-meter"><i style={{ width: `${ranked.length ? count / ranked.length * 100 : 0}%` }} /></div></div>; })}<div className="category-foot">{t('Score thresholds are configurable in')} <b>{t('System Settings')}</b>.</div></div></div>
    <section className="panel data-panel"><div className="table-toolbar"><div><h2>{t('Venue usage leaderboard')}</h2><p>{t('Ranked using the weighted platform score')}</p></div><span className="demo-explainer"><i className="demo-tag">DEMO</i> {t('Seed venue')} <i className="custom-tag">NEW</i> {t('Added by you')}</span></div><div className="table-scroll"><table><thead><tr><th>{t('RANK / VENUE')}</th><th>{t('PLAN')}</th><th>{t('ORDERS')}</th><th>{t('POS VALUE')}</th><th>{t('STAFF ACTIVITY')}</th><th>{t('ADMIN LOGINS')}</th><th>{t('USAGE SCORE')}</th><th>{t('ENGAGEMENT')}</th><th></th></tr></thead><tbody>{ranked.map((venue, index) => <tr key={venue.id}><td><div className="venue-cell"><span className="rank-number">{String(index + 1).padStart(2, '0')}</span><span className="venue-avatar">{venue.initials}</span><span><b>{venue.name}</b><small>{venue.demo ? t('Demo venue') : t('Added by you')}</small></span></div></td><td>{venue.plan}</td><td>{venue.orders.toLocaleString()}</td><td>{currency(venue.orderValue)}</td><td><div className="table-progress"><i style={{ width: `${venue.staffActivity}%` }} /></div>{venue.staffActivity}%</td><td>{venue.adminLogins}</td><td><b className="score-num">{venue.score}</b><div className="mini-progress"><i style={{ width: `${venue.score}%` }} /></div></td><td><span className={`engagement-pill engagement-${venue.category.toLowerCase().replace(' ', '-')}`}>{t(venue.category)}</span></td><td><button className="text-link" onClick={() => onSelect(venue)}>{t('Details')} ↗</button></td></tr>)}</tbody></table></div></section>
  </>;
}

function Support({ data, feedback, t, query, setQuery, onSelect }) {
  const [filter, setFilter] = useState('All tickets');
  const filtered = data.tickets.filter((ticket) => (filter === 'All tickets' || ticket.status === filter) && `${ticket.id} ${ticket.subject} ${ticket.from} ${findVenueName(data, ticket.venueId)}`.toLowerCase().includes(query.toLowerCase()));
  const feedbackRows = feedback?.filter((item) => `${item.customer_name || ''} ${item.contact_info || ''} ${item.message || ''}`.toLowerCase().includes(query.toLowerCase())) || [];
  const stats = [['Total tickets', data.tickets.length, 'all'], ['Open', data.tickets.filter((ticket) => ticket.status === 'Open').length, 'blue'], ['In progress', data.tickets.filter((ticket) => ticket.status === 'In Progress').length, 'purple'], ['Waiting for venue', data.tickets.filter((ticket) => ticket.status === 'Waiting for Restaurant').length, 'amber'], ['Resolved', data.tickets.filter((ticket) => ticket.status === 'Resolved').length, 'green'], ['High priority', data.tickets.filter((ticket) => ticket.priority === 'High' && !['Resolved', 'Closed'].includes(ticket.status)).length, 'red']];
  return <>
    <SectionHeading t={t} eyebrow="CUSTOMER CARE" title="Support & Feedback Center" subtitle="Help restaurant and hotel teams keep service moving." action={<button className="button button-secondary">⇩ {t('Export tickets')}</button>} />
    <div className="support-stat-grid">{stats.map(([label, value, tone]) => <div className="support-stat panel" key={label}><small>{t(label)}</small><b className={`stat-${tone}`}>{value}</b></div>)}</div>
    <section className="panel data-panel support-inbox"><div className="table-toolbar"><div><h2>{t('Support inbox')} <span className="count-badge">{filtered.length}</span></h2><p>{t('Venue issues and customer feedback')}</p></div><div className="table-filters"><div className="table-search"><span>⌕</span><input placeholder={t('Search tickets...')} value={query} onChange={(event) => setQuery(event.target.value)} /></div><select value={filter} onChange={(event) => setFilter(event.target.value)}>{['All tickets', 'Open', 'In Progress', 'Waiting for Restaurant', 'Resolved', 'Closed'].map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></div></div><div className="table-scroll"><table><thead><tr><th>{t('TICKET')}</th><th>{t('VENUE / REQUESTER')}</th><th>{t('CATEGORY')}</th><th>{t('PRIORITY')}</th><th>{t('STATUS')}</th><th>{t('ASSIGNEE')}</th><th>{t('UPDATED')}</th><th></th></tr></thead><tbody>{filtered.map((ticket) => <tr key={ticket.id} onClick={() => onSelect(ticket)}><td><b className="ticket-id">{ticket.id}</b><small>{ticket.subject}</small></td><td><b>{findVenueName(data, ticket.venueId)}</b><small>{ticket.from}</small></td><td>{ticket.category}</td><td><span className={`priority-pill priority-${ticket.priority.toLowerCase()}`}><i />{t(ticket.priority)}</span></td><td><StatusBadge status={ticket.status} /></td><td>{ticket.assignee}</td><td>{niceDate(ticket.updated)}</td><td><button className="row-more" onClick={(event) => { event.stopPropagation(); onSelect(ticket); }}>→</button></td></tr>)}</tbody></table></div>{filtered.length === 0 && <div className="empty-state"><span>◌</span><b>{t('No tickets match this view')}</b><p>{t('Adjust your search or status filter.')}</p></div>}</section>
    {feedback !== undefined && feedback !== null && <section className="panel data-panel"><div className="table-toolbar"><div><h2>{t('Customer feedback')} <span className="count-badge">{feedbackRows.length}</span></h2><p>{t('Feedback submitted across connected venues')}</p></div></div><div className="table-scroll"><table><thead><tr><th>{t('VENUE')}</th><th>{t('CUSTOMER')}</th><th>{t('MESSAGE')}</th><th>{t('SUBMITTED')}</th></tr></thead><tbody>{feedbackRows.map((item) => { const venue = data.venues.find((entry) => entry.databaseId === Number(item.venue_id)); return <tr key={item.id}><td>{venue?.name || 'Venue'}</td><td><b>{item.customer_name || 'Customer'}</b><small>{item.contact_info || ''}</small></td><td>{item.message || '—'}</td><td>{item.created_at ? new Date(item.created_at).toLocaleString() : '—'}</td></tr>; })}</tbody></table></div>{feedbackRows.length === 0 && <div className="empty-state"><b>{t('No customer feedback found')}</b></div>}</section>}
    <div className="support-note"><span>✳</span><span><b>{t('Great support builds great partnerships')}</b><small>{t('Public replies are shared with venue admins. Private notes remain visible to the platform team only.')}</small></span></div>
  </>;
}

function UnavailablePage({ title, message }) {
  return <section className="panel data-panel">
    <div className="section-heading"><div><p className="eyebrow">LIVE BACKEND</p><h1>{title}</h1></div></div>
    <div className="empty-state"><b>Not available from the live API</b><p>{message}</p></div>
  </section>;
}

function BillingPage() {
  const [billing, setBilling] = useState(null);
  const [forms, setForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    getPlatformBilling()
      .then((result) => { if (active) setBilling(result); })
      .catch((reason) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const formFor = (venue) => forms[venue.venue_id] || {
    plan_name: venue.plan_name || '',
    status: venue.status || '',
    monthly_price_etb: venue.monthly_price_etb ?? '',
    billing_cycle: venue.billing_cycle || '',
    next_billing_date: venue.next_billing_date ? String(venue.next_billing_date).slice(0, 10) : '',
  };
  const setField = (venueId, field, value) => {
    setForms((current) => ({
      ...current,
      [venueId]: { ...formFor(billing.subscriptions.find((row) => row.venue_id === venueId)), [field]: value },
    }));
    setSuccess('');
  };
  const save = async (event, venue) => {
    event.preventDefault();
    const form = formFor(venue);
    setSavingId(venue.venue_id);
    setError('');
    setSuccess('');
    try {
      await updateVenueSubscription(venue.venue_id, {
        ...form,
        monthly_price_etb: Number(form.monthly_price_etb),
        next_billing_date: form.next_billing_date || null,
      });
      setBilling(await getPlatformBilling());
      setForms((current) => {
        const next = { ...current };
        delete next[venue.venue_id];
        return next;
      });
      setSuccess(`Subscription saved for ${venue.venue_name}.`);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSavingId(null);
    }
  };
  const formatEtb = (value) =>
    `ETB ${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return <>
    <SectionHeading eyebrow="REVENUE OPERATIONS" title="Subscriptions & Billing" subtitle="Live subscription records and monthly recurring value from the platform database." />
    {loading && <div className="panel empty-state">Loading live billing records…</div>}
    {error && <div className="form-alert" role="alert">{error}<button className="text-link" onClick={() => { setError(''); setLoading(true); getPlatformBilling().then(setBilling).catch((reason) => setError(reason.message)).finally(() => setLoading(false)); }}> Retry</button></div>}
    {success && <div className="inline-success" role="status">{success}</div>}
    {billing && <>
      <div className="billing-kpi-grid">
        {[
          ['Active subscriptions', billing.summary.active_count],
          ['Trial subscriptions', billing.summary.trial_count],
          ['Past due', billing.summary.past_due_count],
          ['Monthly recurring', formatEtb(billing.summary.monthly_recurring_etb)],
        ].map(([label, value]) => <div className="billing-kpi panel" key={label}><small>{label}</small><b>{value}</b><span className="small-note">Live database total</span></div>)}
      </div>
      <section className="panel data-panel">
        <div className="table-toolbar"><div><h2>Venue subscriptions <span className="count-badge">{billing.subscriptions.length}</span></h2><p>Records are saved to the live platform database.</p></div></div>
        <div className="table-scroll"><table><thead><tr><th>VENUE</th><th>PLAN</th><th>STATUS</th><th>MONTHLY PRICE</th><th>BILLING CYCLE</th><th>NEXT BILLING</th><th>LAST PAID</th><th /></tr></thead><tbody>
          {billing.subscriptions.map((venue) => {
            const form = formFor(venue);
            const formId = `billing-form-${venue.venue_id}`;
            return <tr key={venue.venue_id}>
              <td><b>{venue.venue_name}</b><small>Venue #{venue.venue_id}</small></td>
              <td><select form={formId} required aria-label={`Plan for ${venue.venue_name}`} value={form.plan_name} onChange={(event) => setField(venue.venue_id, 'plan_name', event.target.value)}><option value="">Select plan</option>{['Starter', 'Pro', 'Enterprise'].map((plan) => <option key={plan}>{plan}</option>)}</select></td>
              <td><select form={formId} required aria-label={`Status for ${venue.venue_name}`} value={form.status} onChange={(event) => setField(venue.venue_id, 'status', event.target.value)}><option value="">Select status</option>{['active', 'trial', 'past_due', 'cancelled'].map((status) => <option key={status}>{status}</option>)}</select></td>
              <td><label htmlFor={`price-${venue.venue_id}`}>ETB</label><input form={formId} id={`price-${venue.venue_id}`} required type="number" min="0" max="9999999999.99" step="0.01" value={form.monthly_price_etb} onChange={(event) => setField(venue.venue_id, 'monthly_price_etb', event.target.value)} /></td>
              <td><select form={formId} required aria-label={`Billing cycle for ${venue.venue_name}`} value={form.billing_cycle} onChange={(event) => setField(venue.venue_id, 'billing_cycle', event.target.value)}><option value="">Select cycle</option><option value="monthly">Monthly</option><option value="annual">Annual</option></select></td>
              <td><input form={formId} aria-label={`Next billing date for ${venue.venue_name}`} type="date" value={form.next_billing_date} onChange={(event) => setField(venue.venue_id, 'next_billing_date', event.target.value)} /></td>
              <td>{venue.last_paid_at ? new Date(venue.last_paid_at).toLocaleDateString() : '—'}</td>
              <td><form id={formId} onSubmit={(event) => save(event, venue)}><button className="button button-primary" type="submit" disabled={savingId === venue.venue_id}>{savingId === venue.venue_id ? 'Saving…' : 'Save'}</button></form></td>
            </tr>;
          })}
        </tbody></table></div>
        {!billing.subscriptions.length && !loading && <div className="empty-state"><b>No live venues found</b><p>There are no venue records to assign subscriptions to.</p></div>}
      </section>
    </>}
  </>;
}

function SettingsPage() {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const applySettings = (result) => {
    setSettings(result.settings);
    setForm({
      platform_name: result.settings.platform_name,
      default_currency: result.settings.default_currency,
      default_language: result.settings.default_language,
      support_email: result.settings.support_email || '',
      maintenance_mode: result.settings.maintenance_mode,
      allow_new_registrations: result.settings.allow_new_registrations,
    });
  };
  useEffect(() => {
    let active = true;
    getPlatformSettings()
      .then((result) => { if (active) applySettings(result); })
      .catch((reason) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const setField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setSuccess('');
  };
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const result = await updatePlatformSettings(form);
      applySettings(result);
      setSuccess('System settings saved.');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  };
  const reload = async () => {
    setLoading(true);
    setError('');
    try { applySettings(await getPlatformSettings()); }
    catch (reason) { setError(reason.message); }
    finally { setLoading(false); }
  };

  return <>
    <SectionHeading eyebrow="PLATFORM CONFIGURATION" title="System Settings" subtitle="Platform-wide defaults saved in the live database." />
    {loading && <div className="panel empty-state">Loading live system settings…</div>}
    {error && <div className="form-alert" role="alert">{error}{!form && <button className="text-link" onClick={reload}> Retry</button>}</div>}
    {success && <div className="inline-success" role="status">{success}</div>}
    {form && <form className="settings-layout" onSubmit={save}>
      <div className="settings-main">
        <section className="panel settings-card">
          <div className="settings-card-heading"><span className="settings-icon blue">⚙</span><span><h2>Platform defaults</h2><p>Current configuration from PostgreSQL.</p></span></div>
          <div className="settings-fields">
            <label>Platform name<input required maxLength="120" value={form.platform_name} onChange={(event) => setField('platform_name', event.target.value)} /></label>
            <label>Default currency<select value={form.default_currency} onChange={(event) => setField('default_currency', event.target.value)}>{['ETB', 'USD', 'KES'].map((currencyCode) => <option key={currencyCode}>{currencyCode}</option>)}</select></label>
            <label>Default language<select value={form.default_language} onChange={(event) => setField('default_language', event.target.value)}><option value="en">English</option><option value="am">Amharic</option></select></label>
            <label>Support email<input type="email" value={form.support_email} onChange={(event) => setField('support_email', event.target.value)} placeholder="Optional" /></label>
          </div>
        </section>
        <section className="panel settings-card">
          <div className="settings-card-heading"><span className="settings-icon slate">⌑</span><span><h2>Platform availability</h2><p>These controls are stored settings; they do not themselves enable maintenance mode or registration blocking in other APIs.</p></span></div>
          <label className="setting-row"><span><b>Maintenance mode</b><small>Stored platform flag; no service behavior is changed by this setting yet.</small></span><input type="checkbox" checked={form.maintenance_mode} onChange={(event) => setField('maintenance_mode', event.target.checked)} /></label>
          <label className="setting-row"><span><b>Allow new registrations</b><small>Stored platform flag; registration endpoints do not currently enforce it.</small></span><input type="checkbox" checked={form.allow_new_registrations} onChange={(event) => setField('allow_new_registrations', event.target.checked)} /></label>
          {settings?.updated_at && <p className="small-note">Last updated {new Date(settings.updated_at).toLocaleString()}</p>}
          <button className="button button-primary" type="submit" disabled={saving || loading}>{saving ? 'Saving…' : 'Save settings'}</button>
        </section>
      </div>
    </form>}
  </>;
}

function LiveAnalytics({ data, orders, t, onSelect }) {
  const rows = data.venues.map((venue) => {
    const venueOrders = orders.filter((order) => Number(order.venue_id) === venue.databaseId);
    return {
      ...venue,
      liveOrderCount: venueOrders.length,
      liveOrderValue: venueOrders.reduce((sum, order) => sum + Number(order.total_etb || 0), 0),
    };
  }).sort((a, b) => b.liveOrderValue - a.liveOrderValue);
  return <section className="panel data-panel">
    <div className="table-toolbar"><div><h2>Live venue activity</h2><p>Order counts and totals from the platform database.</p></div></div>
    <div className="table-scroll"><table><thead><tr><th>VENUE</th><th>STATUS</th><th>ORDERS</th><th>ORDER TOTAL</th><th>REGISTERED USERS</th><th /></tr></thead><tbody>
      {rows.map((venue) => <tr key={venue.id}><td><b>{venue.name}</b></td><td><StatusBadge status={venue.status} /></td><td>{venue.liveOrderCount}</td><td>{currency(venue.liveOrderValue)}</td><td>{venue.users}</td><td><button className="text-link" onClick={() => onSelect(venue)}>Details →</button></td></tr>)}
    </tbody></table></div>
    {!rows.length && <div className="empty-state"><b>No live venue data found</b></div>}
  </section>;
}

function LiveFeedback({ data, feedback, t, query, setQuery }) {
  const rows = Array.isArray(feedback) ? feedback.filter((item) =>
    `${item.customer_name || ''} ${item.contact_info || ''} ${item.message || ''}`.toLowerCase().includes(query.toLowerCase())
  ) : [];
  return <section className="panel data-panel">
    <div className="table-toolbar"><div><h2>Customer feedback</h2><p>Feedback records from the live backend.</p></div><div className="table-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search feedback" /></div></div>
    {feedback === null || feedback === undefined
      ? <div className="empty-state"><b>Feedback is unavailable</b><p>Check the backend sync error above.</p></div>
      : <><div className="table-scroll"><table><thead><tr><th>VENUE</th><th>CUSTOMER</th><th>MESSAGE</th><th>SUBMITTED</th></tr></thead><tbody>
        {rows.map((item) => <tr key={item.id}><td>{data.venues.find((venue) => venue.databaseId === Number(item.venue_id))?.name || `Venue ${item.venue_id}`}</td><td>{item.customer_name || 'Customer'}<small>{item.contact_info || ''}</small></td><td>{item.message}</td><td>{item.created_at ? new Date(item.created_at).toLocaleString() : '—'}</td></tr>)}
      </tbody></table></div>{!rows.length && <div className="empty-state"><b>No live feedback found</b></div>}</>}
  </section>;
}

function Settings({ data, t, onSave, onReset }) {
  const [form, setForm] = useState(data.settings);
  const [saved, setSaved] = useState(false);
  const [validationError, setValidationError] = useState('');
  useEffect(() => setForm(data.settings), [data.settings]);
  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const setWeight = (key, value) => setForm((current) => ({ ...current, scoreWeights: { ...current.scoreWeights, [key]: Number(value) } }));
  const setThreshold = (key, value) => setForm((current) => ({ ...current, thresholds: { ...current.thresholds, [key]: Number(value) } }));
  const save = () => {
    const total = Object.values(form.scoreWeights).reduce((sum, value) => sum + Number(value), 0);
    if (total !== 100) return setValidationError(t('Usage score weights must total exactly 100%.'));
    if (form.thresholds.high < form.thresholds.growing || form.thresholds.growing < form.thresholds.low) return setValidationError(t('Thresholds must descend from High Usage to Low Activity.'));
    if (Number(form.gracePeriod) < 0 || !form.timezone || !form.currency) return setValidationError(t('Enter valid platform defaults and a non-negative grace period.'));
    setValidationError('');
    onSave(form);
    setSaved(true);
  };
  return <>
    <SectionHeading t={t} eyebrow="PLATFORM CONFIGURATION" title="System Settings" subtitle="Manage platform defaults, notifications, and usage scoring." action={<button className="button button-primary" onClick={save}>{t('Save changes')}</button>} />
    {saved && <div className="inline-success">✓ {t('Settings saved successfully.')}</div>}
    {validationError && <div className="form-alert settings-error">{validationError}</div>}
    <div className="settings-layout"><div className="settings-main">
      <section className="panel settings-card"><div className="settings-card-heading"><span className="settings-icon blue">⌂</span><span><h2>{t('General platform settings')}</h2><p>{t('Core details and regional defaults')}</p></span></div><div className="settings-fields"><label>{t('Platform name')}<input value={form.platformName || 'DineFlow'} onChange={(event) => setField('platformName', event.target.value)} /></label><label>{t('Default currency')}<select value={form.currency} onChange={(event) => setField('currency', event.target.value)}><option>ETB</option><option>USD</option><option>KES</option></select></label><label>{t('Timezone')}<select value={form.timezone} onChange={(event) => setField('timezone', event.target.value)}><option>Africa/Addis_Ababa</option><option>Africa/Nairobi</option><option>UTC</option></select></label><label>{t('Layout density')}<select value={form.density} onChange={(event) => setField('density', event.target.value)}><option value="Comfortable">{t('Comfortable')}</option><option value="Compact">{t('Compact')}</option></select></label></div></section>
      <section className="panel settings-card"><div className="settings-card-heading"><span className="settings-icon purple">↗</span><span><h2>{t('Usage score weighting')}</h2><p>{t('Weights are applied to the Top Active Analytics score. Total must equal 100%.')}</p></span><span className={`weight-total ${Object.values(form.scoreWeights).reduce((a, b) => a + Number(b), 0) === 100 ? 'valid' : 'invalid'}`}>{Object.values(form.scoreWeights).reduce((a, b) => a + Number(b), 0)}% {t('total')}</span></div><div className="weight-controls">{[['orders', 'Order volume'], ['value', 'Order / POS value'], ['staff', 'Kitchen & venue staff activity'], ['logins', 'Admin login frequency']].map(([key, label]) => <label key={key}><span>{t(label)}</span><div><input type="range" min="0" max="100" value={form.scoreWeights[key]} onChange={(event) => setWeight(key, event.target.value)} /><b>{form.scoreWeights[key]}%</b></div></label>)}</div></section>
      <section className="panel settings-card"><div className="settings-card-heading"><span className="settings-icon amber">◉</span><span><h2>{t('Engagement thresholds')}</h2><p>{t('Set the minimum score for each engagement category.')}</p></span></div><div className="threshold-fields">{[['high', 'High usage', 'green'], ['growing', 'Growing', 'blue'], ['low', 'Low activity', 'amber']].map(([key, label, tone]) => <label key={key}><span className={`category-dot category-${tone === 'green' ? 0 : tone === 'blue' ? 1 : 2}`} />{t(label)}<input type="number" min="0" max="100" value={form.thresholds[key]} onChange={(event) => setThreshold(key, event.target.value)} /></label>)}</div></section>
      <section className="panel settings-card"><div className="settings-card-heading"><span className="settings-icon green">♧</span><span><h2>{t('Notifications & billing rules')}</h2><p>{t('Choose how the platform handles important updates.')}</p></span></div><div className="setting-row"><span><b>{t('Platform notifications')}</b><small>{t('Receive alerts for payments, support tickets, and account updates.')}</small></span><button className={`toggle ${form.notifications ? 'toggle-on' : ''}`} onClick={() => setField('notifications', !form.notifications)} aria-label={t('Toggle platform notifications')}><i /></button></div><div className="settings-fields two-fields"><label>{t('Payment grace period (days)')}<input type="number" min="0" max="60" value={form.gracePeriod} onChange={(event) => setField('gracePeriod', Number(event.target.value))} /></label><label>{t('Reminder schedule (days before renewal)')}<input value={form.reminderDays} onChange={(event) => setField('reminderDays', event.target.value)} placeholder="7, 3, 1" /></label></div></section>
      <section className="panel settings-card security-card"><div className="settings-card-heading"><span className="settings-icon slate">⌑</span><span><h2>{t('Authentication & security')}</h2><p>{t('Current environment and future authentication requirements')}</p></span><span className="demo-environment">{t('DEMO ENVIRONMENT')}</span></div><div className="security-callout"><span>ⓘ</span><p>{t('This app currently uses browser-based demonstration authentication. Venue, order, and feedback reads use the shared API; platform billing and access control remain in local demo mode.')}</p></div><div className="security-details"><span><small>{t('Signed in as')}</small><b>admin@dineflow.com</b></span><span><small>{t('Role boundary')}</small><b>{t('Super Admin only')}</b></span><span><small>{t('API contract base')}</small><b>{API_BASE_URL}</b></span></div></section>
    </div><aside className="settings-aside"><div className="panel quick-settings"><div className="panel-heading"><div><h2>{t('Platform snapshot')}</h2><p>{t('Current workspace setup')}</p></div></div><div><small>{t('Platform version')}</small><b>1.0.0 · {t('Demo')}</b></div><div><small>{t('Default currency')}</small><b>{form.currency}</b></div><div><small>{t('Timezone')}</small><b>{form.timezone}</b></div><div><small>{t('Active subscription plans')}</small><b>{data.plans.filter((plan) => plan.active).length} {t('plans')}</b></div><div><small>{t('Local records')}</small><b>{data.venues.length} {t('venue records')} · {data.tickets.length} {t('ticket records')}</b></div></div><div className="panel reset-card"><span className="reset-icon">↻</span><h3>{t('Reset demo data')}</h3><p>{t('Restore the original demonstration venues, tickets, plans, and billing records. This will remove changes you have made.')}</p><button className="button button-danger-outline" onClick={onReset}>{t('Reset all demo data')}</button></div><div className="settings-tip"><span>✦</span><p><b>{t('Shared API reads connected')}</b><br />{t('Venue, order, and customer feedback views load from the DineFlow platform backend.')}</p></div></aside></div>
  </>;
}

function Audit({ data, t, query, setQuery }) {
  const [period, setPeriod] = useState('All time');
  const auditRows = Array.isArray(data.audit) ? data.audit : [];
  const rows = auditRows.filter((entry) => `${entry.action} ${entry.target} ${entry.actor} ${entry.detail}`.toLowerCase().includes(query.toLowerCase()) && (period === 'All time' || entry.date >= new Date(Date.now() - Number(period.split(' ')[1]) * 86400000).toISOString().slice(0, 10)));
  return <>
    <SectionHeading t={t} eyebrow="PLATFORM GOVERNANCE" title="Audit Logs" subtitle="A transparent record of administrative activity across your platform." action={<button className="button button-secondary" onClick={() => window.print()}>⇩ {t('Export logs')}</button>} />
    <div className="audit-summary panel"><span className="audit-summary-icon">≡</span><span><b>Backend audit events</b><small>Events returned by the live audit-log endpoint.</small></span><strong>{auditRows.length}<small>{Array.isArray(data.audit) ? 'events returned' : 'endpoint unavailable'}</small></strong></div>
    <section className="panel data-panel"><div className="table-toolbar"><div><h2>Activity history <span className="count-badge">{rows.length}</span></h2><p>Administrative events, newest first</p></div><div className="table-filters"><div className="table-search"><span>⌕</span><input placeholder="Search activity..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><select value={period} onChange={(event) => setPeriod(event.target.value)}><option>All time</option><option>Last 7 days</option><option>Last 30 days</option><option>Last 90 days</option></select></div></div>{!Array.isArray(data.audit) ? <div className="empty-state"><b>Audit logs are unavailable</b><p>Check the backend sync error and try again.</p></div> : <><div className="table-scroll"><table><thead><tr><th>EVENT</th><th>TARGET</th><th>DETAILS</th><th>PERFORMED BY</th><th>DATE & TIME</th><th>REFERENCE</th></tr></thead><tbody>{rows.map((entry, index) => <tr key={entry.id}><td><span className={`audit-event-icon event-${index % 4}`}>{['↗', '✓', '⌂', '◌'][index % 4]}</span><b>{entry.action}</b></td><td>{entry.target}</td><td>{entry.detail || '—'}</td><td><span className="audit-actor"><i>{initials(entry.actor)}</i>{entry.actor}</span></td><td>{niceDate(entry.date)}<small>{entry.time}</small></td><td><code>{entry.id}</code></td></tr>)}</tbody></table></div>{rows.length === 0 && <div className="empty-state"><span>⌕</span><b>No audit events found</b><p>Try another search or date range.</p></div>}</>}</section>
    <div className="audit-retention"><span>ⓘ</span>Audit retention and immutability are controlled by the backend.</div>
  </>;
}

function Modal({ type, selected, data, user, onClose, onSuccess, onError }) {
  const { logout } = useAuth();
  if (type === 'logout') return <ConfirmModal title="Sign out of DineFlow?" body="You’ll need to sign in again to access your platform workspace." confirm="Sign out" onCancel={onClose} onConfirm={() => { logout(); onClose(); }} />;
  if (type === 'reset') return <ConfirmModal title="Reset all demo data?" body="This restores the original venues, plans, payments, tickets, notifications, and audit entries. This action cannot be undone." confirm="Reset demo data" danger onCancel={onClose} onConfirm={() => { try { resetDemoData(); onSuccess('Demo data restored to the original seed records.'); } catch (error) { onError(error); } }} />;
  if (type === 'profile') return <ProfileModal user={user} onClose={onClose} />;
  if (type === 'register') return <RegisterModal data={data} onClose={onClose} onSuccess={onSuccess} onError={onError} />;
  if (type === 'venue') return <VenueModal venue={selected} data={data} onClose={onClose} onSuccess={onSuccess} onError={onError} />;
  if (type === 'payment') return <PaymentModal venue={selected} onClose={onClose} onSuccess={onSuccess} onError={onError} />;
  if (type === 'ticket') return <TicketModal ticket={selected} data={data} onClose={onClose} onSuccess={onSuccess} onError={onError} />;
  if (type === 'plan') return <PlanModal plan={selected} data={data} onClose={onClose} onSuccess={onSuccess} onError={onError} />;
  return null;
}

function ModalFrame({ title, subtitle, children, onClose, wide = false }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal-card ${wide ? 'modal-wide' : ''}`}><div className="modal-header"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button modal-close" onClick={onClose}>×</button></div>{children}</section></div>;
}

function ConfirmModal({ title, body, confirm, danger, onCancel, onConfirm }) {
  return <ModalFrame title={title} onClose={onCancel}><div className="confirm-content"><span className={`confirm-icon ${danger ? 'danger' : ''}`}>{danger ? '!' : '?'}</span><p>{body}</p><div className="modal-actions"><button className="button button-secondary" onClick={onCancel}>Cancel</button><button className={`button ${danger ? 'button-danger' : 'button-primary'}`} onClick={onConfirm}>{confirm}</button></div></div></ModalFrame>;
}

function RegisterModal({ data, onClose, onSuccess, onError }) {
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'Restaurant', country: 'Ethiopia', city: '', location: '', phone: '', email: '', tin_number: '', license_number: '', verification_status: 'pending', confirmVerified: false, ownerName: '', ownerPhone: '', adminName: '', password: '', confirmPassword: '' });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const validateStep = () => {
    if (step === 1 && (!form.name.trim() || !form.city.trim() || !form.phone.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))) return 'Complete the venue name, city, phone, and valid business email.';
    if (step === 2 && !form.ownerName.trim()) return 'Enter the owner name.';
    if (step === 3 && (!form.adminName.trim() || form.password.length < 8 || form.password !== form.confirmPassword)) return 'Enter the admin name, use an 8+ character password, and make sure both passwords match.';
    return '';
  };
  const next = () => { const message = validateStep(); if (message) return setError(message); setError(''); setStep(Math.min(4, step + 1)); };
  const submit = async () => {
    const message = validateStep();
    if (message) return setError(message);
    if (form.verification_status === 'verified' && !form.confirmVerified) {
      setStep(1);
      return setError('Confirm that the venue registration documents have been reviewed before marking it verified.');
    }
    setSaving(true);
    try {
      const platformVenue = await createPlatformVenue(platformVenuePayload({
        ...form,
        email: form.email.trim().toLowerCase(),
      }));
      if (platformVenue?.id == null) throw new Error('Backend response did not include a venue ID.');
      onSuccess(`${form.name} was created in the live platform database.`);
    } catch (reason) {
      setError(reason.message);
      onError(reason);
    } finally {
      setSaving(false);
    }
  };
  const field = (label, key, props = {}) => <label>{label}<input {...props} value={form[key]} onChange={(event) => update(key, event.target.value)} /></label>;
  return <ModalFrame title="Register a new venue" subtitle="Create a live venue record and its initial admin account." onClose={onClose} wide><div className="stepper">{['Venue details', 'Owner info', 'Admin account', 'Review & create'].map((label, index) => <div key={label} className={`${step === index + 1 ? 'step-current' : ''} ${step > index + 1 ? 'step-done' : ''}`}><span>{step > index + 1 ? '✓' : index + 1}</span><small>{label}</small></div>)}</div>
    <div className="register-form">
      {step === 1 && <><div className="form-section-title"><b>Venue details</b><small>First, tell us about the new location.</small></div><div className="form-grid">{field('Venue name *', 'name', { placeholder: 'e.g. Addis Garden Restaurant' })}<label>Venue type *<select value={form.type} onChange={(event) => update('type', event.target.value)}><option>Restaurant</option><option>Hotel</option></select></label><label>Country<select value={form.country} onChange={(event) => update('country', event.target.value)}><option>Ethiopia</option><option>Kenya</option><option>Other</option></select></label>{field('City *', 'city', { placeholder: 'Addis Ababa' })}{field('Location / address', 'location', { placeholder: 'Street, neighborhood, city' })}{field('Contact phone *', 'phone', { placeholder: '+251 9XX XXX XXX' })}{field('Business and admin email *', 'email', { type: 'email', placeholder: 'hello@venue.com' })}{field('TIN', 'tin_number', { placeholder: 'Tax Identification Number' })}{field('Business / Trade License Number', 'license_number', { placeholder: 'License number' })}<label>Legal verification status<select value={form.verification_status} onChange={(event) => setForm((current) => ({ ...current, verification_status: event.target.value, confirmVerified: false }))}><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></label>{form.verification_status === 'verified' && <label className="checkbox-label verification-confirm"><input type="checkbox" checked={form.confirmVerified} onChange={(event) => update('confirmVerified', event.target.checked)} />I confirm the legal registration documents have been reviewed.</label>}</div></>}
      {step === 2 && <><div className="form-section-title"><b>Owner information</b><small>Primary business owner and point of contact.</small></div><div className="form-grid">{field('Owner full name *', 'ownerName', { placeholder: 'Full name' })}{field('Owner phone', 'ownerPhone', { placeholder: '+251 9XX XXX XXX' })}</div><div className="info-callout">The business email above is used for owner contact and platform communications.</div></>}
      {step === 3 && <><div className="form-section-title"><b>Restaurant / Hotel Admin account</b><small>Create the initial venue administrator account.</small></div><div className="form-grid">{field('Admin full name *', 'adminName', { placeholder: 'Full name' })}{field('Temporary password *', 'password', { type: 'password', placeholder: 'At least 8 characters' })}{field('Confirm password *', 'confirmPassword', { type: 'password', placeholder: 'Repeat password' })}</div><div className="info-callout">The business email will be the initial administrator’s login email. Staff operate the Kitchen KDS under the venue’s role boundary.</div></>}
      {step === 4 && <><div className="form-section-title"><b>Review and create</b><small>Confirm the venue details before creating the live database record.</small></div><div className="review-grid"><div><small>Venue</small><b>{form.name || '—'}</b><span>{form.type} · {form.city || 'Location not set'}</span></div><div><small>Owner contact</small><b>{form.ownerName || '—'}</b><span>{form.email || '—'}</span></div><div><small>Venue admin</small><b>{form.adminName || '—'}</b><span>{form.email || '—'}</span></div><div><small>Legal registration</small><b>TIN: {form.tin_number || 'Not provided'}</b><span>License: {form.license_number || 'Not provided'} · {verificationLabel(form.verification_status)}</span></div></div><div className="review-confirmation">✓ A venue and its initial administrator account will be created in the live database.</div></>}
      {error && <div className="form-alert">{error}</div>}
    </div><div className="modal-actions"><button className="button button-secondary" onClick={() => step === 1 ? onClose() : setStep(step - 1)}>{step === 1 ? 'Cancel' : '← Back'}</button>{step < 4 ? <button className="button button-primary" onClick={next}>Continue <span>→</span></button> : <button className="button button-primary" onClick={submit} disabled={saving}>{saving ? 'Saving…' : 'Create venue'} <span>✓</span></button>}</div>
  </ModalFrame>;
}

function VenueModal({ venue: initialVenue, data, onClose, onSuccess, onError }) {
  const [venue, setVenue] = useState(initialVenue);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: initialVenue?.name || '',
    type: initialVenue?.type || 'restaurant',
    owner: initialVenue?.owner || '',
    ownerEmail: initialVenue?.ownerEmail || '',
    adminEmail: initialVenue?.adminEmail || '',
    phone: initialVenue?.phone || '',
    city: initialVenue?.city || '',
    contactEmail: initialVenue?.contactEmail || '',
    tin_number: initialVenue?.tin_number || '',
    license_number: initialVenue?.license_number || '',
    verification_status: initialVenue?.verification_status || 'pending',
    confirmVerified: false,
  });
  const changeForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const toggleEdit = () => {
    if (!editing) {
      setForm({
        name: venue.name || '',
        type: venue.type || 'restaurant',
        owner: venue.owner || '',
        ownerEmail: venue.ownerEmail || '',
        adminEmail: venue.adminEmail || '',
        phone: venue.phone || '',
        contactEmail: venue.contactEmail || '',
        city: venue.city || '',
        tin_number: venue.tin_number || '',
        license_number: venue.license_number || '',
        verification_status: venue.verification_status || 'pending',
        confirmVerified: false,
      });
      setFormError('');
    }
    setEditing(!editing);
  };
  if (!venue) return null;
  const save = async () => {
    if (
      form.verification_status === 'verified' &&
      venue.verification_status !== 'verified' &&
      !form.confirmVerified
    ) {
      setFormError('Confirm that the legal registration documents have been reviewed before marking this venue verified.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const platformVenue = await updatePlatformVenue(venue.databaseId, platformVenuePayload({
        ...form, location: form.city, country: venue.country,
        ownerName: form.owner,
      }))
      const updatedVenue = {
        ...venue,
        name: platformVenue.name,
        location: platformVenue.address || '',
        city: platformVenue.address || '',
        phone: platformVenue.phone || '',
        tin_number: platformVenue.tin_number || '',
        license_number: platformVenue.license_number || '',
        verification_status: platformVenue.verification_status,
        verified_at: platformVenue.verified_at,
      }
      setVenue(updatedVenue)
      setEditing(false);
      onSuccess('Venue profile updated in the live database.');
    } catch (error) {
      onError(error);
    } finally {
      setSaving(false);
    }
  };
  const statusAction = async () => {
    try {
      const next = venue.status === 'Active' ? 'Suspended' : 'Active';
      await updatePlatformVenue(venue.databaseId, { open: next === 'Active' })
      setVenue({ ...venue, status: next });
      setConfirm('');
      onSuccess(`${venue.name} ${next === 'Active' ? 'opened' : 'closed'} in the live database.`);
    } catch (error) { onError(error); }
  };
  return <ModalFrame title={venue.name} subtitle={`Venue profile · ${venue.venueId}`} onClose={onClose} wide><div className="venue-modal-body"><div className="venue-profile-banner"><VenueAvatar venue={venue} className="large-avatar" /><span><b>{venue.name}</b><small>{venue.type} · {venue.city}</small><div><StatusBadge status={venue.status} /><StatusBadge status={verificationLabel(venue.verification_status)} /></div></span><button className="button button-secondary" onClick={toggleEdit}>{editing ? 'Cancel edit' : '✎ Edit venue'}</button></div>
      <div className="venue-detail-stats"><div><small>Subscription plan</small><b>Not configured</b></div><div><small>Registered</small><b>{niceDate(venue.registered)}</b></div><div><small>Users</small><b>{venue.users}</b></div><div><small>Orders</small><b>{venue.orders.toLocaleString()}</b></div></div>
      {editing && <div className="venue-edit-grid"><label>Venue name<input value={form.name} onChange={(event) => changeForm('name', event.target.value)} /></label><label>Venue type<select value={form.type} onChange={(event) => changeForm('type', event.target.value)}><option value="restaurant">Restaurant</option><option value="hotel">Hotel</option></select></label><label>Owner name<input value={form.owner} onChange={(event) => changeForm('owner', event.target.value)} /></label><label>Owner email<input type="email" value={form.ownerEmail} onChange={(event) => changeForm('ownerEmail', event.target.value)} /></label><label>Venue contact email<input type="email" value={form.contactEmail} onChange={(event) => changeForm('contactEmail', event.target.value)} /></label><label>Phone<input value={form.phone} onChange={(event) => changeForm('phone', event.target.value)} /></label><label>Address<input value={form.city} onChange={(event) => changeForm('city', event.target.value)} /></label><label>TIN<input value={form.tin_number} onChange={(event) => changeForm('tin_number', event.target.value)} placeholder="Tax Identification Number" /></label><label>Business / Trade License Number<input value={form.license_number} onChange={(event) => changeForm('license_number', event.target.value)} placeholder="License number" /></label><label>Legal verification status<select value={form.verification_status} onChange={(event) => { setForm((current) => ({ ...current, verification_status: event.target.value, confirmVerified: false })); setFormError(''); }}><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></label>{form.verification_status === 'verified' && venue.verification_status !== 'verified' && <label className="checkbox-label verification-confirm"><input type="checkbox" checked={form.confirmVerified} onChange={(event) => changeForm('confirmVerified', event.target.checked)} />I confirm the legal registration documents have been reviewed.</label>}{formError && <div className="form-alert verification-form-error">{formError}</div>}<button className="button button-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save venue changes'}</button></div>}
      <div className="venue-info-grid"><div><small>OWNER</small><b>{venue.owner}</b><span>{venue.ownerEmail}</span></div><div><small>RESTAURANT / HOTEL ADMIN</small><b>{venue.adminName}</b><span>{venue.adminEmail}</span></div><div><small>LOCATION & CONTACT</small><b>{venue.location || `${venue.city}, ${venue.country}`}</b><span>{venue.phone}</span></div></div>
      <div className="venue-legal-details"><div><small>LEGAL VERIFICATION</small><StatusBadge status={verificationLabel(venue.verification_status)} /></div><div><small>TIN</small><b>{venue.tin_number || 'Not provided'}</b></div><div><small>BUSINESS / TRADE LICENSE</small><b>{venue.license_number || 'Not provided'}</b></div><div><small>VERIFIED AT</small><b>{venue.verification_status === 'verified' ? formatVerifiedAt(venue.verified_at) : '—'}</b></div></div>
      {message && <div className="form-alert">{message}</div>}
      {confirm && <div className="inline-confirm"><span>{confirm === 'delete' ? `Permanently delete ${venue.name} and its database records?` : `Are you sure you want to ${confirm} this venue?`}</span><button className="text-button" onClick={() => setConfirm('')}>Cancel</button><button className="text-button danger-text" onClick={async () => { if (confirm === 'delete') { try { await deletePlatformVenue(venue.databaseId); onSuccess(`${venue.name} deleted from the live database.`); } catch (error) { onError(error); } } else statusAction(); }}>Confirm</button></div>}
      <div className="venue-actions"><button className="button button-danger-outline" onClick={() => setConfirm('delete')}>Delete venue</button><button className={`button ${venue.status !== 'Active' ? 'button-primary' : 'button-danger-outline'}`} onClick={() => setConfirm(venue.status === 'Active' ? 'close' : 'open')}>{venue.status === 'Active' ? 'Close venue' : 'Open venue'}</button></div>
    </div></ModalFrame>;
}

function PaymentModal({ venue, onClose, onSuccess, onError }) {
  const [amount, setAmount] = useState(venue?.fee || '');
  const [method, setMethod] = useState('Telebirr');
  const [error, setError] = useState('');
  if (!venue) return null;
  return <ModalFrame title="Record a payment" subtitle={`Add a payment for ${venue.name}.`} onClose={onClose}><div className="payment-form"><div className="payment-venue"><span className="venue-avatar">{venue.initials}</span><span><b>{venue.name}</b><small>{venue.plan} plan · {venue.billingCycle}</small></span></div><label>Amount (ETB)<input type="number" min="1" value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label>Payment method<select value={method} onChange={(event) => setMethod(event.target.value)}>{['Cash', 'Bank Transfer', 'Telebirr', 'CBE Birr', 'Chapa'].map((value) => <option key={value}>{value}</option>)}</select></label><div className="invoice-preview"><span>Invoice</span><b>Generated automatically</b><small>Payment will be marked as paid and stored in billing history.</small></div>{error && <div className="form-alert">{error}</div>}<div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" onClick={() => { if (!Number(amount) || Number(amount) < 1) return setError('Enter a valid payment amount.'); try { recordPayment(venue.id, amount, method); onSuccess(`Payment of ${currency(amount)} recorded for ${venue.name}.`); } catch (reason) { setError(reason.message); onError(reason); } }}>Confirm payment</button></div></div></ModalFrame>;
}

function TicketModal({ ticket: initialTicket, data, onClose, onSuccess, onError }) {
  const [ticket, setTicket] = useState(initialTicket);
  const [reply, setReply] = useState('');
  const [privateNote, setPrivateNote] = useState(false);
  if (!ticket) return null;
  const update = (changes) => { try { updateTicket(ticket.id, changes); setTicket({ ...ticket, ...changes }); if (changes.status === 'Resolved') onSuccess(`${ticket.id} marked as resolved. Venue notification created.`); } catch (error) { onError(error); } };
  return <ModalFrame title={ticket.id} subtitle={ticket.subject} onClose={onClose} wide><div className="ticket-modal-grid"><div className="ticket-conversation"><div className="ticket-venue-context"><span className="venue-avatar">{initials(findVenueName(data, ticket.venueId))}</span><span><b>{findVenueName(data, ticket.venueId)}</b><small>Submitted by {ticket.from} · {niceDate(ticket.updated)}</small></span></div><div className="conversation-messages">{ticket.messages.map((item, index) => <div className={`message-card ${item.private ? 'private-message' : ''}`} key={index}><div><b>{item.author}{item.private && <i>PRIVATE NOTE</i>}</b><small>{item.date}</small></div><p>{item.text}</p></div>)}</div><label className="note-toggle"><input type="checkbox" checked={privateNote} onChange={(event) => setPrivateNote(event.target.checked)} /> Add a private internal note</label><textarea className={privateNote ? 'private-composer' : ''} placeholder={privateNote ? 'Only visible to the platform team…' : 'Write a reply to the venue…'} rows="3" value={reply} onChange={(event) => setReply(event.target.value)} /><button className="button button-primary reply-button" disabled={!reply.trim()} onClick={() => { try { addTicketMessage(ticket.id, reply, privateNote); setTicket({ ...ticket, messages: [...ticket.messages, { author: 'Alex Morgan', text: reply, date: 'Just now', private: privateNote }] }); setReply(''); } catch (error) { onError(error); } }}>{privateNote ? 'Add internal note' : 'Send reply'} →</button></div><aside className="ticket-controls"><div><small>STATUS</small><select value={ticket.status} onChange={(event) => update({ status: event.target.value })}>{['Open', 'In Progress', 'Waiting for Restaurant', 'Resolved', 'Closed'].map((value) => <option key={value}>{value}</option>)}</select></div><div><small>PRIORITY</small><select value={ticket.priority} onChange={(event) => update({ priority: event.target.value })}>{['Low', 'Medium', 'High'].map((value) => <option key={value}>{value}</option>)}</select></div><div><small>ASSIGNEE</small><select value={ticket.assignee} onChange={(event) => update({ assignee: event.target.value })}>{['Alex Morgan', 'Jordan Lee', 'Unassigned'].map((value) => <option key={value}>{value}</option>)}</select></div><div><small>CATEGORY</small><b>{ticket.category}</b></div><div className="ticket-private-info"><span>🔒</span><small>Internal notes are private and never shared with the venue.</small></div>{!['Resolved', 'Closed'].includes(ticket.status) && <button className="button button-primary resolve-button" onClick={() => update({ status: 'Resolved' })}>✓ Resolve ticket</button>}</aside></div></ModalFrame>;
}

function PlanModal({ plan: initialPlan, data, onClose, onSuccess, onError }) {
  const [form, setForm] = useState(initialPlan || { name: '', monthly: '', annual: '', trialDays: 14, staffLimit: 10, adminLimit: 1, modules: 'Menu, Orders', analytics: false, support: 'Email', active: true });
  const [error, setError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const update = (key, value) => setForm({ ...form, [key]: value });
  return <ModalFrame title={initialPlan ? `Edit ${initialPlan.name} plan` : 'Create a subscription plan'} subtitle="Set pricing, account limits, and included features." onClose={onClose}><div className="plan-form"><label>Plan name<input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="e.g. Growth" /></label><div className="form-grid"><label>Monthly fee (ETB)<input type="number" min="0" value={form.monthly} onChange={(event) => update('monthly', event.target.value)} /></label><label>Annual fee (ETB)<input type="number" min="0" value={form.annual} onChange={(event) => update('annual', event.target.value)} /></label><label>Trial period (days)<input type="number" min="0" value={form.trialDays} onChange={(event) => update('trialDays', event.target.value)} /></label><label>Staff accounts<input type="number" min="1" value={form.staffLimit} onChange={(event) => update('staffLimit', event.target.value)} /></label><label>Admin accounts<input type="number" min="1" value={form.adminLimit} onChange={(event) => update('adminLimit', event.target.value)} /></label><label>Support level<select value={form.support} onChange={(event) => update('support', event.target.value)}><option>Email</option><option>Priority</option><option>Dedicated</option></select></label></div><label>Included modules<input value={form.modules} onChange={(event) => update('modules', event.target.value)} placeholder="Menu, Orders, POS" /></label><label className="checkbox-label"><input type="checkbox" checked={Boolean(form.analytics)} onChange={(event) => update('analytics', event.target.checked)} /> Include advanced analytics</label><label className="checkbox-label"><input type="checkbox" checked={Boolean(form.active)} onChange={(event) => update('active', event.target.checked)} /> Plan is active and available to new venues</label>{error && <div className="form-alert">{error}</div>}{deleteConfirm && <div className="inline-confirm"><span>Delete this plan? Assigned venue plans cannot be deleted.</span><button className="text-button" onClick={() => setDeleteConfirm(false)}>Cancel</button><button className="text-button danger-text" onClick={() => { try { deletePlan(form.id); onSuccess(`${form.name} plan deleted.`); } catch (reason) { setError(reason.message); setDeleteConfirm(false); } }}>Confirm</button></div>}<div className="modal-actions">{initialPlan && <button className="button button-danger-outline" onClick={() => setDeleteConfirm(true)}>Delete plan</button>}<button className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" onClick={() => { if (!form.name.trim() || Number(form.monthly) < 0 || !Number(form.monthly)) return setError('Add a plan name and valid monthly fee.'); const duplicate = data.plans.some((item) => item.name.toLowerCase() === form.name.toLowerCase() && item.id !== form.id); if (duplicate) return setError('A plan with this name already exists.'); try { savePlan({ ...form, monthly: Number(form.monthly), annual: Number(form.annual), trialDays: Number(form.trialDays), staffLimit: Number(form.staffLimit), adminLimit: Number(form.adminLimit) }); onSuccess(`${form.name} plan saved.`); } catch (reason) { setError(reason.message); onError(reason); } }}>Save plan</button></div></div></ModalFrame>;
}

function ProfileModal({ user, onClose }) {
  const profile = user?.user || user || {};
  const name = profile.name || 'Super Admin';
  return <ModalFrame title="Super Admin profile" subtitle="Authenticated platform account." onClose={onClose}><div className="profile-modal"><div className="profile-modal-avatar">{initials(name)}</div><h3>{name}</h3><p>{profile.role || 'Super Admin'}</p><div className="profile-detail-row"><span>Email</span><b>{profile.email || '—'}</b></div><div className="profile-detail-row"><span>Access scope</span><b>Platform-wide</b></div><button className="button button-secondary full-width" onClick={onClose}>Close profile</button></div></ModalFrame>;
}

export default App;
