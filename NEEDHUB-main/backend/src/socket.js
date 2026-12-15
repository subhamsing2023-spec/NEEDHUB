const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Message = require('./models/Message');
const {
  getBookingParticipant,
  chatVisibleStatuses,
  canSendMessageStatuses,
} = require('./utils/bookingAccess');
const { updateLocation } = require('./controllers/trackingController');
const LocationSession = require('./models/LocationSession');
const Provider = require('./models/Provider');
const isProviderRole = require('./utils/isProviderRole');

const messageLimit = 2000;
const rateWindowMs = 10_000;
const maxMessagesPerWindow = 8;
const maxBookingRoomsPerSocket = 10;

function getToken(cookieHeader = '') {
  const item = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith('token='));
  if (!item) return null;
  try {
    return decodeURIComponent(item.slice('token='.length));
  } catch {
    return null;
  }
}

module.exports = function initializeSocket(server, app) {
  const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((item) => item.trim()).filter(Boolean);
  const io = new Server(server, { cors: { origin: origins, credentials: true } });
  app.set('io', io);
  const onlineCounts = new Map();
  const messageTimesByUser = new Map();
  const locationTimesByUser = new Map();

  io.use(async (socket, next) => {
    try {
      const token = getToken(socket.handshake.headers.cookie || '');
      if (!token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id role isActive');
      if (!user || !user.isActive) {
        return next(new Error('Account unavailable'));
      }
      // Allow customer, provider, serviceProvider, AND admin
      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired session'));
    }
  });

  io.on('connection', (socket) => {
    const userRoom = `user:${socket.data.user._id}`;
    socket.join(userRoom);
    // Admin gets a dedicated room for broadcast alerts
    if (socket.data.user.role === 'admin') socket.join('admin');
    socket.data.bookingRooms = new Set();
    socket.data.locationRooms = new Set();
    onlineCounts.set(String(socket.data.user._id), (onlineCounts.get(String(socket.data.user._id)) || 0) + 1);

    socket.on('booking:join', async (bookingId, acknowledge = () => {}) => {
      try {
        const { booking, role: participantRole } = await getBookingParticipant(bookingId, socket.data.user._id);
        if (!booking || !participantRole) return acknowledge({ success: false, message: 'Not authorized for this booking' });
        if (!chatVisibleStatuses.includes(booking.status)) {
          return acknowledge({ success: false, message: 'Conversation is not available for this booking' });
        }
        const room = `booking:${booking._id}`;
        if (!socket.data.bookingRooms.has(room) && socket.data.bookingRooms.size >= maxBookingRoomsPerSocket) {
          return acknowledge({ success: false, message: 'Too many active conversations' });
        }
        socket.join(room);
        socket.data.bookingRooms.add(room);
        const otherId = participantRole === 'customer'
          ? await require('./models/Provider').findById(booking.providerId).select('userId').then((provider) => provider?.userId)
          : booking.customerId;
        const otherKey = String(otherId || '');
        socket.emit('booking:presence', {
          bookingId: String(booking._id),
          userId: otherKey,
          online: Boolean(onlineCounts.get(otherKey)),
        });
        return acknowledge({ success: true, bookingId: String(booking._id) });
      } catch (error) {
        console.error('Socket booking join failed:', error);
        return acknowledge({ success: false, message: 'Unable to open this conversation' });
      }
    });

    socket.on('booking:leave', (bookingId) => {
      const room = `booking:${bookingId}`;
      socket.leave(room);
      socket.data.bookingRooms.delete(room);
    });

    socket.on('tracking:watch', async (bookingId, acknowledge = () => {}) => {
      try {
        const { booking, role: participantRole, provider } = await getBookingParticipant(bookingId, socket.data.user._id);
        const room = booking ? `booking:${booking._id}` : '';
        const session = booking && provider
          ? await LocationSession.exists({ bookingId: booking._id, providerId: provider._id, sharing: true })
          : null;
        if (!booking || participantRole !== 'provider' || !provider
          || !['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'].includes(booking.status)
          || !session || !socket.data.bookingRooms.has(room)) {
          return acknowledge({ success: false, message: 'Location sharing is not active for this booking' });
        }
        socket.data.locationRooms.add(room);
        return acknowledge({ success: true });
      } catch (error) {
        console.error('Socket tracking watch rejected:', error);
        return acknowledge({ success: false, message: 'Could not open this location-sharing session' });
      }
    });

    socket.on('message:send', async (payload, acknowledge = () => {}) => {
      try {
        const now = Date.now();
        const userKey = String(socket.data.user._id);
        const recentMessages = (messageTimesByUser.get(userKey) || []).filter((timestamp) => now - timestamp < rateWindowMs);
        if (recentMessages.length >= maxMessagesPerWindow) {
          return acknowledge({ success: false, message: 'Please wait before sending another message' });
        }
        const bookingId = typeof payload?.bookingId === 'string' ? payload.bookingId : '';
        const content = typeof payload?.content === 'string' ? payload.content.trim() : '';
        const clientMessageId = typeof payload?.clientMessageId === 'string' ? payload.clientMessageId : '';
        if (!content || content.length > messageLimit) return acknowledge({ success: false, message: `Messages must be 1-${messageLimit} characters` });
        if (!/^[\w-]{8,80}$/.test(clientMessageId)) {
          return acknowledge({ success: false, message: 'Invalid message identifier' });
        }
        const { booking, role: senderRole } = await getBookingParticipant(bookingId, socket.data.user._id);
        const room = booking ? `booking:${booking._id}` : '';
        if (!booking || !senderRole || !socket.data.bookingRooms.has(room)) {
          return acknowledge({ success: false, message: 'Join an authorized conversation before sending messages' });
        }
        if (!canSendMessageStatuses.includes(booking.status)) {
          return acknowledge({ success: false, message: 'Messaging is closed for this booking' });
        }
        recentMessages.push(now);
        messageTimesByUser.set(userKey, recentMessages);
        if (messageTimesByUser.size > 10_000) {
          for (const [key, timestamps] of messageTimesByUser) {
            if (!timestamps.some((timestamp) => now - timestamp < rateWindowMs)) messageTimesByUser.delete(key);
          }
        }
        const receiverId = senderRole === 'customer'
          ? await require('./models/Provider').findById(booking.providerId).then((provider) => provider?.userId)
          : booking.customerId;
        if (!receiverId) return acknowledge({ success: false, message: 'Conversation participant is unavailable' });
        let message;
        let created = false;
        if (clientMessageId) {
          message = await Message.findOne({
            bookingId: booking._id,
            senderId: socket.data.user._id,
            clientMessageId,
          });
        }
        if (!message) {
          message = await Message.create({
            bookingId: booking._id,
            senderId: socket.data.user._id,
            senderRole,
            receiverId,
            content,
            clientMessageId,
          });
          created = true;
        }
        const data = message.toObject();
        if (created) io.to(room).to(`user:${receiverId}`).emit('message:new', data);
        return acknowledge({ success: true, message: data });
      } catch (error) {
        if (error.code === 11000 && payload?.clientMessageId) {
          const existing = await Message.findOne({
            bookingId: payload.bookingId,
            senderId: socket.data.user._id,
            clientMessageId: payload.clientMessageId,
          });
          if (existing) return acknowledge({ success: true, message: existing.toObject() });
        }
        console.error('Socket message send failed:', error);
        return acknowledge({ success: false, message: 'Message could not be sent' });
      }
    });

    socket.on('messages:mark-read', async (bookingId, acknowledge = () => {}) => {
      try {
        const { booking, role: participantRole } = await getBookingParticipant(bookingId, socket.data.user._id);
        const room = booking ? `booking:${booking._id}` : '';
        if (!booking || !participantRole || !socket.data.bookingRooms.has(room)) {
          return acknowledge({ success: false, message: 'Not authorized for this conversation' });
        }
        const readAt = new Date();
        const result = await Message.updateMany(
          { bookingId: booking._id, receiverId: socket.data.user._id, senderId: { $ne: socket.data.user._id }, readAt: null },
          { $set: { readAt } },
        );
        io.to(room).emit('messages:read', {
          bookingId: String(booking._id),
          readerId: String(socket.data.user._id),
          readAt,
        });
        return acknowledge({ success: true, count: result.modifiedCount });
      } catch (error) {
        console.error('Socket read receipt failed:', error);
        return acknowledge({ success: false, message: 'Unable to mark messages as read' });
      }
    });

    socket.on('tracking:location', async (payload, acknowledge = () => {}) => {
      try {
        const bookingId = typeof payload?.bookingId === 'string' ? payload.bookingId : '';
        const userKey = String(socket.data.user._id);
        const locationKey = `${userKey}:${bookingId}`;
        const now = Date.now();
        if (now - (locationTimesByUser.get(locationKey) || 0) < 3000) {
          return acknowledge({ success: false, message: 'Location updates are arriving too quickly' });
        }
        if (locationTimesByUser.size > 10_000) {
          for (const [key, timestamp] of locationTimesByUser) {
            if (now - timestamp > rateWindowMs) locationTimesByUser.delete(key);
          }
        }
        const { booking, role: participantRole } = await getBookingParticipant(bookingId, socket.data.user._id);
        const room = booking ? `booking:${booking._id}` : '';
        if (!booking || participantRole !== 'provider' || !socket.data.bookingRooms.has(room)) {
          return acknowledge({ success: false, message: 'Not authorized to share location for this booking' });
        }
        const result = await updateLocation(socket, payload);
        locationTimesByUser.set(locationKey, now);
        socket.data.locationRooms.add(room);
        io.to(room).emit('tracking:location', result);
        return acknowledge({ success: true, location: result.location });
      } catch (error) {
        console.error('Socket location update rejected:', error);
        return acknowledge({ success: false, message: 'Location update was rejected' });
      }
    });

    socket.on('disconnect', () => {
      const userId = String(socket.data.user._id);
      const remaining = (onlineCounts.get(userId) || 1) - 1;
      if (remaining > 0) onlineCounts.set(userId, remaining);
      else onlineCounts.delete(userId);
      if (remaining <= 0) {
        for (const room of socket.data.bookingRooms) {
          socket.to(room).emit('booking:presence', { bookingId: room.slice('booking:'.length), userId, online: false });
        }
      }
      if (isProviderRole(socket.data.user.role)) {
        Provider.findOne({ userId: socket.data.user._id }).select('_id').then(async (provider) => {
          if (!provider || !socket.data.locationRooms.size) return;
          for (const room of socket.data.locationRooms) {
            const otherSharer = (await io.in(room).fetchSockets()).some((peer) => (
              isProviderRole(peer.data.user?.role) && peer.data.locationRooms?.has(room)
            ));
            if (otherSharer) continue;
            const bookingId = room.slice('booking:'.length);
            const stoppedAt = new Date();
            const session = await LocationSession.findOneAndUpdate(
              { bookingId, providerId: provider._id, sharing: true },
              { $set: { sharing: false, stoppedAt } },
              { returnDocument: 'after' },
            ).select('bookingId');
            if (session) io.to(room).emit('tracking:stopped', { bookingId: String(bookingId), stoppedAt });
          }
        }).catch((error) => console.error('Could not stop provider location sessions after disconnect:', error));
      }
    });
  });
  return io;
};
