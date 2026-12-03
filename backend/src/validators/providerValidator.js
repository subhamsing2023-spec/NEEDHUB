const { z } = require('zod');

const addressSchema = z.object({
  street: z.string().trim().min(3).max(160),
  locality: z.string().trim().max(120).default(''),
  city: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  state: z.literal('Odisha').default('Odisha'),
  pinCode: z.string().trim().regex(/^7[5-7]\d{4}$/),
});

const chargeSchema = z.object({
  name: z.string().trim().min(1).max(100),
  amount: z.coerce.number().min(0).max(10000000),
});

const providerRegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(20),
  password: z.string().min(8).max(128),
  dateOfBirth: z.coerce.date().refine((date) => date <= new Date(), 'Date of birth cannot be in the future'),
  address: addressSchema,
  category: z.string().trim().min(2).max(100),
  subcategory: z.string().trim().min(2).max(100),
  skills: z.array(z.string().trim().min(1).max(80)).min(1).max(30),
  experience: z.coerce.number().int().min(0).max(80),
  workDescription: z.string().trim().min(20).max(3000),
  city: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  serviceRadius: z.coerce.number().int().min(1).max(250),
  pricing: z.object({
    visitingCharges: z.coerce.number().min(0).max(10000000),
    hourlyCharges: z.coerce.number().min(0).max(10000000),
    dailyCharges: z.coerce.number().min(0).max(10000000),
    emergencyCharges: z.coerce.number().min(0).max(10000000),
    customServiceCharges: z.array(chargeSchema).max(20).default([]),
  }),
  termsAccepted: z.literal(true),
});

module.exports = { providerRegisterSchema };
