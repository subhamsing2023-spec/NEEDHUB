const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Provider = require('../models/Provider');

async function getBookingParticipant(bookingId, userId) {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) return { booking: null, role: null };
  const booking = await Booking.findById(bookingId);
  if (!booking) return { booking: null, role: null };

  if (booking.customerId.equals(userId)) return { booking, role: 'customer' };
  const provider = await Provider.findOne({ userId });
  if (provider && booking.providerId.equals(provider._id)) return { booking, role: 'provider', provider };
  return { booking, role: null };
}

const chatVisibleStatuses = [
  'Accepted', 'Provider On The Way', 'Arrived', 'Service Started',
  'Confirmed', 'In Progress', 'Completed', 'Cancelled', 'Rejected',
];
const activeTrackingStatuses = [
  'Accepted', 'Provider On The Way', 'Arrived', 'Service Started', 'In Progress',
];
const canStartTrackingStatuses = ['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'];
const canSendMessageStatuses = [
  'Accepted', 'Provider On The Way', 'Arrived', 'Service Started', 'Confirmed', 'In Progress',
];

module.exports = {
  getBookingParticipant,
  chatVisibleStatuses,
  activeTrackingStatuses,
  canStartTrackingStatuses,
  canSendMessageStatuses,
};
