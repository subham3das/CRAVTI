import { MenuItem } from '../models/MenuItem.js';
import { Category } from '../models/Category.js';
import { uploadImageToCloudinary, deleteImageFromCloudinary } from './cloudinaryService.js';
import { calculateSellingPrice } from '../utils/discountCalculator.js';
import { normalizeImage } from '../utils/imageUtils.js';

export const getMenuItemsService = async (restaurantId, query = {}) => {
  const {
    search = '',
    categoryId = '',
    foodType = '',
    availability = '',
    sort = 'newest',
    page = 1,
    limit = 10,
  } = query;

  const filter = { restaurantId, isDeleted: { $ne: true } };

  if (search.trim()) {
    filter.itemName = { $regex: search.trim(), $options: 'i' };
  }

  if (categoryId) {
    filter.categoryId = categoryId;
  }

  if (foodType) {
    filter.foodType = foodType;
  }

  if (availability) {
    filter.availability = availability;
  }

  // Sorting
  let sortOption = { createdAt: -1 };
  if (sort === 'oldest') sortOption = { createdAt: 1 };
  if (sort === 'price_asc') sortOption = { sellingPrice: 1 };
  if (sort === 'price_desc') sortOption = { sellingPrice: -1 };
  if (sort === 'alphabetical') sortOption = { itemName: 1 };
  if (sort === 'display_order') sortOption = { displayOrder: 1, createdAt: -1 };

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const pageLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * pageLimit;

  const [items, total] = await Promise.all([
    MenuItem.find(filter)
      .populate('categoryId', 'categoryName isActive')
      .sort(sortOption)
      .skip(skip)
      .limit(pageLimit),
    MenuItem.countDocuments(filter),
  ]);

  return {
    items,
    total,
    page: pageNum,
    totalPages: Math.ceil(total / pageLimit) || 1,
    limit: pageLimit,
  };
};

export const getMenuStatsService = async (restaurantId) => {
  const [totalItems, categoriesCount, popularCount, outOfStockCount] = await Promise.all([
    MenuItem.countDocuments({ restaurantId }),
    Category.countDocuments({ restaurantId }),
    MenuItem.countDocuments({ restaurantId, popular: true }),
    MenuItem.countDocuments({ restaurantId, availability: 'out_of_stock' }),
  ]);

  return {
    totalItems,
    categoriesCount,
    popularCount,
    outOfStockCount,
  };
};

const resolveMenuPricing = (price, { costPrice, offerPrice, discountType = 'none', discountValue = 0 } = {}) => {
  const numPrice = Number(price) || 0;
  const parsedCost =
    costPrice !== undefined && costPrice !== null && costPrice !== ''
      ? Number(costPrice)
      : 0;
  if (!Number.isFinite(parsedCost) || parsedCost < 0) {
    const error = new Error('Cost price cannot be negative.');
    error.statusCode = 400;
    throw error;
  }

  const hasOffer = offerPrice !== undefined && offerPrice !== null && String(offerPrice).trim() !== '';
  if (hasOffer) {
    const numOffer = Number(offerPrice);
    if (!Number.isFinite(numOffer) || numOffer < 0) {
      const error = new Error('Offer price cannot be negative.');
      error.statusCode = 400;
      throw error;
    }
    if (numOffer > numPrice) {
      const error = new Error('Offer price cannot exceed selling price.');
      error.statusCode = 400;
      throw error;
    }
    const diff = Number((numPrice - numOffer).toFixed(2));
    return {
      price: Number(numPrice.toFixed(2)),
      costPrice: Number(parsedCost.toFixed(2)),
      offerPrice: Number(numOffer.toFixed(2)),
      discountType: diff > 0 ? 'flat' : 'none',
      discountValue: diff > 0 ? diff : 0,
      sellingPrice: Number(numOffer.toFixed(2)),
    };
  }

  const dType = discountType || 'none';
  const dVal = Number(discountValue) || 0;
  const sellingPrice = calculateSellingPrice(numPrice, dType, dVal);
  return {
    price: Number(numPrice.toFixed(2)),
    costPrice: Number(parsedCost.toFixed(2)),
    offerPrice: null,
    discountType: dType,
    discountValue: dVal,
    sellingPrice,
  };
};

export const createMenuItemService = async (restaurantId, data, imageFile) => {
  // Validate category belongs to this restaurant
  const category = await Category.findOne({ _id: data.categoryId, restaurantId });
  if (!category) {
    const error = new Error('Selected category is invalid or does not belong to your restaurant.');
    error.statusCode = 400;
    throw error;
  }

  // Calculate dynamic selling price (Offer Price takes precedence if provided)
  const pricing = resolveMenuPricing(data.price, {
    costPrice: data.costPrice,
    offerPrice: data.offerPrice,
    discountType: data.discountType || 'none',
    discountValue: data.discountValue || 0,
  });

  let imageData = normalizeImage(null);
  let newlyUploadedImage = null;
  if (imageFile) {
    const uploaded = await uploadImageToCloudinary(imageFile, 'craviti/menu');
    if (uploaded) {
      newlyUploadedImage = uploaded;
      imageData = normalizeImage(uploaded);
    }
  } else if (data.image) {
    imageData = normalizeImage(data.image);
  }

  const isWaterItem = data.isWaterItem === 'true' || data.isWaterItem === true;
  if (isWaterItem) {
    // Only ONE menu item can be marked as Water Item per restaurant.
    // Automatically remove the flag from any existing water item.
    await MenuItem.updateMany(
      { restaurantId, isWaterItem: true },
      { $set: { isWaterItem: false } }
    );
  }

  let item;
  try {
    item = await MenuItem.create({
      restaurantId,
      categoryId: data.categoryId,
      itemName: data.itemName.trim(),
      description: data.description ? data.description.trim() : '',
      image: imageData,
      price: pricing.price,
      costPrice: pricing.costPrice,
      offerPrice: pricing.offerPrice,
      discountType: pricing.discountType,
      discountValue: pricing.discountValue,
      sellingPrice: pricing.sellingPrice,
      foodType: data.foodType || 'veg',
      availability: data.availability || 'available',
      preparationTime: Number(data.preparationTime) || 15,
      popular: data.popular === 'true' || data.popular === true,
      recommended: data.recommended === 'true' || data.recommended === true,
      isWaterItem,
      displayOrder: Number(data.displayOrder) || 0,
    });
  } catch (createErr) {
    if (newlyUploadedImage?.public_id) {
      await deleteImageFromCloudinary(newlyUploadedImage.public_id, newlyUploadedImage.resource_type);
    }
    throw createErr;
  }

  return await MenuItem.findById(item._id).populate('categoryId', 'categoryName isActive');
};

export const updateMenuItemService = async (restaurantId, itemId, data, imageFile) => {
  const item = await MenuItem.findOne({ _id: itemId, restaurantId });
  if (!item) {
    const error = new Error('Menu item not found.');
    error.statusCode = 404;
    throw error;
  }

  if (data.categoryId && data.categoryId !== item.categoryId.toString()) {
    const category = await Category.findOne({ _id: data.categoryId, restaurantId });
    if (!category) {
      const error = new Error('Selected category is invalid.');
      error.statusCode = 400;
      throw error;
    }
    item.categoryId = data.categoryId;
  }

  if (data.itemName) item.itemName = data.itemName.trim();
  if (data.description !== undefined) item.description = data.description.trim();

  // Pricing, Cost Price & Offer Price
  const price = data.price !== undefined ? Number(data.price) : item.price;
  const nextCostPrice = data.costPrice !== undefined ? data.costPrice : item.costPrice;
  const nextOfferPrice = data.offerPrice !== undefined ? data.offerPrice : item.offerPrice;
  const discountType = data.discountType !== undefined ? data.discountType : item.discountType;
  const discountValue = data.discountValue !== undefined ? Number(data.discountValue) : item.discountValue;

  const pricing = resolveMenuPricing(price, {
    costPrice: nextCostPrice,
    offerPrice: nextOfferPrice,
    discountType,
    discountValue,
  });

  item.price = pricing.price;
  item.costPrice = pricing.costPrice;
  item.offerPrice = pricing.offerPrice;
  item.discountType = pricing.discountType;
  item.discountValue = pricing.discountValue;
  item.sellingPrice = pricing.sellingPrice;

  if (data.foodType) item.foodType = data.foodType;
  if (data.availability) item.availability = data.availability;
  if (data.preparationTime !== undefined) item.preparationTime = Number(data.preparationTime);
  if (data.popular !== undefined) item.popular = data.popular === 'true' || data.popular === true;
  if (data.recommended !== undefined) item.recommended = data.recommended === 'true' || data.recommended === true;
  if (data.isWaterItem !== undefined) {
    const isWater = data.isWaterItem === 'true' || data.isWaterItem === true;
    if (isWater) {
      // Enforce single water item: clear any previous item for this restaurant
      await MenuItem.updateMany(
        { restaurantId, _id: { $ne: item._id }, isWaterItem: true },
        { $set: { isWaterItem: false } }
      );
      item.isWaterItem = true;
    } else {
      item.isWaterItem = false;
    }
  }
  if (data.displayOrder !== undefined) item.displayOrder = Number(data.displayOrder);

  // Handle image replace/delete safely: upload new -> save DB -> delete old
  const oldPublicId = item.image?.public_id || '';
  const oldResourceType = item.image?.resource_type || 'image';
  let newlyUploadedImage = null;
  let shouldDeleteOldImage = false;

  if (imageFile) {
    const uploaded = await uploadImageToCloudinary(imageFile, 'craviti/menu');
    if (uploaded) {
      newlyUploadedImage = uploaded;
      item.image = normalizeImage(uploaded);
      shouldDeleteOldImage = Boolean(oldPublicId);
    }
  } else if (data.removeImage === 'true' || data.removeImage === true) {
    item.image = normalizeImage(null);
    shouldDeleteOldImage = Boolean(oldPublicId);
  } else if (data.image !== undefined) {
    item.image = normalizeImage(data.image);
  } else if (item.image) {
    item.image = normalizeImage(item.image);
  }

  try {
    await item.save();
  } catch (saveErr) {
    if (newlyUploadedImage?.public_id) {
      await deleteImageFromCloudinary(newlyUploadedImage.public_id, newlyUploadedImage.resource_type);
    }
    throw saveErr;
  }

  if (shouldDeleteOldImage && oldPublicId) {
    await deleteImageFromCloudinary(oldPublicId, oldResourceType);
  }

  return await MenuItem.findById(item._id).populate('categoryId', 'categoryName isActive');
};

export const deleteMenuItemService = async (restaurantId, itemId) => {
  const item = await MenuItem.findOne({ _id: itemId, restaurantId, isDeleted: { $ne: true } });
  if (!item) {
    const error = new Error('Menu item not found.');
    error.statusCode = 404;
    throw error;
  }

  // Soft delete standard (Standard 22)
  item.isDeleted = true;
  item.deletedAt = new Date();
  await item.save();

  return { id: itemId, message: 'Menu item deleted successfully.' };
};

export const duplicateMenuItemService = async (restaurantId, itemId) => {
  const item = await MenuItem.findOne({ _id: itemId, restaurantId });
  if (!item) {
    const error = new Error('Menu item not found.');
    error.statusCode = 404;
    throw error;
  }

  const duplicated = await MenuItem.create({
    restaurantId,
    categoryId: item.categoryId,
    itemName: `${item.itemName} (Copy)`,
    description: item.description,
    image: item.image,
    price: item.price,
    costPrice: item.costPrice || 0,
    offerPrice: item.offerPrice ?? null,
    discountType: item.discountType,
    discountValue: item.discountValue,
    sellingPrice: item.sellingPrice,
    foodType: item.foodType,
    availability: item.availability,
    preparationTime: item.preparationTime,
    popular: false,
    recommended: false,
    isWaterItem: false,
    displayOrder: (item.displayOrder || 0) + 1,
  });

  return await MenuItem.findById(duplicated._id).populate('categoryId', 'categoryName isActive');
};

export const toggleItemAvailabilityService = async (restaurantId, itemId) => {
  const item = await MenuItem.findOne({ _id: itemId, restaurantId });
  if (!item) {
    const error = new Error('Menu item not found.');
    error.statusCode = 404;
    throw error;
  }

  item.availability = item.availability === 'available' ? 'out_of_stock' : 'available';
  await item.save();

  return await MenuItem.findById(item._id).populate('categoryId', 'categoryName isActive');
};

