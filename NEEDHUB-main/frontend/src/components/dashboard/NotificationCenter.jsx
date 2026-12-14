import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { io } from 'socket.io-client';
import api from '../../api';
import useAuth from '../../context/useAuth';
import { getSocketOrigin } from '../../utils/socket';

function notificationDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export default function NotificationCenter({ forceOpen = false }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const seenIds = useRef(new Set());

  useEffect(() => {
    if (!user?.id) return undefined;
    let active = true;
    const socket = io(getSocketOrigin(), { withCredentials: true });
    const fetchNotifications = async () => {
      try {
        const { data } = await api.get('/notifications');
        if (!active) return;
        const received = data.data.items;
        seenIds.current = new Set([...seenIds.current, ...received.map((item) => item._id)]);
        setItems((current) => [
          ...received,
          ...current.filter((item) => !received.some((serverItem) => serverItem._id === item._id)),
        ].slice(0, 50));
        setUnreadCount(data.data.unreadCount);
        setError('');
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Notifications could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchNotifications();
    socket.on('notification:new', (notification) => {
      if (seenIds.current.has(notification._id)) return;
      seenIds.current.add(notification._id);
      setItems((current) => [
        notification,
        ...current,
      ].slice(0, 50));
      if (!notification.isRead) setUnreadCount((count) => count + 1);
      window.dispatchEvent(new Event('needhub:booking-updated'));
    });
    return () => {
      active = false;
      socket.disconnect();
    };
  }, [user?.id]);

  const markRead = async (id) => {
    try {
      const { data } = await api.patch(`/notifications/${id}/read`);
      setItems((current) => current.map((item) => item._id === id ? data.data : item));
      setUnreadCount((count) => Math.max(0, count - 1));
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Notification could not be marked as read.');
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setItems((current) => current.map((item) => ({ ...item, isRead: true, readAt: new Date().toISOString() })));
      setUnreadCount(0);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Notifications could not be marked as read.');
    }
  };

  return (
    <div className={`notification-center${forceOpen ? ' is-forced-open' : ''}`}>
      {!forceOpen && (
        <button
          type="button"
          className="notification-trigger"
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <Bell size={18} />
          {unreadCount > 0 && <span className="notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
        </button>
      )}
      {(open || forceOpen) && (
        <section className="notification-panel" aria-label="Notification history">
          <header>
            <div><h2>Notifications</h2><span>{unreadCount} unread</span></div>
            {unreadCount > 0 && <button type="button" className="text-button" onClick={markAllRead}><CheckCheck size={15} />Mark all read</button>}
          </header>
          {error && <p className="form-error" role="alert">{error}</p>}
          {loading ? <div className="notification-empty">Loading notifications…</div>
            : items.length ? (
              <ul>
                {items.map((item) => (
                  <li className={item.isRead ? '' : 'is-unread'} key={item._id}>
                    <button type="button" onClick={() => !item.isRead && markRead(item._id)}>
                      <strong>{item.title}</strong>
                      <span>{item.message}</span>
                      <small>{notificationDate(item.createdAt)}</small>
                    </button>
                    {!item.isRead && <i aria-label="Unread" />}
                  </li>
                ))}
              </ul>
            ) : <div className="notification-empty">You’re all caught up. New booking updates will appear here.</div>}
        </section>
      )}
    </div>
  );
}
