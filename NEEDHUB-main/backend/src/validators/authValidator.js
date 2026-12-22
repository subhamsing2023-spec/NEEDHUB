const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().email(),
  phone: z.string().trim().min(10).max(15),
  password: z.string().min(8),
  role: z.literal('customer').default('customer'),
  termsAccepted: z.boolean(),
  referralCode: z.string().trim().toUpperCase().optional(),
});

module.exports = { registerSchema };
