const RAZORPAY_SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loadPromise = null;

/**
 * Loads Razorpay Checkout SDK strictly for Craviti subscription payments.
 * Reuses the preloaded window.Razorpay instance when already available.
 */
export const loadRazorpayCheckout = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Online checkout is only available in the browser.'));
  }

  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      const checkTimer = setInterval(() => {
        if (window.Razorpay) {
          clearInterval(checkTimer);
          resolve(window.Razorpay);
        }
      }, 100);
      setTimeout(() => {
        clearInterval(checkTimer);
        if (window.Razorpay) {
          resolve(window.Razorpay);
        } else {
          loadPromise = null;
          reject(new Error('Payment gateway script timed out. Please refresh and try again.'));
        }
      }, 10000);
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve(window.Razorpay);
      } else {
        loadPromise = null;
        reject(new Error('Payment gateway failed to initialize.'));
      }
    };
    script.onerror = () => {
      loadPromise = null;
      reject(new Error('Unable to load payment gateway. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
};
