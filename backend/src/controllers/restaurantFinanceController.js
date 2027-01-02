import { getOrCreateWallet, getWalletDetailsService } from '../services/walletService.js';
import { PlatformInvoice } from '../models/PlatformInvoice.js';
import { getSubscriptionStatusService } from '../services/subscriptionService.js';

export const getRestaurantFinanceOverview = async (req, res, next) => {
  try {
    const restaurantId = req.restaurant?._id || req.user?.restaurantId;
    const [wallet, subscriptionStatus] = await Promise.all([
      getOrCreateWallet(restaurantId),
      getSubscriptionStatusService(restaurantId),
    ]);

    res.json({
      success: true,
      wallet: {
        currentBalance: wallet.currentBalance,
        pendingBalance: wallet.pendingBalance,
        settledBalance: wallet.settledBalance,
        lifetimeEarnings: wallet.lifetimeEarnings,
        lifetimeCommission: wallet.lifetimeCommission,
        lifetimeGatewayFees: wallet.lifetimeGatewayFees,
      },
      subscription: subscriptionStatus,
    });
  } catch (error) {
    next(error);
  }
};

export const getRestaurantInvoices = async (req, res, next) => {
  try {
    const restaurantId = req.restaurant?._id || req.user?.restaurantId;
    const invoices = await PlatformInvoice.find({ restaurantId })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, invoices });
  } catch (error) {
    next(error);
  }
};

export const getRestaurantTransactions = async (req, res, next) => {
  try {
    const restaurantId = req.restaurant?._id || req.user?.restaurantId;
    const result = await getWalletDetailsService(restaurantId, req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
};

