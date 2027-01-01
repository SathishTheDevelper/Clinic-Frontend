/** Everything you need to fill in is here. Leave a value as '' until you have the real one:
 *  the website then shows a marked placeholder, and "npm run build" lists what is missing. */
export const site = {
  /** Address of the ClinicOS app, used by "Clinic login". Example: 'https://clinicos.com' */
  appUrl: '',
  /** Address of this website, used for Google and for link previews. Example: 'https://www.clinicos.com' */
  siteUrl: '',

  phone: '', // '+91 …' shown on the page and used for calls
  whatsapp: '', // digits only with country code. Demo requests open a WhatsApp chat to this number
  email: '', // demo requests go here by email when there is no WhatsApp number
  address: '', // one line, shown in the contact section
  /** Optional. An address that accepts the demo form as JSON (POST). When set, it is used instead of WhatsApp or email. */
  demoFormUrl: '',

  /** Plan prices as you want them written, for example '₹0,000 a month + GST'. */
  prices: { starter: '', growth: '', professional: '' },
};

const NAMES = { appUrl: 'App address (clinic login)', siteUrl: 'Website address', phone: 'Phone number', whatsapp: 'WhatsApp number', email: 'Email address', address: 'Office address' };
export const missing = () => [
  ...Object.entries(NAMES).filter(([k]) => !site[k]).map(([, v]) => v),
  ...Object.entries(site.prices).filter(([, v]) => !v).map(([k]) => `Price of the ${k} plan`),
  ...(site.demoFormUrl || site.whatsapp || site.email ? [] : ['Demo form: needs a WhatsApp number, an email or a form address before it can send']),
];
