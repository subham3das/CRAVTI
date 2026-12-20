import { connectDB } from '../config/db.js';
import { Restaurant } from '../models/Restaurant.js';
import { Subscription } from '../models/Subscription.js';
import { getSubscriptionState } from '../utils/subscriptionUtils.js';

export const runSubscriptionDateMigration = async () => {
  await connectDB();
  console.log('--- Starting Safe Subscription Date Audit & Migration ---');

  const restaurants = await Restaurant.find();
  console.log(`Found ${restaurants.length} restaurants to audit.`);

  const auditResults = [];

  for (const r of restaurants) {
    const before = {
      id: r._id,
      name: r.restaurantName,
      createdAt: r.createdAt,
      trialStartDate: r.subscription?.trialStartDate,
      trialEndDate: r.subscription?.trialEndDate,
      subscriptionStartDate: r.subscription?.subscriptionStartDate || r.subscription?.subscriptionStart,
      subscriptionEndDate: r.subscription?.subscriptionEndDate || r.subscription?.subscriptionEnd,
      status: r.subscription?.status,
    };

    if (!r.subscription) {
      r.subscription = {};
    }

    // 1. Resolve immutable trialStartDate
    // DO NOT overwrite valid existing trialStartDate
    if (!r.subscription.trialStartDate) {
      r.subscription.trialStartDate = r.createdAt || new Date();
    }

    // 2. Resolve trialEndDate: Exactly 14 * 24 hours from trialStartDate
    // DO NOT overwrite valid existing trialEndDate
    if (!r.subscription.trialEndDate) {
      if (r.subscription.trialEndsAt) {
        r.subscription.trialEndDate = r.subscription.trialEndsAt;
      } else {
        r.subscription.trialEndDate = new Date(
          new Date(r.subscription.trialStartDate).getTime() + 14 * 24 * 60 * 60 * 1000
        );
      }
    }
    r.subscription.trialEndsAt = r.subscription.trialEndDate;

    // 3. Mirror active subscription dates
    if (r.subscription.subscriptionStart && !r.subscription.subscriptionStartDate) {
      r.subscription.subscriptionStartDate = r.subscription.subscriptionStart;
    }
    if (r.subscription.subscriptionStartDate && !r.subscription.subscriptionStart) {
      r.subscription.subscriptionStart = r.subscription.subscriptionStartDate;
    }

    if (r.subscription.subscriptionEnd && !r.subscription.subscriptionEndDate) {
      r.subscription.subscriptionEndDate = r.subscription.subscriptionEnd;
    }
    if (r.subscription.subscriptionEndDate && !r.subscription.subscriptionEnd) {
      r.subscription.subscriptionEnd = r.subscription.subscriptionEndDate;
    }

    r.subscription.planName = r.subscription.planName || 'Craviti Pro';

    // 4. Calculate canonical state
    const canonical = getSubscriptionState(r);
    r.subscription.status = canonical.status;

    await r.save();

    // 5. Synchronize Subscription collection record identically
    const isSubActive = canonical.isSubscriptionActive;
    const periodStart = isSubActive
      ? canonical.subscriptionStartDate
      : canonical.trialStartDate;
    const periodEnd = isSubActive
      ? canonical.subscriptionEndDate
      : canonical.trialEndDate;

    await Subscription.findOneAndUpdate(
      { restaurantId: r._id },
      {
        $set: {
          plan: 'Craviti Pro',
          status: canonical.status,
          priceMonthly: 699,
          currentPeriodStart: periodStart ? new Date(periodStart) : new Date(r.createdAt),
          currentPeriodEnd: periodEnd ? new Date(periodEnd) : new Date(r.createdAt),
          trialStartDate: canonical.trialStartDate ? new Date(canonical.trialStartDate) : null,
          trialEndDate: canonical.trialEndDate ? new Date(canonical.trialEndDate) : null,
          subscriptionStartDate: canonical.subscriptionStartDate ? new Date(canonical.subscriptionStartDate) : null,
          subscriptionEndDate: canonical.subscriptionEndDate ? new Date(canonical.subscriptionEndDate) : null,
        },
      },
      { upsert: true, new: true }
    );

    const after = {
      id: r._id,
      name: r.restaurantName,
      status: canonical.status,
      trialStartDate: canonical.trialStartDate,
      trialEndDate: canonical.trialEndDate,
      subscriptionStartDate: canonical.subscriptionStartDate,
      subscriptionEndDate: canonical.subscriptionEndDate,
      trialDaysRemaining: canonical.trialDaysRemaining,
      daysRemaining: canonical.daysRemaining,
      isTrialActive: canonical.isTrialActive,
      isSubscriptionActive: canonical.isSubscriptionActive,
    };

    auditResults.push({ before, after });
  }

  console.log('--- Migration & Synchronization Complete ---');
  console.log(JSON.stringify(auditResults, null, 2));
  return auditResults;
};

// Auto-run if executed directly
if (process.argv[1]?.includes('migrateSubscriptionDates.js')) {
  runSubscriptionDateMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
