import dns from 'node:dns';
import net from 'node:net';
import https from 'node:https';
import { v2 as cloudinary } from 'cloudinary';
import env from './env.js';

// Prevent Node 20 Happy Eyeballs (NAT64/IPv6) ETIMEDOUT against api.cloudinary.com
dns.setDefaultResultOrder('ipv4first');
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false);
}

export const cloudinaryIpv4Agent = new https.Agent({
  family: 4,
  keepAlive: false,
});

export const isCloudinaryConfigured = () => {
  const name = env.CLOUDINARY_CLOUD_NAME;
  const key = env.CLOUDINARY_API_KEY;
  const secret = env.CLOUDINARY_API_SECRET;

  return Boolean(
    name &&
      key &&
      secret &&
      name !== 'YOUR_CLOUDINARY_CLOUD_NAME' &&
      key !== 'YOUR_CLOUDINARY_API_KEY' &&
      secret !== 'YOUR_CLOUDINARY_API_SECRET'
  );
};

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  console.log('✅ Cloudinary initialized with production credentials.');
} else {
  console.warn('⚠️ Cloudinary credentials are missing or invalid.');
}

export { cloudinary };
