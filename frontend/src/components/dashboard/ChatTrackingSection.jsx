import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Check, CheckCheck, Clock3, MapPin, MessageCircle, Navigation, Send, ShieldCheck,
  Signal, SignalHigh, SignalLow, Square, UserRound,
} from 'lucide-react';
import api from '../../api';
import useAuth from '../../context/useAuth';
import { getSocketOrigin } from '../../utils/socket';

const activeBookingStatuses = ['Accepted', 'Provider On The Way', 'Arrived', 'Service Started', 'Confirmed', 'In Progress'];
const maximumMessageLength = 2000;

function formatTime(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function sameId(left, right) {
  return String(left || '') === String(right || '');
}

function mergeMessage(current, incoming) {
  if (current.some((item) => sameId(item._id, incoming._id))) return current;
  return [...current, incoming].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

function fetchConversations() {
  return api.get('/chat/conversations').then(({ data }) => data.data);
}

export function MessagesSection() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [messageState, setMessageState] = useState({ bookingId: '', items: [] });
  const [loadedBookingId, setLoadedBookingId] = useState('');
  const [draft, setDraft] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [connected, setConnected] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [presence, setPresence] = useState({});
  const socketRef = useRef(null);
  const selectedRef = useRef('');
  const conversationsRef = useRef(conversations);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    selectedRef.current = selectedId;
    conversationsRef.current = conversations;
  }, [selectedId, conversations]);
  const messages = useMemo(
    () => sameId(messageState.bookingId, selectedId) ? messageState.items : [],
    [messageState, selectedId],
  );
  const loadingMessages = Boolean(selectedId && !sameId(loadedBookingId, selectedId));
  const selected = conversations.find((item) => sameId(item.bookingId, selectedId));
  const isReadOnly = ['Completed', 'Cancelled', 'Rejected'].includes(selected?.bookingStatus);

  const loadConversations = useCallback(async () => {
    try {
      const items = await fetchConversations();
      setConversations(items);
      setSelectedId((current) => current || String(items[0]?.bookingId || ''));
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Conversations could not be loaded. Please try again.');
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchConversations()
      .then((items) => {
        if (!active) return;
        setConversations(items);
        setSelectedId((current) => current || String(items[0]?.bookingId || ''));
        setError('');
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Conversations could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setLoadingConversations(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const socket = io(getSocketOrigin(), { withCredentials: true });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      setError('');
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => {
      setConnected(false);
      setError('Real-time connection is unavailable. Check your connection and retry.');
    });
    socket.on('message:new', (message) => {
      const currentBookingId = selectedRef.current;
      const incomingMessage = !sameId(message.senderId, user?.id);
      if (incomingMessage && !sameId(currentBookingId, message.bookingId)) {
        toast('You received a new booking message');
      }
      if (!conversationsRef.current.some((item) => sameId(item.bookingId, message.bookingId))) loadConversations();
      setConversations((items) => items.map((item) => {
        if (!sameId(item.bookingId, message.bookingId)) return item;
        const isCurrent = sameId(currentBookingId, message.bookingId);
        return {
          ...item,
          lastMessage: message,
          unreadCount: incomingMessage && !isCurrent ? item.unreadCount + 1 : item.unreadCount,
        };
      }));
      if (sameId(currentBookingId, message.bookingId)) {
        setMessageState((current) => ({
          bookingId: String(message.bookingId),
          items: mergeMessage(sameId(current.bookingId, message.bookingId) ? current.items : [], message),
        }));
        if (!sameId(message.senderId, user?.id)) {
          socket.emit('messages:mark-read', message.bookingId);
          setConversations((items) => items.map((item) => (
            sameId(item.bookingId, message.bookingId) ? { ...item, unreadCount: 0 } : item
          )));
        }
      }
    });
    socket.on('messages:read', ({ bookingId, readerId, readAt }) => {
      if (sameId(readerId, user?.id)) return;
      setMessageState((current) => sameId(current.bookingId, bookingId) ? {
        ...current,
        items: current.items.map((message) => (
          sameId(message.bookingId, bookingId) && sameId(message.senderId, user?.id) && !message.readAt
            ? { ...message, readAt }
            : message
        )),
      } : current);
    });
    socket.on('booking:status', ({ bookingId, status }) => {
      setConversations((items) => items.map((item) => (
        sameId(item.bookingId, bookingId) ? { ...item, bookingStatus: status } : item
      )));
    });
    socket.on('booking:presence', ({ bookingId, online }) => {
      setPresence((current) => ({ ...current, [bookingId]: online }));
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?.id, loadConversations]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    const socket = socketRef.current;
    const openConversation = async () => {
      try {
        if (!socket?.connected) throw new Error('Realtime connection is not ready');
        const joined = await new Promise((resolve) => {
          socket.emit('booking:join', selectedId, resolve);
        });
        if (!joined?.success) throw new Error(joined?.message || 'This conversation is unavailable');
        const { data } = await api.get(`/chat/${selectedId}/messages`);
        if (!active) return;
        setMessageState({ bookingId: selectedId, items: data.data });
        setLoadedBookingId(selectedId);
        socket.emit('messages:mark-read', selectedId);
        setConversations((items) => items.map((item) => (
          sameId(item.bookingId, selectedId) ? { ...item, unreadCount: 0 } : item
        )));
        setError('');
      } catch (requestError) {
        if (!active) return;
        setLoadedBookingId(selectedId);
        setError(requestError.response?.data?.message || requestError.message || 'Messages could not be loaded.');
      }
    };
    if (socket?.connected) openConversation();
    else if (socket) {
      const onConnect = () => openConversation();
      socket.once('connect', onConnect);
      return () => {
        active = false;
        socket.off('connect', onConnect);
        socket.emit('booking:leave', selectedId);
      };
    }
    return () => {
      active = false;
      socketRef.current?.emit('booking:leave', selectedId);
    };
  }, [selectedId, connected]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const sendMessage = async (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || content.length > maximumMessageLength || !selectedId || !connected || isReadOnly) return;
    setSending(true);
    setError('');
    try {
      const response = await new Promise((resolve) => {
        socketRef.current.emit('message:send', {
          bookingId: selectedId,
          content,
          clientMessageId: crypto.randomUUID(),
        }, resolve);
      });
      if (!response?.success) throw new Error(response?.message || 'Message could not be sent');
      setMessageState((current) => ({
        bookingId: selectedId,
        items: mergeMessage(sameId(current.bookingId, selectedId) ? current.items : [], response.message),
      }));
      setConversations((items) => items.map((item) => (
        sameId(item.bookingId, selectedId) ? { ...item, lastMessage: response.message } : item
      )));
      setDraft('');
      inputRef.current?.focus();
    } catch (sendError) {
      setError(sendError.message || 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="dashboard-section chat-section">
      <div className="chat-section-heading">
        <div>
          <span className="kicker">Booking conversations</span>
          <h2>Messages</h2>
        </div>
        <span className={`realtime-status${connected ? ' is-online' : ''}`}><span />{connected ? 'Connected' : 'Connecting…'}</span>
      </div>
      {error && <p className="form-error chat-error" role="alert">{error}</p>}
      <div className="chat-layout">
        <aside className={`conversation-sidebar${selectedId ? ' has-selection' : ''}`} aria-label="Booking conversations">
          {loadingConversations ? <div className="chat-skeleton"><i /><i /><i /></div> : conversations.length ? conversations.map((item) => (
            <button
              className={`conversation-item${sameId(item.bookingId, selectedId) ? ' is-selected' : ''}`}
              key={item.bookingId}
              type="button"
              onClick={() => setSelectedId(String(item.bookingId))}
            >
              <span className="conversation-avatar">{item.otherParticipant?.profileImage
                ? <img src={item.otherParticipant.profileImage} alt="" />
                : <UserRound size={20} />}</span>
              <span className="conversation-summary">
                <strong>{item.otherParticipant?.name || 'NEEDHUB member'}</strong>
                <small>{item.serviceName}</small>
                <small className="conversation-preview">{item.lastMessage?.content || `Booking · ${item.bookingStatus}`}</small>
              </span>
              <span className="conversation-meta">
                {item.unreadCount > 0 && <span className="unread-badge" aria-label={`${item.unreadCount} unread messages`}>{item.unreadCount}</span>}
                {item.lastMessage?.createdAt && <small>{formatTime(item.lastMessage.createdAt)}</small>}
              </span>
            </button>
          )) : <div className="chat-empty-sidebar"><MessageCircle /><strong>No conversations yet</strong><span>Messages become available once a booking is confirmed.</span></div>}
        </aside>

        <div className={`chat-panel${selectedId ? ' has-selection' : ''}`}>
          {selected ? (
            <>
              <header className="chat-header">
                <button className="chat-mobile-back" type="button" onClick={() => setSelectedId('')} aria-label="Back to conversations"><ArrowLeft /></button>
                <span className="conversation-avatar">{selected.otherParticipant?.profileImage
                  ? <img src={selected.otherParticipant.profileImage} alt="" />
                  : <UserRound size={20} />}</span>
                <div className="chat-header-person">
                  <strong>{selected.otherParticipant?.name || 'NEEDHUB member'}</strong>
                  <small>
                    <span className={`online-indicator${presence[selectedId] ? ' is-online' : ''}`} />
                    {presence[selectedId] === undefined ? 'Status unavailable' : presence[selectedId] ? 'Online' : 'Offline'}
                    <span className="chat-divider">·</span> {selected.serviceName}
                  </small>
                </div>
                <span className={`status ${selected.bookingStatus.toLowerCase().replaceAll(' ', '-')}`}>{selected.bookingStatus}</span>
              </header>
              <div className="chat-booking-context">
                <ShieldCheck size={15} /><span>Booking <strong>#{String(selected.bookingId).slice(-8).toUpperCase()}</strong></span>
                <span className="chat-divider">·</span><span>{selected.serviceName}</span>
              </div>
              <div className="message-list" aria-live="polite">
                {loadingMessages ? <div className="chat-loading"><span className="loading-spinner" />Loading messages…</div>
                  : messages.length ? messages.map((message) => {
                    const ownMessage = sameId(message.senderId, user?.id);
                    return (
                      <article className={`message-row${ownMessage ? ' is-own' : ''}`} key={message._id}>
                        <div className="message-bubble">
                          <p>{message.content}</p>
                          <small>{formatTime(message.createdAt)}{ownMessage && <span className="message-receipt" aria-label={message.readAt ? 'Read' : 'Sent'}>{message.readAt ? <CheckCheck /> : <Check />}</span>}</small>
                        </div>
                      </article>
                    );
                  }) : <div className="chat-empty-messages"><MessageCircle /><strong>Start the conversation</strong><span>Coordinate the service details with your booking partner.</span></div>}
                <div ref={bottomRef} />
              </div>
              {isReadOnly ? <p className="chat-closed-note">This booking is closed. Previous messages remain available, but new messages are disabled.</p> : (
                <form className="message-composer" onSubmit={sendMessage}>
                  <label className="sr-only" htmlFor="booking-message">Write a message</label>
                  <textarea
                    id="booking-message"
                    ref={inputRef}
                    rows="1"
                    maxLength={maximumMessageLength}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form.requestSubmit();
                      }
                    }}
                    placeholder={connected ? 'Write a message…' : 'Reconnecting to chat…'}
                    disabled={!connected || sending}
                  />
                  <span className="message-length">{draft.length}/{maximumMessageLength}</span>
                  <button className="btn btn-primary" type="submit" disabled={!draft.trim() || !connected || sending} aria-label="Send message">
                    <Send size={17} />{sending ? 'Sending…' : 'Send'}
                  </button>
                </form>
              )}
            </>
          ) : <div className="chat-empty-messages"><MessageCircle /><strong>Select a conversation</strong><span>Choose a booking on the left to view its messages.</span></div>}
        </div>
      </div>
    </section>
  );
}

export function DashboardMessageNotifications({ enabled }) {
  const { user } = useAuth();

  useEffect(() => {
    if (!enabled || !user?.id) return undefined;
    const socket = io(getSocketOrigin(), { withCredentials: true });
    socket.on('message:new', (message) => {
      if (!sameId(message.senderId, user.id)) toast('You received a new booking message');
    });
    return () => socket.disconnect();
  }, [enabled, user?.id]);

  return null;
}

export function ProviderBookingActions({ booking, onStatusChange }) {
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = ['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'].includes(booking.status);

  useEffect(() => {
    let mounted = true;
    if (!active) return undefined;
    api.get(`/bookings/${booking._id}/tracking`)
      .then(({ data }) => { if (mounted) setSharing(Boolean(data.data.sharing)); })
      .catch(() => { if (mounted) setError('Sharing status could not be loaded.'); });
    return () => { mounted = false; };
  }, [active, booking._id]);

  const startSharing = async () => {
    setBusy(true);
    setError('');
    try {
      if (!navigator.geolocation) throw new Error('Location sharing is not supported by this browser.');
      await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, (geoError) => {
          reject(new Error(geoError.code === geoError.PERMISSION_DENIED
            ? 'Location permission was denied. Allow it in your browser to share your position.'
            : 'Could not read your current location.'));
        }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
      });
      const { data } = await api.post(`/bookings/${booking._id}/tracking/start`);
      setSharing(Boolean(data.data.sharing));
      window.dispatchEvent(new Event('needhub:tracking-session-updated'));
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Could not start location sharing.');
    } finally {
      setBusy(false);
    }
  };

  const stopSharing = async () => {
    setBusy(true);
    try {
      await api.post(`/bookings/${booking._id}/tracking/stop`);
      setSharing(false);
      setError('');
      window.dispatchEvent(new Event('needhub:tracking-session-updated'));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not stop location sharing.');
    } finally {
      setBusy(false);
    }
  };

  const markArrived = async () => {
    setBusy(true);
    try {
      const { data } = await api.patch(`/bookings/${booking._id}/arrived`);
      onStatusChange?.(booking._id, { status: data.data.status, arrivedAt: data.data.arrivedAt });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not mark arrival.');
    } finally {
      setBusy(false);
    }
  };

  if (!active) return null;
  return (
    <div className="provider-booking-actions">
      <div className={`sharing-indicator${sharing ? ' is-sharing' : ''}`}><span />{sharing ? 'Location sharing is on' : 'Location sharing is off'}</div>
      <div className="booking-action-buttons">
        {sharing
          ? <button className="btn btn-danger-soft" type="button" onClick={stopSharing} disabled={busy}><Square size={15} />Stop Sharing</button>
          : <button className="btn btn-soft" type="button" onClick={startSharing} disabled={busy}><Navigation size={15} />{busy ? 'Starting…' : 'Start Location Sharing'}</button>}
        {!booking.arrivedAt && <button className="btn btn-primary" type="button" onClick={markArrived} disabled={busy}>Mark Arrived</button>}
        {booking.arrivedAt && <span className="arrival-time"><Check size={14} />Arrived {formatTime(booking.arrivedAt)}</span>}
      </div>
      {error && <small className="form-error" role="alert">{error}</small>}
      {sharing && <small className="sharing-privacy-note">Your GPS is shared only with this booking’s customer. Stop sharing at any time.</small>}
    </div>
  );
}

export function ProviderLocationManager() {
  const watchIdsRef = useRef(new Map());
  const joiningIdsRef = useRef(new Set());
  const locationTimesRef = useRef(new Map());

  useEffect(() => {
    let active = true;
    let syncing = false;
    let syncRequested = false;
    const activeWatchIds = watchIdsRef.current;
    const socket = io(getSocketOrigin(), { withCredentials: true, autoConnect: false });

    const stopWatch = (bookingId) => {
      const watchId = watchIdsRef.current.get(bookingId);
      if (watchId !== undefined && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
      watchIdsRef.current.delete(bookingId);
      socket.emit('booking:leave', bookingId);
    };

    const startWatch = (bookingId) => {
      if (joiningIdsRef.current.has(bookingId) || !navigator.geolocation) return;
      joiningIdsRef.current.add(bookingId);
      socket.emit('booking:join', bookingId, (result) => {
        if (!active) {
          joiningIdsRef.current.delete(bookingId);
          return;
        }
        if (!result?.success) {
          joiningIdsRef.current.delete(bookingId);
          toast.error('Could not connect to an authorized location-sharing session.');
          return;
        }
        socket.emit('tracking:watch', bookingId, (watchResult) => {
          joiningIdsRef.current.delete(bookingId);
          if (!active) return;
          if (!watchResult?.success) {
            toast.error(watchResult?.message || 'Location sharing could not start.');
            return;
          }
          if (watchIdsRef.current.has(bookingId)) return;
          const watchId = navigator.geolocation.watchPosition((position) => {
            const now = Date.now();
            if (!socket.connected || now - (locationTimesRef.current.get(bookingId) || 0) < 5000) return;
            locationTimesRef.current.set(bookingId, now);
            socket.emit('tracking:location', {
              bookingId,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy,
            }, (update) => {
              if (!update?.success) toast.error(update?.message || 'Provider location update was rejected.');
            });
          }, async (geoError) => {
            toast.error(geoError.code === geoError.PERMISSION_DENIED
              ? 'Location permission was denied. Location sharing has been stopped.'
              : 'Could not read your location. Location sharing has been stopped.');
            try {
              await api.post(`/bookings/${bookingId}/tracking/stop`);
              window.dispatchEvent(new Event('needhub:tracking-session-updated'));
            } catch (requestError) {
              toast.error(requestError.response?.data?.message || 'Could not stop location sharing. Please stop it manually.');
            }
          }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
          watchIdsRef.current.set(bookingId, watchId);
          });
      });
    };

    const syncSessions = async () => {
      if (!active) return;
      if (syncing) {
        syncRequested = true;
        return;
      }
      syncing = true;
      try {
        const { data } = await api.get('/bookings/my');
        const activeBookings = data.data.filter((booking) => (
          ['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'].includes(booking.status)
        ));
        const results = await Promise.all(activeBookings.map(async (booking) => {
          try {
            const response = await api.get(`/bookings/${booking._id}/tracking`);
            return response.data.data.sharing ? String(booking._id) : null;
          } catch {
            return null;
          }
        }));
        const desired = new Set(results.filter(Boolean));
        for (const bookingId of watchIdsRef.current.keys()) {
          if (!desired.has(bookingId)) stopWatch(bookingId);
        }
        if (desired.size && !socket.connected) socket.connect();
        if (socket.connected) desired.forEach(startWatch);
      } catch (requestError) {
        console.error('Provider location sessions could not be refreshed:', requestError);
      } finally {
        syncing = false;
        if (syncRequested) {
          syncRequested = false;
          syncSessions();
        }
      }
    };

    socket.on('connect', syncSessions);
    socket.on('tracking:stopped', ({ bookingId }) => {
      stopWatch(bookingId);
      locationTimesRef.current.delete(bookingId);
    });
    socket.on('booking:status', ({ bookingId, status }) => {
      if (!['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'].includes(status)) {
        stopWatch(bookingId);
        locationTimesRef.current.delete(bookingId);
      }
    });
    window.addEventListener('needhub:tracking-session-updated', syncSessions);
    syncSessions();
    return () => {
      active = false;
      window.removeEventListener('needhub:tracking-session-updated', syncSessions);
      for (const bookingId of activeWatchIds.keys()) stopWatch(bookingId);
      socket.disconnect();
    };
  }, []);

  return null;
}

function loadGoogleMaps(apiKey) {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (window.needhubGoogleMapsLoading) return window.needhubGoogleMapsLoading;
  window.needhubGoogleMapsLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=geometry`;
    script.async = true;
    script.onload = () => resolve(window.google.maps);
    script.onerror = () => {
      window.needhubGoogleMapsLoading = null;
      reject(new Error('Google Maps could not be loaded. Check the API key and enabled APIs.'));
    };
    document.head.appendChild(script);
  });
  return window.needhubGoogleMapsLoading;
}

function TrackingMap({ booking, location }) {
  const mapElementRef = useRef(null);
  const mapRef = useRef(null);
  const providerMarkerRef = useRef(null);
  const customerMarkerRef = useRef(null);
  const polylineRef = useRef(null);
  const animationRef = useRef(null);
  const lastRouteRequestRef = useRef(0);
  const [mapError, setMapError] = useState('');
  const [destination, setDestination] = useState(null);
  const [route, setRoute] = useState(null);
  const [mapReady, setMapReady] = useState(false);
  const currentLocationRef = useRef(location);
  const routeTimerRef = useRef(null);
  const mapMountedRef = useRef(true);
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  useEffect(() => {
    currentLocationRef.current = location;
  }, [location]);

  useEffect(() => {
    if (!apiKey) return undefined;
    let active = true;
    loadGoogleMaps(apiKey).then((maps) => {
      if (!active || !mapElementRef.current) return;
      const map = new maps.Map(mapElementRef.current, {
        center: { lat: 20.2961, lng: 85.8245 },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      });
      mapRef.current = map;
      setMapReady(true);
      const geocoder = new maps.Geocoder();
      geocoder.geocode({ address: `${booking.location}, Odisha, India`, region: 'IN' }, (results, status) => {
        if (!active) return;
        if (status !== 'OK' || !results?.[0]) {
          setMapError('The selected service city could not be located on the map.');
          return;
        }
        const point = results[0].geometry.location;
        const destinationPoint = { lat: point.lat(), lng: point.lng() };
        setDestination(destinationPoint);
        customerMarkerRef.current = new maps.Marker({
          map,
          position: destinationPoint,
          title: `Service city: ${booking.location} (approximate area)`,
          label: { text: 'S', color: '#ffffff' },
        });
        map.setCenter(destinationPoint);
      });
    }).catch((error) => { if (active) setMapError(error.message); });
    return () => {
      active = false;
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      providerMarkerRef.current?.setMap(null);
      customerMarkerRef.current?.setMap(null);
      polylineRef.current?.setMap(null);
      mapRef.current = null;
      setMapReady(false);
    };
  }, [apiKey, booking.location]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !window.google?.maps) return;
    if (!location) {
      providerMarkerRef.current?.setMap(null);
      providerMarkerRef.current = null;
      polylineRef.current?.setMap(null);
      polylineRef.current = null;
      return;
    }
    const maps = window.google.maps;
    const point = { lat: location.latitude, lng: location.longitude };
    if (!providerMarkerRef.current) {
      providerMarkerRef.current = new maps.Marker({ map: mapRef.current, position: point, title: 'Provider live location' });
      mapRef.current.panTo(point);
      return;
    }
    const marker = providerMarkerRef.current;
    const start = marker.getPosition();
    if (!start) {
      marker.setPosition(point);
      return;
    }
    const from = { lat: start.lat(), lng: start.lng() };
    const startedAt = performance.now();
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    const animate = (now) => {
      const progress = Math.min((now - startedAt) / 650, 1);
      marker.setPosition({
        lat: from.lat + (point.lat - from.lat) * progress,
        lng: from.lng + (point.lng - from.lng) * progress,
      });
      if (progress < 1) animationRef.current = requestAnimationFrame(animate);
      else mapRef.current?.panTo(point);
    };
    animationRef.current = requestAnimationFrame(animate);
  }, [location, mapReady]);

  useEffect(() => {
    mapMountedRef.current = true;
    return () => { mapMountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (!apiKey || !destination || !location) return undefined;
    if (!routeTimerRef.current) {
      const wait = Math.max(0, 20_000 - (Date.now() - lastRouteRequestRef.current));
      routeTimerRef.current = window.setTimeout(async () => {
        routeTimerRef.current = null;
        try {
          lastRouteRequestRef.current = Date.now();
          const latestLocation = currentLocationRef.current;
          if (!latestLocation) return;
          const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
            },
            body: JSON.stringify({
              origin: { location: { latLng: { latitude: latestLocation.latitude, longitude: latestLocation.longitude } } },
              destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
              travelMode: 'DRIVE',
              routingPreference: 'TRAFFIC_AWARE',
            }),
          });
          if (!response.ok) throw new Error('Route and ETA are temporarily unavailable.');
          const data = await response.json();
          const result = data.routes?.[0];
          if (!result || !mapMountedRef.current) return;
          const durationSeconds = Number.parseInt(result.duration, 10);
          setRoute({
            distanceMeters: result.distanceMeters,
            durationSeconds,
            estimatedArrival: Date.now() + durationSeconds * 1000,
          });
          if (result.polyline?.encodedPolyline && window.google?.maps.geometry?.encoding && mapRef.current) {
            const path = window.google.maps.geometry.encoding.decodePath(result.polyline.encodedPolyline);
            polylineRef.current?.setMap(null);
            polylineRef.current = new window.google.maps.Polyline({
              path,
              map: mapRef.current,
              strokeColor: '#246bfd',
              strokeOpacity: 0.82,
              strokeWeight: 5,
            });
          }
        } catch (error) {
          if (mapMountedRef.current) setMapError(error.message || 'Route and ETA are temporarily unavailable.');
        }
      }, wait);
    }
    return undefined;
  }, [apiKey, destination, location]);
  useEffect(() => () => {
    if (routeTimerRef.current) window.clearTimeout(routeTimerRef.current);
  }, [apiKey, destination]);

  const eta = route?.estimatedArrival ? new Date(route.estimatedArrival) : null;
  if (!apiKey) {
    return (
      <div className="demo-map" role="img" aria-label="Illustrative demo map, not live provider tracking">
        <div className="demo-map-grid" />
        <span className="demo-road demo-road-one" /><span className="demo-road demo-road-two" /><span className="demo-road demo-road-three" />
        <span className="demo-map-label demo-provider-pin"><Navigation size={15} />Provider (simulated)</span>
        <span className="demo-map-label demo-customer-pin"><MapPin size={15} />Service city (approx.)</span>
        <span className="demo-route-line" />
        <strong className="demo-map-watermark">DEMO MODE · NOT LIVE GPS</strong>
      </div>
    );
  }

  return (
    <div className="tracking-map-frame">
      <div className="tracking-map" ref={mapElementRef} aria-label={`Map for service area ${booking.location}`} />
      {mapError && <p className="map-inline-error" role="status">{mapError}</p>}
      <div className="map-location-legend">
        <span><i className="legend-provider" />Provider’s latest shared position</span>
        <span><i className="legend-customer" />Approximate service city</span>
      </div>
      {location && route && (
        <div className="route-summary">
          <span><Navigation size={16} /><strong>{(route.distanceMeters / 1000).toFixed(1)} km</strong> remaining</span>
          {eta && <span><Clock3 size={16} /><strong>{formatTime(eta)}</strong> estimated arrival</span>}
        </div>
      )}
    </div>
  );
}

export function TrackingSection({ role, bookings, initialBookingId, onStatusChange }) {
  const eligibleBookings = useMemo(() => bookings.filter((booking) => activeBookingStatuses.includes(booking.status)), [bookings]);
  const [selectedId, setSelectedId] = useState(initialBookingId || '');
  const [trackingState, setTrackingState] = useState({ bookingId: '', data: null });
  const [trackingErrorState, setTrackingErrorState] = useState({ bookingId: '', message: '' });
  const onStatusChangeRef = useRef(onStatusChange);
  useEffect(() => { onStatusChangeRef.current = onStatusChange; }, [onStatusChange]);
  const booking = eligibleBookings.find((item) => sameId(item._id, selectedId))
    || eligibleBookings.find((item) => sameId(item._id, initialBookingId))
    || eligibleBookings[0];
  const bookingId = String(booking?._id || '');
  const tracking = sameId(trackingState.bookingId, bookingId) ? trackingState.data : null;
  const loading = Boolean(booking && !sameId(trackingState.bookingId, bookingId));
  const error = sameId(trackingErrorState.bookingId, bookingId) ? trackingErrorState.message : '';

  useEffect(() => {
    if (!booking) return undefined;
    let active = true;
    const socket = io(getSocketOrigin(), { withCredentials: true });
    socket.on('connect', () => {
      socket.emit('booking:join', booking._id, () => {});
    });
    socket.on('tracking:location', (update) => {
      if (sameId(update.bookingId, booking._id)) {
        setTrackingState((current) => sameId(current.bookingId, booking._id) ? {
          ...current,
          data: { ...current.data, location: update.location, sharing: true, updatedAt: update.location.updatedAt },
        } : current);
      }
    });
    socket.on('tracking:stopped', (update) => {
      if (sameId(update.bookingId, booking._id)) {
        setTrackingState((current) => sameId(current.bookingId, booking._id) ? {
          ...current,
          data: { ...current.data, location: null, sharing: false, stoppedAt: update.stoppedAt },
        } : current);
      }
    });
    socket.on('booking:status', (update) => {
      if (sameId(update.bookingId, booking._id)) onStatusChangeRef.current?.(booking._id, {
        status: update.status,
        statusHistory: update.statusHistory,
        arrivedAt: update.arrivedAt,
      });
    });
    socket.on('booking:arrival', (update) => {
      if (sameId(update.bookingId, booking._id)) {
        setTrackingState((current) => sameId(current.bookingId, booking._id) ? {
          ...current,
          data: { ...current.data, arrivedAt: update.arrivedAt },
        } : current);
      }
    });
    api.get(`/bookings/${booking._id}/tracking`)
      .then(({ data }) => {
        if (!active) return;
        setTrackingState({ bookingId: String(booking._id), data: data.data });
        setTrackingErrorState({ bookingId: String(booking._id), message: '' });
      })
      .catch((requestError) => {
        if (!active) return;
        setTrackingState({ bookingId: String(booking._id), data: null });
        setTrackingErrorState({
          bookingId: String(booking._id),
          message: requestError.response?.data?.message || 'Tracking details could not be loaded.',
        });
      });
    return () => {
      active = false;
      socket.emit('booking:leave', booking._id);
      socket.disconnect();
    };
  }, [booking]);

  const participant = role === 'customer' ? booking?.providerId?.userId : booking?.customerId;
  return (
    <>
      <div className="tracking-heading">
        <div><span className="kicker">Live service updates</span><h2>Booking tracking</h2><p>Location is shared only while the assigned provider has it turned on.</p></div>
      </div>
      {eligibleBookings.length ? (
        <div className="tracking-layout">
          <aside className="tracking-booking-list" aria-label="Eligible bookings">
            {eligibleBookings.map((item) => (
              <button className={`tracking-booking-choice${sameId(item._id, bookingId) ? ' is-selected' : ''}`} key={item._id} type="button" onClick={() => setSelectedId(String(item._id))}>
                <span className="status">{item.status}</span><strong>{item.serviceId?.title || 'Service booking'}</strong>
                <small>{role === 'customer' ? item.providerId?.userId?.name || 'Provider' : item.customerId?.name || 'Customer'}</small>
                <small><MapPin size={13} />{item.location}</small>
              </button>
            ))}
          </aside>
          {booking && (
            <div className="tracking-detail">
              <div className="tracking-detail-header">
                <div className="tracking-provider">
                  <span className="conversation-avatar">{participant?.profileImage ? <img src={participant.profileImage} alt="" /> : <UserRound size={20} />}</span>
                  <div><strong>{participant?.name || (role === 'customer' ? 'Service provider' : 'Customer')}</strong><small>{booking.serviceId?.title || 'NEEDHUB service'} · {booking.location}</small></div>
                </div>
                <span className={`status ${booking.status.toLowerCase().replaceAll(' ', '-')}`}>{booking.status}</span>
              </div>
              <div className="tracking-meta"><span>Booking <strong>#{String(booking._id).slice(-8).toUpperCase()}</strong></span><span>Service city <strong>{booking.location}</strong></span></div>
              {loading ? <div className="tracking-loading"><span className="loading-spinner" />Loading tracking session…</div> : (
                <>
                  {!import.meta.env.VITE_GOOGLE_MAPS_API_KEY && <p className="demo-map-notice"><SignalLow size={16} /><strong>DEMO MODE:</strong> The preview below is illustrative only; it is not connected to GPS. Add a restricted Google Maps API key to enable a real map.</p>}
                  <TrackingMap key={booking._id} booking={booking} location={tracking?.location} />
                  {error && <p className="form-error" role="alert">{error}</p>}
                  <div className="tracking-status-line">
                    {tracking?.location
                      ? <><SignalHigh size={16} /><span>Last location update <strong>{formatDate(tracking.updatedAt || tracking.location.updatedAt)}</strong></span></>
                      : <><Signal size={16} /><span>{tracking?.sharing ? 'Waiting for the provider’s first GPS update…' : 'The provider has not shared a location yet. You will see it here after they explicitly start sharing.'}</span></>}
                    {tracking?.sharing && <span className="sharing-pill"><i />Live sharing</span>}
                  </div>
                  {(tracking?.arrivedAt || booking.arrivedAt) && <p className="arrival-time tracking-arrival"><Check size={14} />Provider marked arrival at {formatDate(tracking?.arrivedAt || booking.arrivedAt)}</p>}
                  {role === 'provider' && <ProviderBookingActions
                    booking={booking}
                    onStatusChange={(id, changes) => onStatusChange?.(id, changes)}
                  />}
                  {role === 'customer' && <p className="tracking-privacy"><ShieldCheck size={15} />Only you and the assigned provider can access this booking’s location.</p>}
                </>
              )}
            </div>
          )}
        </div>
      ) : <section className="dashboard-section tracking-empty"><MapPin /><h3>No active bookings to track</h3><p>Tracking is available for accepted jobs. The provider can share GPS after starting the journey.</p></section>}
    </>
  );
}
