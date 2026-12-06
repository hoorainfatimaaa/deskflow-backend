const { Router } = require('express');

const router = Router();

const PLANS = [
  {
    id: 'free', name: 'Free', priceMonthly: 0, currency: 'USD', highlighted: false,
    features: ['Up to 3 agents', '100 tickets per month', 'Email notifications', 'Community support'],
  },
  {
    id: 'pro', name: 'Pro', priceMonthly: 29, currency: 'USD', highlighted: true,
    features: ['Up to 25 agents', 'Unlimited tickets', 'Real-time updates', 'Audit log', 'Priority support'],
  },
  {
    id: 'enterprise', name: 'Enterprise', priceMonthly: 99, currency: 'USD', highlighted: false,
    features: ['Unlimited agents', 'Unlimited tickets', 'Dedicated support', 'Custom integrations', 'SLA guarantee'],
  },
];

router.get('/', (req, res) => {
  res.json({ plans: PLANS });
});

module.exports = router;