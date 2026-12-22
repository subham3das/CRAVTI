import { cloudinary, cloudinaryIpv4Agent, isCloudinaryConfigured } from '../config/cloudinary.js';
import fs from 'fs';
import path from 'path';

const UPLOAD_TIMEOUT_MS = 60000;

const formatCloudinaryResult = (result, folder) => ({
  url: result.secure_url,
  secure_url: result.secure_url,
  public_id: result.public_id,
  format: result.format || '',
  width: typeof result.width === 'number' ? result.width : null,
  height: typeof result.height === 'number' ? result.height : null,
  resource_type: result.resource_type || 'image',
  folder: result.folder || folder,
});

const uploadBufferToCloudinary = (buffer, options) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) return reject(error);
      if (!result || !result.secure_url) {
        return reject(new Error('Cloudinary did not return a secure URL.'));
      }
      return resolve(result);
    });
    stream.end(buffer);
  });

const isTransientUploadError = (error) => {
  const code = error?.code || error?.error?.code || '';
  const name = error?.name || error?.error?.name || '';
  const httpCode = error?.http_code || error?.error?.http_code || 0;
  return (
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'EAI_AGAIN' ||
    name === 'TimeoutError' ||
    httpCode === 499 ||
    httpCode === 502 ||
    httpCode === 503 ||
    httpCode === 504
  );
};

const runSingleUpload = (file, options) => {
  if (file.buffer && Buffer.isBuffer(file.buffer)) {
    return uploadBufferToCloudinary(file.buffer, options);
  }
  if (file.path) {
    return cloudinary.uploader.upload(file.path, options);
  }
  const err = new Error('Invalid uploaded file payload.');
  err.statusCode = 400;
  throw err;
};

/**
 * Uploads a Multer file (memory buffer or temp disk path) directly to Cloudinary.
 * Retries once on transient network timeouts. Never falls back silently to local disk.
 */
export const uploadImageToCloudinary = async (
  file,
  folder = 'craviti/restaurants',
  { resourceType = 'image' } = {}
) => {
  if (!file) return null;

  if (!isCloudinaryConfigured()) {
    const err = new Error('Image storage (Cloudinary) is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const options = {
    folder,
    resource_type: resourceType,
    timeout: UPLOAD_TIMEOUT_MS,
    agent: cloudinaryIpv4Agent,
  };

  try {
    let result;
    try {
      result = await runSingleUpload(file, options);
    } catch (firstErr) {
      if (!isTransientUploadError(firstErr)) throw firstErr;
      result = await runSingleUpload(file, options);
    }

    if (file.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }

    if (!result?.secure_url) {
      const err = new Error('Image upload failed: missing secure URL from Cloudinary.');
      err.statusCode = 502;
      throw err;
    }

    return formatCloudinaryResult(result, folder);
  } catch (error) {
    if (file.path && fs.existsSync(file.path)) {
      try {
        fs.unlinkSync(file.path);
      } catch {
        // ignore temp cleanup error
      }
    }
    const statusCode = error?.statusCode || (error?.http_code >= 400 && error?.http_code < 500 ? error.http_code : 502);
    const wrapped = new Error(`Image upload failed: ${error?.message || 'Cloudinary error'}`);
    wrapped.statusCode = statusCode;
    throw wrapped;
  }
};

/**
 * Deletes an asset from Cloudinary (and cleans up legacy local_ temp files if present).
 */
export const deleteImageFromCloudinary = async (publicId, resourceType = 'image') => {
  if (!publicId || typeof publicId !== 'string') return;

  if (publicId.startsWith('local_')) {
    try {
      const parts = publicId.split('_');
      const filename = parts.slice(2).join('_');
      if (filename) {
        const localPath = path.join(process.cwd(), 'src/uploads', filename);
        if (fs.existsSync(localPath)) {
          fs.unlinkSync(localPath);
        }
      }
    } catch {
      // ignore legacy local cleanup failure
    }
    return;
  }

  if (!isCloudinaryConfigured()) return;

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      agent: cloudinaryIpv4Agent,
    });
  } catch (error) {
    console.warn(`⚠️ Cloudinary asset deletion warning (${publicId}): ${error.message}`);
  }
};
