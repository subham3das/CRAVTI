import { LegalDocument } from '../types';

export const LEGAL_DOCS: Record<string, LegalDocument> = {
  'privacy-policy': {
    title: 'Privacy Policy',
    slug: 'privacy-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'This Privacy Policy describes how Craviti Technologies Private Limited ("Craviti", "we", "us", or "our") collects, uses, shares, and protects the personal information of restaurant merchants, operating staff, and dining patrons who interact with our contactless ordering platform.',
    sections: [
      {
        id: 'information-we-collect',
        title: '1. Information We Collect',
        content: `
We collect information directly from you when you register a restaurant account, visit our public website, or scan a table QR code to place a dining order.

**A. Merchant Information:**
- Business Details: Restaurant trade name, registered corporate name, GSTIN, FSSAI license number, registered business address, and operational phone numbers.
- Account Credentials: Authorized email addresses, encrypted passwords, and RBAC staff credentials.

**B. Dining Patron (Customer) Information:**
- Order Details: Selected menu items, table number identifier, dietary modifications, order timestamps, and invoice amounts.
- Contact Details: Optional customer name, phone number, and email address provided for digital receipt delivery.
- Payment Record Metadata: The payment mode recorded by the restaurant at the counter (Cash, UPI, or Card) and receipt status.
        `,
      },
      {
        id: 'payment-information',
        title: '2. Order Billing & Record Security',
        content: `
Customers pay directly at the restaurant counter using Cash, UPI, or Card. Craviti records only the billing summary and payment status marked by restaurant staff.

**Information Recorded for Billing & Receipts:**
- Customer Name (optional)
- Phone Number (optional for digital receipt delivery)
- Order Details & Itemized Breakdown
- Restaurant ID & Merchant Name
- Table Number Identifier
- Bill Amount, Taxes & Service Charge
- Payment Mode Recorded at Counter (Cash, UPI, or Card)
- Tax Invoice Number & Timestamp

**Zero Credential Storage Policy:**
Craviti does **NOT** collect or store:
- Credit or Debit Card Numbers (PAN)
- Card Verification Value (CVV / CVC)
- UPI PIN Numbers
- Net Banking Passwords
- One-Time Passwords (OTPs)
- Banking Credentials
        `,
      },
      {
        id: 'how-we-use-information',
        title: '3. How We Use Your Information',
        content: `
Craviti uses collected data to execute and optimize our core restaurant operating services:
- Transmitting guest orders instantaneously to kitchen stations and billing counters via real-time WebSockets.
- Recording counter bill payments (Cash, UPI, Card) for daily reconciliation and reports.
- Generating deterministic digital tax invoices and PDF receipts for customers.
- Providing operational analytics, revenue summaries, and peak hour insights for restaurant owners.
- Complying with statutory requirements under the Information Technology Act, 2000 and GST regulations.
        `,
      },
      {
        id: 'data-sharing-and-disclosure',
        title: '4. Data Sharing & Third-Party Infrastructure',
        content: `
We never sell, rent, or monetize your personal or dining data to third-party advertisers. We disclose data solely to trusted infrastructure partners bound by strict confidentiality:
- **Cloud Infrastructure:** MongoDB Atlas and cloud hosting services for secure database persistence.
- **Communication Infrastructure:** Certified email/SMS providers for operational alerts and digital receipt delivery.
- **Legal & Regulatory Authorities:** When mandatory by law, court order, or governmental tax audit.
        `,
      },
      {
        id: 'data-security-retention',
        title: '5. Data Security & Retention',
        content: `
All data in transit is encrypted using TLS 1.3. Data at rest is encrypted using AES-256 standard. We retain merchant operational data for the duration of the active subscription plus 7 years to fulfill statutory taxation record obligations. Customer guest data is retained for 36 months before automated anonymization.
        `,
      },
      {
        id: 'your-privacy-rights',
        title: '6. Your Privacy Rights',
        content: `
Under applicable data protection frameworks, including the Digital Personal Data Protection Act (DPDPA), you have the right to inspect, correct, export, or request deletion of your personal records. To exercise any privacy right, contact our Data Protection Officer at privacy@craviti.com.
        `,
      },
    ],
  },
  'terms-and-conditions': {
    title: 'Terms and Conditions',
    slug: 'terms-and-conditions',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'These Terms and Conditions constitute a legally binding agreement between you and Craviti Technologies Private Limited governing your use of the Craviti software platform, digital menus, and associated services.',
    sections: [
      {
        id: 'acceptance-of-terms',
        title: '1. Acceptance of Terms',
        content: `
By creating an account, accessing our administrative portal, or deploying Craviti QR codes within your establishment, you agree to be bound by these Terms. If you are entering into this agreement on behalf of a restaurant company, you warrant that you have full legal authority to bind that entity.
        `,
      },
      {
        id: 'platform-license-scope',
        title: '2. Platform License & Permitted Use',
        content: `
Craviti grants you a non-exclusive, non-transferable, revocable license to access our cloud-based restaurant operating platform solely for managing table ordering, kitchen operations, billing, and analytics in accordance with your chosen subscription tier. You may not reverse engineer, decompile, scrape, or resell the platform software.
        `,
      },
      {
        id: 'merchant-obligations',
        title: '3. Merchant Responsibilities',
        content: `
Merchants agree to:
- Maintain accurate, current menu item prices, allergen warnings, and availability statuses.
- Fulfill orders placed by patrons in a sanitary, timely manner compliant with all applicable FSSAI standards.
- Safeguard administrative and staff login credentials to prevent unauthorized account access.
- Collect dining bill payments directly from guests at the counter and accurately record payment status in the POS.
        `,
      },
      {
        id: 'payment-processing',
        title: '4. Dining Order Billing & Counter Payments',
        content: `
Craviti operates as a digital ordering, billing, and kitchen management platform.

**Key Terms Governing Dining Bills:**
- **Pay at Counter:** Dining guests browse menus, place orders via QR code, and pay the restaurant directly at the counter using Cash, UPI, or Card.
- **Role of Craviti:** Craviti records order items, calculates applicable GST and service charges, generates digital receipts, and logs the payment mode marked by restaurant staff. Craviti does not hold or transmit customer dining funds.
- **No Card Storage:** Craviti never collects or stores customer card numbers, CVVs, UPI PINs, or banking passwords.
        `,
      },
      {
        id: 'subscription-fees-billing',
        title: '5. Subscriptions & Billing',
        content: `
Platform software subscription fees are billed in advance on a recurring monthly or annual basis. Fees are non-refundable except as explicitly provided in our Refund Policy. Craviti reserves the right to suspend or restrict access to restaurants with accounts overdue beyond 14 business days.
        `,
      },
      {
        id: 'limitation-of-liability',
        title: '6. Limitation of Liability',
        content: `
In no event shall Craviti, its directors, employees, or partners be liable for indirect, punitive, or consequential damages, including loss of restaurant profits, inventory spoilage, or business interruption, exceeding the total platform subscription fees paid by you in the 3 months preceding the claim.
        `,
      },
    ],
  },
  'refund-policy': {
    title: 'Refund Policy',
    slug: 'refund-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'This Refund Policy outlines the conditions under which Craviti issues refunds for software subscriptions and physical QR placards, and explains how dining order refunds are handled directly by restaurants.',
    sections: [
      {
        id: 'subscription-refunds',
        title: '1. Software Subscription Refunds',
        content: `
- **14-Day Free Trial:** No charges are incurred during the 14-day trial period.
- **Annual Subscriptions:** If you cancel an annual plan within 30 days of initial purchase, you are eligible for a full refund minus a 10% administrative provisioning charge. Cancellations after 30 days are credited pro-rata for unused full calendar months.
- **Monthly Subscriptions:** Monthly recurring fees are non-refundable for the active billing cycle once paid, but cancel future recurring renewals immediately.
        `,
      },
      {
        id: 'hardware-placards',
        title: '2. Physical QR Stands & Placards',
        content: `
Custom engraved or printed QR table stands damaged in transit are replaced completely free of charge upon photographic proof provided within 48 hours of courier delivery. Due to custom branding and table serialization, physical placards are non-returnable once printed without defect.
        `,
      },
      {
        id: 'diner-disputes',
        title: '3. Diner Payment & Food Disputes',
        content: `
Because dining payments are made directly at the restaurant counter (Cash, UPI, or Card), all disputes concerning food preparation quality, order fulfillment, preparation delays, incorrect dishes served, or order refunds are handled directly between the guest and the respective restaurant establishment.
        `,
      },
      {
        id: 'customer-refund-processing',
        title: '4. Guest Refund Handling',
        content: `
For orders placed through the Craviti digital ordering interface:
- **Direct Restaurant Resolution:** Since customers pay the restaurant directly at the counter, any refund or bill adjustment is approved and issued directly by the restaurant manager.
- **Updated Records:** Restaurant staff may update the order record and issue a revised invoice or receipt through the Craviti POS.
        `,
      },
      {
        id: 'refund-processing-timeline',
        title: '5. Standard Refund Timelines',
        content: `
Approved software subscription refunds generally take between 5 to 7 business days to reflect on the customer's bank statement, depending on the issuing bank or card network clearance protocols.
        `,
      },
    ],
  },
  'merchant-agreement': {
    title: 'Merchant Service Agreement',
    slug: 'merchant-agreement',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'The definitive agreement between Craviti and hospitality merchants governing commercial terms, platform SLAs, and operational obligations.',
    sections: [
      {
        id: 'commercial-terms',
        title: '1. Commercial Relationship',
        content: `
Craviti provides software-as-a-service infrastructure to empower independent restaurant operators. Craviti is not a restaurant, food delivery aggregator, or food manufacturer.
        `,
      },
      {
        id: 'merchant-billing-records',
        title: '2. Dining Bill Collection & Records',
        content: `
Partner restaurants collect all customer dining payments directly at the counter (Cash, UPI, or Card) and use Craviti to generate GST-ready bills, record payment status, and track daily revenue reports.
- Craviti does not hold merchant dining funds or act as a financial intermediary for guest dining bills.
- Merchants remain solely responsible for statutory tax compliance, GST filing, and FSSAI licensing requirements.
        `,
      },
      {
        id: 'sla-uptime',
        title: '3. Service Level Agreement (SLA)',
        content: `
We commit to a 99.99% monthly platform uptime target for our core guest ordering and kitchen display services, excluding scheduled maintenance announced 48 hours in advance.
        `,
      },
    ],
  },
  'merchant-terms': {
    title: 'Merchant Terms & Service Agreement',
    slug: 'merchant-terms',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Official terms governing restaurant merchant partnerships, counter billing operations, platform SLAs, and software subscriptions.',
    sections: [
      {
        id: 'commercial-terms',
        title: '1. Commercial Relationship',
        content: `
Craviti provides cloud software infrastructure for contactless ordering, kitchen display systems, and revenue reporting. Craviti acts as a technology enabler and does not manufacture food or operate food delivery fleets.
        `,
      },
      {
        id: 'merchant-billing-records',
        title: '2. Dining Bill Collection & Records',
        content: `
Partner restaurants collect all customer dining payments directly at the counter (Cash, UPI, or Card) and use Craviti to generate GST-ready bills, record payment status, and track daily revenue reports.
- Craviti does not hold merchant dining funds or act as a financial intermediary for guest dining bills.
- Merchants remain solely responsible for statutory tax compliance, GST filing, and FSSAI licensing requirements.
        `,
      },
      {
        id: 'sla-uptime',
        title: '3. Service Level Agreement (SLA)',
        content: `
We commit to a 99.99% monthly platform uptime target for our core guest ordering and kitchen display services, excluding scheduled maintenance announced 48 hours in advance.
        `,
      },
    ],
  },
  'payment-policy': {
    title: 'Billing & Payment Policy',
    slug: 'payment-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Policy detailing how dining bills are handled at the counter, zero credential storage, invoicing, and Craviti software subscription billing.',
    sections: [
      {
        id: 'overview-billing',
        title: '1. Pay at Counter Overview',
        content: `
Craviti provides contactless QR menus, live order tracking, GST-ready billing, and digital receipts. Customers place orders from their phones and pay the restaurant directly at the counter.

Craviti does not collect, hold, or store dining guest funds.
        `,
      },
      {
        id: 'payment-methods',
        title: '2. Restaurant-Recorded Payment Methods',
        content: `
After a guest completes payment directly at the restaurant counter, staff mark the bill as paid using one of the supported payment modes:
- **Cash:** Physical currency collected at the counter.
- **UPI:** Direct payment to the restaurant's own UPI app or counter QR code.
- **Card:** Payment collected via the restaurant's own POS card terminal.
        `,
      },
      {
        id: 'payment-security',
        title: '3. Security & Zero Credential Storage',
        content: `
All communication between customer devices, restaurant terminals, and our servers utilizes TLS 1.3 encryption.

**Zero Sensitive Credential Storage Policy:**
Craviti never collects or stores:
- Credit or Debit Card Numbers (PAN)
- Card Verification Value (CVV / CVC)
- UPI PIN Numbers
- Internet Banking Passwords
- One-Time Passwords (OTPs)
- Sensitive Financial or Banking Credentials
        `,
      },
      {
        id: 'subscription-billing',
        title: '4. Software Subscription Billing',
        content: `
Restaurants pay Craviti directly for platform software subscriptions on a monthly, annual, or multi-year billing cycle according to the selected plan. Subscription invoices are generated automatically inside the Restaurant Panel.
        `,
      },
      {
        id: 'invoicing-disputes',
        title: '5. Invoicing & GST Records',
        content: `
Upon marking a bill as paid, Craviti generates a timestamped digital invoice containing itemized menu selections, applicable GST and service charge breakdown, restaurant details, and recorded payment mode.
        `,
      },
      {
        id: 'faq',
        title: '6. Frequently Asked Questions (FAQ)',
        content: `
**Q: How do customers pay for their food?**
Guests scan the table QR code, browse dishes, and place their order from mobile. After dining, they pay directly at the restaurant counter using Cash, UPI, or Card.

**Q: Does Craviti store customer card or UPI details?**
No. Craviti never collects or stores card numbers, CVVs, UPI PINs, banking passwords, or OTPs.

**Q: Which payment modes can staff record?**
Staff can mark any bill as paid using Cash, UPI, or Card directly inside the Restaurant Panel or Desktop POS.

**Q: How are dining refunds handled?**
Since customers pay the restaurant directly at the counter, any refund or bill adjustment is handled directly by the restaurant manager.
        `,
      },
    ],
  },
  'cancellation-policy': {
    title: 'Cancellation Policy',
    slug: 'cancellation-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Details on how to cancel your Craviti restaurant subscription, export your historical records, and deactivate your account cleanly without hidden penalties.',
    sections: [
      {
        id: 'how-to-cancel',
        title: '1. How to Cancel Your Subscription',
        content: `
You can cancel your subscription at any time directly through the Restaurant Settings portal under the "Subscription" tab, or by emailing billing@craviti.com with your restaurant identifier. No phone calls or retention interrogation required.
        `,
      },
      {
        id: 'access-upon-cancellation',
        title: '2. Access Following Cancellation',
        content: `
Upon initiating cancellation, your restaurant remains fully operational until the end of your current paid billing period. Diners can continue to scan QR codes and place orders until that cycle concludes.
        `,
      },
      {
        id: 'data-export-retention',
        title: '3. Data Export & Account Retention',
        content: `
We provide a 30-day grace period following subscription expiration during which you can download complete historical sales reports, menu catalogs, and tax receipts via our Export Center. After 90 days of inactivity, account data is scheduled for secure purging.
        `,
      },
    ],
  },
  'shipping-policy': {
    title: 'Shipping & Delivery Policy',
    slug: 'shipping-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Information on how digital software subscriptions, table QR code placards, and physical onboarding collateral are fulfilled, dispatched, and delivered by Craviti.',
    sections: [
      {
        id: 'digital-services-fulfillment',
        title: '1. Electronic Software Delivery',
        content: `
Craviti is primarily a Software-as-a-Service (SaaS) cloud platform. Access to all purchased digital products, including the Restaurant Dashboard, Digital QR Ordering menus, Kitchen Display Systems, and Business Analytics, is provisioned immediately upon account activation or successful subscription verification. No physical shipping is required to utilize core software services.
        `,
      },
      {
        id: 'physical-qr-stands-shipping',
        title: '2. Physical QR Table Stands & Placards',
        content: `
For hospitality partners requesting physical custom-engraved acrylic or metallic QR table placards, orders are processed and customized within 2 to 3 business days of menu finalization. Shipments are dispatched through reputable domestic courier and express cargo partners (e.g., Blue Dart, Delhivery, DTDC).
        `,
      },
      {
        id: 'delivery-timelines',
        title: '3. Estimated Delivery Timelines',
        content: `
- **Tier 1 & Metro Cities:** 3 to 5 business days from dispatch.
- **Tier 2 & Tier 3 Cities:** 5 to 7 business days from dispatch.
- **Remote / Special Regions (e.g., North-East, Island territories):** 7 to 10 business days from dispatch.
Estimated timelines may be subject to operational courier delays, public holidays, or adverse weather conditions.
        `,
      },
      {
        id: 'order-tracking',
        title: '4. Shipment Tracking',
        content: `
Once physical merchandise or placards are handed over to the courier partner, an automated dispatch notification containing the courier tracking airway bill (AWB) number and live tracking link will be sent to the merchant's registered email address and phone number.
        `,
      },
      {
        id: 'damaged-shipments',
        title: '5. Transit Damages & Replacements',
        content: `
In the rare event that custom table placards or physical collateral arrive damaged, chipped, or defective during courier transit, please report the issue with photographic proof to contactcraviti@gmail.com within 48 hours of delivery receipt. Craviti will re-manufacture and dispatch replacement units at zero additional charge.
        `,
      },
    ],
  },
  'cookie-policy': {
    title: 'Cookie Policy',
    slug: 'cookie-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Explanation of how Craviti uses essential, analytical, and functional cookies to ensure smooth, responsive dining experiences.',
    sections: [
      {
        id: 'what-are-cookies',
        title: '1. What Are Cookies and Local Storage',
        content: `
Cookies and browser LocalStorage are small data files stored on your device that enable our web application to recognize your session, remember table assignments, and preserve active shopping cart items during dining sessions.
        `,
      },
      {
        id: 'types-of-cookies-we-use',
        title: '2. Categories of Cookies We Use',
        content: `
- **Strictly Essential Cookies:** Necessary for order processing, table session security, CSRF protection, and authenticated dashboard access. These cannot be disabled.
- **Functional Cookies:** Remember your volume preferences for kitchen acoustic chimes, active language selection, and theme settings.
- **Performance & Diagnostic Cookies:** Aggregate telemetry on page load speeds and API latencies to help our engineering team resolve bottlenecks.
        `,
      },
      {
        id: 'managing-cookies',
        title: '3. Managing Your Cookie Preferences',
        content: `
You can manage or disable non-essential cookies through your browser settings. Please note that disabling local storage may prevent guest shopping cart persistence between mobile browser tab refreshes.
        `,
      },
    ],
  },
  'data-processing-agreement': {
    title: 'Data Processing Agreement (DPA)',
    slug: 'data-processing-agreement',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Our Data Processing Agreement regulates the processing of personal data by Craviti on behalf of restaurant merchants in compliance with global data privacy regulations.',
    sections: [
      {
        id: 'scope-and-roles',
        title: '1. Scope & Relationship of Parties',
        content: `
For the purposes of processing diner personal data (names, contact numbers, table orders), the Restaurant Merchant acts as the Data Controller, and Craviti Technologies Private Limited acts as the Data Processor.
        `,
      },
      {
        id: 'processor-obligations',
        title: '2. Processor Obligations',
        content: `
Craviti agrees to:
- Process customer personal data solely upon documented instructions from the Merchant.
- Implement industry-standard technical and organizational security controls to protect against unauthorized access or breaches.
- Ensure that all personnel authorized to handle merchant data are bound by formal confidentiality obligations.
- Assist the Controller in responding to data subject access, rectification, or erasure requests.
        `,
      },
      {
        id: 'sub-processors',
        title: '3. Sub-Processors',
        content: `
The Controller provides general authorization for Craviti to engage certified cloud infrastructure sub-processors including MongoDB Atlas, cloud hosting providers, and Cloudinary for specific processing activities under equivalent data protection terms.
        `,
      },
    ],
  },
  'security-policy': {
    title: 'Security Policy',
    slug: 'security-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Comprehensive overview of Craviti technical architecture, encryption protocols, access controls, and compliance standards.',
    sections: [
      {
        id: 'encryption-standards',
        title: '1. Encryption & Data Protection',
        content: `
- **In Transit:** All communication between mobile guests, kitchen terminals, admin dashboards, and our API servers is protected by TLS 1.3 with HSTS enabled.
- **At Rest:** Database volumes and digital document repositories utilize AES-256 encryption. Sensitive API credentials and secrets are stored in encrypted environment vaults.
        `,
      },
      {
        id: 'tenant-isolation',
        title: '2. Strict Multi-Tenant Isolation',
        content: `
Craviti backend architecture enforces strict tenant isolation on every database query. Restaurant IDs are validated through cryptographically signed JWT tokens, preventing cross-tenant data leakage or horizontal privilege escalation.
        `,
      },
      {
        id: 'vulnerability-management',
        title: '3. Vulnerability Disclosure & Audits',
        content: `
We conduct regular third-party penetration testing, static code analysis, and automated dependency vulnerability scans. If you identify a potential security vulnerability, please contact our security team at security@craviti.com.
        `,
      },
    ],
  },
  'customer-terms': {
    title: 'Customer Terms of Use',
    slug: 'customer-terms',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Terms governing patrons and diners who scan Craviti QR codes to view menus, place orders, and view receipts at partner restaurants.',
    sections: [
      {
        id: 'table-ordering-rules',
        title: '1. Table Ordering & Contract of Sale',
        content: `
When you submit an order through the Craviti web interface at a partner establishment, you enter into a direct contract of sale with that specific restaurant. The restaurant is solely responsible for food preparation, ingredient sourcing, and physical service.
        `,
      },
      {
        id: 'payments-receipts',
        title: '2. Counter Payment & Digital Receipts',
        content: `
Guests pay for dining orders directly at the restaurant counter using Cash, UPI, or Card. Once restaurant staff mark the bill as paid, a digital PDF receipt is generated with timestamped itemization and applicable GST and service charge details.
        `,
      },
    ],
  },
  'acceptable-use-policy': {
    title: 'Acceptable Use Policy (AUP)',
    slug: 'acceptable-use-policy',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Rules and guidelines defining prohibited activities across the Craviti network and restaurant portals.',
    sections: [
      {
        id: 'prohibited-activities',
        title: '1. Prohibited Activities',
        content: `
Users and merchants may not:
- Upload malicious payloads, scripts, or offensive imagery into restaurant menu catalogs.
- Attempt to flood or launch denial-of-service (DDoS) attacks against kitchen WebSocket channels.
- Intercept, spoof, or manipulate digital QR codes to redirect diner traffic to unauthorized sites.
- Submit fraudulent business documents or misrepresent corporate identity.
        `,
      },
    ],
  },
  'disclaimer': {
    title: 'Disclaimer',
    slug: 'disclaimer',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Legal disclaimers regarding food allergen representations, network connectivity, and platform availability.',
    sections: [
      {
        id: 'allergen-disclaimer',
        title: '1. Allergen & Ingredient Disclaimers',
        content: `
While Craviti offers digital tagging tools for vegan, vegetarian, gluten-free, nut-free, and halal items, the accuracy of all menu descriptions and ingredient cross-contamination precautions is the sole responsibility of the individual restaurant kitchen.
        `,
      },
    ],
  },
  'gdpr': {
    title: 'GDPR Compliance Statement',
    slug: 'gdpr',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Our adherence to General Data Protection Regulation (GDPR) standards for international guests and dining visitors.',
    sections: [
      {
        id: 'data-subject-rights',
        title: '1. Rights of European Data Subjects',
        content: `
In compliance with Regulation (EU) 2016/679, visitors enjoy rights of access, rectification, erasure ("right to be forgotten"), restriction of processing, and data portability. Contact dpo@craviti.com to submit requests.
        `,
      },
    ],
  },
  'ccpa': {
    title: 'CCPA / CPRA Privacy Notice',
    slug: 'ccpa',
    lastUpdated: 'March 1, 2026',
    effectiveDate: 'March 1, 2026',
    summary:
      'Information for California residents regarding data collection, consumer rights, and our strict "Do Not Sell My Personal Information" pledge.',
    sections: [
      {
        id: 'california-consumer-rights',
        title: '1. California Consumer Rights',
        content: `
Under the California Consumer Privacy Act (CCPA) and California Privacy Rights Act (CPRA), California residents may request disclosure of categories of personal information collected. Craviti does NOT sell personal data or dining history.
        `,
      },
    ],
  },
};
