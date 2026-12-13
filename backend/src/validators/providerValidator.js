const { z } = require('zod');

const providerRegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  phone: z.string().trim()
    .regex(/^\+?[0-9()\-\s]{7,20}$/, 'Enter a valid phone number')
    .refine((phone) => {
      const digits = phone.replace(/\D/g, '').length;
      return digits >= 7 && digits <= 15;
    }, 'Enter a valid phone number'),
  password: z.string().min(8).max(128),
  dateOfBirth: z.coerce.date()
    .refine((date) => date <= new Date(), 'Date of birth cannot be in the future')
    .refine((date) => {
      const adultDate = new Date();
      adultDate.setFullYear(adultDate.getFullYear() - 18);
      return date <= adultDate;
    }, 'You must be at least 18 years old'),
  category: z.string().trim().min(2).max(100),
  termsAccepted: z.literal(true),
});

module.exports = { providerRegisterSchema };
