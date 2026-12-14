const { z } = require('zod');
const { bookingStatuses } = require('../utils/bookingLifecycle');

const preferredDateSchema = z.string().refine((value) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  return z.string().datetime({ offset: true }).safeParse(value).success;
}, 'Preferred date must be a valid calendar date or ISO timestamp');

const createBookingSchema = z.object({
  serviceId: z.string().regex(/^[a-f\d]{24}$/i, 'A valid service is required'),
  description: z.string().trim().min(10).max(1000),
  location: z.string().trim().min(3).max(100),
  preferredDate: preferredDateSchema,
  preferredTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Preferred time must use HH:mm format'),
}).strict();

const updateBookingStatusSchema = z.object({
  status: z.enum(bookingStatuses),
}).strict();

module.exports = { createBookingSchema, updateBookingStatusSchema };
