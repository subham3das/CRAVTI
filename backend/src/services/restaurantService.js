import { Restaurant } from '../models/Restaurant.js';
import { RestaurantUser } from '../models/RestaurantUser.js';
import { Subscription } from '../models/Subscription.js';
import { uploadImageToCloudinary, deleteImageFromCloudinary } from './cloudinaryService.js';
import { calculateProfileCompletion } from '../utils/profileCalculator.js';
import { normalizeImage } from '../utils/imageUtils.js';

export const createOnboardingRestaurant = async (userId, data, logoFile) => {
  // Check if restaurant already exists for this owner
  const existing = await Restaurant.findOne({ createdBy: userId });
  if (existing) {
    const error = new Error('Restaurant already created for this account.');
    error.statusCode = 400;
    throw error;
  }

  let logoData = normalizeImage(null);
  let newlyUploadedLogo = null;
  if (logoFile) {
    const uploaded = await uploadImageToCloudinary(logoFile, 'craviti/logos');
    if (uploaded) {
      newlyUploadedLogo = uploaded;
      logoData = normalizeImage(uploaded);
    }
  }

  // Generate slug from restaurant name
  const baseSlug = data.restaurantName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const suffix = Math.random().toString(36).substring(2, 7);
  const slug = `${baseSlug}-${suffix}`;

  const now = new Date();
  const trialEndDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  const restaurant = new Restaurant({
    restaurantName: data.restaurantName,
    slug,
    logo: logoData,
    ownerName: data.ownerName,
    ownerPhone: data.ownerPhone,
    address: {
      street: data.address || '',
      city: data.city || '',
      state: data.state || '',
      pincode: data.pincode || '',
    },
    registrationDate: now,
    subscription: {
      planName: 'Craviti Pro',
      status: 'trial',
      registrationDate: now,
      trialStartDate: now,
      trialEndDate: trialEndDate,
      trialEndsAt: trialEndDate,
    },
    profileCompleted: true,
    paymentEnabled: false,
    verificationStatus: 'pending',
    createdBy: userId,
  });

  restaurant.profileCompletionPercentage = calculateProfileCompletion(restaurant);
  try {
    await restaurant.save();
  } catch (saveErr) {
    if (newlyUploadedLogo?.public_id) {
      await deleteImageFromCloudinary(newlyUploadedLogo.public_id, newlyUploadedLogo.resource_type);
    }
    throw saveErr;
  }

  // Attach restaurantId to user
  await RestaurantUser.findByIdAndUpdate(userId, { restaurantId: restaurant._id });

  // Synchronize subscription record with identical trial dates
  await Subscription.findOneAndUpdate(
    { restaurantId: restaurant._id },
    {
      $set: {
        plan: 'Craviti Pro',
        status: 'trial',
        priceMonthly: 699,
        commissionPercent: 0,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndDate,
        trialStartDate: now,
        trialEndDate: trialEndDate,
      },
    },
    { upsert: true, new: true }
  ).catch((err) => console.warn('Subscription sync note on create:', err.message));

  return restaurant;
};

export const getRestaurantByUserId = async (userId) => {
  const restaurant = await Restaurant.findOne({ createdBy: userId });
  if (!restaurant) {
    const error = new Error('No restaurant profile found for this account.');
    error.statusCode = 404;
    throw error;
  }

  // Recalculate completion on fetch
  const completion = calculateProfileCompletion(restaurant);
  if (restaurant.profileCompletionPercentage !== completion) {
    restaurant.profileCompletionPercentage = completion;
    await restaurant.save();
  }

  return restaurant;
};

export const updateProfileService = async (userId, updatePayload, coverFile) => {
  const restaurant = await Restaurant.findOne({ createdBy: userId });
  if (!restaurant) {
    const error = new Error('Restaurant not found');
    error.statusCode = 404;
    throw error;
  }

  // Handle Cover Image replace/delete safely (upload new -> save DB -> delete old)
  const oldCoverPublicId = restaurant.coverImage?.public_id || '';
  const oldCoverResourceType = restaurant.coverImage?.resource_type || 'image';
  let newlyUploadedCover = null;
  let shouldDeleteOldCover = false;

  if (coverFile) {
    const uploadedCover = await uploadImageToCloudinary(coverFile, 'craviti/covers');
    if (uploadedCover) {
      newlyUploadedCover = uploadedCover;
      restaurant.coverImage = normalizeImage(uploadedCover);
      shouldDeleteOldCover = Boolean(oldCoverPublicId);
    }
  } else if (
    updatePayload.removeCoverImage === 'true' ||
    updatePayload.removeCoverImage === true
  ) {
    restaurant.coverImage = normalizeImage(null);
    shouldDeleteOldCover = Boolean(oldCoverPublicId);
  }

  // Basic Details
  if (updatePayload.restaurantName) restaurant.restaurantName = updatePayload.restaurantName;
  if (updatePayload.description !== undefined) restaurant.description = updatePayload.description;
  if (updatePayload.ownerName) restaurant.ownerName = updatePayload.ownerName;
  if (updatePayload.ownerPhone) restaurant.ownerPhone = updatePayload.ownerPhone;

  // Address
  if (updatePayload.address) {
    restaurant.address = {
      street: updatePayload.address.street || restaurant.address.street || '',
      city: updatePayload.address.city || restaurant.address.city || '',
      state: updatePayload.address.state || restaurant.address.state || '',
      pincode: updatePayload.address.pincode || restaurant.address.pincode || '',
    };
  }

  // Timings
  if (updatePayload.timing) {
    restaurant.timing = {
      openingTime: updatePayload.timing.openingTime || restaurant.timing.openingTime,
      closingTime: updatePayload.timing.closingTime || restaurant.timing.closingTime,
    };
  }

  // Tax Info
  if (updatePayload.taxInfo) {
    restaurant.taxInfo = {
      gstNumber: updatePayload.taxInfo.gstNumber !== undefined ? updatePayload.taxInfo.gstNumber : restaurant.taxInfo.gstNumber,
      fssaiNumber: updatePayload.taxInfo.fssaiNumber !== undefined ? updatePayload.taxInfo.fssaiNumber : restaurant.taxInfo.fssaiNumber,
    };
  }

  // Bank Details
  if (updatePayload.bankDetails) {
    const b = updatePayload.bankDetails;
    const isNewSubmission = b.accountNumber && b.ifscCode;

    restaurant.bankDetails = {
      holderName: b.holderName || restaurant.bankDetails.holderName,
      bankName: b.bankName || restaurant.bankDetails.bankName,
      accountNumber: b.accountNumber || restaurant.bankDetails.accountNumber,
      ifscCode: b.ifscCode || restaurant.bankDetails.ifscCode,
      upiId: b.upiId || restaurant.bankDetails.upiId,
      status: isNewSubmission ? 'submitted' : restaurant.bankDetails.status,
    };

    if (isNewSubmission && !restaurant.paymentEnabled) {
      restaurant.verificationStatus = 'submitted';
    }
  }

  // Linked Razorpay Route Account ID
  if (updatePayload.linkedAccountId !== undefined || updatePayload.bankDetails?.linkedAccountId !== undefined) {
    const rawId = updatePayload.linkedAccountId !== undefined ? updatePayload.linkedAccountId : updatePayload.bankDetails?.linkedAccountId;
    const trimmedId = String(rawId || '').trim();
    if (trimmedId) {
      if (!/^acc_[a-zA-Z0-9_-]+$/.test(trimmedId)) {
        const err = new Error("Invalid Route Account ID format. Must begin with 'acc_' followed by alphanumeric characters.");
        err.statusCode = 400;
        throw err;
      }
      const duplicate = await Restaurant.findOne({
        _id: { $ne: restaurant._id },
        linkedAccountId: trimmedId,
        isDeleted: { $ne: true },
      });
      if (duplicate) {
        const err = new Error('This Razorpay Route Account ID is already linked to another restaurant.');
        err.statusCode = 400;
        throw err;
      }
    }
    restaurant.linkedAccountId = trimmedId;
  }

  restaurant.profileCompletionPercentage = calculateProfileCompletion(restaurant);
  try {
    await restaurant.save();
  } catch (saveErr) {
    if (newlyUploadedCover?.public_id) {
      await deleteImageFromCloudinary(newlyUploadedCover.public_id, newlyUploadedCover.resource_type);
    }
    throw saveErr;
  }

  if (shouldDeleteOldCover && oldCoverPublicId) {
    await deleteImageFromCloudinary(oldCoverPublicId, oldCoverResourceType);
  }

  return restaurant;
};

