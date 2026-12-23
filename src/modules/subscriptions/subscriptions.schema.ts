import { z } from 'zod';

export const CreatePlanSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Le nom est requis'),
    code: z.string().min(1, 'Le code est requis').regex(/^[a-z0-9_-]+$/i, 'Le code ne doit contenir que des lettres, chiffres, tirets ou underscores'),
    description: z.string().optional(),
    priceMonthlyXof: z.coerce.number().nonnegative('Le prix trimestriel doit être positif ou nul'),
    yearlyDiscountPercent: z.coerce.number().int().min(0, 'Remise min 0%').max(100, 'Remise max 100%').default(20),
    maxProperties: z.coerce.number().int().min(1, 'La limite de biens doit être au moins 1'),
    maxLots: z.coerce.number().int().min(1, 'La limite de lots doit être au moins 1').default(1),
    maxTenants: z.coerce.number().int().min(1, 'La limite de locataires doit être au moins 1'),
    features: z.array(z.string()).default([]),
    isRecommended: z.boolean().default(false),
  }),
});

export const UpdatePlanSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Le nom est requis').optional(),
    description: z.string().nullable().optional(),
    priceMonthlyXof: z.coerce.number().nonnegative('Le prix trimestriel doit être positif ou nul').optional(),
    yearlyDiscountPercent: z.coerce.number().int().min(0, 'Remise min 0%').max(100, 'Remise max 100%').optional(),
    maxProperties: z.coerce.number().int().min(1, 'La limite de biens doit être au moins 1').optional(),
    maxLots: z.coerce.number().int().min(1, 'La limite de lots doit être au moins 1').optional(),
    maxTenants: z.coerce.number().int().min(1, 'La limite de locataires doit être au moins 1').optional(),
    features: z.array(z.string()).optional(),
    isRecommended: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }),
});

// Cycle de facturation : Trimestriel (3 mois) ou Annuel (12 mois = 4 trimestres - remise)
// 'monthly' reste accepté en alias rétrocompatible et est normalisé en 'quarterly'
const BillingCycleSchema = z
  .enum(['quarterly', 'yearly', 'monthly'])
  .transform((val): 'quarterly' | 'yearly' => (val === 'yearly' ? 'yearly' : 'quarterly'));

export const DeclareSubscriptionPaymentSchema = z.object({
  body: z.object({
    planId: z.string().uuid('L\'ID du forfait doit être un UUID valide'),
    billingCycle: BillingCycleSchema,
    paymentMethod: z.enum(['orange_money', 'mtn_money', 'moov_money', 'wave', 'bank_transfer', 'cash', 'card', 'saspay']),
    transactionNumber: z.string().optional(),
    paymentDate: z.string().datetime()
      .or(z.string().refine(val => !isNaN(Date.parse(val)), { message: 'Date invalide' }))
      .transform(val => new Date(val)),
  }),
});

export const InitiateSaspayPaymentSchema = z.object({
  body: z.object({
    planId: z.string().uuid('L\'ID du forfait doit être un UUID valide'),
    billingCycle: BillingCycleSchema,
    mode: z.enum(['checkout', 'softpay']).default('checkout'),
    // Champs optionnels requis uniquement pour le mode Softpay (Push direct Mobile Money)
    country: z.string().length(2, 'Code pays ISO sur 2 lettres requis (ex: CI, BJ, SN)').optional(),
    network: z.string().min(2, 'Opérateur Mobile Money requis (ex: wave_ci, orange_ci, mtn_ci)').optional(),
    phone: z.string().min(8, 'Numéro de téléphone Mobile Money invalide').optional(),
    otp: z.string().min(4, 'Code OTP Orange Money invalide').max(12).optional(),
    returnUrl: z.string().url('URL de retour invalide').optional(),
  }).superRefine((val, ctx) => {
    if (val.mode === 'softpay') {
      if (!val.country) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['country'],
          message: 'Le code pays (ex: CI) est requis pour un paiement Softpay.',
        });
      }
      if (!val.network) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['network'],
          message: 'L’opérateur réseau (ex: wave_ci, orange_ci, mtn_ci) est requis pour Softpay.',
        });
      }
      if (!val.phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: 'Le numéro Mobile Money du payeur est requis pour Softpay.',
        });
      }
      if (val.network?.toLowerCase() === 'orange_ci' && (!val.otp || val.otp.trim().length < 4)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['otp'],
          message: 'Pour Orange Money CI, composez #144*82# sur votre téléphone et saisissez le code OTP obtenu.',
        });
      }
    }
  }),
});

export const ValidateSubscriptionPaymentSchema = z.object({
  body: z.object({
    status: z.enum(['validated', 'rejected']),
    rejectionReason: z.string().optional(),
  }),
});
