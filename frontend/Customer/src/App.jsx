import { useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowRight, Bell, Check, CheckCircle2, ChefHat, ChevronDown,
  CircleHelp, Clock3, CreditCard, Facebook, Globe2, Heart, House, Instagram, MapPin, Menu as MenuIcon,
  Eye, EyeOff, LogIn, LogOut, Minus, PackageCheck, Plus, QrCode, Search, Settings, ShoppingBag, ShoppingCart, Smartphone, Star,
  Store, Twitter, UserRound, Utensils, X,
} from 'lucide-react';
import {
  addConfirmedOrder, addToCart, clearAuthSession, clearCart, foodCategories, getApiVenueId,
  getAuthSession, getSnapshot, getTotals,
  getVenueMenu, removeFromCart, requestVenueAction, saveProfile,
  restApi, saveAuthSession, setCart, setMenuItems, setOrders, setVenueTables, setVenues, submitFeedback, subscribe, updateCartItem, updateOrder, venueTables, venues,
} from './services/customerApi.js';
import { getInitialLanguage, saveLanguage, translate } from './i18n/translations.js';

const navItems = [
  { key: 'home', icon: House }, { key: 'restaurants', icon: Store }, { key: 'menu', icon: Utensils },
  { key: 'orders', icon: ShoppingBag }, { key: 'contact', icon: CircleHelp }, { key: 'profile', icon: Settings },
];
const categories = [{ id: 'all', labelKey: 'all' }, ...foodCategories];
const formatMoney = (amount, language) => language === 'am' ? `${amount.toLocaleString()} ብር` : `ETB ${amount.toLocaleString()}`;
const orderSteps = ['SENT_TO_KITCHEN', 'PREPARING', 'READY', 'COMPLETED'];
const defaultDiningZones = ['Main Hall', 'VIP Lounge', 'Patio'];
const defaultDiningTables = Array.from({ length: 10 }, (_, index) => `Table ${index + 1}`);
const getDiningZones = (tables) => {
  const zones = [...new Set(tables.filter((table) => table.type === 'table').map((table) => table.zone).filter(Boolean))];
  return zones.length ? zones : defaultDiningZones;
};
const getDiningTableOptions = (tables, zone) => {
  const availableTables = tables.filter((table) => table.type === 'table');
  if (!availableTables.length) {
    return defaultDiningTables.map((name, index) => ({ id: `demo-${index + 1}`, name, type: 'table', zone, occupied: false }));
  }
  return availableTables.filter((table) => !table.zone || table.zone === zone);
};

function Modal({ title, children, onClose, wide = false, headerActions }) {
  useEffect(() => {
    const onKeyDown = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`modal-card${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-heading">
          <h2>{title}</h2>
          <div className="modal-heading-actions">
            {headerActions}
            <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
          </div>
        </div>
        {children}
      </section>
    </div>
  );
}

function Brand({ compact = false }) {
  return <div className={`brand${compact ? ' brand-compact' : ''}`}><span className="brand-mark"><Utensils size={19} /></span><span>Dine<span>Flow</span></span></div>;
}

function App() {
  const data = useSyncExternalStore(subscribe, getSnapshot);
  const [authSession, setAuthSession] = useState(getAuthSession);
  const [authMode, setAuthMode] = useState('login');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authEmail, setAuthEmail] = useState(() => data.profile.email || '');
  const [authPassword, setAuthPassword] = useState('');
  const [authResetCode, setAuthResetCode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [pendingAuthAction, setPendingAuthAction] = useState(null);
  const [language, setLanguage] = useState(getInitialLanguage);
  const [venueId, setVenueId] = useState(() => {
    const query = new URLSearchParams(window.location.search);
    return query.get('venue') || '';
  });
  const [activePage, setActivePage] = useState('home');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [modal, setModal] = useState(() => {
    const query = new URLSearchParams(window.location.search);
    return query.has('table') || query.has('room') ? 'qr-entry' : '';
  });
  const [qrAppStatus, setQrAppStatus] = useState('');
  const [toast, setToast] = useState('');
  const [location, setLocation] = useState(() => {
    const query = new URLSearchParams(window.location.search);
    return {
      orderType: query.get('room') ? 'ROOM_SERVICE' : query.get('table') ? 'DINE_IN' : 'TAKEAWAY',
      zone: query.get('zone') || 'Main Hall',
      tableNumber: query.get('table') || '',
      seatNumber: '',
      roomNumber: query.get('room') || '',
      locationNote: '',
      pickupTime: 'As soon as possible',
      pickupReference: 'Main counter',
    };
  });
  const [paymentMethod, setPaymentMethod] = useState('TELEBIRR');
  const [paymentPhone, setPaymentPhone] = useState('');
  const [paymentEmail, setPaymentEmail] = useState(data.profile.email || '');
  const [formError, setFormError] = useState('');
  const [paymentState, setPaymentState] = useState('');
  const [activeOrderId, setActiveOrderId] = useState('');
  const [editOrderId, setEditOrderId] = useState('');
  const [editItems, setEditItems] = useState([]);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [contactFeedback, setContactFeedback] = useState('');
  const [contactFeedbackSent, setContactFeedbackSent] = useState(false);
  const [profileDraft, setProfileDraft] = useState(data.profile);
  const [profileMessage, setProfileMessage] = useState('');
  const [appMessage, setAppMessage] = useState('');
  const [menuNotice, setMenuNotice] = useState('');
  const [menuVenueId, setMenuVenueId] = useState('');

  const t = (key) => translate(language, key);
  const isAmharic = language === 'am';
  const currentVenue = venues.find((venue) => venue.id === venueId) || venues[0];
  const venueMenu = getVenueMenu(venueId);
  const cartForVenue = data.cart.filter((item) => item.venueId === venueId);
  const cartCount = cartForVenue.reduce((sum, item) => sum + item.quantity, 0);
  const totals = getTotals(cartForVenue, currentVenue, location.orderType);
  const activeOrder = data.orders.find((order) => order.id === activeOrderId) || data.orders[0];
  const homeActiveOrder = data.orders.find((order) => !['COMPLETED', 'CANCELLED'].includes(order.status));
  const checkoutOrder = data.orders.find((order) => order.id === activeOrderId);
  const editingOrder = data.orders.find((order) => order.id === editOrderId);
  const currentItems = useMemo(() => venueMenu.filter((item) => {
    const matchesCategory = category === 'all' || item.category === category;
    const needle = search.toLocaleLowerCase();
    const matchesSearch = !needle || `${item.name} ${item.nameAm} ${item.description} ${item.ingredients}`.toLocaleLowerCase().includes(needle);
    return matchesCategory && matchesSearch;
  }), [venueMenu, category, search]);

  useEffect(() => {
    document.documentElement.lang = language === 'am' ? 'am' : 'en';
    document.documentElement.classList.toggle('amharic-mode', language === 'am');
  }, [language]);

  useEffect(() => {
    setAuthSession(getAuthSession());
    setAuthLoading(false);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;
    restApi.getVenues().then((venueRows) => {
      if (!Array.isArray(venueRows)) throw new Error('The venues endpoint returned an unexpected response.');
      if (!active) return;
      setVenues(venueRows);
      const requestedVenue = new URLSearchParams(window.location.search).get('venue');
      const nextVenueId = venueRows.some((venue) => String(venue.id) === requestedVenue)
        ? requestedVenue : String(venueRows[0]?.id || '');
      if (nextVenueId) setVenueId(nextVenueId);
      setMenuNotice(venueRows.length ? '' : 'No live venues are available.');
    }).catch((error) => {
      if (active) setMenuNotice(`Live menu unavailable: ${error.message}`);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!venueId) return undefined;
    setMenuVenueId('');
    const syncMenu = async () => {
      try {
        const items = await restApi.getMenu(venueId);
        if (!Array.isArray(items)) throw new Error('The menu endpoint returned an unexpected response.');
        if (!active) return;
        setMenuItems(items);
        setMenuVenueId(venueId);
        setMenuNotice(items.length ? '' : 'No live menu items are available for this venue.');
      } catch (error) {
        if (active) {
          setMenuVenueId(venueId);
          setMenuNotice(`Live menu unavailable: ${error.message}`);
        }
      }
    };
    syncMenu();
    const interval = window.setInterval(syncMenu, 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [venueId]);

  useEffect(() => {
    if (menuVenueId === venueId && category !== 'all' && !venueMenu.some((item) => item.category === category)) {
      setCategory('all');
    }
  }, [menuVenueId, venueId, venueMenu, category]);

  useEffect(() => {
    let active = true;
    if (!authSession?.token || !venueId) return undefined;
    Promise.all([restApi.getCustomerOrders(), restApi.getTables(venueId)]).then(([orders, tables]) => {
      if (!active) return;
      if (!Array.isArray(orders) || !Array.isArray(tables)) throw new Error('A live endpoint returned an unexpected response.');
      setOrders(orders);
      setVenueTables(tables);
      const zones = getDiningZones(tables);
      setLocation((current) => {
        const zone = zones.includes(current.zone) ? current.zone : zones[0];
        const tableOptions = getDiningTableOptions(tables, zone);
        return {
          ...current,
          zone,
          tableNumber: tableOptions.some((table) => table.name === current.tableNumber) ? current.tableNumber : '',
        };
      });
    }).catch((error) => {
      if (active) {
        setVenueTables([]);
        setLocation((current) => ({
          ...current,
          zone: defaultDiningZones.includes(current.zone) ? current.zone : defaultDiningZones[0],
          tableNumber: defaultDiningTables.includes(current.tableNumber) ? current.tableNumber : '',
        }));
        setMenuNotice(`Could not load live orders or tables: ${error.message}`);
      }
    });
    return () => { active = false; };
  }, [authSession?.token, venueId]);

  useEffect(() => {
    if (!authSession?.token) return undefined;
    let active = true;
    let lastError = '';
    const syncOrders = async () => {
      try {
        const rows = await restApi.getCustomerOrders();
        if (!Array.isArray(rows)) throw new Error('The orders endpoint returned an unexpected response.');
        if (active) {
          setOrders(rows);
          lastError = '';
        }
      } catch (error) {
        if (active && lastError !== error.message) {
          lastError = error.message;
          setMenuNotice(`Live order sync failed: ${error.message}`);
        }
      }
    };
    const interval = window.setInterval(syncOrders, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [authSession?.token]);

  function changeLanguage(next) {
    setLanguage(next);
    saveLanguage(next);
  }

  function chooseVenue(nextId) {
    const nextVenue = venues.find((venue) => venue.id === nextId);
    if (!nextVenue?.open || nextId === venueId) return;
    clearCart();
    setVenueId(nextId);
    setCategory('all');
    setSearch('');
    setActivePage('menu');
    setVenueTables([]);
    setLocation((current) => ({
      ...current,
      orderType: current.orderType === 'ROOM_SERVICE' && nextVenue.type !== 'hotel' ? 'DINE_IN' : current.orderType,
      zone: defaultDiningZones[0],
      roomNumber: '',
      tableNumber: '',
      seatNumber: '',
      locationNote: '',
    }));
    setFormError('');
    setToast(isAmharic ? 'ቦታ ተቀይሯል። የትዕዛዝ ቅርጫት ተጠርጓል።' : 'Venue changed. Your cart has been cleared.');
  }

  function navigate(page) {
    if (page === 'profile' && !authSession?.token) {
      openAuth();
      return;
    }
    setActivePage(page);
    setDrawerOpen(false);
    if (page === 'menu') window.requestAnimationFrame(() => document.getElementById('food-menu')?.scrollIntoView({ behavior: 'smooth' }));
  }

  function updateQuantity(item, delta, isEditing = false) {
    if (isEditing) {
      setEditItems((current) => {
        const found = current.find((line) => line.id === item.id);
        if (!found && delta > 0) return [...current, { ...item, quantity: 1, note: '' }];
        return current.flatMap((line) => {
          if (line.id !== item.id) return [line];
          const quantity = line.quantity + delta;
          return quantity > 0 ? [{ ...line, quantity }] : [];
        });
      });
      return;
    }
    const line = cartForVenue.find((entry) => entry.id === item.id);
    if (!line && delta > 0) addToCart(item, venueId);
    else if (line && line.quantity + delta <= 0) removeFromCart(item.id, venueId);
    else if (line) updateCartItem(item.id, { quantity: line.quantity + delta }, venueId);
  }

  function validateLocation() {
    if (location.orderType === 'DINE_IN' && (!location.zone || !location.tableNumber)) return false;
    if (location.orderType === 'ROOM_SERVICE' && (!currentVenue.type || currentVenue.type !== 'hotel' || !location.roomNumber.trim())) return false;
    return true;
  }

  function startCheckout(skipAuth = false) {
    if (!skipAuth && !requireCustomerAuth({ type: 'checkout' })) return;
    setFormError('');
    if (!cartForVenue.length) return;
    if (!validateLocation()) {
      setFormError(t('requiredLocation'));
      return;
    }
    setPaymentState('');
    setModal('checkout');
  }

  function requireCustomerAuth(action) {
    if (authSession?.token) return true;
    setPendingAuthAction(action);
    setAuthMode('login');
    setAuthError('Please log in to continue.');
    return false;
  }

  function getCustomerIdentity() {
    const user = getAuthSession()?.user;
    return {
      name: user?.name || data.profile.name,
      email: user?.email || data.profile.email,
      phone: user?.phone || data.profile.phone,
    };
  }

  function openAuth() {
    setAuthMode('login');
    setAuthError('');
    setAuthMessage('');
    setAuthPassword('');
    setAuthResetCode('');
    setDrawerOpen(false);
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError('');
    setAuthMessage('');
    const email = authEmail.trim().toLowerCase();

    if (authMode === 'forgot') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setAuthError('Enter a valid email address.');
        return;
      }
      setAuthSubmitting(true);
      try {
        const response = await restApi.requestPasswordReset({ email });
        setAuthMode('reset');
        setAuthMessage(response?.message || 'If a customer account exists for that email, a reset code has been sent.');
      } catch (error) {
        setAuthError(error.message || 'Could not request a password reset.');
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    if (authMode === 'reset') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setAuthError('Enter a valid email address.');
        return;
      }
      if (!/^\d{6}$/.test(authResetCode.trim())) {
        setAuthError('Enter the 6-digit reset code from your email.');
        return;
      }
      if (authPassword.trim().length < 4) {
        setAuthError('Password must be at least 4 characters long.');
        return;
      }
      setAuthSubmitting(true);
      try {
        const response = await restApi.resetCustomerPassword({
          email,
          code: authResetCode.trim(),
          password: authPassword,
        });
        setAuthMode('login');
        setAuthResetCode('');
        setAuthPassword('');
        setAuthMessage(response?.message || 'Password reset successfully. Log in with your new password.');
      } catch (error) {
        setAuthError(error.message || 'Could not reset your password.');
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    if (authPassword.trim().length < 4) {
      setAuthError('ፓስወርድ ከ4 ቁምፊ በታች አይቻልም');
      return;
    }
    setAuthSubmitting(true);
    try {
      const identifier = authEmail.trim();
      if (!identifier) {
        setAuthError('Email or phone number is required.');
        return;
      }
      if (authMode === 'register' && !authName.trim()) {
        setAuthError('Name is required.');
        return;
      }
      if (authMode === 'register' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        setAuthError('Enter a valid email address to register.');
        return;
      }
      const payload = authMode === 'login' && !identifier.includes('@')
        ? { phone: identifier, password: authPassword }
        : { email: identifier, password: authPassword };
      const response = authMode === 'register'
        ? await restApi.registerCustomer({
          ...payload,
          name: authName.trim(),
          phone: authPhone.trim() || null,
        })
        : await restApi.loginCustomer(payload);
      const session = saveAuthSession(response);
      const profile = {
        ...data.profile,
        name: session.user.name || data.profile.name,
        email: session.user.email || authEmail.trim(),
        phone: session.user.phone || data.profile.phone,
      };
      saveProfile(profile);
      setProfileDraft(profile);
      setPaymentEmail(profile.email);
      setAuthSession(session);
      setAuthPassword('');
      setModal((current) => current === 'auth' ? '' : current);
      const pendingAction = pendingAuthAction;
      setPendingAuthAction(null);
      if (pendingAction?.type === 'checkout') startCheckout(true);
      if (pendingAction?.type === 'feedback') sendFeedback(pendingAction.order, true);
      if (pendingAction?.type === 'contact-feedback') sendContactFeedback(true);
    } catch (error) {
      setAuthError(error instanceof TypeError
        ? 'Unable to connect to DineFlow. Check your internet connection and try again.'
        : error.message || 'Login failed. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  function logout() {
    clearAuthSession();
    setAuthSession(null);
    setPendingAuthAction(null);
    const guestProfile = { ...data.profile, name: 'Guest', email: '', phone: '' };
    saveProfile(guestProfile);
    setProfileDraft(guestProfile);
    setAuthMode('login');
    setAuthError('');
    setAuthPassword('');
    setModal('');
  }

  async function submitPayment() {
    if (!requireCustomerAuth({ type: 'checkout' })) return;
    setFormError('');
    if (paymentMethod === 'TELEBIRR' && !/^0[79]\d{8}$/.test(paymentPhone.replace(/\s+/g, ''))) {
      setFormError(t('invalidPhone'));
      return;
    }
    if (paymentMethod === 'CHAPA' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(paymentEmail.trim())) {
      setFormError(t('invalidEmail'));
      return;
    }
    if (!validateLocation()) {
      setFormError(t('requiredLocation'));
      return;
    }
    setPaymentState('processing');
    const status = 'PENDING';
    const identity = getCustomerIdentity();
    const customer = { ...data.profile, ...identity, phone: paymentPhone || identity.phone, email: paymentEmail || identity.email };
    let remoteOrder;
    try {
      remoteOrder = await restApi.createCustomerOrder({
        venue_id: getApiVenueId(currentVenue.id),
        table_number: location.orderType === 'ROOM_SERVICE'
          ? `Room ${location.roomNumber}`
          : location.orderType === 'TAKEAWAY' ? null : location.tableNumber || null,
        order_type: location.orderType,
        location,
        customer_name: customer.name || null,
        customer_contact: customer.phone || customer.email || null,
        payment_method: paymentMethod,
        source: 'QR Web',
        items: cartForVenue.map(({ id, name, nameAm, price, quantity, note, station }) => ({
          id, name, nameAm, price, quantity, note, station,
        })),
        total_etb: totals.total,
      });
    } catch (error) {
      setPaymentState('error');
      setFormError(error.message || 'The order could not be saved to the server.');
      return;
    }

    if (remoteOrder?.id == null) {
      setPaymentState('error');
      setFormError('The server did not confirm the order. Please try again.');
      return;
    }

    try {
      const order = addConfirmedOrder(remoteOrder);
      setActiveOrderId(order.id);
      setFormError('');
      setPaymentState('success');
    } catch (error) {
      setPaymentState('error');
      setFormError(error.message);
    }
  }

  function completeCheckout() {
    setModal('');
    setPaymentState('');
    setActivePage('orders');
    setToast(t('paymentSuccess'));
  }

  function openQrEntry() {
    setQrAppStatus('');
    setModal('qr-entry');
  }

  function requestAppDownload() {
    const status = t('appStatus');
    setQrAppStatus(status);
    setAppMessage(status);
  }

  function continueFromQr() {
    setModal('');
    navigate('menu');
  }

  function beginEdit(order) {
    if (order.status !== 'SENT_TO_KITCHEN') return;
    setEditOrderId(order.id);
    setEditItems(order.items.map((item) => ({ ...item })));
    setModal('edit');
    setFormError('');
  }

  async function saveEdit() {
    try {
      const totals = getTotals(editItems, venues.find((venue) => venue.id === editingOrder.venueId), editingOrder.location.orderType);
      const result = await restApi.modifyCustomerOrder(editingOrder.id, {
        items: editItems.map(({ id, name, nameAm, price, quantity, note, station }) => ({ id, name, name_am: nameAm, price_etb: price, quantity, note, station })),
        total_etb: totals.total,
      });
      const adjustment = Number(result.total_etb) - editingOrder.total;
      updateOrder(editingOrder.id, { items: editItems, total: Number(result.total_etb) });
      setModal('');
      setToast(`${t('alertModify')} ${t('adjustment')}${adjustment > 0 ? '+' : ''}${formatMoney(adjustment, language)}`);
    } catch (error) {
      setFormError(error.message);
    }
  }

  async function doCancelOrder(order) {
    try {
      await restApi.cancelCustomerOrder(order.id);
      updateOrder(order.id, { status: 'CANCELLED' });
      setModal('');
      setToast(t('refund'));
    } catch (error) {
      setFormError(error.message);
    }
  }

  function sendVenueRequest(order, action) {
    try {
      requestVenueAction(order.id, action);
    } catch (error) {
      setFormError(error.message);
    }
  }

  function reorder(order) {
    if (!venues.find((venue) => venue.id === order.venueId)?.open) {
      setToast(t('closed'));
      return;
    }
    setVenueId(order.venueId);
    setCart(order.items.map((item) => {
      const currentItem = getVenueMenu(order.venueId).find((dish) => dish.id === item.id);
      return { ...(currentItem || item), venueId: order.venueId, quantity: item.quantity, note: item.note || '' };
    }).filter((item) => !item.outOfStock));
    setActivePage('menu');
    setToast('Previous items added to your order.');
  }

  async function sendFeedback(order, skipAuth = false) {
    if (!skipAuth && !requireCustomerAuth({ type: 'feedback', order })) return;
    if (!feedbackRating) {
      setFormError(t('ratePrompt'));
      return;
    }
    setFormError('');
    const identity = getCustomerIdentity();
    try {
      await restApi.createCustomerFeedback({
        venue_id: getApiVenueId(order.venueId),
        customer_name: identity.name || null,
        contact_info: identity.email || identity.phone || null,
        message: `Rating: ${feedbackRating}/5. ${feedbackComment}`.trim(),
      });
      submitFeedback({ venueId: order.venueId, orderId: order.id, rating: feedbackRating, comment: feedbackComment, customerName: identity.name });
      updateOrder(order.id, { feedbackSubmitted: true });
      setToast(t('feedbackThanks'));
    } catch (error) {
      setFormError(error.message);
    }
  }

  async function sendContactFeedback(skipAuth = false) {
    if (!skipAuth && !requireCustomerAuth({ type: 'contact-feedback' })) return;
    const message = contactFeedback.trim();
    if (!message) return;
    setFormError('');
    const identity = getCustomerIdentity();
    try {
      await restApi.createCustomerFeedback({
        venue_id: getApiVenueId(currentVenue.id),
        customer_name: identity.name || null,
        contact_info: identity.email || identity.phone || null,
        message,
      });
      setContactFeedbackSent(true);
      setContactFeedback('');
    } catch (error) {
      setFormError(error.message);
    }
  }

  if (authLoading || !authSession?.token) {
    return (
      <AuthGate
        mode={authMode}
        language={language}
        onLanguageChange={changeLanguage}
        name={authName}
        setName={setAuthName}
        phone={authPhone}
        setPhone={setAuthPhone}
        identifier={authEmail}
        setIdentifier={setAuthEmail}
        password={authPassword}
        setPassword={setAuthPassword}
        error={authError}
        message={authMessage}
        resetCode={authResetCode}
        setResetCode={setAuthResetCode}
        loading={authLoading}
        submitting={authSubmitting}
        onSubmit={submitAuth}
        onModeChange={(mode) => {
          setAuthMode(mode);
          setAuthError('');
          setAuthMessage('');
          setAuthPassword('');
          setAuthResetCode('');
        }}
      />
    );
  }
  if (!currentVenue) return <main className="auth-gate"><p role="status">{menuNotice || 'Loading live venue data…'}</p></main>;

  const nav = (
    <>
      <div className="sidebar-profile">
        <div className="avatar">{(data.profile.name || 'Guest').split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()}</div>
        <div><strong>{data.profile.name || 'Guest'}</strong><span>Flow member <span className="member-dot">●</span></span></div>
      </div>
      <nav className="side-nav" aria-label="Main navigation">
        {navItems.map(({ key, icon: Icon }) => (
          <button key={key} className={`nav-link${activePage === key ? ' active' : ''}`} onClick={() => navigate(key)}>
            <Icon size={18} strokeWidth={1.8} /><span>{t(key)}</span>{key === 'orders' && data.orders.length > 0 && <small>{data.orders.length}</small>}
          </button>
        ))}
      </nav>
      <button className="nav-link logout-link" onClick={authSession ? logout : openAuth}>
        {authSession ? <LogOut size={18} /> : <LogIn size={18} />}
        {authSession ? t('logout') : 'Log in / Sign up'}
      </button>
    </>
  );

  return (
    <div className={`app-shell${isAmharic ? ' amharic-mode' : ''}`}>
      <aside className="desktop-sidebar">
        <Brand />
        {nav}
      </aside>
      {drawerOpen && <div className="drawer-scrim" onClick={() => setDrawerOpen(false)} />}
      <aside className={`mobile-drawer${drawerOpen ? ' drawer-open' : ''}`} aria-hidden={!drawerOpen}>
        <div className="drawer-top"><Brand compact /><button className="icon-button" onClick={() => setDrawerOpen(false)} aria-label={t('close')}><X /></button></div>
        {nav}
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" onClick={() => setDrawerOpen(true)} aria-label="Open menu"><MenuIcon /></button>
          <div className="topbar-left">
            <label className="topbar-venue-wrap"><Store size={16} /><select className="topbar-venue-select" value={venueId} onChange={(event) => chooseVenue(event.target.value)} aria-label={t('chooseVenue')}>
              {venues.map((venue) => <option key={venue.id} value={venue.id} disabled={!venue.open}>{venue.name}{!venue.open ? ` — ${t('closed')}` : ''}</option>)}
            </select><ChevronDown size={14} /></label>
            <span className="crumb-slash">/</span><span>{t(activePage)}</span>
          </div>
          <div className="topbar-actions">
            <button className="topbar-qr-button" onClick={openQrEntry} aria-label={t('qrEntry')}><QrCode size={16} /> {t('qrEntry')}</button>
            <button className="language-switch" onClick={() => changeLanguage(isAmharic ? 'en' : 'am')} aria-label="Switch language">
              <Globe2 size={16} /><span className={!isAmharic ? 'language-active' : ''}>EN</span><span className="language-divider">|</span><span className={isAmharic ? 'language-active' : ''}>አማ</span>
            </button>
            <button className="icon-button mobile-cart-button" onClick={() => setCartOpen(true)} aria-label={`Open cart, ${cartCount} items`}>
              <ShoppingCart size={20} />{cartCount > 0 && <span className="cart-count">{cartCount}</span>}
            </button>
          </div>
        </header>

        {activePage === 'home' ? (
          <section className="page-section home-overview">
            <div className="page-heading">
              <span className="section-kicker">{t('home')}</span>
              <h1>{t('greeting')}</h1>
              <p>{t('subtitle')}</p>
            </div>
            <div className="home-overview-grid">
              <article className="home-overview-card">
                <div className="home-overview-card-heading">
                  <span className="home-overview-icon"><Store size={19} /></span>
                  <div><span className="home-overview-label">{t('chooseVenue')}</span><strong>{currentVenue.name}</strong></div>
                  <span className={`home-venue-status${currentVenue.open ? ' is-open' : ' is-closed'}`}>{t(currentVenue.open ? 'homeOpen' : 'closed')}</span>
                </div>
                {currentVenue.address && <p className="home-overview-detail"><MapPin size={14} />{currentVenue.address}</p>}
              </article>
              <article className="home-overview-card">
                <div className="home-overview-card-heading">
                  <span className="home-overview-icon"><MapPin size={19} /></span>
                  <div>
                    <span className="home-overview-label">{t('location')}</span>
                    <strong>{location.orderType === 'DINE_IN'
                      ? location.tableNumber ? `${t('table')} ${location.tableNumber}` : t('tableNotSelected')
                      : location.orderType === 'ROOM_SERVICE' ? `${t('room')} ${location.roomNumber || '—'}` : t('takeaway')}</strong>
                  </div>
                </div>
              </article>
              {homeActiveOrder ? (
                <button
                  type="button"
                  className="home-overview-card home-active-order"
                  onClick={() => { setActiveOrderId(homeActiveOrder.id); navigate('orders'); }}
                >
                  <div className="home-overview-card-heading">
                    <span className="home-overview-icon"><PackageCheck size={19} /></span>
                    <div><span className="home-overview-label">{t('currentOrder')}</span><strong>{homeActiveOrder.id}</strong></div>
                    <ArrowRight size={17} />
                  </div>
                  <p className="home-overview-detail">{venues.find((venue) => venue.id === homeActiveOrder.venueId)?.name || currentVenue.name}</p>
                </button>
              ) : (
                <article className="home-overview-card home-order-empty">
                  <div className="home-overview-card-heading">
                    <span className="home-overview-icon"><PackageCheck size={19} /></span>
                    <span className="home-overview-label">{t('homeNoActiveOrder')}</span>
                  </div>
                </article>
              )}
            </div>
            <div className="home-overview-actions">
              <button className="outline-button" onClick={openQrEntry}><QrCode size={17} />{t('qrEntry')}</button>
              <button className="primary-button" onClick={() => navigate('menu')}>{t('browseFoodMenu')} <ArrowRight size={17} /></button>
            </div>
          </section>
        ) : activePage === 'menu' ? (
          <>
            <section className="hero-section">
              <div className="hero-copy">
                <div className="eyebrow"><span className="live-dot" /> {t('webOrder')}</div>
                <h1>{t('greeting')}</h1>
                <p>{t('subtitle')}</p>
                <div className="hero-location"><MapPin size={15} />{currentVenue.address}<span className="hero-divider">·</span><span className="open-label">{currentVenue.hours}</span></div>
              </div>
              <div className="hero-actions">
                <div className="hero-stats"><span><Star size={15} fill="currentColor" /> {currentVenue.rating}</span><span><Clock3 size={15} /> 20–30 min</span></div>
              </div>
              <div className="hero-art" aria-hidden="true"><div className="hero-art-ring" /><span className="hero-art-emoji">🍲</span><div className="hero-art-tag"><span>ETHIOPIAN</span><strong>Made with care</strong></div></div>
            </section>

            <div className="content-columns" id="food-menu">
              <section className="menu-column">
                <div className="section-title-row">
                  <div><span className="section-kicker">DISCOVER</span><h2>{t('menu')}</h2></div>
                  <label className="venue-select-wrap" aria-label={t('chooseVenue')}>
                    <Store size={16} />
                    <select value={venueId} onChange={(event) => chooseVenue(event.target.value)} aria-label={t('chooseVenue')}>
                      {venues.map((venue) => <option key={venue.id} value={venue.id} disabled={!venue.open}>{venue.name}{!venue.open ? ` — ${t('closed')}` : ''}</option>)}
                    </select><ChevronDown size={15} />
                  </label>
                </div>
                {menuNotice && <p className="form-error" role="status">{menuNotice}</p>}
                <label className="search-field"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('search')} aria-label={t('search')} />{search && <button className="clear-search" onClick={() => setSearch('')} aria-label="Clear search"><X size={15} /></button>}</label>
                <div className="category-scroller" role="tablist" aria-label="Food categories">
                  {categories.map((item) => <button key={item.id} role="tab" aria-selected={category === item.id} className={`category-pill${category === item.id ? ' selected' : ''}`} onClick={() => setCategory(item.id)}>{t(item.labelKey)}</button>)}
                </div>
                <div className="menu-grid">
                  {currentItems.map((item) => <DishCard key={item.id} item={item} language={language} t={t} quantity={cartForVenue.find((line) => line.id === item.id)?.quantity || 0} onQuantity={(delta) => updateQuantity(item, delta)} onNote={(note) => updateCartItem(item.id, { note }, venueId)} />)}
                  {!currentItems.length && <div className="empty-search"><Search size={25} /><strong>No dishes found</strong><span>Try a different search or category.</span></div>}
                </div>
                <div className="no-delivery-note"><MapPin size={15} />{t('noDelivery')}</div>
              </section>
              <aside className="order-column">
                <CartPanel cart={cartForVenue} totals={totals} venue={currentVenue} language={language} t={t} location={location} setLocation={setLocation} onQuantity={updateQuantity} onNote={(id, note) => updateCartItem(id, { note }, venueId)} onCheckout={startCheckout} formError={formError} />
              </aside>
            </div>
          </>
        ) : activePage === 'orders' ? (
          <OrdersPage orders={data.orders} venues={venues} t={t} language={language} activeOrder={activeOrder} onTrack={setActiveOrderId} onEdit={beginEdit} onCancel={(order) => { setFormError(''); setEditOrderId(order.id); setModal('cancel-order'); }} onReorder={reorder} onRequest={sendVenueRequest} rating={feedbackRating} setRating={setFeedbackRating} comment={feedbackComment} setComment={setFeedbackComment} onFeedback={sendFeedback} error={formError} />
        ) : activePage === 'restaurants' ? (
          <RestaurantsPage venues={venues} venueId={venueId} onChoose={chooseVenue} t={t} />
        ) : activePage === 'contact' ? (
          <ContactPage
            title={t('contactTitle')}
            copy={t('contactCopy')}
            icon={<CircleHelp size={24} />}
            feedback={contactFeedback}
            setFeedback={setContactFeedback}
            sent={contactFeedbackSent}
            setSent={setContactFeedbackSent}
            error={formError}
            onSubmit={sendContactFeedback}
          />
        ) : (
          <ProfilePage profile={profileDraft} setProfile={setProfileDraft} onSave={() => { saveProfile(profileDraft); setProfileMessage(t('saved')); }} message={profileMessage} t={t} />
        )}

        <footer className="page-footer"><Brand compact /><span>Good food. Thoughtfully delivered to your table.</span><span>© {new Date().getFullYear()} DineFlow</span></footer>
      </main>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[['home', House], ['menu', Utensils], ['orders', ShoppingBag], ['contact', CircleHelp]].map(([key, Icon]) => (
          <button key={key} className={activePage === key ? 'mobile-nav-active' : ''} onClick={() => navigate(key)}><Icon size={19} /><span>{t(key)}</span></button>
        ))}
      </nav>
      {cartOpen && <div className="cart-sheet-scrim" onMouseDown={(event) => event.target === event.currentTarget && setCartOpen(false)}><div className="cart-sheet"><div className="sheet-heading"><h2>{t('yourOrder')}</h2><button className="icon-button" onClick={() => setCartOpen(false)} aria-label={t('close')}><X /></button></div><CartPanel cart={cartForVenue} totals={totals} venue={currentVenue} language={language} t={t} location={location} setLocation={setLocation} onQuantity={updateQuantity} onNote={(id, note) => updateCartItem(id, { note }, venueId)} onCheckout={() => { setCartOpen(false); startCheckout(); }} formError={formError} /></div></div>}

      {modal === 'qr-entry' && <Modal
        title={t('qrEntry')}
        onClose={() => setModal('')}
        headerActions={<div className="qr-language-switch" role="group" aria-label="Choose language">
          <button type="button" aria-pressed={language === 'en'} onClick={() => changeLanguage('en')}>EN</button>
          <span aria-hidden="true">|</span>
          <button type="button" aria-pressed={language === 'am'} onClick={() => changeLanguage('am')}>አማ</button>
        </div>}
      >
        <div className="qr-frame">
          <div className="qr-corners"><QrCode size={68} strokeWidth={2.2} aria-hidden="true" /></div>
          <p>{t('qrHelper')}</p>
        </div>
        <div className="qr-entry-actions">
          <button className="primary-button" onClick={continueFromQr}>{t('continueWebsite')} <ArrowRight size={16} /></button>
          <button className="outline-button qr-download-button" type="button" disabled>{t('downloadApp')} <Smartphone size={16} /></button>
        </div>
        <p className="qr-status-strip" role="status">{t('qrStatus')}</p>
      </Modal>}

      {modal === 'checkout' && <Modal title={t('checkout')} onClose={() => { if (paymentState !== 'processing') setModal(''); }} wide><CheckoutModal venue={currentVenue} cart={paymentState === 'success' && checkoutOrder ? checkoutOrder.items : cartForVenue} totals={paymentState === 'success' && checkoutOrder ? checkoutOrder : totals} location={location} setLocation={setLocation} paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod} paymentPhone={paymentPhone} setPaymentPhone={setPaymentPhone} paymentEmail={paymentEmail} setPaymentEmail={setPaymentEmail} error={formError} paymentState={paymentState} onSubmit={submitPayment} onComplete={completeCheckout} t={t} language={language} /></Modal>}

      {modal === 'edit' && editingOrder && <Modal title={t('modify')} onClose={() => setModal('')} wide><div className="edit-order-content"><p className="modal-subtitle">{t('alertModify')}</p><div className="edit-order-grid">{getVenueMenu(editingOrder.venueId).map((item) => { const line = editItems.find((entry) => entry.id === item.id); return <div className="edit-row" key={item.id}><div><strong>{language === 'am' ? item.nameAm : item.name}</strong><span>{formatMoney(item.price, language)}</span></div><div className="quantity-control"><button onClick={() => updateQuantity(item, -1, true)} aria-label={`Remove ${item.name}`}><Minus size={14} /></button><span>{line?.quantity || 0}</span><button disabled={item.outOfStock} onClick={() => updateQuantity(item, 1, true)} aria-label={`Add ${item.name}`}><Plus size={14} /></button></div></div>; })}</div><div className="edit-notes">{editItems.map((line) => <label key={line.id}>{language === 'am' ? line.nameAm : line.name}<input value={line.note || ''} onChange={(event) => setEditItems((items) => items.map((item) => item.id === line.id ? { ...item, note: event.target.value } : item))} placeholder={t('notes')} /></label>)}</div>{formError && <p className="form-error">{formError}</p>}<button className="primary-button full-button" disabled={!editItems.length} onClick={saveEdit}>{t('modify')} <ArrowRight size={17} /></button></div></Modal>}

      {modal === 'cancel-order' && editingOrder && <Modal title={t('cancelOrder')} onClose={() => setModal('')}><div className="cancel-confirm"><span className="cancel-icon"><Bell size={24} /></span><p>{editingOrder.status === 'SENT_TO_KITCHEN' ? 'Cancel this order before preparation begins?' : t('editLocked')}</p><p className="muted-copy">{editingOrder.paymentStatus === 'PAID' ? 'A refund will be initiated for eligible payments.' : 'No payment has been collected for this order.'}</p>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><button className="outline-button" onClick={() => setModal('')}>{t('close')}</button><button className="danger-button" disabled={editingOrder.status !== 'SENT_TO_KITCHEN'} onClick={() => doCancelOrder(editingOrder)}>{t('cancelOrder')}</button></div></div></Modal>}
      {toast && <div className="toast-message" role="status"><CheckCircle2 size={17} />{toast}<button onClick={() => setToast('')} aria-label={t('close')}><X size={15} /></button></div>}
    </div>
  );
}

function AuthGate({
  mode, language, onLanguageChange, name, setName, phone, setPhone, identifier, setIdentifier, password, setPassword,
  error, message, resetCode, setResetCode, loading, submitting, onSubmit, onModeChange,
}) {
  const t = (key) => translate(language, key);
  const title = mode === 'login' ? t('authWelcome')
    : mode === 'register' ? t('authRegisterTitle')
      : mode === 'forgot' ? t('authForgotTitle') : t('authResetTitle');
  const subtitle = mode === 'login' ? t('authSubtitle')
    : mode === 'register' ? t('authRegisterSubtitle')
      : mode === 'forgot' ? t('authForgotSubtitle') : t('authResetSubtitle');
  const errorKeys = {
    'Enter a valid email address.': 'authInvalidEmail',
    'Enter the 6-digit reset code from your email.': 'authInvalidResetCode',
    'Password must be at least 4 characters long.': 'authPasswordTooShort',
    'Could not request a password reset.': 'authResetRequestFailed',
    'Could not reset your password.': 'authResetFailed',
    'Email or phone number is required.': 'authEmailPhoneRequired',
    'Name is required.': 'authNameRequired',
    'Enter a valid email address to register.': 'authRegisterEmailRequired',
    'Login failed. Please try again.': 'authLoginError',
    'Unable to connect to DineFlow. Check your internet connection and try again.': 'authConnectionError',
    'ፓስወርድ ከ4 ቁምፊ በታች አይቻልም': 'authPasswordTooShort',
  };
  const displayError = errorKeys[error] ? t(errorKeys[error]) : error;
  const displayMessage = message === 'If a customer account exists for that email, a reset code has been sent.'
    ? t('authResetSent')
    : message === 'Password reset successfully. Log in with your new password.'
      ? t('authResetSuccess') : message;
  return (
    <main className="customer-auth-gate">
      <div className="customer-auth-layout">
        <section className="customer-auth-card" aria-labelledby="auth-gate-title">
          <div className="customer-auth-language" role="group" aria-label="Choose language">
            <button type="button" aria-pressed={language === 'en'} onClick={() => onLanguageChange('en')}>EN</button>
            <span aria-hidden="true">|</span>
            <button type="button" aria-pressed={language === 'am'} onClick={() => onLanguageChange('am')}>አማ</button>
          </div>
          <header className="customer-auth-header">
            <Brand />
            <p>{t('authTagline')}</p>
          </header>
          <h1 id="auth-gate-title">{title}</h1>
          <p className="customer-auth-subtitle">{subtitle}</p>
          {loading ? <p className="customer-auth-status" role="status">{t('authChecking')}</p> : (
            <form className="customer-auth-form" noValidate onSubmit={onSubmit}>
            {mode === 'register' && (
              <>
                <label>{t('authName')}<input autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label>{t('authEmail')}<input type="email" autoComplete="email" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>
                <label>{t('authPhoneOptional')}<input type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
              </>
            )}
            {mode === 'login' && <label>{t('authIdentifier')}<input autoComplete="username" autoFocus required placeholder={t('authIdentifierPlaceholder')} value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>}
            {(mode === 'forgot' || mode === 'reset') && <label>{t('authEmail')}<input type="email" autoComplete="email" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>}
            {mode === 'reset' && <label>{t('authResetCode')}<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={resetCode} onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))} /></label>}
            {(mode === 'login' || mode === 'register' || mode === 'reset') && <AuthPasswordInput
              label={mode === 'reset' ? t('authNewPassword') : t('authPassword')}
              placeholder={mode === 'login' ? t('authPasswordPlaceholder') : ''}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={setPassword}
              language={language}
            />}
            {mode === 'login' && <button type="button" className="customer-auth-forgot" onClick={() => onModeChange('forgot')}>{t('authForgot')}</button>}
            {displayMessage && <p className="customer-auth-message" role="status">{displayMessage}</p>}
            {displayError && <p className="customer-auth-error" role="alert">{displayError}</p>}
            <button className="primary-button customer-auth-submit" type="submit" disabled={submitting}>
              {submitting ? t('authPleaseWait') : mode === 'login' ? t('authContinue') : mode === 'register' ? t('authSignUp') : mode === 'forgot' ? t('authSendResetCode') : t('authResetPassword')}
              {mode === 'login' && <ArrowRight size={17} aria-hidden="true" />}
            </button>
            </form>
          )}
          <p className="customer-auth-footer">
            {mode === 'login' ? t('authNewToDineFlow') : mode === 'register' ? t('authAlreadyAccount') : t('authReturnAccount')}
            {' '}<button type="button" onClick={() => onModeChange(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? t('authCreateAccount') : t('authLogIn')}
            </button>
          </p>
        </section>
        <p className="customer-auth-trust">{t('authTrust')}</p>
      </div>
    </main>
  );
}

function AuthPasswordInput({ label, placeholder, autoComplete, value, onChange, language }) {
  const [visible, setVisible] = useState(false);
  const t = (key) => translate(language, key);
  return <label className="customer-auth-password">
    {label}
    <span className="customer-auth-password-control">
      <input type={visible ? 'text' : 'password'} autoComplete={autoComplete} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
      <button type="button" onClick={() => setVisible((current) => !current)} aria-label={t(visible ? 'authHidePassword' : 'authShowPassword')}>
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </span>
  </label>;
}

function DishCard({ item, language, t, quantity, onQuantity, onNote }) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [usingFallbackImage, setUsingFallbackImage] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    setUsingFallbackImage(false);
    setImageFailed(false);
  }, [item.image_url, item.image]);
  const isAm = language === 'am';
  const imageUrl = typeof item.image_url === 'string' ? item.image_url.trim() : '';
  const imageSource = imageFailed ? '' : usingFallbackImage ? item.image : imageUrl || item.image;
  return (
    <article className={`dish-card${item.outOfStock ? ' dish-sold-out' : ''}`}>
      <div className="dish-photo-wrap">{imageSource ? <img src={imageSource} alt={item.name} className="dish-photo" loading="lazy" onError={() => {
        if (!usingFallbackImage && imageUrl && item.image && imageUrl !== item.image) setUsingFallbackImage(true);
        else setImageFailed(true);
      }} /> : <div className="dish-photo-placeholder"><Utensils size={30} /></div>}<div className="dish-category-tag">{item.category.replace('-', ' ')}</div>{item.outOfStock && <span className="soldout-badge">{t('soldOut')} / አልቋል</span>}<button className="favorite-button" aria-label={`Save ${item.name} to favorites`}><Heart size={16} /></button></div>
      <div className="dish-info"><div className="dish-title-row"><h3>{isAm ? item.nameAm : item.name}</h3><span className="dish-price">{formatMoney(item.price, language)}</span></div>
        <p className="dish-description">{item.description}</p>
        {item.allergies.length > 0 && <div className="allergy-list">{item.allergies.map((allergy) => <span key={allergy}>{allergy}</span>)}</div>}
        <div className="dish-meta"><span><Clock3 size={13} /> {item.prepMins} min</span><span><ChefHat size={14} /> {item.station.replace('_', ' ')}</span></div>
        {noteOpen && !item.outOfStock && <div className="dish-note-edit"><input autoFocus value={note} onChange={(event) => setNote(event.target.value)} onBlur={() => onNote(note)} placeholder={t('notes')} aria-label={t('notes')} /></div>}
        <div className="dish-bottom"><button className="note-link" onClick={() => setNoteOpen(!noteOpen)}>{noteOpen ? '−' : '+'} {t('notes')}</button>{item.outOfStock ? <span className="disabled-label">{t('soldOut')}</span> : quantity > 0 ? <div className="quantity-control"><button onClick={() => onQuantity(-1)} aria-label={`Remove one ${item.name}`}><Minus size={14} /></button><span>{quantity}</span><button onClick={() => onQuantity(1)} aria-label={`Add one ${item.name}`}><Plus size={14} /></button></div> : <button className="add-button" onClick={() => onQuantity(1)} aria-label={`${t('add')}: ${item.name}`}><Plus size={19} /></button>}</div>
      </div>
    </article>
  );
}

function CartPanel({ cart, totals, venue, language, t, location, setLocation, onQuantity, onNote, onCheckout, formError }) {
  const roomOptionsId = useId();
  const orderType = location.orderType;
  const setType = (type) => setLocation((current) => ({ ...current, orderType: type, tableNumber: type === 'DINE_IN' ? current.tableNumber : '', roomNumber: type === 'ROOM_SERVICE' ? current.roomNumber : '' }));
  return (
    <div className="cart-panel">
      <div className="cart-title"><div><span className="section-kicker">YOUR SELECTION</span><h2>{t('yourOrder')}</h2></div><span className="cart-items-count">{cart.reduce((sum, item) => sum + item.quantity, 0)} ITEMS</span></div>
      {!cart.length ? <div className="cart-empty"><div className="empty-cart-icon"><ShoppingBag size={22} /></div><strong>{t('empty')}</strong><span>{t('browse')}</span></div> : <>
        <div className="cart-lines">{cart.map((item) => <div className="cart-line" key={item.id}><div className="cart-line-image"><img src={item.image} alt="" /></div><div className="cart-line-details"><strong>{language === 'am' ? item.nameAm : item.name}</strong><span>{formatMoney(item.price * item.quantity, language)}</span><input value={item.note || ''} onChange={(event) => onNote(item.id, event.target.value)} placeholder={t('notes')} aria-label={`${t('notes')} for ${item.name}`} /></div><div className="quantity-control small-quantity"><button onClick={() => onQuantity(item, -1)} aria-label={`Remove ${item.name}`}><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => onQuantity(item, 1)} aria-label={`Add ${item.name}`}><Plus size={13} /></button></div></div>)}</div>
        <div className="location-config"><div className="location-heading"><MapPin size={16} /><strong>{t('location')}</strong></div>
          <div className="order-type-tabs">{[['DINE_IN', 'dineIn'], ...(venue.type === 'hotel' ? [['ROOM_SERVICE', 'roomService']] : []), ['TAKEAWAY', 'takeaway']].map(([value, key]) => <button key={value} className={orderType === value ? 'type-active' : ''} onClick={() => setType(value)}>{t(key)}</button>)}</div>
          {orderType === 'DINE_IN' && <div className="location-fields"><label>{t('zone')}<select value={location.zone} onChange={(event) => setLocation((current) => ({ ...current, zone: event.target.value, tableNumber: '' }))}><option value="">Select zone</option>{getDiningZones(venueTables).map((zone) => <option key={zone}>{zone}</option>)}</select></label><label>{t('table')}<select value={location.tableNumber} onChange={(event) => setLocation((current) => ({ ...current, tableNumber: event.target.value }))}><option value="">Select table</option>{getDiningTableOptions(venueTables, location.zone).map((table) => <option key={table.id} value={table.name} disabled={table.occupied}>{table.name}{table.occupied ? ` · ${t('tableOccupied')}` : ''}</option>)}</select></label><label>{t('seat')}<input value={location.seatNumber} onChange={(event) => setLocation((current) => ({ ...current, seatNumber: event.target.value }))} placeholder="e.g. 2" /></label><label>{t('locationNote')}<input value={location.locationNote} onChange={(event) => setLocation((current) => ({ ...current, locationNote: event.target.value }))} /></label></div>}
          {orderType === 'ROOM_SERVICE' && <div className="location-fields"><label>{t('room')}<input list={roomOptionsId} value={location.roomNumber} onChange={(event) => setLocation((current) => ({ ...current, roomNumber: event.target.value }))} placeholder="201–210" /><datalist id={roomOptionsId}>{Array.from({ length: 10 }, (_, index) => <option key={index} value={String(201 + index)} />)}</datalist></label><label>{t('locationNote')}<input value={location.locationNote} onChange={(event) => setLocation((current) => ({ ...current, locationNote: event.target.value }))} placeholder="e.g. Please knock" /></label></div>}
          {orderType === 'TAKEAWAY' && <div className="location-fields two-fields"><label>{t('pickupTime')}<select value={location.pickupTime} onChange={(event) => setLocation((current) => ({ ...current, pickupTime: event.target.value }))}><option>As soon as possible</option><option>In 30 minutes</option><option>In 45 minutes</option><option>In 1 hour</option></select></label><label>{t('pickupReference')}<input value={location.pickupReference} onChange={(event) => setLocation((current) => ({ ...current, pickupReference: event.target.value }))} /></label><label>{t('pickupNote')}<input value={location.locationNote} onChange={(event) => setLocation((current) => ({ ...current, locationNote: event.target.value }))} /></label></div>}
        </div>
        <div className="cart-totals"><div><span>{t('subtotal')}</span><span>{formatMoney(totals.subtotal, language)}</span></div><div><span>{t('vat')}</span><span>{formatMoney(totals.vat, language)}</span></div>{totals.service > 0 && <div><span>{t('service')}</span><span>{formatMoney(totals.service, language)}</span></div>}<div className="grand-total"><strong>{t('total')}</strong><strong>{formatMoney(totals.total, language)}</strong></div></div>
        {formError && <p className="form-error">{formError}</p>}
        <button className="primary-button checkout-button" onClick={onCheckout}>{t('checkout')}<ArrowRight size={17} /></button>
      </>}
      <div className="secure-note"><span className="secure-dot" /> Secure checkout <span>·</span> 15% VAT included</div>
    </div>
  );
}

function CheckoutModal({ venue, cart, totals, location, setLocation, paymentMethod, setPaymentMethod, paymentPhone, setPaymentPhone, paymentEmail, setPaymentEmail, error, paymentState, onSubmit, onComplete, t, language }) {
  const [qrScanned, setQrScanned] = useState(false);
  const roomOptionsId = useId();
  const diningTables = getDiningTableOptions(venueTables, location.zone);
  return (
    <div className="checkout-modal-content">
      {paymentState === 'success' ? <div className="payment-success"><div className="success-check"><Check size={30} /></div><span className="section-kicker">ORDER CONFIRMED</span><h3>{t('orderSent')}</h3><p>{error ? 'Order saved locally; server sync needs attention.' : t('paymentSuccess')}</p>{error && <p className="form-error" role="alert">{error}</p>}<div className="success-summary"><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} items · {venue.name}</span><strong>{formatMoney(totals.total, language)}</strong></div><button className="primary-button full-button" onClick={onComplete}>{t('currentOrder')} <ArrowRight size={17} /></button></div> : <>
        <div className="checkout-summary"><div className="checkout-items">{cart.map((item) => <div key={item.id}><span>{item.quantity} × {language === 'am' ? item.nameAm : item.name}</span><strong>{formatMoney(item.quantity * item.price, language)}</strong></div>)}</div><div className="checkout-total"><span>{t('total')}</span><strong>{formatMoney(totals.total, language)}</strong></div></div>
        <div className="checkout-detail-columns">
          <div className="checkout-column"><h3><MapPin size={17} /> {t('location')}</h3><div className="checkout-location-summary">{location.orderType === 'DINE_IN' ? `${location.zone} · Table ${location.tableNumber || '—'}${location.seatNumber ? ` · Seat ${location.seatNumber}` : ''}${location.locationNote ? ` · ${location.locationNote}` : ''}` : location.orderType === 'ROOM_SERVICE' ? `Room ${location.roomNumber || '—'}${location.locationNote ? ` · ${location.locationNote}` : ''}` : `Takeaway · ${location.pickupTime} · ${location.pickupReference}${location.locationNote ? ` · ${location.locationNote}` : ''}`}</div>{location.orderType === 'DINE_IN' && <label className="checkout-select-label">{t('table')}<select value={location.tableNumber} onChange={(event) => setLocation((current) => ({ ...current, tableNumber: event.target.value }))}><option value="">Select table</option>{diningTables.map((table) => <option value={table.name} disabled={table.occupied} key={table.id}>{table.name}{table.occupied ? ` · ${t('tableOccupied')}` : ''}</option>)}</select></label>}{location.orderType === 'ROOM_SERVICE' && <label className="checkout-select-label">{t('room')}<select value={location.roomNumber} onChange={(event) => setLocation((current) => ({ ...current, roomNumber: event.target.value }))}><option value="">Select room</option>{venueTables.filter((table) => table.type === 'room').map((table) => <option key={table.id} value={table.name} disabled={table.occupied}>{table.name}</option>)}</select></label>}</div>
          <div className="checkout-column"><h3><CreditCard size={17} /> {t('payment')}</h3><div className="payment-methods">{[['TELEBIRR', 'telebirr', '☎'], ['CHAPA', 'chapa', '↗'], ['SCAN_QR', 'scanQr', '▦'], ['PAY_AT_VENUE', location.orderType === 'DINE_IN' ? 'payAtTable' : location.orderType === 'ROOM_SERVICE' ? 'payAtRoom' : 'payAtCounter', '◉']].map(([value, key, icon]) => <button key={value} className={`payment-option${paymentMethod === value ? ' payment-selected' : ''}`} onClick={() => setPaymentMethod(value)}><span className="payment-icon">{icon}</span>{t(key)}<span className="radio-indicator" /></button>)}</div>
            {paymentMethod === 'TELEBIRR' && <label className="checkout-select-label">{t('paymentPhone')}<input type="tel" inputMode="numeric" value={paymentPhone} onChange={(event) => setPaymentPhone(event.target.value)} placeholder="09XXXXXXXX" /></label>}
            {paymentMethod === 'CHAPA' && <label className="checkout-select-label">{t('email')}<input type="email" value={paymentEmail} onChange={(event) => setPaymentEmail(event.target.value)} placeholder="you@example.com" /></label>}
            {paymentMethod === 'SCAN_QR' && <div className={`payment-scan-frame${qrScanned ? ' qr-success' : ''}`}><div className="scan-laser" />{qrScanned ? <CheckCircle2 size={27} /> : <QrCode size={34} />}<span>{qrScanned ? 'QR code verified' : t('scanPayment')}</span><button onClick={() => setQrScanned(true)}>{qrScanned ? 'Scan again' : 'Simulate scan'}</button></div>}
          </div>
        </div>
        {paymentState === 'processing' && <div className="payment-status"><span className="spinner" />{paymentMethod === 'PAY_AT_VENUE' ? t('paymentWaiting') : t('processing')}</div>}
        {paymentState === 'error' && <div className="payment-failure"><span>{error || t('paymentError')}</span><button className="outline-button" onClick={onSubmit}>{t('retry')}</button></div>}
        {error && paymentState !== 'error' && <p className="form-error">{error}</p>}
        <button className="primary-button full-button pay-button" disabled={paymentState === 'processing' || (paymentMethod === 'SCAN_QR' && !qrScanned)} onClick={onSubmit}>{paymentState === 'processing' ? t('processing') : `${t('placeOrder')} · ${formatMoney(totals.total, language)}`}<ArrowRight size={17} /></button>
        <p className="checkout-legal"><CheckCircle2 size={14} /> Your exact serving location is attached to this order.</p>
      </>}
    </div>
  );
}

function OrdersPage({ orders, venues: venueList, t, language, activeOrder, onTrack, onEdit, onCancel, onReorder, onRequest, rating, setRating, comment, setComment, onFeedback, error }) {
  const [tab, setTab] = useState('active');
  const visibleOrders = tab === 'active' ? orders.filter((order) => !['COMPLETED', 'CANCELLED'].includes(order.status)) : orders.filter((order) => ['COMPLETED', 'CANCELLED'].includes(order.status));
  const steps = [{ state: 'SENT_TO_KITCHEN', label: t('received') }, { state: 'PREPARING', label: t('preparing') }, { state: 'READY', label: t('ready') }, { state: 'COMPLETED', label: t('served') }];
  const activeProgress = activeOrder ? orderSteps.indexOf(activeOrder.status) : -1;
  const statusLabel = (status) => ({
    WAITING_PAYMENT: t('paymentWaiting'),
    SENT_TO_KITCHEN: t('received'),
    PREPARING: t('preparing'),
    READY: t('ready'),
    COMPLETED: t('served'),
    CANCELLED: t('cancelled'),
  })[status] || status.replaceAll('_', ' ');
  return (
    <section className="page-section orders-page"><div className="page-heading"><span className="section-kicker">YOUR DINEFLOW</span><h1>{t('orders')}</h1><p>Keep an eye on every delicious moment.</p></div>
      <div className="orders-tabs"><button className={tab === 'active' ? 'tab-active' : ''} onClick={() => setTab('active')}>Active orders</button><button className={tab === 'past' ? 'tab-active' : ''} onClick={() => setTab('past')}>{t('pastOrders')}</button></div>
      {!visibleOrders.length ? <div className="orders-empty"><PackageCheck size={31} /><strong>{t('noOrders')}</strong><span>Once you place an order, we’ll keep it right here.</span></div> : <div className="orders-layout">
        <div className="orders-list">{visibleOrders.map((order) => <button key={order.id} className={`order-list-card${activeOrder?.id === order.id ? ' order-selected' : ''}`} onClick={() => onTrack(order.id)}><div className="order-card-top"><span className={`order-status status-${order.status.toLowerCase()}`}>{statusLabel(order.status)}</span><span>{new Date(order.createdAt).toLocaleDateString()}</span></div><strong>{venueList.find((venue) => venue.id === order.venueId)?.name}</strong><span>{order.items.reduce((sum, item) => sum + item.quantity, 0)} items · {formatMoney(order.total, language)}</span><span className="order-card-id">{order.id}</span></button>)}</div>
        {activeOrder && <article className="order-detail-card"><div className="order-detail-head"><div><span className="section-kicker">{activeOrder.id}</span><h2>{venueList.find((venue) => venue.id === activeOrder.venueId)?.name}</h2></div><span className={`order-status status-${activeOrder.status.toLowerCase()}`}>{statusLabel(activeOrder.status)}</span></div>
          {activeOrder.status === 'WAITING_PAYMENT' ? <div className="payment-waiting-banner">{t('paymentWaiting')}</div> : activeOrder.status !== 'CANCELLED' ? <div className="order-progress">{steps.map((step, index) => <div key={step.state} className={`progress-step${index <= activeProgress ? ' progress-done' : ''}`}><span className="progress-circle">{index < activeProgress ? <Check size={14} /> : index + 1}</span><span>{step.label}</span></div>)}</div> : <div className="cancelled-banner"><X size={17} /> Order cancelled {activeOrder.refundStatus === 'REFUND_INITIATED' && '· Refund initiated'}</div>}
          <div className="order-location-box"><span><MapPin size={15} /> {t('location')}</span><strong>{locationDescription(activeOrder.location)}</strong></div>
          <div className="order-detail-items">{activeOrder.items.map((item) => <div key={item.id}><span>{item.quantity} × {language === 'am' ? item.nameAm : item.name}{item.note && <small>{item.note}</small>}</span><strong>{formatMoney(item.price * item.quantity, language)}</strong></div>)}</div><div className="order-total-line"><span>{t('total')}</span><strong>{formatMoney(activeOrder.total, language)}</strong></div>
          <div className="order-detail-actions">{activeOrder.status === 'SENT_TO_KITCHEN' ? <><button className="outline-button" onClick={() => onEdit(activeOrder)}>{t('modify')}</button><button className="text-danger-button" onClick={() => onCancel(activeOrder)}>{t('cancelOrder')}</button></> : activeOrder.status !== 'CANCELLED' && <p className="locked-message"><Clock3 size={15} /> {t('editLocked')}</p>}{['DINE_IN', 'ROOM_SERVICE'].includes(activeOrder.location.orderType) && activeOrder.status !== 'CANCELLED' && <><button className="outline-button" onClick={() => onRequest(activeOrder, 'ASSISTANCE')}>{t('staff')}</button><button className="outline-button" onClick={() => onRequest(activeOrder, 'BILL')}>{t('bill')}</button></>}{activeOrder.status === 'COMPLETED' && <button className="primary-button reorder-button" onClick={() => onReorder(activeOrder)}>{t('orderAgain')} <ArrowRight size={15} /></button>}</div>
          {activeOrder.status === 'COMPLETED' && !activeOrder.feedbackSubmitted && <div className="feedback-box"><strong>{t('feedback')}</strong><span className="feedback-prompt">{t('ratePrompt')}</span><div className="stars-picker">{[1, 2, 3, 4, 5].map((star) => <button key={star} onClick={() => setRating(star)} aria-label={`Rate ${star} stars`}><Star size={22} fill={star <= rating ? 'currentColor' : 'none'} /></button>)}</div><textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder={t('reviewPlaceholder')} rows="3" />{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button feedback-submit" onClick={() => onFeedback(activeOrder)}>{t('sendFeedback')}</button></div>}
          {activeOrder.feedbackSubmitted && <div className="modal-note"><CheckCircle2 size={16} />{t('feedbackThanks')}</div>}
        </article>}
      </div>}
    </section>
  );
}

function locationDescription(location) {
  if (!location) return '—';
  if (location.orderType === 'DINE_IN') return `${location.zone || 'Zone A · Main Hall'} · Table ${location.tableNumber}${location.seatNumber ? ` · Seat ${location.seatNumber}` : ''}${location.locationNote ? ` · ${location.locationNote}` : ''}`;
  if (location.orderType === 'ROOM_SERVICE') return `Room ${location.roomNumber}${location.locationNote ? ` · ${location.locationNote}` : ''}`;
  return `Takeaway · ${location.pickupTime || 'As soon as possible'} · ${location.pickupReference || 'Main counter'}${location.locationNote ? ` · ${location.locationNote}` : ''}`;
}

function RestaurantsPage({ venues: venueList, venueId, onChoose, t }) {
  return <section className="page-section"><div className="page-heading"><span className="section-kicker">FIND YOUR TABLE</span><h1>{t('restaurants')}</h1><p>Choose your next dining destination.</p></div><div className="restaurant-grid">{venueList.map((venue, index) => <article key={venue.id} className={`restaurant-card restaurant-card-${index}`}><div className="restaurant-art"><span>{venue.type === 'hotel' ? '✦' : '✳'}</span><small>{venue.type === 'hotel' ? 'HOTEL DINING' : 'NEIGHBORHOOD FAVORITE'}</small></div><div className="restaurant-card-content"><div className="restaurant-name-row"><h2>{venue.name}</h2><span className={venue.open ? 'open-pill' : 'closed-pill'}>{venue.open ? 'OPEN' : 'CLOSED'}</span></div><p><MapPin size={15} /> {venue.address}</p><div className="restaurant-meta"><span><Star size={14} fill="currentColor" /> {venue.rating}</span><span><Clock3 size={14} /> {venue.hours}</span></div><button className="primary-button full-button" disabled={!venue.open} onClick={() => onChoose(venue.id)}>{venue.id === venueId ? 'Currently selected' : venue.open ? 'Explore menu' : t('closed')} <ArrowRight size={16} /></button></div></article>)}</div></section>;
}

function ContactPage({ title, copy, icon, feedback, setFeedback, sent, setSent, error, onSubmit }) {
  const [submitting, setSubmitting] = useState(false);

  async function submitFeedback(event) {
    event.preventDefault();
    if (!feedback.trim()) return;
    setSubmitting(true);
    try {
      await onSubmit();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page-section">
      <div className="info-card">
        <div className="info-icon">{icon}</div>
        <span className="section-kicker">RESTAURANT ADMIN</span>
        <h1>{title}</h1>
        <p>{copy}</p>
        <div className="support-options">
          <a href="tel:+251911234567"><span><Smartphone size={18} /> +251 911 234 567</span><ArrowRight size={17} /></a>
          <a href="mailto:admin@dineflow.example"><span><CircleHelp size={18} /> admin@dineflow.example</span><ArrowRight size={17} /></a>
        </div>
        <div className="contact-socials" aria-label="Restaurant Admin social media">
          <a href="https://www.instagram.com/" target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={18} /></a>
          <a href="https://www.facebook.com/" target="_blank" rel="noreferrer" aria-label="Facebook"><Facebook size={18} /></a>
          <a href="https://www.twitter.com/" target="_blank" rel="noreferrer" aria-label="Twitter"><Twitter size={18} /></a>
        </div>
        <form className="contact-feedback-form" onSubmit={submitFeedback}>
          <textarea
            rows="4"
            value={feedback}
            onChange={(event) => { setFeedback(event.target.value); setSent(false); }}
            placeholder="Write your feedback..."
            aria-label="Feedback"
            required
          />
          <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit'}</button>
          {error && <p className="form-error" role="alert">{error}</p>}
          {sent && <p className="contact-feedback-confirmation" role="status">Thank you! Your feedback has been submitted.</p>}
        </form>
      </div>
    </section>
  );
}

function ProfilePage({ profile, setProfile, onSave, message, t }) {
  return <section className="page-section"><div className="page-heading"><span className="section-kicker">YOUR ACCOUNT</span><h1>{t('profileTitle')}</h1><p>{t('profileCopy')}</p></div><div className="profile-card"><div className="profile-avatar-large"><UserRound size={31} /></div><div className="profile-fields"><label>{t('name')}<input value={profile.name} onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))} /></label><label>{t('email')}<input type="email" value={profile.email || ''} onChange={(event) => setProfile((current) => ({ ...current, email: event.target.value }))} /></label><label>{t('paymentPhone')}<input type="tel" value={profile.phone || ''} onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))} /></label><label>{t('dietaryNotes')}<textarea rows="3" value={profile.dietaryNotes || ''} onChange={(event) => setProfile((current) => ({ ...current, dietaryNotes: event.target.value }))} /></label><button className="primary-button" onClick={onSave}>{t('saveProfile')} <ArrowRight size={16} /></button>{message && <span className="profile-saved"><CheckCircle2 size={16} />{message}</span>}</div></div></section>;
}

export default App;
