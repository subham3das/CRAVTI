import appEnv from '../../../config/env.js';

export const env = Object.freeze({
  API_URL: appEnv.API_BASE_URL,
  WEBSITE_URL:
    typeof window !== 'undefined' ? window.location.origin : appEnv.WEBSITE_URL,
  SUPPORT_EMAIL: appEnv.SUPPORT_EMAIL || 'support@craviti.com',
  COMPANY_NAME: appEnv.APP_NAME || 'Craviti',
  PHONE: '+91 (800) 272-8484',
  APP_URL: '/restaurant',
  ADMIN_URL: '/admin',
  SOCKET_URL: appEnv.SOCKET_URL,
  POS_DOWNLOAD_URL: appEnv.POS_DOWNLOAD_URL,
  POS_VERSION: appEnv.POS_VERSION,
  POS_SIZE: appEnv.POS_SIZE,
  POS_RELEASE_DATE: appEnv.POS_RELEASE_DATE,
});

export default env;
