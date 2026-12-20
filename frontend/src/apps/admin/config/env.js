import appEnv from '../../../config/env.js';

export const env = Object.freeze({
  API_BASE_URL: appEnv.API_BASE_URL,
  SOCKET_URL: appEnv.SOCKET_URL,
  APP_NAME: 'Craviti Admin',
  APP_ENV: appEnv.APP_ENV,
  IS_PRODUCTION: appEnv.IS_PRODUCTION,
  SUPPORT_EMAIL: 'admin@craviti.com',
  RESTAURANT_URL: '/restaurant',
});

export default env;
