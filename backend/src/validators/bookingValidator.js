const { z } = require('zod');

const createBookingSchema = z.object({
  serviceId: z.string().min(1),
  description: z.string().trim().min(10),
  location: z.string().trim().min(3),
  preferredDate: z.string().datetime({ offset: true }),
  preferredTime: z.string().min(1),
});

module.exports = { createBookingSchema };
