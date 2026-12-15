export default function NotificationDropdown({ data, onRead, onReadAll, onClose }) {
  return <div className="notification-dropdown">
    <div className="notification-dropdown-heading"><div><b>Notifications</b><small>{data.notifications.filter((item) => !item.read).length} unread</small></div><button onClick={onReadAll}>Mark all read</button></div>
    <div className="notification-items">{data.notifications.slice(0, 6).map((notification) => <button className={`notification-item ${notification.read ? '' : 'unread'}`} key={notification.id} onClick={() => { onRead(notification.id); onClose(); }}><span className={`notification-symbol ${notification.type}`}>{notification.type === 'payment' ? '↗' : notification.type === 'ticket' ? '◌' : '✳'}</span><span><b>{notification.title}</b><small>{notification.body}</small><em>{notification.time}</em></span>{!notification.read && <i className="unread-dot" />}</button>)}</div>
    {data.notifications.length === 0 && <div className="empty-notification">You're all caught up ✨</div>}
    <div className="notification-dropdown-footer">You’re all caught up on platform activity.</div>
  </div>;
}
