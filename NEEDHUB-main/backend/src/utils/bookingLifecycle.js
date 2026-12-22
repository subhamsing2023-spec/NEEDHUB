const workflowStatuses = [
  'Requested',
  'Accepted',
  'Provider On The Way',
  'Arrived',
  'Service Started',
  'Completed',
  'Cancelled',
];

const bookingStatuses = [
  ...workflowStatuses,
  'Pending',
  'Quoted',
  'Confirmed',
  'In Progress',
  'Rejected',
];

const providerTransitions = {
  Requested: ['Accepted', 'Cancelled'],
  Pending: ['Accepted', 'Quoted', 'Cancelled', 'Rejected'],
  Quoted: ['Cancelled', 'Rejected'],
  Accepted: ['Provider On The Way', 'Cancelled'],
  Confirmed: ['Provider On The Way', 'In Progress', 'Cancelled'],
  'Provider On The Way': ['Arrived'],
  Arrived: ['Service Started'],
  'Service Started': ['Completed'],
  'In Progress': ['Arrived', 'Completed'],
};

function recordBookingStatus(booking, status, actorId) {
  booking.status = status;
  booking.statusHistory.push({ status, actorId, changedAt: new Date() });
}

const isTerminalBookingStatus = (status) => (
  ['Completed', 'Cancelled', 'Rejected'].includes(status)
);

module.exports = {
  bookingStatuses,
  workflowStatuses,
  providerTransitions,
  recordBookingStatus,
  isTerminalBookingStatus,
};
