const Notification = require('../models/Notification');
const Service = require('../models/Service');

async function createBookingNotification(app, {
  userId,
  booking,
  eventKey,
  type,
  title,
  message,
}) {
  if (!userId) throw new Error('Booking notification recipient is unavailable');
  let notification;
  try {
    notification = await Notification.create({
      userId,
      bookingId: booking._id,
      eventKey,
      type,
      title,
      message,
    });
  } catch (error) {
    if (error.code === 11000) return null;
    throw error;
  }
  const io = app?.get('io');
  if (io) io.to(`user:${userId}`).emit('notification:new', notification.toObject());
  return notification;
}

async function notifyBookingStatus(app, booking, recipientId, actorRole) {
  const statusEvent = booking.statusHistory[booking.statusHistory.length - 1];
  if (!statusEvent) throw new Error('Booking status history is missing the current transition');
  const service = await Service.findById(booking.serviceId).select('title').lean();
  const cancelled = ['Cancelled', 'Rejected'].includes(booking.status);
  const completed = booking.status === 'Completed';
  const accepted = booking.status === 'Accepted';
  let message = `The booking for ${service?.title || 'your service'} is now ${booking.status}.`;
  if (cancelled && actorRole === 'provider') message = `The provider declined the request for ${service?.title || 'your service'}.`;
  if (cancelled && actorRole === 'customer') message = `The customer cancelled the ${service?.title || 'service'} booking.`;
  if (accepted) message = `Your ${service?.title || 'service'} booking has been accepted.`;
  if (completed) message = `Your ${service?.title || 'service'} booking is complete.`;
  return createBookingNotification(app, {
    userId: recipientId,
    booking,
    eventKey: `booking:${booking._id}:status:${booking.status}`,
    type: completed ? 'booking.completed' : cancelled ? 'booking.cancelled' : 'booking.status',
    title: completed ? 'Service completed' : cancelled ? 'Booking update' : 'Booking status updated',
    message,
  });
}

module.exports = { createBookingNotification, notifyBookingStatus };
