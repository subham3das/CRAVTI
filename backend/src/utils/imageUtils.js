/**
 * Shared Image Utilities for Craviti Backend.
 * Stores full Cloudinary metadata alongside `url` for backward compatibility.
 */

export const normalizeImage = (image) => {
  const empty = {
    url: '',
    secure_url: '',
    public_id: '',
    format: '',
    width: null,
    height: null,
    resource_type: 'image',
    folder: '',
  };

  if (!image) {
    return empty;
  }

  if (typeof image === 'string') {
    const trimmed = image.trim();
    return { ...empty, url: trimmed, secure_url: trimmed };
  }

  if (typeof image === 'object') {
    const rawUrl = image.secure_url ?? image.url ?? '';
    const cleanUrl = typeof rawUrl === 'string' ? rawUrl.trim() : String(rawUrl || '').trim();
    const rawPid = image.public_id ?? '';
    const cleanPid = typeof rawPid === 'string' ? rawPid.trim() : String(rawPid || '').trim();

    return {
      url: cleanUrl,
      secure_url: cleanUrl,
      public_id: cleanPid,
      format: typeof image.format === 'string' ? image.format.trim() : '',
      width: Number.isFinite(Number(image.width)) && Number(image.width) > 0 ? Number(image.width) : null,
      height: Number.isFinite(Number(image.height)) && Number(image.height) > 0 ? Number(image.height) : null,
      resource_type: typeof image.resource_type === 'string' && image.resource_type.trim()
        ? image.resource_type.trim()
        : 'image',
      folder: typeof image.folder === 'string' ? image.folder.trim() : '',
    };
  }

  return empty;
};

/**
 * Extracts a safe string image URL (preferring secure_url).
 */
export const getImageUrl = (image, placeholder = '') => {
  if (!image) return placeholder;
  if (typeof image === 'string') {
    const trimmed = image.trim();
    return trimmed || placeholder;
  }
  if (typeof image === 'object') {
    const candidate = image.secure_url || image.url;
    if (candidate && typeof candidate === 'string') {
      const trimmed = candidate.trim();
      return trimmed || placeholder;
    }
  }
  return placeholder;
};

export default {
  normalizeImage,
  getImageUrl,
};
