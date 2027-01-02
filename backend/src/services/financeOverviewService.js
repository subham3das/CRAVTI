import { Order } from '../models/Order.js';
import { Restaurant } from '../models/Restaurant.js';
import { PlatformInvoice } from '../models/PlatformInvoice.js';

export const getFinanceOverviewService = async () => {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    orderAggregates,
    todayOrderAggregates,
    subscriptionAggregates,
    restaurantStatusCounts,
    dailyGmvChart,
  ] = await Promise.all([
    Order.aggregate([
      {
        $match: {
          isDeleted: { $ne: true },
          paymentStatus: { $in: ['paid', 'paid_cash', 'paid_online', 'completed'] },
        },
      },
      {
        $group: {
          _id: null,
          totalGMV: { $sum: { $ifNull: ['$grandTotal', '$totalAmount'] } },
          refunds: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'refunded'] }, { $ifNull: ['$grandTotal', '$totalAmount'] }, 0] },
          },
        },
      },
    ]),

    Order.aggregate([
      {
        $match: {
          isDeleted: { $ne: true },
          paymentStatus: { $in: ['paid', 'paid_cash', 'paid_online', 'completed'] },
          createdAt: { $gte: todayStart },
        },
      },
      {
        $group: {
          _id: null,
          todayGMV: { $sum: { $ifNull: ['$grandTotal', '$totalAmount'] } },
        },
      },
    ]),

    PlatformInvoice.aggregate([
      { $match: { status: 'paid' } },
      {
        $group: {
          _id: null,
          totalSubRevenue: { $sum: '$totalAmount' },
          monthlySubRevenue: {
            $sum: {
              $cond: [{ $gte: ['$createdAt', monthStart] }, '$totalAmount', 0],
            },
          },
          todaySubRevenue: {
            $sum: {
              $cond: [{ $gte: ['$createdAt', todayStart] }, '$totalAmount', 0],
            },
          },
        },
      },
    ]),

    Restaurant.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      {
        $group: {
          _id: '$subscription.status',
          count: { $sum: 1 },
        },
      },
    ]),

    Order.aggregate([
      {
        $match: {
          isDeleted: { $ne: true },
          paymentStatus: { $in: ['paid', 'paid_cash', 'paid_online', 'completed'] },
          createdAt: { $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          gmv: { $sum: { $ifNull: ['$grandTotal', '$totalAmount'] } },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const totalGMV = orderAggregates[0]?.totalGMV || 0;
  const refunds = orderAggregates[0]?.refunds || 0;
  const todayGMV = todayOrderAggregates[0]?.todayGMV || 0;

  const totalSubRevenue = subscriptionAggregates[0]?.totalSubRevenue || 0;
  const monthlySubscriptionRevenue = subscriptionAggregates[0]?.monthlySubRevenue || 0;
  const todaySubRevenue = subscriptionAggregates[0]?.todaySubRevenue || 0;

  const restCounts = {
    total: 0,
    active: 0,
    trial: 0,
    expired: 0,
    pending: 0,
    cancelled: 0,
  };

  restaurantStatusCounts.forEach((r) => {
    const s = r._id || 'trial';
    if (restCounts[s] !== undefined) {
      restCounts[s] = r.count;
    }
    restCounts.total += r.count;
  });

  const defaultMonthlyRate = 699;
  const mrr = restCounts.active * defaultMonthlyRate + (monthlySubscriptionRevenue > 0 ? monthlySubscriptionRevenue : 0);
  const arr = mrr * 12;

  return {
    platformRevenue: {
      todayRevenue: todaySubRevenue,
      monthlyRevenue: monthlySubscriptionRevenue,
      totalRevenue: totalSubRevenue,
      todayGMV,
      totalGMV,
    },
    subscriptionSummary: {
      active: restCounts.active,
      trial: restCounts.trial,
      expired: restCounts.expired,
      mrr,
      arr,
      monthlyRevenue: monthlySubscriptionRevenue,
      totalRevenue: totalSubRevenue,
    },
    kpis: {
      totalGMV,
      todayGMV,
      monthlySubscriptionRevenue,
      totalRestaurants: restCounts.total,
      activeSubscriptions: restCounts.active,
      trialRestaurants: restCounts.trial,
      expiredRestaurants: restCounts.expired,
      refunds,
      netRevenue: monthlySubscriptionRevenue,
    },
    charts: {
      dailyGmv: dailyGmvChart.map((d) => ({ date: d._id, gmv: d.gmv, orders: d.orders })),
      monthlyRevenueBreakdown: [{ name: 'Subscriptions', value: monthlySubscriptionRevenue }],
      subscriptionGrowth: [
        { label: 'Active', count: restCounts.active },
        { label: 'Trial', count: restCounts.trial },
        { label: 'Expired', count: restCounts.expired },
      ],
    },
  };
};
