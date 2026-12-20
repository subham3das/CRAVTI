/**
 * CRAVITI Knowledgebase Articles
 * Covers all 15 operational categories for Restaurant Help Center
 */

export const HELP_CATEGORIES = [
  { id: 'all', label: 'All Topics', icon: '🔍' },
  { id: 'getting_started', label: 'Getting Started', icon: '🚀' },
  { id: 'menu', label: 'Menu', icon: '📖' },
  { id: 'orders', label: 'Orders', icon: '🛍️' },
  { id: 'qr_codes', label: 'QR Codes', icon: '📱' },
  { id: 'tables', label: 'Tables', icon: '🪑' },
  { id: 'payments', label: 'Payments', icon: '💳' },
  { id: 'subscription', label: 'Subscription', icon: '⚡' },
  { id: 'manual_billing', label: 'Manual Billing', icon: '🧾' },
  { id: 'receipts', label: 'Receipts', icon: '🖨️' },
  { id: 'analytics', label: 'Analytics', icon: '📊' },
  { id: 'notifications', label: 'Notifications', icon: '🔔' },
  { id: 'profile', label: 'Restaurant Profile', icon: '🏪' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
  { id: 'technical', label: 'Technical Issues', icon: '🛠️' },
  { id: 'general', label: 'General', icon: '💡' },
];

export const HELP_ARTICLES = [
  // 1. Getting Started
  {
    id: 'gs-1',
    category: 'getting_started',
    title: 'How to Complete Your Restaurant Onboarding & Go Live',
    readingTime: '3 min read',
    problem: 'Restaurant panel is newly created but menu and QR ordering are not live for customers yet.',
    cause: 'Initial profile details, bank payout details, or table layout setup have not been completed.',
    solution: [
      'Navigate to "Restaurant Profile" in the left sidebar and ensure your restaurant name, address, and phone number are saved.',
      'Go to "Tables & QR" -> "Tables" and click "+ Add Table" or use "Bulk Add" to create your dining floor layout.',
      'Go to "Menu" -> "Categories" and create at least one category (e.g., Starters, Main Course).',
      'Add your menu items with pricing and food type (Veg/Non-Veg).',
      'Print your table QR codes from "QR Codes" page and place them on customer tables.',
    ],
    relatedArticles: ['How to Generate & Print High-Resolution Table QR Codes', 'Configuring Bank Payout Details via Razorpay Route'],
    keywords: ['onboarding', 'setup', 'start', 'first time', 'go live', 'launch'],
  },
  {
    id: 'gs-2',
    category: 'getting_started',
    title: 'Understanding Craviti Zero-Commission Architecture',
    readingTime: '2 min read',
    problem: 'Confusion regarding whether Craviti deducts commission fees on customer dining payments.',
    cause: 'Many third-party food delivery aggregators take 20-30% cuts on every order.',
    solution: [
      'Craviti charges a fixed yearly software subscription of ₹699 / Year only.',
      'All customer dining payments are routed directly to your linked bank account via Razorpay Route.',
      'Craviti charges 0% transaction commission on your food sales.',
      'You receive your full bill amounts directly without platform middleman deductions.',
    ],
    relatedArticles: ['How the ₹699 Yearly Subscription Works', 'Razorpay Route Settlement Schedule'],
    keywords: ['commission', 'zero commission', 'pricing', 'charges', 'fees', '699'],
  },

  // 2. Menu
  {
    id: 'menu-1',
    category: 'menu',
    title: 'How to Add, Edit, or Temporarily Mark Menu Items as Sold Out',
    readingTime: '2 min read',
    problem: 'A dish is out of stock in the kitchen, but customers are still attempting to order it via QR.',
    cause: 'The item availability toggle has not been turned off in the Menu Management dashboard.',
    solution: [
      'Open "Menu" -> "Menu Items" from your restaurant dashboard sidebar.',
      'Locate the item using the search bar or category filters.',
      'Toggle the green switch next to the item name to turn it OFF (gray).',
      'The item will instantly reflect as "Sold Out" on all customer QR menus in real-time without reloading.',
      'When your kitchen restocks ingredients, simply toggle the switch back ON.',
    ],
    relatedArticles: ['Setting Up Water Bottle Menu Item for Automated Requests', 'Bulk Price Updates on Menu Items'],
    keywords: ['menu', 'sold out', 'out of stock', 'toggle', 'disable item', 'edit price'],
  },
  {
    id: 'menu-2',
    category: 'menu',
    title: 'Configuring the Official Water Bottle Menu Item',
    readingTime: '3 min read',
    problem: 'Customer clicks "Request Water" on their phone, but the price is missing or shows free bottle.',
    cause: 'No menu item has been designated with the "Water Item" flag in your menu list.',
    solution: [
      'Navigate to "Menu" -> "Menu Items".',
      'Click "+ Add Item" or click "Edit" on your existing Water Bottle listing (e.g. "Mineral Water 1L").',
      'Enter your restaurant\'s official price (e.g. ₹20).',
      'Check the box: "☑ Use this item as Water Bottle".',
      'Click Save. Only ONE item can be marked as the water bottle; our system enforces single-item validation automatically.',
      'When dining customers click "Request Water" and staff accepts, this exact item and price appends cleanly to their live bill.',
    ],
    relatedArticles: ['How Customer Water Requests Work in Live Orders', 'How to Add, Edit, or Temporarily Mark Menu Items as Sold Out'],
    keywords: ['water', 'water bottle', 'water item', 'pricing', 'request water', 'beverages'],
  },

  // 3. Orders
  {
    id: 'orders-1',
    category: 'orders',
    title: 'Managing Incoming Live QR Orders & Kitchen Workflow',
    readingTime: '3 min read',
    problem: 'Staff is unsure how to progress a customer order through kitchen preparation and food service.',
    cause: 'Unfamiliarity with the 4-stage live order status pipeline (Placed -> Accepted -> Served -> Completed).',
    solution: [
      'Open the "Orders" page from your restaurant sidebar to view all active table cards.',
      'When a customer scans QR and places an order, an audible chime sounds and the order appears under "Placed".',
      'Click "Accept Order" to acknowledge receipt and notify the customer that kitchen prep has started.',
      'Once the chef finishes cooking and the server takes food to the table, click "Mark as Served".',
      'When the customer finishes dining and pays the bill, the order automatically transitions to "Completed".',
    ],
    relatedArticles: ['How to Handle "Add More" Customer Orders', 'Printing KOT & Thermal Kitchen Slips'],
    keywords: ['orders', 'live orders', 'placed', 'accepted', 'served', 'completed', 'kitchen'],
  },
  {
    id: 'orders-2',
    category: 'orders',
    title: 'Handling Customer "Add More" Food Requests on the Same Bill',
    readingTime: '2 min read',
    problem: 'Customer wants to order additional dishes mid-meal without creating a separate bill or order ID.',
    cause: 'Customer pressed "Add More" on their live order screen to order extra naan or desserts.',
    solution: [
      'Craviti automatically maintains the same Order ID and session for the table.',
      'Newly appended items will appear on your Orders dashboard tagged with a clear "+ New Item" indicator.',
      'Your existing bill subtotal updates dynamically in real-time.',
      'Kitchen only receives tickets for the newly added items, preventing duplicate preparation of previous food.',
    ],
    relatedArticles: ['Managing Incoming Live QR Orders & Kitchen Workflow', 'Split Payments and Manual Cash Settlements'],
    keywords: ['add more', 'repeat order', 'extra items', 'same bill', 'single order'],
  },

  // 4. QR Codes
  {
    id: 'qr-1',
    category: 'qr_codes',
    title: 'How to Generate & Print High-Resolution Table QR Codes',
    readingTime: '2 min read',
    problem: 'QR codes printed on paper are blurry, difficult to scan, or need table stand replacements.',
    cause: 'Low print resolution or wrong QR download format.',
    solution: [
      'Go to "Tables & QR" -> "QR Codes" from the sidebar.',
      'View individual table QR codes or click "Download All QR Codes (ZIP)" for bulk printing.',
      'You can also preview each table stand mockup using the "Preview Stand" button.',
      'Use high-resolution 300 DPI print mode or laminated acrylic table tents for maximum durability.',
      'Every QR contains a secure cryptographic token tied directly to that specific table number.',
    ],
    relatedArticles: ['Regenerating QR Tokens if a Table Stand is Compromised', 'Adding Tables to Your Floor Plan'],
    keywords: ['qr code', 'scan', 'print qr', 'acrylic stand', 'table qr', 'download zip'],
  },

  // 5. Tables
  {
    id: 'tables-1',
    category: 'tables',
    title: 'Adding, Editing, and Organizing Dining Floor Tables',
    readingTime: '2 min read',
    problem: 'Need to add new tables for an outdoor patio or update seat capacity.',
    cause: 'Restaurant floor expansion or layout reconfiguration.',
    solution: [
      'Navigate to "Tables & QR" -> "Tables".',
      'Click "+ Add Table" to create a single table with number, seating capacity, and section (AC/Non-AC/Outdoor).',
      'Or click "Bulk Add" to create Table 1 through Table 25 in one click.',
      'Click the 3 dots menu on any table to edit seating capacity or toggle availability.',
      'Deleting a table is prevented while it has an active dining session to protect billing integrity.',
    ],
    relatedArticles: ['How to Generate & Print High-Resolution Table QR Codes', 'Live Floor Occupancy Tracking'],
    keywords: ['tables', 'capacity', 'seats', 'floor layout', 'sections', 'bulk add'],
  },

  // 6. Payments
  {
    id: 'payments-1',
    category: 'payments',
    title: 'Configuring Bank Payout Details via Razorpay Route',
    readingTime: '3 min read',
    problem: 'Online customer payments are disabled or show "Payment Gateway Not Configured".',
    cause: 'Restaurant linked account details (Account Number, IFSC, Business Name) are missing or unverified.',
    solution: [
      'Go to "Payments" -> "Bank & Payout Details" in your restaurant panel.',
      'Enter your registered business legal name, bank account number, and IFSC code.',
      'Upload a cancelled cheque or bank statement image for verification.',
      'Click "Submit for Verification". Once verified, Razorpay Route transfers customer payments directly to your bank account.',
      'You can monitor all settled payouts under the "Finance" -> "Settlements" tab.',
    ],
    relatedArticles: ['Razorpay Route Settlement Schedule & T+1 Timelines', 'Handling Failed Online Customer Payments'],
    keywords: ['bank', 'payout', 'razorpay', 'route', 'ifsc', 'account number', 'settlement'],
  },
  {
    id: 'payments-2',
    category: 'payments',
    title: 'Razorpay Route Settlement Schedule & Timelines',
    readingTime: '2 min read',
    problem: 'Customer paid via UPI at table, but money has not yet appeared in your bank account.',
    cause: 'Banking settlement cycles operate on standard T+1 working day schedule for merchant payouts.',
    solution: [
      'Transactions captured today are processed and disbursed to your linked bank account by the next business banking day (T+1).',
      'Bank holidays and Sundays may delay bank credit to the following Monday morning.',
      'Check "Finance" -> "Settlements" to view the exact UTR transaction reference number for any batch.',
      'If a payout shows "Processed" with a UTR number, your bank has received the funds.',
    ],
    relatedArticles: ['Configuring Bank Payout Details via Razorpay Route', 'Split Payments and Manual Cash Settlements'],
    keywords: ['settlement time', 't+1', 'bank transfer', 'utr', 'payout delay', 'razorpay route'],
  },

  // 7. Subscription
  {
    id: 'sub-1',
    category: 'subscription',
    title: 'How the ₹699 Yearly Subscription Works & Renewal Process',
    readingTime: '2 min read',
    problem: 'Restaurant receives an alert that your subscription is nearing expiration or needs renewal.',
    cause: 'Yearly subscription period (365 days) is within 7 days of expiration.',
    solution: [
      'Go to "Subscription" in your restaurant panel.',
      'Review your active plan details (Craviti Pro - ₹699/Year).',
      'Click "Renew Subscription" to pay securely via Razorpay.',
      'Upon payment completion, your expiry date automatically extends by 365 days.',
      'Your GST invoice and payment receipt are instantly available for download under "Invoices".',
    ],
    relatedArticles: ['Understanding Craviti Zero-Commission Architecture', 'Downloading GST Tax Invoices for Subscription'],
    keywords: ['subscription', 'renew', '699', 'pro plan', 'expiry', 'yearly renewal'],
  },

  // 8. Manual Billing
  {
    id: 'mb-1',
    category: 'manual_billing',
    title: 'Creating Quick POS Walk-in Orders & Takeaway Bills',
    readingTime: '3 min read',
    problem: 'Walk-in customer orders at the counter without scanning a table QR code.',
    cause: 'Need to punch a quick takeaway or counter order directly into the POS system.',
    solution: [
      'Click "+ Manual Bill" on the top right of your Orders page.',
      'Select order type: "Dine-In" (select table) or "Takeaway / Counter".',
      'Search and click menu items to add them to the bill.',
      'Select payment method: Cash, UPI QR, or Card.',
      'Click "Complete & Print Receipt" to instantly generate thermal print slip.',
    ],
    relatedArticles: ['Thermal Printer Configuration & ESC/POS Setup', 'Split Payments and Manual Cash Settlements'],
    keywords: ['pos', 'manual bill', 'walk-in', 'counter order', 'takeaway', 'cash billing'],
  },

  // 9. Receipts
  {
    id: 'receipts-1',
    category: 'receipts',
    title: 'Thermal Printer Setup & ESC/POS 58mm/80mm Printing',
    readingTime: '3 min read',
    problem: 'Receipt print dialog prints blank paper or margins are cut off on thermal printer.',
    cause: 'Incorrect paper size selected in browser print dialog (e.g. A4 instead of 80mm roll).',
    solution: [
      'When clicking "Print Receipt" or "Print KOT", your browser print modal opens.',
      'Under "Destination", select your thermal printer (e.g., TVS, EPSON, or Bluetooth POS Printer).',
      'Under "Paper Size", choose "80mm Roll" or "58mm Roll" (or "Custom: 80mm x 297mm").',
      'Set "Margins" to "None" or "Minimum".',
      'Uncheck "Headers and Footers" to avoid printing browser URL and date stamps.',
      'Click Print. The thermal receipt will cut automatically.',
    ],
    relatedArticles: ['Adding Restaurant Logo and GST Number to Receipts', 'Creating Quick POS Walk-in Orders & Takeaway Bills'],
    keywords: ['thermal printer', 'receipt print', 'kot print', '58mm', '80mm', 'cut margins'],
  },

  // 10. Analytics
  {
    id: 'analytics-1',
    category: 'analytics',
    title: 'Reading Your Restaurant Analytics & Peak Hour Trends',
    readingTime: '3 min read',
    problem: 'Owner wants to understand best-selling dishes and busiest dining hours.',
    cause: 'Need data insights to optimize kitchen prep and staff scheduling.',
    solution: [
      'Open "Analytics" from the sidebar.',
      'Toggle the date range: "Today", "Last 7 Days", "Last 30 Days", or "Custom Date".',
      'Review the "Sales Breakdown" card to see revenue split between UPI, Cash, and Card.',
      'Check the "Peak Hours Heatmap" to identify rush periods between lunch (1 PM - 3 PM) and dinner (8 PM - 11 PM).',
      'Examine the "Top 5 Best-Selling Dishes" to identify high-margin favorites.',
    ],
    relatedArticles: ['Exporting Sales Reports to Excel & CSV', 'Managing Incoming Live QR Orders & Kitchen Workflow'],
    keywords: ['analytics', 'sales report', 'peak hours', 'best selling', 'revenue trends', 'insights'],
  },

  // 11. Notifications
  {
    id: 'notif-1',
    category: 'notifications',
    title: 'Configuring Sound Chimes for New Orders & Waiter Calls',
    readingTime: '2 min read',
    problem: 'Audio alert does not chime when customers place orders or call waiter.',
    cause: 'Browser autoplay policy blocks sound until the user interacts with the page once.',
    solution: [
      'Modern web browsers (Chrome, Safari, Edge) block audio by default on unopened tabs.',
      'Click anywhere inside your restaurant dashboard after opening it in the morning.',
      'Ensure the sound toggle (🔊) in your top navigation bar is unmuted.',
      'Check browser permissions: Click the padlock icon next to the URL -> ensure "Sound" is set to "Allow".',
      'Test your speakers with your computer volume at 50% or higher.',
    ],
    relatedArticles: ['Managing Incoming Live QR Orders & Kitchen Workflow', 'How to Handle Waiter Call Requests'],
    keywords: ['sound', 'audio chime', 'bell alert', 'sound notification', 'browser autoplay', 'sound blocked'],
  },

  // 12. Restaurant Profile
  {
    id: 'profile-1',
    category: 'profile',
    title: 'Updating Restaurant Logo, Operating Hours, and Contact Info',
    readingTime: '2 min read',
    problem: 'Customer QR menu displays old contact number or outdated closing hours.',
    cause: 'Profile information has not been updated in Restaurant Profile settings.',
    solution: [
      'Go to "Restaurant Profile" from the sidebar.',
      'Upload your restaurant brand logo (recommended size: 500x500 PNG or SVG).',
      'Update opening and closing hours for each day of the week.',
      'Ensure your WhatsApp number and dining address with PIN code are accurate.',
      'Click "Save Profile Changes". The customer QR menu header updates immediately.',
    ],
    relatedArticles: ['Adding Restaurant Logo and GST Number to Receipts', 'How to Complete Your Restaurant Onboarding & Go Live'],
    keywords: ['profile', 'logo', 'opening hours', 'phone number', 'address', 'store info'],
  },

  // 13. Settings
  {
    id: 'settings-1',
    category: 'settings',
    title: 'Configuring GST Rates, Service Charges, and Floor Preferences',
    readingTime: '3 min read',
    problem: 'Need to add 5% restaurant GST and optional 5% service charge to customer bills.',
    cause: 'Tax settings are disabled or default percentages need adjustment.',
    solution: [
      'Navigate to "Settings" in the restaurant sidebar.',
      'Under "Tax & Billing Configuration", toggle "Enable GST Calculation" ON.',
      'Enter your GST percentage (standard for restaurants is 5% - 2.5% CGST + 2.5% SGST).',
      'Enter your 15-character GSTIN number so it appears on all customer tax invoices.',
      'Optionally toggle "Service Charge" ON or OFF according to your restaurant policy.',
      'Click "Save Settings". All subsequent orders calculate exact tax amounts.',
    ],
    relatedArticles: ['Thermal Printer Setup & ESC/POS 58mm/80mm Printing', 'Configuring Bank Payout Details via Razorpay Route'],
    keywords: ['gst', 'tax', 'service charge', 'gstin', 'billing settings', 'cgst', 'sgst'],
  },

  // 14. Technical Issues
  {
    id: 'tech-1',
    category: 'technical',
    title: 'Troubleshooting Real-Time Live Order WebSocket Disconnections',
    readingTime: '2 min read',
    problem: 'Dashboard shows "Reconnecting to live server..." or orders require manual page refresh.',
    cause: 'Unstable restaurant Wi-Fi network or firewall blocking WebSocket connections.',
    solution: [
      'Check the live connection indicator in your top bar (should show green "Connected").',
      'If it shows yellow or red, ensure your restaurant device has an active internet connection.',
      'If using public guest Wi-Fi, switch to your private manager Wi-Fi or 4G/5G mobile hotspot.',
      'Clear your browser cache (Ctrl + Shift + R on Windows, Cmd + Shift + R on Mac).',
      'If the issue persists, raise a technical support ticket directly from Tab 3.',
    ],
    relatedArticles: ['Configuring Sound Chimes for New Orders & Waiter Calls', 'Configuring the Official Water Bottle Menu Item'],
    keywords: ['websocket', 'socket disconnected', 'realtime', 'offline', 'reconnecting', 'live sync'],
  },

  // 15. General
  {
    id: 'gen-1',
    category: 'general',
    title: 'Best Practices for Fast Table Turnover with Craviti QR',
    readingTime: '3 min read',
    problem: 'How to maximize dining room revenue during peak weekend hours.',
    cause: 'Manual waiter order-taking slows down table turnover by 15-20 minutes per party.',
    solution: [
      'Encourage customers to scan the table QR as soon as they sit down.',
      'Place eye-level QR tent cards on each table with a friendly callout: "Scan to Order & Pay Instantly".',
      'Ensure high-demand appetizers and chef specials are highlighted at the top of your menu.',
      'Keep your water bottle item configured so customers can request hydration without flagging down staff.',
      'Allow customers to pay via UPI on their phone to eliminate the wait for counter bill delivery.',
    ],
    relatedArticles: ['How to Generate & Print High-Resolution Table QR Codes', 'Configuring the Official Water Bottle Menu Item'],
    keywords: ['best practices', 'table turnover', 'fast service', 'revenue boost', 'dining tips'],
  },
];
