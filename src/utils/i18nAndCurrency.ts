import type { LanguageCode, VehiclePricingOverride, VehicleTypeId } from '../types';

export interface CountryCurrencyConfig {
  countryCode: string; // ISO alpha-2 lowercase
  name: string;
  flag: string;
  code: string; // Currency code (AED, PKR, etc.)
  symbol: string;
  rateFromAed: number;
  dialCode: string;
  phonePlaceholder: string;
  label: string; // e.g. "UAE (AED)"
}

// Tuple: [countryCode, flag, name, currencyCode, rateFromAed, dialCode, phonePlaceholder]
type RawCountryTuple = [string, string, string, string, number, string, string];

const RAW_195_COUNTRIES: RawCountryTuple[] = [
  ['ae', '🇦🇪', 'UAE', 'AED', 1.0, '+971', '50 123 4567'],
  ['pk', '🇵🇰', 'Pakistan', 'PKR', 75.5, '+92', '300 1234567'],
  ['in', '🇮🇳', 'India', 'INR', 22.85, '+91', '98123 45678'],
  ['sa', '🇸🇦', 'Saudi Arabia', 'SAR', 1.02, '+966', '50 123 4567'],
  ['qa', '🇶🇦', 'Qatar', 'QAR', 0.99, '+974', '5512 3456'],
  ['kw', '🇰🇼', 'Kuwait', 'KWD', 0.084, '+965', '5012 3456'],
  ['om', '🇴🇲', 'Oman', 'OMR', 0.105, '+968', '9212 3456'],
  ['bh', '🇧🇭', 'Bahrain', 'BHD', 0.103, '+973', '3612 3456'],
  ['bd', '🇧🇩', 'Bangladesh', 'BDT', 32.5, '+880', '1712 345678'],
  ['ph', '🇵🇭', 'Philippines', 'PHP', 15.8, '+63', '917 123 4567'],
  ['gb', '🇬🇧', 'United Kingdom', 'GBP', 0.215, '+44', '7700 900123'],
  ['us', '🇺🇸', 'United States', 'USD', 0.272, '+1', '415 555 0199'],
  ['eg', '🇪🇬', 'Egypt', 'EGP', 13.4, '+20', '100 123 4567'],
  ['np', '🇳🇵', 'Nepal', 'NPR', 36.5, '+977', '984 1234567'],
  ['lk', '🇱🇰', 'Sri Lanka', 'LKR', 81.2, '+94', '71 234 5678'],
  ['af', '🇦🇫', 'Afghanistan', 'AFN', 19.2, '+93', '70 123 4567'],
  ['al', '🇦🇱', 'Albania', 'ALL', 24.8, '+355', '69 123 4567'],
  ['dz', '🇩🇿', 'Algeria', 'DZD', 36.4, '+213', '551 23 45 67'],
  ['ad', '🇦🇩', 'Andorra', 'EUR', 0.251, '+376', '312 345'],
  ['ao', '🇦🇴', 'Angola', 'AOA', 248.0, '+244', '923 123 456'],
  ['ag', '🇦🇬', 'Antigua & Barbuda', 'XCD', 0.735, '+1-268', '464 1234'],
  ['ar', '🇦🇷', 'Argentina', 'ARS', 268.0, '+54', '11 2345 6789'],
  ['am', '🇦🇲', 'Armenia', 'AMD', 105.5, '+374', '77 123456'],
  ['au', '🇦🇺', 'Australia', 'AUD', 0.415, '+61', '412 345 678'],
  ['at', '🇦🇹', 'Austria', 'EUR', 0.251, '+43', '664 1234567'],
  ['az', '🇦🇿', 'Azerbaijan', 'AZN', 0.463, '+994', '50 123 45 67'],
  ['bs', '🇧🇸', 'Bahamas', 'BSD', 0.272, '+1-242', '359 1234'],
  ['bb', '🇧🇧', 'Barbados', 'BBD', 0.545, '+1-246', '231 1234'],
  ['by', '🇧🇾', 'Belarus', 'BYN', 0.89, '+375', '29 123 4567'],
  ['be', '🇧🇪', 'Belgium', 'EUR', 0.251, '+32', '470 12 34 56'],
  ['bz', '🇧🇿', 'Belize', 'BZD', 0.545, '+501', '610 1234'],
  ['bj', '🇧🇯', 'Benin', 'XOF', 164.8, '+229', '97 12 34 56'],
  ['bt', '🇧🇹', 'Bhutan', 'BTN', 22.85, '+975', '17 12 34 56'],
  ['bo', '🇧🇴', 'Bolivia', 'BOB', 1.88, '+591', '712 34567'],
  ['ba', '🇧🇦', 'Bosnia & Herzegovina', 'BAM', 0.491, '+387', '61 123 456'],
  ['bw', '🇧🇼', 'Botswana', 'BWP', 3.68, '+267', '71 123 456'],
  ['br', '🇧🇷', 'Brazil', 'BRL', 1.56, '+55', '11 91234 5678'],
  ['bn', '🇧🇳', 'Brunei', 'BND', 0.365, '+673', '712 3456'],
  ['bg', '🇧🇬', 'Bulgaria', 'BGN', 0.491, '+359', '88 123 4567'],
  ['bf', '🇧🇫', 'Burkina Faso', 'XOF', 164.8, '+226', '70 12 34 56'],
  ['bi', '🇧🇮', 'Burundi', 'BIF', 792.0, '+257', '79 123 456'],
  ['cv', '🇨🇻', 'Cabo Verde', 'CVE', 27.7, '+238', '991 12 34'],
  ['kh', '🇰🇭', 'Cambodia', 'KHR', 1108.0, '+855', '12 123 456'],
  ['cm', '🇨🇲', 'Cameroon', 'XAF', 164.8, '+237', '671 23 45 67'],
  ['ca', '🇨🇦', 'Canada', 'CAD', 0.378, '+1', '416 555 0199'],
  ['cf', '🇨🇫', 'Central African Republic', 'XAF', 164.8, '+236', '70 12 34 56'],
  ['td', '🇹🇩', 'Chad', 'XAF', 164.8, '+235', '66 12 34 56'],
  ['cl', '🇨🇱', 'Chile', 'CLP', 262.0, '+56', '9 1234 5678'],
  ['cn', '🇨🇳', 'China', 'CNY', 1.96, '+86', '138 0013 8000'],
  ['co', '🇨🇴', 'Colombia', 'COP', 1185.0, '+57', '310 1234567'],
  ['km', '🇰🇲', 'Comoros', 'KMF', 123.6, '+269', '321 12 34'],
  ['cg', '🇨🇬', 'Congo', 'XAF', 164.8, '+242', '06 123 4567'],
  ['cd', '🇨🇩', 'DR Congo', 'CDF', 775.0, '+243', '81 123 4567'],
  ['cr', '🇨🇷', 'Costa Rica', 'CRC', 139.5, '+506', '8312 3456'],
  ['ci', '🇨🇮', 'Ivory Coast', 'XOF', 164.8, '+225', '07 12 34 56 78'],
  ['hr', '🇭🇷', 'Croatia', 'EUR', 0.251, '+385', '91 123 4567'],
  ['cu', '🇨🇺', 'Cuba', 'CUP', 6.53, '+53', '5 1234567'],
  ['cy', '🇨🇾', 'Cyprus', 'EUR', 0.251, '+357', '96 123456'],
  ['cz', '🇨🇿', 'Czechia', 'CZK', 6.38, '+420', '601 123 456'],
  ['dk', '🇩🇰', 'Denmark', 'DKK', 1.87, '+45', '20 12 34 56'],
  ['dj', '🇩🇯', 'Djibouti', 'DJF', 48.4, '+253', '77 12 34 56'],
  ['dm', '🇩🇲', 'Dominica', 'XCD', 0.735, '+1-767', '225 1234'],
  ['do', '🇩🇴', 'Dominican Republic', 'DOP', 16.4, '+1-809', '234 5678'],
  ['ec', '🇪🇨', 'Ecuador', 'USD', 0.272, '+593', '99 123 4567'],
  ['sv', '🇸🇻', 'El Salvador', 'USD', 0.272, '+503', '7012 3456'],
  ['gq', '🇬🇶', 'Equatorial Guinea', 'XAF', 164.8, '+240', '222 123 456'],
  ['er', '🇪🇷', 'Eritrea', 'ERN', 4.08, '+291', '7 123 456'],
  ['ee', '🇪🇪', 'Estonia', 'EUR', 0.251, '+372', '512 3456'],
  ['sz', '🇸🇿', 'Eswatini', 'SZL', 4.88, '+268', '7612 3456'],
  ['et', '🇪🇹', 'Ethiopia', 'ETB', 33.4, '+251', '91 123 4567'],
  ['fj', '🇫🇯', 'Fiji', 'FJD', 0.615, '+679', '701 2345'],
  ['fi', '🇫🇮', 'Finland', 'EUR', 0.251, '+358', '40 123 4567'],
  ['fr', '🇫🇷', 'France', 'EUR', 0.251, '+33', '6 12 34 56 78'],
  ['ga', '🇬🇦', 'Gabon', 'XAF', 164.8, '+241', '06 12 34 56'],
  ['gm', '🇬🇲', 'Gambia', 'GMD', 19.3, '+220', '301 2345'],
  ['ge', '🇬🇪', 'Georgia', 'GEL', 0.745, '+995', '555 12 34 56'],
  ['de', '🇩🇪', 'Germany', 'EUR', 0.251, '+49', '1512 3456789'],
  ['gh', '🇬🇭', 'Ghana', 'GHS', 4.25, '+233', '24 123 4567'],
  ['gr', '🇬🇷', 'Greece', 'EUR', 0.251, '+30', '691 234 5678'],
  ['gd', '🇬🇩', 'Grenada', 'XCD', 0.735, '+1-473', '403 1234'],
  ['gt', '🇬🇹', 'Guatemala', 'GTQ', 2.1, '+502', '5123 4567'],
  ['gn', '🇬🇳', 'Guinea', 'GNF', 2345.0, '+224', '621 12 34 56'],
  ['gw', '🇬🇼', 'Guinea-Bissau', 'XOF', 164.8, '+245', '955 123 456'],
  ['gy', '🇬🇾', 'Guyana', 'GYD', 56.9, '+592', '609 1234'],
  ['ht', '🇭🇹', 'Haiti', 'HTG', 35.8, '+509', '34 12 3456'],
  ['hn', '🇭🇳', 'Honduras', 'HNL', 6.85, '+504', '9123 4567'],
  ['hu', '🇭🇺', 'Hungary', 'HUF', 103.5, '+36', '20 123 4567'],
  ['is', '🇮🇸', 'Iceland', 'ISK', 37.6, '+354', '610 1234'],
  ['id', '🇮🇩', 'Indonesia', 'IDR', 4280.0, '+62', '812 3456 7890'],
  ['ir', '🇮🇷', 'Iran', 'IRR', 11450.0, '+98', '912 345 6789'],
  ['iq', '🇮🇶', 'Iraq', 'IQD', 356.5, '+964', '770 123 4567'],
  ['ie', '🇮🇪', 'Ireland', 'EUR', 0.251, '+353', '85 123 4567'],
  ['il', '🇮🇱', 'Israel', 'ILS', 1.01, '+972', '50 123 4567'],
  ['it', '🇮🇹', 'Italy', 'EUR', 0.251, '+39', '312 345 6789'],
  ['jm', '🇯🇲', 'Jamaica', 'JMD', 42.9, '+1-876', '310 1234'],
  ['jp', '🇯🇵', 'Japan', 'JPY', 41.8, '+81', '90 1234 5678'],
  ['jo', '🇯🇴', 'Jordan', 'JOD', 0.193, '+962', '79 123 4567'],
  ['kz', '🇰🇿', 'Kazakhstan', 'KZT', 134.5, '+7', '701 123 4567'],
  ['ke', '🇰🇪', 'Kenya', 'KES', 35.1, '+254', '712 345678'],
  ['ki', '🇰🇮', 'Kiribati', 'AUD', 0.415, '+686', '720 12345'],
  ['kp', '🇰🇵', 'North Korea', 'KPW', 245.0, '+850', '191 123 4567'],
  ['kr', '🇰🇷', 'South Korea', 'KRW', 378.0, '+82', '10 1234 5678'],
  ['kg', '🇰🇬', 'Kyrgyzstan', 'KGS', 23.6, '+996', '550 123 456'],
  ['la', '🇱🇦', 'Laos', 'LAK', 5960.0, '+856', '20 12 345 678'],
  ['lv', '🇱🇻', 'Latvia', 'EUR', 0.251, '+371', '21 234 567'],
  ['lb', '🇱🇧', 'Lebanon', 'LBP', 24350.0, '+961', '71 123 456'],
  ['ls', '🇱🇸', 'Lesotho', 'LSL', 4.88, '+266', '5012 3456'],
  ['lr', '🇱🇷', 'Liberia', 'LRD', 52.4, '+231', '77 012 3456'],
  ['ly', '🇱🇾', 'Libya', 'LYD', 1.32, '+218', '91 123 4567'],
  ['li', '🇱🇮', 'Liechtenstein', 'CHF', 0.239, '+423', '660 1234'],
  ['lt', '🇱🇹', 'Lithuania', 'EUR', 0.251, '+370', '612 34567'],
  ['lu', '🇱🇺', 'Luxembourg', 'EUR', 0.251, '+352', '621 123 456'],
  ['mg', '🇲🇬', 'Madagascar', 'MGA', 1245.0, '+261', '32 12 345 67'],
  ['mw', '🇲🇼', 'Malawi', 'MWK', 472.0, '+265', '991 23 45 67'],
  ['my', '🇲🇾', 'Malaysia', 'MYR', 1.21, '+60', '12 345 6789'],
  ['mv', '🇲🇻', 'Maldives', 'MVR', 4.19, '+960', '771 2345'],
  ['ml', '🇲🇱', 'Mali', 'XOF', 164.8, '+223', '65 12 34 56'],
  ['mt', '🇲🇹', 'Malta', 'EUR', 0.251, '+356', '7912 3456'],
  ['mh', '🇲🇭', 'Marshall Islands', 'USD', 0.272, '+692', '235 1234'],
  ['mr', '🇲🇷', 'Mauritania', 'MRU', 10.8, '+222', '22 12 34 56'],
  ['mu', '🇲🇺', 'Mauritius', 'MUR', 12.6, '+230', '5251 2345'],
  ['mx', '🇲🇽', 'Mexico', 'MXN', 5.48, '+52', '55 1234 5678'],
  ['fm', '🇫🇲', 'Micronesia', 'USD', 0.272, '+691', '350 1234'],
  ['md', '🇲🇩', 'Moldova', 'MDL', 4.88, '+373', '621 12 345'],
  ['mc', '🇲🇨', 'Monaco', 'EUR', 0.251, '+377', '6 12 34 56 78'],
  ['mn', '🇲🇳', 'Mongolia', 'MNT', 925.0, '+976', '8812 3456'],
  ['me', '🇲🇪', 'Montenegro', 'EUR', 0.251, '+382', '67 123 456'],
  ['ma', '🇲🇦', 'Morocco', 'MAD', 2.71, '+212', '612 345678'],
  ['mz', '🇲🇿', 'Mozambique', 'MZN', 17.4, '+258', '82 123 4567'],
  ['mm', '🇲🇲', 'Myanmar', 'MMK', 572.0, '+95', '9 123 456 789'],
  ['na', '🇳🇦', 'Namibia', 'NAD', 4.88, '+264', '81 123 4567'],
  ['nr', '🇳🇷', 'Nauru', 'AUD', 0.415, '+674', '557 1234'],
  ['nl', '🇳🇱', 'Netherlands', 'EUR', 0.251, '+31', '6 12345678'],
  ['nz', '🇳🇿', 'New Zealand', 'NZD', 0.456, '+64', '21 123 4567'],
  ['ni', '🇳🇮', 'Nicaragua', 'NIO', 10.0, '+505', '8123 4567'],
  ['ne', '🇳🇪', 'Niger', 'XOF', 164.8, '+227', '90 12 34 56'],
  ['ng', '🇳🇬', 'Nigeria', 'NGN', 445.0, '+234', '803 123 4567'],
  ['mk', '🇲🇰', 'North Macedonia', 'MKD', 15.45, '+389', '70 123 456'],
  ['no', '🇳🇴', 'Norway', 'NOK', 2.98, '+47', '412 34 567'],
  ['pw', '🇵🇼', 'Palau', 'USD', 0.272, '+680', '620 1234'],
  ['ps', '🇵🇸', 'Palestine', 'ILS', 1.01, '+970', '59 123 4567'],
  ['pa', '🇵🇦', 'Panama', 'PAB', 0.272, '+507', '6123 4567'],
  ['pg', '🇵🇬', 'Papua New Guinea', 'PGK', 1.08, '+675', '7012 3456'],
  ['py', '🇵🇾', 'Paraguay', 'PYG', 2110.0, '+595', '961 123456'],
  ['pe', '🇵🇪', 'Peru', 'PEN', 1.02, '+51', '912 345 678'],
  ['pl', '🇵🇱', 'Poland', 'PLN', 1.09, '+48', '501 234 567'],
  ['pt', '🇵🇹', 'Portugal', 'EUR', 0.251, '+351', '912 345 678'],
  ['ro', '🇷🇴', 'Romania', 'RON', 1.25, '+40', '712 345 678'],
  ['ru', '🇷🇺', 'Russia', 'RUB', 26.8, '+7', '912 345 6789'],
  ['rw', '🇷🇼', 'Rwanda', 'RWF', 371.0, '+250', '788 123 456'],
  ['kn', '🇰🇳', 'Saint Kitts & Nevis', 'XCD', 0.735, '+1-869', '765 1234'],
  ['lc', '🇱🇨', 'Saint Lucia', 'XCD', 0.735, '+1-758', '284 1234'],
  ['vc', '🇻🇨', 'Saint Vincent & Grenadines', 'XCD', 0.735, '+1-784', '430 1234'],
  ['ws', '🇼🇸', 'Samoa', 'WST', 0.745, '+685', '721 2345'],
  ['sm', '🇸🇲', 'San Marino', 'EUR', 0.251, '+378', '66 123456'],
  ['st', '🇸🇹', 'Sao Tome & Principe', 'STN', 6.15, '+239', '981 2345'],
  ['sn', '🇸🇳', 'Senegal', 'XOF', 164.8, '+221', '77 123 45 67'],
  ['rs', '🇷🇸', 'Serbia', 'RSD', 29.4, '+381', '60 1234567'],
  ['sc', '🇸🇨', 'Seychelles', 'SCR', 3.74, '+248', '2 512 345'],
  ['sl', '🇸🇱', 'Sierra Leone', 'SLE', 6.15, '+232', '25 123456'],
  ['sg', '🇸🇬', 'Singapore', 'SGD', 0.365, '+65', '9123 4567'],
  ['sk', '🇸🇰', 'Slovakia', 'EUR', 0.251, '+421', '905 123 456'],
  ['si', '🇸🇮', 'Slovenia', 'EUR', 0.251, '+386', '31 234 567'],
  ['sb', '🇸🇧', 'Solomon Islands', 'SBD', 2.29, '+677', '741 2345'],
  ['so', '🇸🇴', 'Somalia', 'SOS', 155.0, '+252', '61 1234567'],
  ['za', '🇿🇦', 'South Africa', 'ZAR', 4.88, '+27', '82 123 4567'],
  ['ss', '🇸🇸', 'South Sudan', 'SSP', 355.0, '+211', '921 123 456'],
  ['es', '🇪🇸', 'Spain', 'EUR', 0.251, '+34', '612 34 56 78'],
  ['sd', '🇸🇩', 'Sudan', 'SDG', 163.5, '+249', '91 123 4567'],
  ['sr', '🇸🇷', 'Suriname', 'SRD', 9.65, '+597', '741 2345'],
  ['se', '🇸🇪', 'Sweden', 'SEK', 2.91, '+46', '70 123 45 67'],
  ['ch', '🇨🇭', 'Switzerland', 'CHF', 0.239, '+41', '78 123 45 67'],
  ['sy', '🇸🇾', 'Syria', 'SYP', 3540.0, '+963', '933 123 456'],
  ['tw', '🇹🇼', 'Taiwan', 'TWD', 8.75, '+886', '912 345 678'],
  ['tj', '🇹🇯', 'Tajikistan', 'TJS', 2.91, '+992', '917 12 3456'],
  ['tz', '🇹🇿', 'Tanzania', 'TZS', 728.0, '+255', '712 345 678'],
  ['th', '🇹🇭', 'Thailand', 'THB', 9.35, '+66', '81 234 5678'],
  ['tl', '🇹🇱', 'Timor-Leste', 'USD', 0.272, '+670', '7721 2345'],
  ['tg', '🇹🇬', 'Togo', 'XOF', 164.8, '+228', '90 12 34 56'],
  ['to', '🇹🇴', 'Tonga', 'TOP', 0.642, '+676', '771 2345'],
  ['tt', '🇹🇹', 'Trinidad & Tobago', 'TTD', 1.85, '+1-868', '291 1234'],
  ['tn', '🇹🇳', 'Tunisia', 'TND', 0.848, '+216', '20 123 456'],
  ['tr', '🇹🇷', 'Turkey', 'TRY', 9.35, '+90', '532 123 45 67'],
  ['tm', '🇹🇲', 'Turkmenistan', 'TMT', 0.953, '+993', '66 123456'],
  ['tv', '🇹🇻', 'Tuvalu', 'AUD', 0.415, '+688', '901 234'],
  ['ug', '🇺🇬', 'Uganda', 'UGX', 998.0, '+256', '712 345678'],
  ['ua', '🇺🇦', 'Ukraine', 'UAH', 11.25, '+380', '50 123 4567'],
  ['uy', '🇺🇾', 'Uruguay', 'UYU', 11.4, '+598', '94 123 456'],
  ['uz', '🇺🇿', 'Uzbekistan', 'UZS', 3480.0, '+998', '90 123 45 67'],
  ['vu', '🇻🇺', 'Vanuatu', 'VUV', 32.5, '+678', '591 2345'],
  ['va', '🇻🇦', 'Vatican City', 'EUR', 0.251, '+379', '06 698 1234'],
  ['ve', '🇻🇪', 'Venezuela', 'VES', 12.1, '+58', '412 1234567'],
  ['vn', '🇻🇳', 'Vietnam', 'VND', 6890.0, '+84', '91 234 56 78'],
  ['ye', '🇾🇪', 'Yemen', 'YER', 68.1, '+967', '712 345 678'],
  ['zm', '🇿🇲', 'Zambia', 'ZMW', 7.35, '+260', '95 5123456'],
  ['zw', '🇿🇼', 'Zimbabwe', 'ZWL', 87.5, '+263', '71 234 5678'],
];

const CURRENCY_SYMBOL_MAP: Record<string, string> = {
  AED: 'د.إ',
  AFN: '؋',
  ALL: 'L',
  AMD: '֏',
  AOA: 'Kz',
  ARS: '$',
  AUD: 'A$',
  AZN: '₼',
  BAM: 'KM',
  BBD: 'Bds$',
  BDT: '৳',
  BGN: 'лв',
  BHD: '.د.ب',
  BIF: 'FBu',
  BND: 'B$',
  BOB: 'Bs.',
  BRL: 'R$',
  BSD: 'B$',
  BTN: 'Nu.',
  BWP: 'P',
  BYN: 'Br',
  BZD: 'BZ$',
  CAD: 'C$',
  CDF: 'FC',
  CHF: 'CHF',
  CLP: 'CLP$',
  CNY: '¥',
  COP: 'COL$',
  CRC: '₡',
  CUP: '₱',
  CVE: '$',
  CZK: 'Kč',
  DJF: 'Fdj',
  DKK: 'kr',
  DOP: 'RD$',
  DZD: 'د.ج',
  EGP: 'E£',
  ERN: 'Nfk',
  ETB: 'Br',
  EUR: '€',
  FJD: 'FJ$',
  GBP: '£',
  GEL: '₾',
  GHS: '₵',
  GMD: 'D',
  GNF: 'FG',
  GTQ: 'Q',
  GYD: 'G$',
  HNL: 'L',
  HTG: 'G',
  HUF: 'Ft',
  IDR: 'Rp',
  ILS: '₪',
  INR: '₹',
  IQD: 'ع.د',
  IRR: '﷼',
  ISK: 'kr',
  JMD: 'J$',
  JOD: 'د.ا',
  JPY: '¥',
  KES: 'KSh',
  KGS: 'с',
  KHR: '៛',
  KMF: 'CF',
  KPW: '₩',
  KRW: '₩',
  KWD: 'د.ك',
  KZT: '₸',
  LAK: '₭',
  LBP: 'ل.ل',
  LKR: 'Rs',
  LRD: 'L$',
  LSL: 'L',
  LYD: 'ل.د',
  MAD: 'د.م.',
  MDL: 'L',
  MGA: 'Ar',
  MKD: 'ден',
  MMK: 'K',
  MNT: '₮',
  MRU: 'UM',
  MUR: '₨',
  MVR: 'Rf',
  MWK: 'MK',
  MXN: 'MX$',
  MYR: 'RM',
  MZN: 'MT',
  NAD: 'N$',
  NGN: '₦',
  NIO: 'C$',
  NOK: 'kr',
  NPR: 'रू',
  NZD: 'NZ$',
  OMR: 'ر.ع.',
  PAB: 'B/.',
  PEN: 'S/',
  PGK: 'K',
  PHP: '₱',
  PKR: '₨',
  PLN: 'zł',
  PYG: '₲',
  QAR: 'ر.ق',
  RON: 'lei',
  RSD: 'дин.',
  RUB: '₽',
  RWF: 'RF',
  SAR: '﷼',
  SBD: 'SI$',
  SCR: '₨',
  SDG: 'ج.س.',
  SEK: 'kr',
  SGD: 'S$',
  SLE: 'Le',
  SOS: 'Sh',
  SRD: 'SR$',
  SSP: '£',
  STN: 'Db',
  SYP: '£S',
  SZL: 'E',
  THB: '฿',
  TJS: 'SM',
  TMT: 'T',
  TND: 'د.ت',
  TOP: 'T$',
  TRY: '₺',
  TTD: 'TT$',
  TWD: 'NT$',
  TZS: 'TSh',
  UAH: '₴',
  UGX: 'USh',
  USD: '$',
  UYU: '$U',
  UZS: 'soʻm',
  VES: 'Bs.S',
  VND: '₫',
  VUV: 'VT',
  WST: 'WS$',
  XAF: 'FCFA',
  XCD: 'EC$',
  XOF: 'CFA',
  YER: '﷼',
  ZAR: 'R',
  ZMW: 'ZK',
  ZWL: 'Z$',
};

export function getCurrencySymbol(code: string): string {
  return CURRENCY_SYMBOL_MAP[code] || code;
}

export const ALL_COUNTRIES: CountryCurrencyConfig[] = RAW_195_COUNTRIES.map(
  ([countryCode, flag, name, code, rateFromAed, dialCode, phonePlaceholder]) => ({
    countryCode,
    flag,
    name,
    code,
    symbol: getCurrencySymbol(code),
    rateFromAed,
    dialCode,
    phonePlaceholder,
    label: `${name} (${code})`,
  })
);

export const CURRENCY_MAP: Record<string, CountryCurrencyConfig> = Object.fromEntries(
  ALL_COUNTRIES.map((c) => [c.countryCode, c])
);

export function getCurrency(countryCode: string): CountryCurrencyConfig {
  return CURRENCY_MAP[countryCode] || CURRENCY_MAP.ae;
}

export function getCountryByCode(countryCode: string): CountryCurrencyConfig {
  return CURRENCY_MAP[countryCode] || CURRENCY_MAP.ae;
}

export function convertFromAed(aedAmount: number, countryCode: string): number {
  const cfg = getCurrency(countryCode);
  return Number((aedAmount * cfg.rateFromAed).toFixed(2));
}

export function formatMoney(aedAmount: number, countryCode: string, decimals = 2): string {
  const cfg = getCurrency(countryCode);
  const converted = aedAmount * cfg.rateFromAed;
  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${cfg.code} ${formatted}`;
}

export interface VehiclePricingSpec {
  id: VehicleTypeId;
  name: string;
  shortName: string;
  baseFareAed: number;
  perKmAed: number;
  eta: string;
  capacity: string;
  desc: string;
  defaultPhoto: string;
}

export const VEHICLE_ORDER: VehicleTypeId[] = [
  'bike',
  'car',
  'pickup1ton',
  'pickup3ton',
  'recovery',
  'pickup15ton',
];

export const VEHICLE_SPECS: Record<VehicleTypeId, VehiclePricingSpec> = {
  bike: {
    id: 'bike',
    name: 'Motorcycle / Bike',
    shortName: 'Bike',
    baseFareAed: 10,
    perKmAed: 0.8,
    eta: '5 Min',
    capacity: 'Up to 25 kg • Documents & Parcels',
    desc: 'Fast parcel & document delivery',
    defaultPhoto: '/assets/aistudio/Bike_eca3edff.jpg',
  },
  car: {
    id: 'car',
    name: 'Car / Sedan',
    shortName: 'Car',
    baseFareAed: 18,
    perKmAed: 1.2,
    eta: '8 Min',
    capacity: 'Up to 150 kg • Boxes & Luggage',
    desc: 'Light cargo, luggage & medium boxes',
    defaultPhoto: '/assets/aistudio/Car_fb9ee617.jpg',
  },
  pickup1ton: {
    id: 'pickup1ton',
    name: 'Pickup 1 Ton',
    shortName: 'Pickup 1 Ton',
    baseFareAed: 30,
    perKmAed: 1.8,
    eta: '10 Min',
    capacity: '1,000 kg • Sofa, Fridge, Appliances',
    desc: 'Sofa, Fridge, Washing Machine',
    defaultPhoto: '/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg',
  },
  pickup3ton: {
    id: 'pickup3ton',
    name: 'Pickup 3 Ton',
    shortName: 'Pickup 3 Ton',
    baseFareAed: 50,
    perKmAed: 2.5,
    eta: '15 Min',
    capacity: '3,000 kg • Heavy & Bulk Cargo',
    desc: 'Heavy cargo, shop goods, shifting',
    defaultPhoto: '/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg',
  },
  recovery: {
    id: 'recovery',
    name: 'Recovery Vehicle',
    shortName: 'Recovery',
    baseFareAed: 75,
    perKmAed: 3.0,
    eta: '15 Min',
    capacity: 'Flatbed Tow • Cars, SUVs & Machinery',
    desc: '24/7 Flatbed Recovery & Roadside Tow',
    defaultPhoto: '/assets/aistudio/d2fe4ffc-3066-4a23-9239-15c60d77c748_e9ebe8d2.jpeg',
  },
  pickup15ton: {
    id: 'pickup15ton',
    name: 'Pickup 1.5 Ton',
    shortName: 'Pickup 1.5 Ton',
    baseFareAed: 40,
    perKmAed: 2.0,
    eta: '12 Min',
    capacity: '1,500 kg • Medium Cargo & Shifting',
    desc: 'Tata Intra 1.5 Ton Pickup • Boxes & Goods',
    defaultPhoto: '/assets/aistudio/6919e00e-55b9-4101-a341-baae22f2d1ea_25f4b6fe.jpeg',
  },
};

export interface ResolvedVehicleSpec extends VehiclePricingSpec {
  photo: string;
  active: boolean;
}

export function getResolvedVehicleSpec(
  vehicleId: VehicleTypeId,
  vehiclePricing?: Record<VehicleTypeId, VehiclePricingOverride>
): ResolvedVehicleSpec {
  const baseSpec = VEHICLE_SPECS[vehicleId] || VEHICLE_SPECS.pickup1ton;
  const override = vehiclePricing?.[vehicleId];
  const customShort = override?.shortName?.trim();
  const customName = override?.name?.trim();
  const customEta = override?.eta?.trim();
  const customPhoto = override?.photo?.trim();
  const isLegacyBroken =
    !customPhoto ||
    customPhoto.includes('lh3.googleusercontent.com/aida/') ||
    customPhoto.includes('/assets/aistudio/file_00000000') ||
    customPhoto.includes('/src/assets/images/smartdrive_') ||
    customPhoto.includes('smartdrive_bike_courier_') ||
    customPhoto.includes('smartdrive_city_sedan_') ||
    customPhoto.includes('smartdrive_3ton_truck_') ||
    customPhoto.includes('IMG-20261119-WA0090_515fa8d2.jpg') ||
    customPhoto.includes('IMG-20261118-WA0064_1__a6f87992.jpg') ||
    customPhoto.includes('IMG-20261118-WA0079_956c97f7.jpg');
  const safeCustomPhoto = isLegacyBroken ? '' : customPhoto;
  return {
    ...baseSpec,
    name: customName || customShort || baseSpec.name,
    shortName: customShort || customName || baseSpec.shortName,
    eta: customEta || baseSpec.eta,
    baseFareAed:
      override && Number.isFinite(Number(override.baseFareAed))
        ? Number(override.baseFareAed)
        : baseSpec.baseFareAed,
    perKmAed:
      override && Number.isFinite(Number(override.perKmAed))
        ? Number(override.perKmAed)
        : baseSpec.perKmAed,
    photo: safeCustomPhoto || baseSpec.defaultPhoto,
    active: override ? override.active !== false : true,
  };
}

export function normalizeVehicleTypeId(
  raw?: string | null,
  fallback: VehicleTypeId = 'pickup1ton'
): VehicleTypeId {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return fallback;
  if (s === 'bike' || s.includes('bike') || s.includes('motor') || s.includes('scooter')) return 'bike';
  if (s === 'recovery' || s.includes('recovery') || s.includes('tow') || s.includes('flatbed')) {
    return 'recovery';
  }
  if (s === 'pickup15ton' || s === 'pickup1_5ton' || s.includes('1.5') || s.includes('15ton') || s.includes('2 ton')) {
    return 'pickup15ton';
  }
  if (s === 'pickup3ton' || s.includes('3 ton') || s.includes('3ton') || s.includes('heavy')) {
    return 'pickup3ton';
  }
  if (s === 'pickup1ton' || s.includes('1 ton') || s.includes('1ton') || s.includes('pickup')) {
    return 'pickup1ton';
  }
  if (s === 'car' || s.includes('car') || s.includes('sedan') || s.includes('taxi') || s.includes('suv')) {
    return 'car';
  }
  return fallback;
}

export function calculateFareBreakdown(
  vehicleId: VehicleTypeId,
  distanceKm: number,
  vatPct = 5,
  vehiclePricing?: Record<VehicleTypeId, VehiclePricingOverride>
) {
  const spec = getResolvedVehicleSpec(vehicleId, vehiclePricing);
  const safeKm = Math.max(0.5, Number(Number(distanceKm || 0).toFixed(1)));
  const safeVatPct = Math.max(0, Math.min(100, Number.isFinite(vatPct) ? vatPct : 5));
  const baseFare = spec.baseFareAed;
  const distanceCharge = Number((safeKm * spec.perKmAed).toFixed(2));
  const subtotal = baseFare + distanceCharge;
  const vatAmount = Number((subtotal * (safeVatPct / 100)).toFixed(2));
  const totalAmount = Number((subtotal + vatAmount).toFixed(2));
  return {
    spec,
    distanceKm: safeKm,
    baseFare,
    distanceCharge,
    vatPct: safeVatPct,
    vatAmount,
    totalAmount,
  };
}

export interface KnownPlace {
  keywords: string[];
  lat: number;
  lng: number;
  name: string;
  countryCode?: string;
}

export const KNOWN_PLACES: KnownPlace[] = [
  {
    keywords: ['rashidiya 1 ajman', 'al rashidiya 1 ajman', 'rashidiya 1', 'al rashidiya 1', 'rashidaya 1'],
    lat: 25.3948,
    lng: 55.4428,
    name: 'Al Rashidiya 1, Ajman, UAE',
    countryCode: 'ae',
  },
  {
    keywords: ['rashidiya 2 ajman', 'al rashidiya 2 ajman', 'rashidiya 2', 'al rashidiya 2', 'rashidaya 2'],
    lat: 25.3979,
    lng: 55.4472,
    name: 'Al Rashidiya 2, Ajman, UAE',
    countryCode: 'ae',
  },
  {
    keywords: ['rashidiya 3 ajman', 'al rashidiya 3 ajman', 'rashidiya 3', 'al rashidiya 3', 'rashidaya 3'],
    lat: 25.4014,
    lng: 55.4519,
    name: 'Al Rashidiya 3, Ajman, UAE',
    countryCode: 'ae',
  },
  {
    keywords: ['al rashidiya dubai', 'rashidiya dubai', 'rashidiya metro', 'rashidiya 1 dubai', 'rashidiya', 'rashidaya'],
    lat: 25.2286,
    lng: 55.3915,
    name: 'Al Rashidiya, Dubai, UAE',
    countryCode: 'ae',
  },
  {
    keywords: ['ras al khor 1', 'ras alkhor 1', 'ras al khor industrial 1', 'ras al khor industrial area 1', 'khor 1'],
    lat: 25.1742,
    lng: 55.3448,
    name: 'Ras Al Khor Industrial Area 1, Dubai, UAE',
    countryCode: 'ae',
  },
  {
    keywords: ['ras al khor 2', 'ras alkhor 2', 'ras al khor industrial 2', 'ras al khor industrial area 2', 'khor 2'],
    lat: 25.1778,
    lng: 55.3524,
    name: 'Ras Al Khor Industrial Area 2, Dubai, UAE',
    countryCode: 'ae',
  },
  {
    keywords: ['ras al khor 3', 'ras alkhor 3', 'ras al khor industrial 3', 'ras al khor industrial area 3', 'khor 3'],
    lat: 25.1825,
    lng: 55.3612,
    name: 'Ras Al Khor Industrial Area 3, Dubai, UAE',
    countryCode: 'ae',
  },
  { keywords: ['ras al khor', 'ras alkhor'], lat: 25.1823, lng: 55.3468, name: 'Ras Al Khor, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al quoz 1', 'quoz 1', 'al quoz industrial 1'], lat: 25.1465, lng: 55.2392, name: 'Al Quoz Industrial Area 1, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al quoz 2', 'quoz 2', 'al quoz industrial 2'], lat: 25.1412, lng: 55.2335, name: 'Al Quoz Industrial Area 2, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al quoz 3', 'al quoz', 'quoz 3', 'quoz', 'al quoz industrial 3'], lat: 25.1342, lng: 55.2289, name: 'Al Quoz Industrial Area 3, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al quoz 4', 'quoz 4', 'al quoz industrial 4'], lat: 25.1268, lng: 55.2241, name: 'Al Quoz Industrial Area 4, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al nuaimiya 1', 'nuaimiya 1', 'nuaimiya ajman'], lat: 25.3906, lng: 55.4581, name: 'Al Nuaimiya 1, Ajman, UAE', countryCode: 'ae' },
  { keywords: ['al nuaimiya 2', 'nuaimiya 2'], lat: 25.3951, lng: 55.4642, name: 'Al Nuaimiya 2, Ajman, UAE', countryCode: 'ae' },
  { keywords: ['al jurf', 'al jurf industrial 1', 'jurf 1', 'jurf ajman'], lat: 25.4328, lng: 55.5234, name: 'Al Jurf Industrial 1, Ajman, UAE', countryCode: 'ae' },
  { keywords: ['al nahda 1', 'nahda 1 dubai'], lat: 25.2914, lng: 55.3746, name: 'Al Nahda 1, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al nahda 2', 'nahda 2 dubai'], lat: 25.2869, lng: 55.3834, name: 'Al Nahda 2, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al nahda sharjah', 'nahda sharjah'], lat: 25.3016, lng: 55.3762, name: 'Al Nahda, Sharjah, UAE', countryCode: 'ae' },
  { keywords: ['international city', 'dragon mart'], lat: 25.1636, lng: 55.4117, name: 'International City, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['dubai silicon oasis', 'silicon oasis', 'dso'], lat: 25.1212, lng: 55.3773, name: 'Dubai Silicon Oasis, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['dubai airport', 'dxb', 'terminal 1', 'terminal 3'], lat: 25.2532, lng: 55.3657, name: 'Dubai International Airport (DXB), Dubai, UAE', countryCode: 'ae' },
  { keywords: ['jvc', 'jumeirah village circle'], lat: 25.0554, lng: 55.2091, name: 'Jumeirah Village Circle (JVC), Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al warqa 1', 'warqa 1', 'al warqa'], lat: 25.1897, lng: 55.4106, name: 'Al Warqa 1, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['mirdif', 'city centre mirdif'], lat: 25.2165, lng: 55.4198, name: 'Mirdif, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al karama', 'karama'], lat: 25.2435, lng: 55.3036, name: 'Al Karama, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['mussafah', 'musaffah', 'shabiya'], lat: 24.3519, lng: 54.5131, name: 'Mussafah Shabiya 10, Abu Dhabi, UAE', countryCode: 'ae' },
  { keywords: ['mussafah industrial', 'm14', 'm38'], lat: 24.3712, lng: 54.4865, name: 'Mussafah Industrial Area, Abu Dhabi, UAE', countryCode: 'ae' },
  { keywords: ['abu dhabi', 'abudhabi', 'reem', 'corniche abu dhabi'], lat: 24.4539, lng: 54.3773, name: 'Abu Dhabi Central, UAE', countryCode: 'ae' },
  { keywords: ['sharjah', 'al majaz', 'majaz'], lat: 25.3463, lng: 55.4209, name: 'Al Majaz, Sharjah, UAE', countryCode: 'ae' },
  { keywords: ['deira', 'al rigga'], lat: 25.2712, lng: 55.3292, name: 'Al Rigga, Deira, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['bur dubai', 'fahidi'], lat: 25.2528, lng: 55.2974, name: 'Al Fahidi, Bur Dubai, UAE', countryCode: 'ae' },
  { keywords: ['jebel ali'], lat: 24.9857, lng: 55.0273, name: 'Jebel Ali Free Zone, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['marina', 'jbr'], lat: 25.0805, lng: 55.1403, name: 'Dubai Marina, UAE', countryCode: 'ae' },
  { keywords: ['downtown', 'burj', 'business bay', 'dubai mall'], lat: 25.1972, lng: 55.2744, name: 'Downtown Dubai, UAE', countryCode: 'ae' },
  { keywords: ['mall of the emirates', 'al barsha', 'barsha'], lat: 25.1181, lng: 55.2006, name: 'Al Barsha, Dubai, UAE', countryCode: 'ae' },
  { keywords: ['al ain'], lat: 24.2075, lng: 55.7447, name: 'Al Ain Central, UAE', countryCode: 'ae' },
  { keywords: ['ajman', 'ajman corniche'], lat: 25.4052, lng: 55.5136, name: 'Ajman Corniche, UAE', countryCode: 'ae' },
  { keywords: ['ras al khaimah', 'rak'], lat: 25.7895, lng: 55.9432, name: 'Ras Al Khaimah, UAE', countryCode: 'ae' },
  { keywords: ['fujairah'], lat: 25.1288, lng: 56.3265, name: 'Fujairah City, UAE', countryCode: 'ae' },
  { keywords: ['karachi', 'clifton', 'saddar'], lat: 24.8607, lng: 67.0011, name: 'Saddar / Clifton, Karachi, Pakistan', countryCode: 'pk' },
  { keywords: ['gulshan', 'gulistan'], lat: 24.9204, lng: 67.0921, name: 'Gulshan-e-Iqbal, Karachi, Pakistan', countryCode: 'pk' },
  { keywords: ['lahore', 'gulberg'], lat: 31.5204, lng: 74.3587, name: 'Gulberg III, Lahore, Pakistan', countryCode: 'pk' },
  { keywords: ['dha lahore', 'model town'], lat: 31.4697, lng: 74.4106, name: 'DHA Phase 5, Lahore, Pakistan', countryCode: 'pk' },
  { keywords: ['islamabad', 'rawalpindi'], lat: 33.6844, lng: 73.0479, name: 'Blue Area, Islamabad, Pakistan', countryCode: 'pk' },
  { keywords: ['mumbai', 'bandra', 'andheri'], lat: 19.076, lng: 72.8777, name: 'Bandra West, Mumbai, India', countryCode: 'in' },
  { keywords: ['navi mumbai', 'thane'], lat: 19.2183, lng: 72.9781, name: 'Thane West, Mumbai, India', countryCode: 'in' },
  { keywords: ['delhi', 'connaught', 'gurugram'], lat: 28.6139, lng: 77.209, name: 'Connaught Place, New Delhi, India', countryCode: 'in' },
  { keywords: ['riyadh', 'olaya'], lat: 24.7136, lng: 46.6753, name: 'Al Olaya, Riyadh, Saudi Arabia', countryCode: 'sa' },
  { keywords: ['jeddah', 'al balad'], lat: 21.4858, lng: 39.1925, name: 'Al Hamra, Jeddah, Saudi Arabia', countryCode: 'sa' },
  { keywords: ['doha', 'west bay'], lat: 25.2854, lng: 51.531, name: 'West Bay, Doha, Qatar', countryCode: 'qa' },
  { keywords: ['muscat', 'ruwi'], lat: 23.588, lng: 58.3829, name: 'Al Khuwair, Muscat, Oman', countryCode: 'om' },
  { keywords: ['kuwait city', 'salmiya'], lat: 29.3759, lng: 47.9774, name: 'Kuwait City, Kuwait', countryCode: 'kw' },
  { keywords: ['manama', 'riffa'], lat: 26.2285, lng: 50.586, name: 'Diplomatic Area, Manama, Bahrain', countryCode: 'bh' },
  { keywords: ['dhaka', 'gulshan dhaka'], lat: 23.8103, lng: 90.4125, name: 'Gulshan, Dhaka, Bangladesh', countryCode: 'bd' },
  { keywords: ['manila', 'makati'], lat: 14.5995, lng: 120.9842, name: 'Makati, Metro Manila, Philippines', countryCode: 'ph' },
  { keywords: ['cairo', 'giza'], lat: 30.0444, lng: 31.2357, name: 'Downtown Cairo, Egypt', countryCode: 'eg' },
  { keywords: ['london', 'westminster'], lat: 51.5072, lng: -0.1276, name: 'Westminster, London, UK', countryCode: 'gb' },
  { keywords: ['new york', 'manhattan'], lat: 40.7128, lng: -74.006, name: 'Midtown Manhattan, New York, USA', countryCode: 'us' },
];

function normalizePlaceQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/rashidaya/g, 'rashidiya')
    .replace(/alkhor/g, 'al khor')
    .replace(/musaffah/g, 'mussafah')
    .replace(/[,._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchKnownPlaces(query: string, countryCode?: string, limit = 10): KnownPlace[] {
  const cc = (countryCode || '').trim().toLowerCase();
  const normQ = normalizePlaceQuery(query);
  const tokens = normQ ? normQ.split(' ').filter(Boolean) : [];
  const pool = [...KNOWN_PLACES].sort((a, b) => {
    const aMatch = cc && a.countryCode === cc ? 0 : 1;
    const bMatch = cc && b.countryCode === cc ? 0 : 1;
    return aMatch - bMatch;
  });
  if (tokens.length === 0) {
    return (cc ? pool.filter((p) => p.countryCode === cc) : pool).slice(0, limit);
  }
  const scored: Array<{ place: KnownPlace; score: number }> = [];
  for (const place of pool) {
    const haystack = normalizePlaceQuery(`${place.name} ${place.keywords.join(' ')}`);
    const allTokensMatch = tokens.every((t) => haystack.includes(t));
    if (!allTokensMatch) {
      const exactSub =
        place.name.toLowerCase().includes(query.trim().toLowerCase()) ||
        place.keywords.some((kw) => kw.includes(normQ) || normQ.includes(kw));
      if (!exactSub) continue;
    }
    let score = cc && place.countryCode === cc ? 20 : 0;
    const normName = normalizePlaceQuery(place.name);
    if (normName.startsWith(normQ)) score += 50;
    if (normName.includes(normQ)) score += 30;
    if (place.keywords.some((kw) => normalizePlaceQuery(kw) === normQ)) score += 45;
    if (allTokensMatch) score += 25 + tokens.length * 5;
    scored.push({ place, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.place);
}

export function resolvePlaceCoords(address: string): { lat: number; lng: number } {
  const lower = address.toLowerCase();
  // Match coordinate pattern like "25.1972, 55.2744" directly if present
  const coordMatch = address.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }
  const matched = matchKnownPlaces(address, undefined, 1);
  if (matched.length > 0) {
    return { lat: matched[0].lat, lng: matched[0].lng };
  }
  for (const place of KNOWN_PLACES) {
    if (place.keywords.some((kw) => lower.includes(kw))) {
      return { lat: place.lat, lng: place.lng };
    }
  }
  let h = 0;
  for (let i = 0; i < lower.length; i++) {
    h = (h * 31 + lower.charCodeAt(i)) % 10000;
  }
  const latOffset = ((h % 180) - 90) * 0.004;
  const lngOffset = (((Math.floor(h / 100) % 180) - 90)) * 0.005;
  return {
    lat: Number((25.15 + latOffset).toFixed(4)),
    lng: Number((55.27 + lngOffset).toFixed(4)),
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function describeCoordsNearby(lat: number, lng: number): string {
  let closest: KnownPlace | null = null;
  let bestDist = Infinity;
  for (const place of KNOWN_PLACES) {
    const d = haversineKm(lat, lng, place.lat, place.lng);
    if (d < bestDist) {
      bestDist = d;
      closest = place;
    }
  }
  const coordsStr = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  if (closest && bestDist <= 35) {
    return `Pin near ${closest.name} (${coordsStr})`;
  }
  return `Pinned Location (${coordsStr})`;
}

export function estimateRouteFromCoords(
  pickupCoords: { lat: number; lng: number },
  dropoffCoords: { lat: number; lng: number },
  pickupLabel = '',
  dropoffLabel = ''
) {
  const lowerP = pickupLabel.toLowerCase();
  const lowerD = dropoffLabel.toLowerCase();
  const straight = haversineKm(pickupCoords.lat, pickupCoords.lng, dropoffCoords.lat, dropoffCoords.lng);
  let roadKm: number;
  if (lowerP.includes('quoz') && lowerD.includes('mussafah')) {
    roadKm = 135;
  } else if (
    (lowerP.includes('quoz') || lowerP.includes('khor') || lowerP.includes('dubai')) &&
    lowerD.includes('sharjah')
  ) {
    roadKm = 30;
  } else {
    roadKm = Math.max(1.2, Number((straight * 1.26).toFixed(1)));
  }
  const durationMins = Math.max(5, Math.round(roadKm * 0.85 + 6));
  // Generate intermediate smooth curve points for map polyline
  const midLat = (pickupCoords.lat + dropoffCoords.lat) / 2 + (dropoffCoords.lng - pickupCoords.lng) * 0.04;
  const midLng = (pickupCoords.lng + dropoffCoords.lng) / 2 - (dropoffCoords.lat - pickupCoords.lat) * 0.04;
  return {
    distanceKm: roadKm,
    durationMins,
    pickupCoords,
    dropoffCoords,
    routePath: [pickupCoords, { lat: midLat, lng: midLng }, dropoffCoords],
  };
}

export function getDefaultRouteForCountry(countryCode: string): {
  pickup: string;
  dropoff: string;
  pickupCoords: { lat: number; lng: number };
  dropoffCoords: { lat: number; lng: number };
} {
  const defaults: Record<
    string,
    {
      pickup: string;
      dropoff: string;
      pickupCoords: { lat: number; lng: number };
      dropoffCoords: { lat: number; lng: number };
    }
  > = {
    ae: {
      pickup: 'Abu Dhabi Central, UAE',
      dropoff: 'Ajman Corniche, UAE',
      pickupCoords: { lat: 24.4539, lng: 54.3773 },
      dropoffCoords: { lat: 25.4052, lng: 55.5136 },
    },
    pk: {
      pickup: 'Clifton, Karachi, Pakistan',
      dropoff: 'Gulshan-e-Iqbal, Karachi, Pakistan',
      pickupCoords: { lat: 24.8138, lng: 67.0299 },
      dropoffCoords: { lat: 24.9204, lng: 67.0921 },
    },
    in: {
      pickup: 'Bandra West, Mumbai, India',
      dropoff: 'Thane West, Mumbai, India',
      pickupCoords: { lat: 19.0596, lng: 72.8295 },
      dropoffCoords: { lat: 19.2183, lng: 72.9781 },
    },
    sa: {
      pickup: 'Al Olaya, Riyadh, Saudi Arabia',
      dropoff: 'King Khalid Airport Road, Riyadh, Saudi Arabia',
      pickupCoords: { lat: 24.7136, lng: 46.6753 },
      dropoffCoords: { lat: 24.9576, lng: 46.6988 },
    },
    qa: {
      pickup: 'West Bay, Doha, Qatar',
      dropoff: 'Al Wakrah, Doha, Qatar',
      pickupCoords: { lat: 25.3212, lng: 51.5293 },
      dropoffCoords: { lat: 25.1715, lng: 51.6034 },
    },
    om: {
      pickup: 'Al Khuwair, Muscat, Oman',
      dropoff: 'Seeb, Muscat, Oman',
      pickupCoords: { lat: 23.588, lng: 58.3829 },
      dropoffCoords: { lat: 23.6703, lng: 58.1891 },
    },
    kw: {
      pickup: 'Kuwait City, Kuwait',
      dropoff: 'Salmiya, Kuwait',
      pickupCoords: { lat: 29.3759, lng: 47.9774 },
      dropoffCoords: { lat: 29.3339, lng: 48.0761 },
    },
    bh: {
      pickup: 'Diplomatic Area, Manama, Bahrain',
      dropoff: 'Riffa, Bahrain',
      pickupCoords: { lat: 26.2389, lng: 50.5877 },
      dropoffCoords: { lat: 26.13, lng: 50.555 },
    },
    bd: {
      pickup: 'Gulshan, Dhaka, Bangladesh',
      dropoff: 'Uttara, Dhaka, Bangladesh',
      pickupCoords: { lat: 23.7925, lng: 90.4078 },
      dropoffCoords: { lat: 23.8759, lng: 90.3795 },
    },
    ph: {
      pickup: 'Makati, Metro Manila, Philippines',
      dropoff: 'Quezon City, Metro Manila, Philippines',
      pickupCoords: { lat: 14.5547, lng: 121.0244 },
      dropoffCoords: { lat: 14.676, lng: 121.0437 },
    },
    eg: {
      pickup: 'Downtown Cairo, Egypt',
      dropoff: 'New Cairo, Egypt',
      pickupCoords: { lat: 30.0444, lng: 31.2357 },
      dropoffCoords: { lat: 30.0074, lng: 31.4913 },
    },
    gb: {
      pickup: 'Westminster, London, UK',
      dropoff: 'Canary Wharf, London, UK',
      pickupCoords: { lat: 51.4975, lng: -0.1357 },
      dropoffCoords: { lat: 51.5054, lng: -0.0235 },
    },
    us: {
      pickup: 'Midtown Manhattan, New York, USA',
      dropoff: 'Brooklyn Downtown, New York, USA',
      pickupCoords: { lat: 40.7549, lng: -73.984 },
      dropoffCoords: { lat: 40.6929, lng: -73.987 },
    },
  };
  const key = (countryCode || 'ae').toLowerCase();
  if (defaults[key]) return defaults[key];
  const cfg = getCountryByCode(key);
  const countryPlaces = KNOWN_PLACES.filter((p) => p.countryCode === key);
  if (countryPlaces.length >= 2) {
    return {
      pickup: countryPlaces[0].name,
      dropoff: countryPlaces[1].name,
      pickupCoords: { lat: countryPlaces[0].lat, lng: countryPlaces[0].lng },
      dropoffCoords: { lat: countryPlaces[1].lat, lng: countryPlaces[1].lng },
    };
  }
  const base = resolvePlaceCoords(cfg.name);
  return {
    pickup: `${cfg.name} Central`,
    dropoff: `${cfg.name} Logistics Hub`,
    pickupCoords: base,
    dropoffCoords: { lat: Number((base.lat + 0.08).toFixed(4)), lng: Number((base.lng + 0.09).toFixed(4)) },
  };
}

export function estimateRouteFallback(pickup: string, dropoff: string) {
  const p = resolvePlaceCoords(pickup);
  const d = resolvePlaceCoords(dropoff);
  return estimateRouteFromCoords(p, d, pickup, dropoff);
}

export function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  return `${h} hr ${m} min`;
}

export interface LanguageOption {
  code: LanguageCode;
  flag: string;
  label: string;
  nativeName: string;
  rtl?: boolean;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', flag: '🇬🇧', label: 'English', nativeName: 'English' },
  { code: 'ar', flag: '🇦🇪', label: 'Arabic', nativeName: 'العربية', rtl: true },
  { code: 'ur', flag: '🇵🇰', label: 'Urdu', nativeName: 'اردو', rtl: true },
  { code: 'ur_roman', flag: '🇵🇰', label: 'Roman Urdu', nativeName: 'Roman Urdu' },
  { code: 'hi', flag: '🇮🇳', label: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'bn', flag: '🇧🇩', label: 'Bengali', nativeName: 'বাংলা' },
  { code: 'tl', flag: '🇵🇭', label: 'Tagalog', nativeName: 'Tagalog' },
  { code: 'ml', flag: '🇮🇳', label: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'ta', flag: '🇮🇳', label: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'fa', flag: '🇮🇷', label: 'Persian', nativeName: 'فارسی', rtl: true },
  { code: 'tr', flag: '🇹🇷', label: 'Turkish', nativeName: 'Türkçe' },
  { code: 'fr', flag: '🇫🇷', label: 'French', nativeName: 'Français' },
  { code: 'es', flag: '🇪🇸', label: 'Spanish', nativeName: 'Español' },
  { code: 'ru', flag: '🇷🇺', label: 'Russian', nativeName: 'Русский' },
  { code: 'zh', flag: '🇨🇳', label: 'Chinese', nativeName: '中文' },
];

export const VALID_LANGUAGE_CODES: LanguageCode[] = LANGUAGE_OPTIONS.map((l) => l.code);

export function isRtlLanguage(lang: LanguageCode): boolean {
  return lang === 'ar' || lang === 'ur' || lang === 'fa';
}

const EN_STRINGS: Record<string, string> = {
  appTagline: 'Smart Choice Service',
  iAmCustomer: 'I AM CUSTOMER',
  iAmDriver: 'I AM DRIVER',
  loginExisting: 'Login Existing User',
  createAccount: 'Create Account',
  selectCountry: 'Country & Currency (195+ Countries)',
  appLanguage: 'App Language',
  enterMobile: 'Enter Mobile Number',
  verifyOtpLogin: 'Verify OTP & Login',
  bookRouteTitle: 'Where Are You Sending Cargo?',
  checkPriceFirst: 'Live Fare Estimate',
  pickupLabel: 'Pickup Location',
  dropoffLabel: 'Drop-off Location',
  distance: 'Distance',
  estimatedTime: 'Estimated Time',
  chooseVehicle: 'Choose Vehicle',
  bookingPayment: 'Booking & Payment',
  paymentMethod: 'Payment Method',
  cashPayment: 'Cash Payment — Pay Cash to Driver on Delivery',
  cardPayment: 'Card Payment (Saved Cards)',
  applePay: 'Apple Pay',
  walletPay: 'SMART DRIVE Wallet / Bank',
  bookNow: 'Book SMART DRIVE Now',
  whatYouCanSend: 'What You Can Send',
  myOrders: 'My Orders',
  myProfile: 'My Profile',
  myWalletBonus: 'My Wallet & Bonus',
  walletBalance: 'Wallet Balance',
  customerBonus: 'Customer Bonus',
  totalWithdrawable: 'Total Withdrawable',
  withdrawBtn: 'WITHDRAW',
  withdrawHistory: 'Withdraw History',
  driverWallet: 'Driver Wallet & Earnings',
  withdrawToBank: 'WITHDRAW TO BANK',
  liveTracking: 'Live Map & Tracking',
  orderDetails: 'Order Details',
  navHome: 'Home',
  navMap: 'Map',
  navChat: 'Chat',
  navOrders: 'Order List',
  navWallet: 'Wallet',
  navAccount: 'Account',
  cashInHand: 'Total Cash In Hand',
  depositToCompany: 'Deposit to Company',
  driverPortal: 'Driver Portal',
  acceptOrder: 'ACCEPT ORDER ✓',
  declineOrder: 'DECLINE ✕',
  markDelivered: 'MARK ORDER DELIVERED ✓',
  chatGallery: 'Gallery',
  chatCamera: 'Camera',
  chatLiveGps: 'Live GPS',
  chatQuickMsgs: 'Quick Messages',
  openLiveMapTracking: 'OPEN LIVE ROUTE MAP TRACKING',
  pendingAdminApproval: 'Admin Approval Pending',
  vatLabel: 'VAT',
};

const TRANSLATIONS: Record<LanguageCode, Record<string, string>> = {
  en: EN_STRINGS,
  ar: {
    ...EN_STRINGS,
    appTagline: 'سمارت تشويس سيرفس',
    iAmCustomer: 'أنا عميل',
    iAmDriver: 'أنا سائق',
    loginExisting: 'تسجيل الدخول',
    createAccount: 'إنشاء حساب',
    selectCountry: 'الدولة والعملة (+195 دولة)',
    appLanguage: 'لغة التطبيق',
    enterMobile: 'أدخل رقم الجوال',
    verifyOtpLogin: 'تأكيد الرمز والدخول',
    bookRouteTitle: 'إلى أين ترسل الشحنة؟',
    checkPriceFirst: 'حاسبة السعر المباشرة',
    pickupLabel: 'موقع الاستلام',
    dropoffLabel: 'موقع التسليم',
    distance: 'المسافة',
    estimatedTime: 'الوقت المتوقع',
    chooseVehicle: 'اختر المركبة',
    bookingPayment: 'الحجز والدفع',
    paymentMethod: 'طريقة الدفع',
    cashPayment: 'الدفع نقداً — ادفع كاش للسائق عند التسليم',
    cardPayment: 'الدفع بالبطاقة (البطاقات المحفوظة)',
    applePay: 'آبل باي',
    walletPay: 'محفظة سمارت درايف / البنك',
    bookNow: 'احجز سمارت درايف الآن',
    whatYouCanSend: 'ماذا يمكنك أن ترسل',
    myOrders: 'طلباتي',
    myProfile: 'ملفي الشخصي',
    myWalletBonus: 'محفظتي والمكافآت',
    walletBalance: 'رصيد المحفظة',
    customerBonus: 'مكافأة العميل',
    totalWithdrawable: 'الرصيد القابل للسحب',
    withdrawBtn: 'سحب الرصيد',
    withdrawHistory: 'سجل السحب',
    driverWallet: 'محفظة السائق والأرباح',
    withdrawToBank: 'سحب إلى البنك',
    liveTracking: 'الخريطة والتتبع المباشر',
    orderDetails: 'تفاصيل الطلب',
    navHome: 'الرئيسية',
    navMap: 'الخريطة',
    navChat: 'المحادثة',
    navOrders: 'الطلبات',
    navWallet: 'المحفظة',
    navAccount: 'الحساب',
    cashInHand: 'إجمالي النقد باليد',
    depositToCompany: 'إيداع للشركة',
    driverPortal: 'بوابة السائق',
    acceptOrder: 'قبول الطلب ✓',
    declineOrder: 'رفض ✕',
    markDelivered: 'تم التسليم ✓',
    chatGallery: 'المعرض',
    chatCamera: 'الكاميرا',
    chatLiveGps: 'موقع GPS',
    chatQuickMsgs: 'رسائل سريعة',
    openLiveMapTracking: 'فتح تتبع المسار المباشر',
    pendingAdminApproval: 'بانتظار موافقة الإدارة',
    vatLabel: 'ضريبة',
  },
  ur: {
    ...EN_STRINGS,
    appTagline: 'سمارٹ چوائس سروس',
    iAmCustomer: 'میں کسٹمر ہوں',
    iAmDriver: 'میں ڈرائیور ہوں',
    loginExisting: 'لاگ ان کریں',
    createAccount: 'نیا اکاؤنٹ بنائیں',
    selectCountry: 'ملک اور کرنسی منتخب کریں (+195 ممالک)',
    appLanguage: 'ایپ کی زبان',
    enterMobile: 'موبائل نمبر درج کریں',
    verifyOtpLogin: 'او ٹی پی تصدیق اور لاگ ان',
    bookRouteTitle: 'سامان کہاں سے کہاں بھیجنا ہے؟',
    checkPriceFirst: 'لائیو کرایہ دیکھیں',
    pickupLabel: 'سامان اٹھانے کی جگہ (پک اپ)',
    dropoffLabel: 'سامان پہنچانے کی جگہ (ڈراپ)',
    distance: 'کل فاصلہ',
    estimatedTime: 'متوقع وقت',
    chooseVehicle: 'گاڑی منتخب کریں',
    bookingPayment: 'بکنگ اور ادائیگی',
    paymentMethod: 'ادائیگی کا طریقہ',
    cashPayment: 'کیش ادائیگی — ڈرائیور کو موقع پر کیش دیں',
    cardPayment: 'کارڈ ادائیگی (محفوظ کارڈز)',
    applePay: 'ایپل پے',
    walletPay: 'سمارٹ ڈرائیو والٹ / بینک',
    bookNow: 'ابھی سمارٹ ڈرائیو بک کریں',
    whatYouCanSend: 'آپ کیا کیا بھیج سکتے ہیں؟',
    myOrders: 'میرے آرڈرز',
    myProfile: 'میری پروفائل',
    myWalletBonus: 'میرا والٹ اور بونس',
    walletBalance: 'والٹ بیلنس',
    customerBonus: 'کسٹمر بونس',
    totalWithdrawable: 'نکالنے کے قابل رقم',
    withdrawBtn: 'رقم نکالیں (WITHDRAW)',
    withdrawHistory: 'رقم نکالنے کی تفصیل',
    driverWallet: 'ڈرائیور والٹ اور کمائی',
    withdrawToBank: 'بینک میں رقم نکالیں',
    liveTracking: 'لائیو میپ اور ٹریکنگ',
    orderDetails: 'آرڈر کی تفصیلات',
    navHome: 'ہوم',
    navMap: 'میپ',
    navChat: 'چیٹ',
    navOrders: 'آرڈرز',
    navWallet: 'والٹ',
    navAccount: 'اکاؤنٹ',
    cashInHand: 'کل نقد رقم ہاتھ میں',
    depositToCompany: 'کمپنی میں جمع کروائیں',
    driverPortal: 'ڈرائیور پورٹل',
    acceptOrder: 'آرڈر قبول کریں ✓',
    declineOrder: 'مسترد کریں ✕',
    markDelivered: 'آرڈر ڈیلیور ہو گیا ✓',
    chatGallery: 'گیلری',
    chatCamera: 'کیمرہ',
    chatLiveGps: 'لائیو GPS',
    chatQuickMsgs: 'فوری پیغامات',
    openLiveMapTracking: 'لائیو روٹ میپ کھولیں',
    pendingAdminApproval: 'ایڈمن کی منظوری زیر التواء ہے',
    vatLabel: 'ویٹ',
  },
  ur_roman: {
    ...EN_STRINGS,
    appTagline: 'Smart Choice Service',
    iAmCustomer: 'Main Customer Hoon',
    iAmDriver: 'Main Driver Hoon',
    loginExisting: 'Login Karein',
    createAccount: 'Naya Account Banayein',
    selectCountry: 'Country aur Currency Chunein (+195 Countries)',
    appLanguage: 'App Ki Language',
    enterMobile: 'Mobile Number Likhein',
    verifyOtpLogin: 'OTP Verify Karein aur Login Karein',
    bookRouteTitle: 'Saman Kahan Bhejna Hai?',
    checkPriceFirst: 'Live Kiraya Dekhein',
    pickupLabel: 'Pickup Jagah',
    dropoffLabel: 'Drop-off Jagah',
    distance: 'Faasla',
    estimatedTime: 'Mutawaqqe Waqt',
    chooseVehicle: 'Gaari Chunein',
    bookingPayment: 'Booking aur Payment',
    paymentMethod: 'Payment Ka Tariqa',
    cashPayment: 'Cash Payment — Delivery Par Driver Ko Cash Dein',
    cardPayment: 'Card Payment (Mahfooz Cards)',
    applePay: 'Apple Pay',
    walletPay: 'SMART DRIVE Wallet / Bank',
    bookNow: 'Abhi SMART DRIVE Book Karein',
    whatYouCanSend: 'Aap Kya Kya Bhej Sakte Hain?',
    myOrders: 'Mere Orders',
    myProfile: 'Meri Profile',
    myWalletBonus: 'Mera Wallet aur Bonus',
    walletBalance: 'Wallet Balance',
    customerBonus: 'Customer Bonus',
    totalWithdrawable: 'Nikalne Ke Qabil Raqam',
    withdrawBtn: 'PAISE NIKALEIN',
    withdrawHistory: 'Withdraw History',
    driverWallet: 'Driver Wallet aur Kamai',
    withdrawToBank: 'BANK MEIN NIKALEIN',
    liveTracking: 'Live Map aur Tracking',
    orderDetails: 'Order Ki Tafseel',
    navHome: 'Home',
    navMap: 'Map',
    navChat: 'Chat',
    navOrders: 'Orders',
    navWallet: 'Wallet',
    navAccount: 'Account',
    cashInHand: 'Haath Mein Kul Cash',
    depositToCompany: 'Company Mein Jama Karein',
    driverPortal: 'Driver Portal',
    acceptOrder: 'Order Qabool Karein ✓',
    declineOrder: 'Inkaar Karein ✕',
    markDelivered: 'Deliver Ho Gaya ✓',
    chatGallery: 'Gallery',
    chatCamera: 'Camera',
    chatLiveGps: 'Live GPS',
    chatQuickMsgs: 'Fauri Paighamat',
    openLiveMapTracking: 'Live Route Map Kholen',
    pendingAdminApproval: 'Admin Approval Baaqi Hai',
    vatLabel: 'VAT',
  },
  hi: {
    ...EN_STRINGS,
    appTagline: 'स्मार्ट चॉइस सर्विस',
    iAmCustomer: 'मैं ग्राहक हूँ',
    iAmDriver: 'मैं ड्राइवर हूँ',
    loginExisting: 'लॉगिन करें',
    createAccount: 'नया खाता बनाएं',
    selectCountry: 'देश और मुद्रा (195+ देश)',
    appLanguage: 'ऐप की भाषा',
    enterMobile: 'मोबाइल नंबर दर्ज करें',
    verifyOtpLogin: 'OTP सत्यापित करें',
    bookRouteTitle: 'सामान कहाँ भेजना है?',
    checkPriceFirst: 'लाइव किराया',
    pickupLabel: 'पिकअप स्थान',
    dropoffLabel: 'ड्रॉप स्थान',
    distance: 'दूरी',
    estimatedTime: 'अनुमानित समय',
    chooseVehicle: 'वाहन चुनें',
    bookingPayment: 'बुकिंग और भुगतान',
    paymentMethod: 'भुगतान का तरीका',
    cashPayment: 'कैश भुगतान — डिलीवरी पर ड्राइवर को दें',
    cardPayment: 'कार्ड भुगतान',
    applePay: 'ऐप्पल पे',
    walletPay: 'स्मार्ट ड्राइव वॉलेट',
    bookNow: 'अभी बुक करें',
    whatYouCanSend: 'आप क्या भेज सकते हैं',
    myOrders: 'मेरे ऑर्डर',
    myProfile: 'मेरी प्रोफ़ाइल',
    myWalletBonus: 'मेरा वॉलेट और बोनस',
    walletBalance: 'वॉलेट बैलेंस',
    customerBonus: 'ग्राहक बोनस',
    totalWithdrawable: 'कुल निकालने योग्य',
    withdrawBtn: 'पैसे निकालें',
    withdrawHistory: 'निकासी इतिहास',
    driverWallet: 'ड्राइवर वॉलेट और कमाई',
    withdrawToBank: 'बैंक में निकालें',
    liveTracking: 'लाइव मैप और ट्रैकिंग',
    orderDetails: 'ऑर्डर विवरण',
    navHome: 'होम',
    navMap: 'मैप',
    navChat: 'चैट',
    navOrders: 'ऑर्डर',
    navWallet: 'वॉलेट',
    navAccount: 'खाता',
    cashInHand: 'हाथ में कुल नकद',
    depositToCompany: 'कंपनी में जमा करें',
    driverPortal: 'ड्राइवर पोर्टल',
    acceptOrder: 'स्वीकार करें ✓',
    declineOrder: 'अस्वीकार ✕',
    markDelivered: 'डिलीवर हुआ ✓',
    chatGallery: 'गैलरी',
    chatCamera: 'कैमरा',
    chatLiveGps: 'लाइव GPS',
    chatQuickMsgs: 'त्वरित संदेश',
    openLiveMapTracking: 'लाइव रूट मैप खोलें',
    pendingAdminApproval: 'एडमिन की मंज़ूरी बाकी है',
    vatLabel: 'वैट',
  },
  bn: {
    ...EN_STRINGS,
    appTagline: 'স্মার্ট চয়েস সার্ভিস',
    iAmCustomer: 'আমি গ্রাহক',
    iAmDriver: 'আমি ড্রাইভার',
    loginExisting: 'লগইন করুন',
    createAccount: 'নতুন অ্যাকাউন্ট',
    selectCountry: 'দেশ ও মুদ্রা (১৯৫+ দেশ)',
    appLanguage: 'অ্যাপের ভাষা',
    enterMobile: 'মোবাইল নম্বর লিখুন',
    verifyOtpLogin: 'OTP যাচাই ও লগইন',
    bookRouteTitle: 'কোথায় মালামাল পাঠাবেন?',
    checkPriceFirst: 'লাইভ ভাড়ার হিসাব',
    pickupLabel: 'পিকআপ ঠিকানা',
    dropoffLabel: 'ড্রপ ঠিকানা',
    distance: 'দূরত্ব',
    estimatedTime: 'আনুমানিক সময়',
    chooseVehicle: 'গাড়ি নির্বাচন করুন',
    bookingPayment: 'বুকিং ও পেমেন্ট',
    paymentMethod: 'পেমেন্ট মাধ্যম',
    cashPayment: 'নগদ পেমেন্ট — ডেলিভারিতে ড্রাইভারকে দিন',
    cardPayment: 'কার্ড পেমেন্ট (সংরক্ষিত কার্ড)',
    applePay: 'অ্যাপল পে',
    walletPay: 'স্মার্ট ড্রাইভ ওয়ালেট / ব্যাংক',
    bookNow: 'এখনই বুক করুন',
    whatYouCanSend: 'যা পাঠাতে পারবেন',
    myOrders: 'আমার অর্ডার',
    myProfile: 'আমার প্রোফাইল',
    myWalletBonus: 'আমার ওয়ালেট ও বোনাস',
    walletBalance: 'ওয়ালেট ব্যালেন্স',
    customerBonus: 'গ্রাহক বোনাস',
    totalWithdrawable: 'উত্তোলনযোগ্য মোট',
    withdrawBtn: 'টাকা তুলুন',
    withdrawHistory: 'উত্তোলনের ইতিহাস',
    driverWallet: 'ড্রাইভার ওয়ালেট ও আয়',
    withdrawToBank: 'ব্যাংকে তুলুন',
    liveTracking: 'লাইভ ম্যাপ ট্র্যাকিং',
    orderDetails: 'অর্ডার বিবরণ',
    navHome: 'হোম',
    navMap: 'ম্যাপ',
    navChat: 'চ্যাট',
    navOrders: 'অর্ডার',
    navWallet: 'ওয়ালেট',
    navAccount: 'অ্যাকাউন্ট',
    cashInHand: 'হাতে মোট নগদ',
    depositToCompany: 'কোম্পানিতে জমা দিন',
    driverPortal: 'ড্রাইভার পোর্টাল',
    acceptOrder: 'গ্রহণ করুন ✓',
    declineOrder: 'প্রত্যাখ্যান ✕',
    markDelivered: 'ডেলিভারি সম্পন্ন ✓',
    chatGallery: 'গ্যালারি',
    chatCamera: 'ক্যামেরা',
    chatLiveGps: 'লাইভ GPS',
    chatQuickMsgs: 'দ্রুত বার্তা',
    openLiveMapTracking: 'লাইভ রুট ম্যাপ খুলুন',
    pendingAdminApproval: 'অ্যাডমিন অনুমোদনের অপেক্ষায়',
    vatLabel: 'ভ্যাট',
  },
  tl: {
    ...EN_STRINGS,
    appTagline: 'Smart Choice Service',
    iAmCustomer: 'AKO AY CUSTOMER',
    iAmDriver: 'AKO AY DRIVER',
    loginExisting: 'Mag-login',
    createAccount: 'Gumawa ng Account',
    selectCountry: 'Bansa at Pera (195+ Bansa)',
    appLanguage: 'Wika ng App',
    enterMobile: 'Ilagay ang Mobile Number',
    verifyOtpLogin: 'I-verify ang OTP at Mag-login',
    bookRouteTitle: 'Saan Magpapadala ng Kargamento?',
    checkPriceFirst: 'Live na Tantya ng Pamasahe',
    pickupLabel: 'Lokasyon ng Pickup',
    dropoffLabel: 'Lokasyon ng Paghahatid',
    distance: 'Distansya',
    estimatedTime: 'Tinatayang Oras',
    chooseVehicle: 'Pumili ng Sasakyan',
    bookingPayment: 'Booking at Bayad',
    paymentMethod: 'Paraan ng Bayad',
    cashPayment: 'Cash Payment — Magbayad ng Cash sa Driver',
    cardPayment: 'Bayad sa Card (Mga Naka-save na Card)',
    applePay: 'Apple Pay',
    walletPay: 'SMART DRIVE Wallet / Bangko',
    bookNow: 'I-book Ngayon',
    whatYouCanSend: 'Mga Maaaring Ipadala',
    myOrders: 'Mga Order Ko',
    myProfile: 'Aking Profile',
    myWalletBonus: 'Wallet at Bonus Ko',
    walletBalance: 'Balanse ng Wallet',
    customerBonus: 'Bonus ng Customer',
    totalWithdrawable: 'Kabuuang Pwedeng I-withdraw',
    withdrawBtn: 'MAG-WITHDRAW',
    withdrawHistory: 'Kasaysayan ng Withdraw',
    driverWallet: 'Wallet at Kita ng Driver',
    withdrawToBank: 'I-WITHDRAW SA BANGKO',
    liveTracking: 'Live na Mapa at Tracking',
    orderDetails: 'Detalye ng Order',
    navHome: 'Home',
    navMap: 'Mapa',
    navChat: 'Chat',
    navOrders: 'Orders',
    navWallet: 'Wallet',
    navAccount: 'Account',
    cashInHand: 'Kabuuang Cash sa Kamay',
    depositToCompany: 'Ideposito sa Kumpanya',
    driverPortal: 'Portal ng Driver',
    acceptOrder: 'TANGGAPIN ✓',
    declineOrder: 'TANGGIHAN ✕',
    markDelivered: 'NAIHATID NA ✓',
    chatGallery: 'Gallery',
    chatCamera: 'Kamera',
    chatLiveGps: 'Live GPS',
    chatQuickMsgs: 'Mabilisang Mensahe',
    openLiveMapTracking: 'BUKSAN ANG LIVE NA MAPA',
    pendingAdminApproval: 'Naghihintay ng Pag-apruba ng Admin',
    vatLabel: 'VAT',
  },
  ml: {
    ...EN_STRINGS,
    appTagline: 'സ്മാർട്ട് ചോയ്സ് സർവീസ്',
    iAmCustomer: 'ഞാൻ ഉപഭോക്താവ്',
    iAmDriver: 'ഞാൻ ഡ്രൈവർ',
    loginExisting: 'ലോഗിൻ',
    createAccount: 'അക്കൗണ്ട് ഉണ്ടാക്കുക',
    selectCountry: 'രാജ്യവും കറൻസിയും (195+ രാജ്യങ്ങൾ)',
    appLanguage: 'ആപ്പ് ഭാഷ',
    enterMobile: 'മൊബൈൽ നമ്പർ നൽകുക',
    verifyOtpLogin: 'OTP പരിശോധിച്ച് ലോഗിൻ ചെയ്യുക',
    bookRouteTitle: 'സാധനങ്ങൾ എവിടേക്ക് അയക്കണം?',
    checkPriceFirst: 'ലൈവ് നിരക്ക് കണക്കാക്കുക',
    pickupLabel: 'പിക്കപ്പ് സ്ഥലം',
    dropoffLabel: 'ഡ്രോപ്പ് സ്ഥലം',
    distance: 'ദൂരം',
    estimatedTime: 'സമയം',
    chooseVehicle: 'വാഹനം തിരഞ്ഞെടുക്കുക',
    bookingPayment: 'ബുക്കിംഗും പേയ്മെന്റും',
    paymentMethod: 'പേയ്മെന്റ് രീതി',
    cashPayment: 'ക്യാഷ് പേയ്മെന്റ് — ഡെലിവറിയിൽ ഡ്രൈവർക്ക് നൽകുക',
    cardPayment: 'കാർഡ് പേയ്മെന്റ്',
    applePay: 'ആപ്പിൾ പേ',
    walletPay: 'സ്മാർട്ട് ഡ്രൈവ് വാലറ്റ് / ബാങ്ക്',
    bookNow: 'ഇപ്പോൾ ബുക്ക് ചെയ്യുക',
    whatYouCanSend: 'അയക്കാൻ കഴിയുന്നവ',
    myOrders: 'എന്റെ ഓർഡറുകൾ',
    myProfile: 'പ്രൊഫൈൽ',
    myWalletBonus: 'എന്റെ വാലറ്റും ബോണസും',
    walletBalance: 'വാലറ്റ് ബാലൻസ്',
    customerBonus: 'കസ്റ്റമർ ബോണസ്',
    totalWithdrawable: 'പിൻവലിക്കാവുന്ന തുക',
    withdrawBtn: 'പിൻവലിക്കുക',
    withdrawHistory: 'പിൻവലിക്കൽ ചരിത്രം',
    driverWallet: 'ഡ്രൈവർ വാലറ്റ്',
    withdrawToBank: 'ബാങ്കിലേക്ക് പിൻവലിക്കുക',
    liveTracking: 'ലൈവ് മാപ്പ്',
    orderDetails: 'ഓർഡർ വിശദാംശങ്ങൾ',
    navHome: 'ഹോം',
    navMap: 'മാപ്പ്',
    navChat: 'ചാറ്റ്',
    navOrders: 'ഓർഡറുകൾ',
    navWallet: 'വാലറ്റ്',
    navAccount: 'അക്കൗണ്ട്',
    cashInHand: 'കൈയിലുള്ള ആകെ പണം',
    depositToCompany: 'കമ്പനിയിൽ നിക്ഷേപിക്കുക',
    driverPortal: 'ഡ്രൈവർ പോർട്ടൽ',
    acceptOrder: 'സ്വീകരിക്കുക ✓',
    declineOrder: 'നിരസിക്കുക ✕',
    markDelivered: 'ഡെലിവറി പൂർത്തിയായി ✓',
    chatGallery: 'ഗാലറി',
    chatCamera: 'ക്യാമറ',
    chatLiveGps: 'ലൈവ് GPS',
    chatQuickMsgs: 'വേഗ സന്ദേശങ്ങൾ',
    openLiveMapTracking: 'ലൈവ് റൂട്ട് മാപ്പ് തുറക്കുക',
    pendingAdminApproval: 'അഡ്മിൻ അംഗീകാരം കാത്തിരിക്കുന്നു',
    vatLabel: 'വാറ്റ്',
  },
  ta: {
    ...EN_STRINGS,
    appTagline: 'ஸ்மார்ட் சாய்ஸ் சர்வீஸ்',
    iAmCustomer: 'நான் வாடிக்கையாளர்',
    iAmDriver: 'நான் ஓட்டுநர்',
    loginExisting: 'உள்நுழைக',
    createAccount: 'கணக்கு உருவாக்குக',
    selectCountry: 'நாடு & நாணயம் (195+ நாடுகள்)',
    appLanguage: 'செயலி மொழி',
    enterMobile: 'மொபைல் எண்ணை உள்ளிடவும்',
    verifyOtpLogin: 'OTP சரிபார்த்து உள்நுழைக',
    bookRouteTitle: 'சரக்கு எங்கே அனுப்ப வேண்டும்?',
    checkPriceFirst: 'நேரடி கட்டண மதிப்பீடு',
    pickupLabel: 'எடுக்கும் இடம்',
    dropoffLabel: 'இறக்கும் இடம்',
    distance: 'தூரம்',
    estimatedTime: 'நேரம்',
    chooseVehicle: 'வாகனத்தைத் தேர்வு செய்க',
    bookingPayment: 'முன்பதிவு & கட்டணம்',
    paymentMethod: 'கட்டண முறை',
    cashPayment: 'ரொக்கப் பணம் — டெலிவரியில் ஓட்டுநரிடம் செலுத்தவும்',
    cardPayment: 'கார்டு கட்டணம்',
    applePay: 'ஆப்பிள் பே',
    walletPay: 'ஸ்மார்ட் டிரைவ் வாலட் / வங்கி',
    bookNow: 'இப்போது முன்பதிவு செய்க',
    whatYouCanSend: 'நீங்கள் அனுப்பக்கூடியவை',
    myOrders: 'என் ஆர்டர்கள்',
    myProfile: 'என் சுயவிவரம்',
    myWalletBonus: 'என் வாலட் & போனஸ்',
    walletBalance: 'வாலட் இருப்பு',
    customerBonus: 'வாடிக்கையாளர் போனஸ்',
    totalWithdrawable: 'திரும்பப் பெறக்கூடிய மொத்தம்',
    withdrawBtn: 'பணம் எடுக்க',
    withdrawHistory: 'பணம் எடுத்த வரலாறு',
    driverWallet: 'ஓட்டுநர் வாலட்',
    withdrawToBank: 'வங்கிக்கு மாற்றவும்',
    liveTracking: 'நேரடி வரைபடம்',
    orderDetails: 'ஆர்டர் விவரங்கள்',
    navHome: 'முகப்பு',
    navMap: 'வரைபடம்',
    navChat: 'அரட்டை',
    navOrders: 'ஆர்டர்கள்',
    navWallet: 'வாலட்',
    navAccount: 'கணக்கு',
    cashInHand: 'கையில் உள்ள மொத்த பணம்',
    depositToCompany: 'நிறுவனத்தில் டெபாசிட் செய்க',
    driverPortal: 'ஓட்டுநர் போர்டல்',
    acceptOrder: 'ஏற்கவும் ✓',
    declineOrder: 'நிராகரி ✕',
    markDelivered: 'டெலிவரி முடிந்தது ✓',
    chatGallery: 'கேலரி',
    chatCamera: 'கேமரா',
    chatLiveGps: 'நேரடி GPS',
    chatQuickMsgs: 'விரைவு செய்திகள்',
    openLiveMapTracking: 'நேரடி வழி வரைபடத்தைத் திறக்கவும்',
    pendingAdminApproval: 'நிர்வாக ஒப்புதல் நிலுவையில் உள்ளது',
    vatLabel: 'வாட்',
  },
  fa: {
    ...EN_STRINGS,
    appTagline: 'اسمارت چویس سرویس',
    iAmCustomer: 'من مشتری هستم',
    iAmDriver: 'من راننده هستم',
    loginExisting: 'ورود به حساب',
    createAccount: 'ایجاد حساب کاربری',
    selectCountry: 'کشور و ارز (+۱۹۵ کشور)',
    appLanguage: 'زبان برنامه',
    enterMobile: 'شماره موبایل را وارد کنید',
    verifyOtpLogin: 'تایید کد و ورود',
    bookRouteTitle: 'بار را به کجا ارسال می‌کنید؟',
    checkPriceFirst: 'محاسبه زنده قیمت',
    pickupLabel: 'مبدا بارگیری',
    dropoffLabel: 'مقصد تحویل',
    distance: 'مسافت',
    estimatedTime: 'زمان تخمینی',
    chooseVehicle: 'انتخاب خودرو',
    bookingPayment: 'رزرو و پرداخت',
    paymentMethod: 'روش پرداخت',
    cashPayment: 'پرداخت نقدی — پرداخت به راننده هنگام تحویل',
    cardPayment: 'پرداخت با کارت',
    applePay: 'اپل پی',
    walletPay: 'کیف پول اسمارت درایو / بانک',
    bookNow: 'ثبت سفارش فوری',
    whatYouCanSend: 'اقلام قابل ارسال',
    myOrders: 'سفارش‌های من',
    myProfile: 'پروفایل من',
    myWalletBonus: 'کیف پول و پاداش من',
    walletBalance: 'موجودی کیف پول',
    customerBonus: 'پاداش مشتری',
    totalWithdrawable: 'مبلغ قابل برداشت',
    withdrawBtn: 'برداشت وجه',
    withdrawHistory: 'سابقه برداشت',
    driverWallet: 'کیف پول و درآمد راننده',
    withdrawToBank: 'برداشت به بانک',
    liveTracking: 'نقشه و ردیابی زنده',
    orderDetails: 'جزئیات سفارش',
    navHome: 'خانه',
    navMap: 'نقشه',
    navChat: 'چت',
    navOrders: 'سفارش‌ها',
    navWallet: 'کیف پول',
    navAccount: 'حساب',
    cashInHand: 'کل وجه نقد در دست',
    depositToCompany: 'واریز به شرکت',
    driverPortal: 'پورتال راننده',
    acceptOrder: 'پذیرش سفارش ✓',
    declineOrder: 'رد سفارش ✕',
    markDelivered: 'تحویل داده شد ✓',
    chatGallery: 'گالری',
    chatCamera: 'دوربین',
    chatLiveGps: 'موقعیت زنده',
    chatQuickMsgs: 'پیام سریع',
    openLiveMapTracking: 'باز کردن نقشه ردیابی زنده',
    pendingAdminApproval: 'در انتظار تایید مدیریت',
    vatLabel: 'مالیات',
  },
  tr: {
    ...EN_STRINGS,
    appTagline: 'Smart Choice Service',
    iAmCustomer: 'MÜŞTERİYİM',
    iAmDriver: 'SÜRÜCÜYÜM',
    loginExisting: 'Giriş Yap',
    createAccount: 'Hesap Oluştur',
    selectCountry: 'Ülke & Para Birimi (195+ Ülke)',
    appLanguage: 'Uygulama Dili',
    enterMobile: 'Telefon Numarası Girin',
    verifyOtpLogin: 'OTP Doğrula ve Giriş Yap',
    bookRouteTitle: 'Kargoyu Nereye Gönderiyorsunuz?',
    checkPriceFirst: 'Canlı Ücret Tahmini',
    pickupLabel: 'Alış Noktası',
    dropoffLabel: 'Teslimat Noktası',
    distance: 'Mesafe',
    estimatedTime: 'Tahmini Süre',
    chooseVehicle: 'Araç Seçin',
    bookingPayment: 'Rezervasyon ve Ödeme',
    paymentMethod: 'Ödeme Yöntemi',
    cashPayment: 'Nakit Ödeme — Teslimatta Sürücüye Öde',
    cardPayment: 'Kartla Ödeme',
    applePay: 'Apple Pay',
    walletPay: 'SMART DRIVE Cüzdan / Banka',
    bookNow: 'Hemen Rezervasyon Yap',
    whatYouCanSend: 'Neler Gönderebilirsiniz',
    myOrders: 'Siparişlerim',
    myProfile: 'Profilim',
    myWalletBonus: 'Cüzdanım ve Bonus',
    walletBalance: 'Cüzdan Bakiyesi',
    customerBonus: 'Müşteri Bonusu',
    totalWithdrawable: 'Çekilebilir Tutar',
    withdrawBtn: 'PARA ÇEK',
    withdrawHistory: 'Para Çekme Geçmişi',
    driverWallet: 'Sürücü Cüzdanı ve Kazanç',
    withdrawToBank: 'BANKAYA ÇEK',
    liveTracking: 'Canlı Harita Takibi',
    orderDetails: 'Sipariş Detayı',
    navHome: 'Ana Sayfa',
    navMap: 'Harita',
    navChat: 'Sohbet',
    navOrders: 'Siparişler',
    navWallet: 'Cüzdan',
    navAccount: 'Hesap',
    cashInHand: 'Eldeki Toplam Nakit',
    depositToCompany: 'Şirkete Yatır',
    driverPortal: 'Sürücü Portalı',
    acceptOrder: 'ONAYLA ✓',
    declineOrder: 'REDDET ✕',
    markDelivered: 'TESLİM EDİLDİ ✓',
    chatGallery: 'Galeri',
    chatCamera: 'Kamera',
    chatLiveGps: 'Canlı GPS',
    chatQuickMsgs: 'Hızlı Mesajlar',
    openLiveMapTracking: 'CANLI ROTA HARİTASINI AÇ',
    pendingAdminApproval: 'Yönetici Onayı Bekliyor',
    vatLabel: 'KDV',
  },
  fr: {
    ...EN_STRINGS,
    appTagline: 'Smart Choice Service',
    iAmCustomer: 'JE SUIS CLIENT',
    iAmDriver: 'JE SUIS CHAUFFEUR',
    loginExisting: 'Connexion',
    createAccount: 'Créer un compte',
    selectCountry: 'Pays & Devise (195+ Pays)',
    appLanguage: 'Langue de l’application',
    enterMobile: 'Numéro de mobile',
    verifyOtpLogin: 'Vérifier OTP & Connexion',
    bookRouteTitle: 'Où envoyez-vous votre colis ?',
    checkPriceFirst: 'Estimation en direct',
    pickupLabel: 'Lieu de prise en charge',
    dropoffLabel: 'Lieu de livraison',
    distance: 'Distance',
    estimatedTime: 'Temps estimé',
    chooseVehicle: 'Choisir le véhicule',
    bookingPayment: 'Réservation & Paiement',
    paymentMethod: 'Mode de paiement',
    cashPayment: 'Paiement en espèces à la livraison',
    cardPayment: 'Paiement par carte',
    applePay: 'Apple Pay',
    walletPay: 'Portefeuille SMART DRIVE / Banque',
    bookNow: 'Réserver maintenant',
    whatYouCanSend: 'Ce que vous pouvez envoyer',
    myOrders: 'Mes commandes',
    myProfile: 'Mon profil',
    myWalletBonus: 'Portefeuille & Bonus',
    walletBalance: 'Solde du portefeuille',
    customerBonus: 'Bonus Client',
    totalWithdrawable: 'Total retirable',
    withdrawBtn: 'RETIRER',
    withdrawHistory: 'Historique des retraits',
    driverWallet: 'Portefeuille Chauffeur',
    withdrawToBank: 'RETIRER VERS BANQUE',
    liveTracking: 'Carte & Suivi en direct',
    orderDetails: 'Détails commande',
    navHome: 'Accueil',
    navMap: 'Carte',
    navChat: 'Chat',
    navOrders: 'Commandes',
    navWallet: 'Portefeuille',
    navAccount: 'Compte',
    cashInHand: 'Espèces en main',
    depositToCompany: 'Déposer à la société',
    driverPortal: 'Portail Chauffeur',
    acceptOrder: 'ACCEPTER ✓',
    declineOrder: 'REFUSER ✕',
    markDelivered: 'LIVRÉ ✓',
    chatGallery: 'Galerie',
    chatCamera: 'Caméra',
    chatLiveGps: 'GPS Direct',
    chatQuickMsgs: 'Messages rapides',
    openLiveMapTracking: 'OUVRIR LA CARTE EN DIRECT',
    pendingAdminApproval: "En attente d'approbation Admin",
    vatLabel: 'TVA',
  },
  es: {
    ...EN_STRINGS,
    appTagline: 'Smart Choice Service',
    iAmCustomer: 'SOY CLIENTE',
    iAmDriver: 'SOY CONDUCTOR',
    loginExisting: 'Iniciar Sesión',
    createAccount: 'Crear Cuenta',
    selectCountry: 'País y Moneda (195+ Países)',
    appLanguage: 'Idioma de la App',
    enterMobile: 'Número de móvil',
    verifyOtpLogin: 'Verificar OTP e Iniciar Sesión',
    bookRouteTitle: '¿A dónde envías la carga?',
    checkPriceFirst: 'Tarifa estimada en vivo',
    pickupLabel: 'Punto de recogida',
    dropoffLabel: 'Punto de entrega',
    distance: 'Distancia',
    estimatedTime: 'Tiempo estimado',
    chooseVehicle: 'Elegir vehículo',
    bookingPayment: 'Reserva y Pago',
    paymentMethod: 'Método de pago',
    cashPayment: 'Pago en efectivo al conductor',
    cardPayment: 'Pago con tarjeta',
    applePay: 'Apple Pay',
    walletPay: 'Billetera SMART DRIVE / Banco',
    bookNow: 'Reservar ahora',
    whatYouCanSend: 'Qué puedes enviar',
    myOrders: 'Mis pedidos',
    myProfile: 'Mi perfil',
    myWalletBonus: 'Billetera y Bono',
    walletBalance: 'Saldo de billetera',
    customerBonus: 'Bono de cliente',
    totalWithdrawable: 'Total retirable',
    withdrawBtn: 'RETIRAR',
    withdrawHistory: 'Historial de retiros',
    driverWallet: 'Billetera del Conductor',
    withdrawToBank: 'RETIRAR AL BANCO',
    liveTracking: 'Mapa y Rastreo en Vivo',
    orderDetails: 'Detalles del pedido',
    navHome: 'Inicio',
    navMap: 'Mapa',
    navChat: 'Chat',
    navOrders: 'Pedidos',
    navWallet: 'Billetera',
    navAccount: 'Cuenta',
    cashInHand: 'Efectivo en mano',
    depositToCompany: 'Depositar a la empresa',
    driverPortal: 'Portal del Conductor',
    acceptOrder: 'ACEPTAR ✓',
    declineOrder: 'RECHAZAR ✕',
    markDelivered: 'ENTREGADO ✓',
    chatGallery: 'Galería',
    chatCamera: 'Cámara',
    chatLiveGps: 'GPS en vivo',
    chatQuickMsgs: 'Mensajes rápidos',
    openLiveMapTracking: 'ABRIR MAPA EN VIVO',
    pendingAdminApproval: 'Pendiente de aprobación Admin',
    vatLabel: 'IVA',
  },
  ru: {
    ...EN_STRINGS,
    appTagline: 'Smart Choice Service',
    iAmCustomer: 'Я КЛИЕНТ',
    iAmDriver: 'Я ВОДИТЕЛЬ',
    loginExisting: 'Войти',
    createAccount: 'Создать аккаунт',
    selectCountry: 'Страна и валюта (195+ стран)',
    appLanguage: 'Язык приложения',
    enterMobile: 'Введите номер телефона',
    verifyOtpLogin: 'Подтвердить OTP и войти',
    bookRouteTitle: 'Куда отправить груз?',
    checkPriceFirst: 'Расчёт стоимости',
    pickupLabel: 'Адрес отправления',
    dropoffLabel: 'Адрес доставки',
    distance: 'Расстояние',
    estimatedTime: 'Время в пути',
    chooseVehicle: 'Выберите транспорт',
    bookingPayment: 'Бронирование и оплата',
    paymentMethod: 'Способ оплаты',
    cashPayment: 'Наличные — оплата водителю при получении',
    cardPayment: 'Оплата картой',
    applePay: 'Apple Pay',
    walletPay: 'Кошелёк SMART DRIVE / Банк',
    bookNow: 'Заказать сейчас',
    whatYouCanSend: 'Что можно отправить',
    myOrders: 'Мои заказы',
    myProfile: 'Мой профиль',
    myWalletBonus: 'Кошелек и бонусы',
    walletBalance: 'Баланс кошелька',
    customerBonus: 'Бонус клиента',
    totalWithdrawable: 'Доступно к выводу',
    withdrawBtn: 'ВЫВЕСТИ',
    withdrawHistory: 'История выводов',
    driverWallet: 'Кошелек водителя',
    withdrawToBank: 'ВЫВЕСТИ В БАНК',
    liveTracking: 'Онлайн-карта и трекинг',
    orderDetails: 'Детали заказа',
    navHome: 'Главная',
    navMap: 'Карта',
    navChat: 'Чат',
    navOrders: 'Заказы',
    navWallet: 'Кошелек',
    navAccount: 'Профиль',
    cashInHand: 'Наличные на руках',
    depositToCompany: 'Сдать в компанию',
    driverPortal: 'Портал водителя',
    acceptOrder: 'ПРИНЯТЬ ✓',
    declineOrder: 'ОТКЛОНИТЬ ✕',
    markDelivered: 'ДОСТАВЛЕНО ✓',
    chatGallery: 'Галерея',
    chatCamera: 'Камера',
    chatLiveGps: 'Live GPS',
    chatQuickMsgs: 'Быстрые фразы',
    openLiveMapTracking: 'ОТКРЫТЬ ОНЛАЙН-КАРТУ',
    pendingAdminApproval: 'Ожидает одобрения админа',
    vatLabel: 'НДС',
  },
  zh: {
    ...EN_STRINGS,
    appTagline: 'Smart Choice Service',
    iAmCustomer: '我是客户',
    iAmDriver: '我是司机',
    loginExisting: '登录账号',
    createAccount: '创建新账号',
    selectCountry: '国家与货币（195+ 国家）',
    appLanguage: '应用语言',
    enterMobile: '输入手机号码',
    verifyOtpLogin: '验证 OTP 并登录',
    bookRouteTitle: '货物运送到哪里？',
    checkPriceFirst: '实时运费估算',
    pickupLabel: '取货地点',
    dropoffLabel: '送达地点',
    distance: '距离',
    estimatedTime: '预计时间',
    chooseVehicle: '选择车型',
    bookingPayment: '预订与支付',
    paymentMethod: '支付方式',
    cashPayment: '现金支付 — 货到付款给司机',
    cardPayment: '银行卡支付',
    applePay: 'Apple Pay',
    walletPay: 'SMART DRIVE 钱包 / 银行',
    bookNow: '立即预订',
    whatYouCanSend: '可寄送物品',
    myOrders: '我的订单',
    myProfile: '个人资料',
    myWalletBonus: '我的钱包与奖励',
    walletBalance: '钱包余额',
    customerBonus: '客户奖励',
    totalWithdrawable: '可提现总额',
    withdrawBtn: '提现',
    withdrawHistory: '提现记录',
    driverWallet: '司机钱包与收入',
    withdrawToBank: '提现到银行卡',
    liveTracking: '实时地图追踪',
    orderDetails: '订单详情',
    navHome: '首页',
    navMap: '地图',
    navChat: '聊天',
    navOrders: '订单',
    navWallet: '钱包',
    navAccount: '账户',
    cashInHand: '手持现金总额',
    depositToCompany: '上缴公司',
    driverPortal: '司机端',
    acceptOrder: '接单 ✓',
    declineOrder: '拒绝 ✕',
    markDelivered: '确认已送达 ✓',
    chatGallery: '相册',
    chatCamera: '相机',
    chatLiveGps: '实时定位',
    chatQuickMsgs: '快捷消息',
    openLiveMapTracking: '打开实时路线追踪地图',
    pendingAdminApproval: '等待管理员审核',
    vatLabel: '增值税',
  },
};

export function tr(key: string, lang: LanguageCode): string {
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
}

export function formatToE164(dialCode: string, localInput: string): string {
  const raw = (localInput || '').trim();
  const cleanDial = (dialCode || '+971').replace(/[^\d]/g, '');
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (raw.startsWith('+') || digits.startsWith('00')) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    return `+${digits}`;
  }
  if (cleanDial && digits.startsWith(cleanDial) && digits.length > cleanDial.length + 5) {
    return `+${digits}`;
  }
  digits = digits.replace(/^0+/, '');
  return `+${cleanDial}${digits}`;
}

const DEFAULT_HUB_CITY_BY_COUNTRY: Record<string, string> = {
  ae: 'Dubai',
  sa: 'Riyadh',
  qa: 'Doha',
  kw: 'Kuwait City',
  om: 'Muscat',
  bh: 'Manama',
  pk: 'Lahore',
  in: 'Mumbai',
  bd: 'Dhaka',
  ph: 'Manila',
  eg: 'Cairo',
  gb: 'London',
  us: 'New York',
  np: 'Kathmandu',
  lk: 'Colombo',
  jo: 'Amman',
  tr: 'Istanbul',
  fr: 'Paris',
  es: 'Madrid',
  ru: 'Moscow',
  cn: 'Shanghai',
};

export function detectCountryFromPhone(
  phone?: string | null,
  fallbackCountryCode?: string | null
): CountryCurrencyConfig {
  const raw = (phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits) {
    const normalized = digits.startsWith('00') ? digits.slice(2) : digits;
    const sorted = [...ALL_COUNTRIES].sort(
      (a, b) => b.dialCode.replace(/\D/g, '').length - a.dialCode.replace(/\D/g, '').length
    );
    for (const c of sorted) {
      const dialDigits = c.dialCode.replace(/\D/g, '');
      if (dialDigits && normalized.startsWith(dialDigits)) {
        return c;
      }
    }
    if (/^05\d{7,8}$/.test(digits)) {
      return getCountryByCode('ae');
    }
  }
  return getCountryByCode(fallbackCountryCode || 'ae');
}

export function formatUserCityCountry(user: {
  city?: string | null;
  countryCode?: string | null;
  plateNumber?: string | null;
  phone?: string | null;
}): string {
  const detected = user.phone ? detectCountryFromPhone(user.phone, user.countryCode) : getCountryByCode(user.countryCode || 'ae');
  const cc = detected.countryCode.trim().toLowerCase();
  const shortCode = cc.toUpperCase();
  const explicitCity = (user.city || '').trim();
  if (explicitCity) {
    return `${explicitCity}, ${shortCode}`;
  }
  const plate = (user.plateNumber || '').toUpperCase();
  if (cc === 'ae') {
    if (plate.includes('SHJ')) return `Sharjah, ${shortCode}`;
    if (plate.includes('AD')) return `Abu Dhabi, ${shortCode}`;
    if (plate.includes('AJM')) return `Ajman, ${shortCode}`;
    if (plate.includes('RAK')) return `Ras Al Khaimah, ${shortCode}`;
    if (plate.includes('FUJ')) return `Fujairah, ${shortCode}`;
    if (plate.includes('UAQ')) return `Umm Al Quwain, ${shortCode}`;
  }
  const hubCity = DEFAULT_HUB_CITY_BY_COUNTRY[cc] || getCountryByCode(cc).name;
  return `${hubCity}, ${shortCode}`;
}

export interface CountryBankOption {
  name: string;
  kind: 'bank' | 'mobile_account';
  placeholder: string;
  shortTag: string;
}

export interface CountryBankingConfig {
  countryCode: string;
  countryName: string;
  flag: string;
  currencyCode: string;
  banks: CountryBankOption[];
  mobileAccounts: CountryBankOption[];
  allOptions: CountryBankOption[];
  defaultBank: string;
  defaultMobileAccount: string;
  accountLabel: string;
  defaultAccountPlaceholder: string;
  defaultMobilePlaceholder: string;
}

const COUNTRY_BANK_DATA: Record<
  string,
  {
    banks: Array<{ name: string; placeholder?: string; shortTag?: string }>;
    mobileAccounts: Array<{ name: string; placeholder?: string; shortTag?: string }>;
    accountLabel?: string;
    defaultAccountPlaceholder?: string;
    defaultMobilePlaceholder?: string;
  }
> = {
  in: {
    banks: [
      { name: 'HDFC', placeholder: 'HDFC A/C 501002348912 · IFSC HDFC0000123', shortTag: 'HDFC' },
      { name: 'SBI', placeholder: 'SBI A/C 30981234567 · IFSC SBIN0000691', shortTag: 'SBI' },
      { name: 'ICICI', placeholder: 'ICICI A/C 004201558912 · IFSC ICIC0000042', shortTag: 'ICICI' },
    ],
    mobileAccounts: [
      { name: 'Paytm', placeholder: '+91 98123 45678 / name@paytm', shortTag: 'PAYTM' },
      { name: 'UPI', placeholder: 'name@okicici / 9812345678@ybl', shortTag: 'UPI' },
    ],
    accountLabel: 'Account Number / IFSC / UPI ID',
    defaultAccountPlaceholder: 'A/C 501002348912 · IFSC HDFC0000123',
    defaultMobilePlaceholder: '+91 98123 45678 or name@okicici',
  },
  pk: {
    banks: [
      { name: 'Meezan', placeholder: 'PK36 MEZN 0002 1201 0045 8921', shortTag: 'MEZN' },
      { name: 'HBL', placeholder: 'PK82 HABB 0012 3479 0056 1203', shortTag: 'HBL' },
    ],
    mobileAccounts: [
      { name: 'JazzCash', placeholder: '0300 1234567 (JazzCash Mobile Account)', shortTag: 'JAZZ' },
      { name: 'Easypaisa', placeholder: '0345 1234567 (Easypaisa Mobile Account)', shortTag: 'EASY' },
    ],
    accountLabel: 'Bank IBAN / Mobile Account (03XX)',
    defaultAccountPlaceholder: 'PK36 MEZN 0002 1201 0045 8921',
    defaultMobilePlaceholder: '0300 1234567',
  },
  ae: {
    banks: [
      { name: 'Emirates NBD', placeholder: 'AE12 0260 0012 3456 4820', shortTag: 'ENBD' },
      { name: 'ADCB', placeholder: 'AE45 0030 0102 3456 7890 101', shortTag: 'ADCB' },
      { name: 'FAB', placeholder: 'AE29 0351 0110 0234 5678 901', shortTag: 'FAB' },
      { name: 'Mashreq', placeholder: 'AE77 0330 0001 9012 3456 789', shortTag: 'MSHQ' },
    ],
    mobileAccounts: [
      { name: 'e& money', placeholder: '+971 50 123 4567 (e& money Wallet)', shortTag: 'E&' },
      { name: 'Apple Pay', placeholder: '+971 50 123 4567 (Apple Pay UAE)', shortTag: 'APAY' },
    ],
    accountLabel: 'UAE IBAN / Mobile Wallet',
    defaultAccountPlaceholder: 'AE12 0260 0012 3456 4820',
    defaultMobilePlaceholder: '+971 50 123 4567',
  },
  ir: {
    banks: [
      { name: 'Bank Melli Iran', placeholder: 'IR06 0170 0000 0010 0324 2340 01', shortTag: 'BMI' },
      { name: 'Bank Mellat', placeholder: 'IR12 0120 0000 0000 4455 6677 88', shortTag: 'MELT' },
    ],
    mobileAccounts: [
      { name: 'Shaparak / Card-to-Card', placeholder: '6037-9975-0000-1234', shortTag: 'SHPK' },
      { name: 'Saman Pay', placeholder: '+98 912 345 6789', shortTag: 'SMNP' },
    ],
    accountLabel: 'Iran Sheba (IBAN) / Card Number',
    defaultAccountPlaceholder: 'IR06 0170 0000 0010 0324 2340 01',
    defaultMobilePlaceholder: '+98 912 345 6789',
  },
  sa: {
    banks: [
      { name: 'Al Rajhi Bank', placeholder: 'SA03 8000 0000 6080 1016 7519', shortTag: 'RJHI' },
      { name: 'SNB AlAhli', placeholder: 'SA44 1000 0012 3456 7890 1234', shortTag: 'SNB' },
    ],
    mobileAccounts: [
      { name: 'STC Pay', placeholder: '+966 50 123 4567 (STC Pay)', shortTag: 'STCP' },
      { name: 'urpay', placeholder: '+966 50 123 4567 (urpay)', shortTag: 'URPY' },
    ],
    accountLabel: 'KSA IBAN / Mobile Wallet',
    defaultAccountPlaceholder: 'SA03 8000 0000 6080 1016 7519',
    defaultMobilePlaceholder: '+966 50 123 4567',
  },
  qa: {
    banks: [
      { name: 'QNB', placeholder: 'QA58 QNBA 0000 0000 0012 3456 78901', shortTag: 'QNB' },
      { name: 'Commercial Bank', placeholder: 'QA12 CBQA 0000 0000 4012 3456 78901', shortTag: 'CBQ' },
    ],
    mobileAccounts: [
      { name: 'Ooredoo Money', placeholder: '+974 5512 3456', shortTag: 'OMNY' },
    ],
  },
  kw: {
    banks: [
      { name: 'NBK', placeholder: 'KW81 NBOK 0000 0000 0000 1000 2345 67', shortTag: 'NBK' },
      { name: 'KFH', placeholder: 'KW45 KFH0 0000 0000 0000 2000 9876 54', shortTag: 'KFH' },
    ],
    mobileAccounts: [
      { name: 'Weyay', placeholder: '+965 5012 3456', shortTag: 'WEYY' },
    ],
  },
  om: {
    banks: [
      { name: 'Bank Muscat', placeholder: 'OM23 0270 0012 3456 7890 123', shortTag: 'BMUS' },
      { name: 'NBO', placeholder: 'OM41 0010 0012 3456 7890 101', shortTag: 'NBO' },
    ],
    mobileAccounts: [
      { name: 'Thawani', placeholder: '+968 9212 3456', shortTag: 'THWN' },
    ],
  },
  bh: {
    banks: [
      { name: 'NBB', placeholder: 'BH67 NBOB 0000 0099 1000 12', shortTag: 'NBB' },
      { name: 'BBK', placeholder: 'BH29 BBKU 0010 0000 1234 56', shortTag: 'BBK' },
    ],
    mobileAccounts: [
      { name: 'BenefitPay', placeholder: '+973 3612 3456', shortTag: 'BNFT' },
    ],
  },
  bd: {
    banks: [
      { name: 'Dutch-Bangla Bank', placeholder: 'DBBL A/C 101.110.0045892', shortTag: 'DBBL' },
      { name: 'Islami Bank', placeholder: 'IBBL A/C 2050 1230 2004 58912', shortTag: 'IBBL' },
    ],
    mobileAccounts: [
      { name: 'bKash', placeholder: '01712 345678 (bKash)', shortTag: 'BKSH' },
      { name: 'Nagad', placeholder: '01712 345678 (Nagad)', shortTag: 'NAGD' },
    ],
  },
  ph: {
    banks: [
      { name: 'BDO Unibank', placeholder: 'BDO A/C 0045 8012 3456', shortTag: 'BDO' },
      { name: 'BPI', placeholder: 'BPI A/C 1289 0045 12', shortTag: 'BPI' },
    ],
    mobileAccounts: [
      { name: 'GCash', placeholder: '0917 123 4567 (GCash)', shortTag: 'GCSH' },
      { name: 'Maya', placeholder: '0917 123 4567 (Maya)', shortTag: 'MAYA' },
    ],
  },
  eg: {
    banks: [
      { name: 'CIB Egypt', placeholder: 'EG38 0010 0023 0000 0012 3456 7890 1', shortTag: 'CIB' },
      { name: 'NBE', placeholder: 'EG80 0003 0100 1234 5678 9012 3456 7', shortTag: 'NBE' },
    ],
    mobileAccounts: [
      { name: 'Vodafone Cash', placeholder: '0100 123 4567 (Vodafone Cash)', shortTag: 'VFC' },
      { name: 'InstaPay', placeholder: 'name@instapay', shortTag: 'INST' },
    ],
  },
  gb: {
    banks: [
      { name: 'Barclays UK', placeholder: 'GB29 BARC 2004 0155 7291 08', shortTag: 'BARC' },
      { name: 'HSBC UK', placeholder: 'GB15 HBUK 4012 7612 3456 78', shortTag: 'HSBC' },
    ],
    mobileAccounts: [
      { name: 'Monzo', placeholder: '+44 7700 900123 (Monzo)', shortTag: 'MNZO' },
      { name: 'Apple Pay', placeholder: '+44 7700 900123 (Apple Pay UK)', shortTag: 'APAY' },
    ],
  },
  us: {
    banks: [
      { name: 'Chase Bank', placeholder: 'Routing 021000021 · A/C 9012345678', shortTag: 'CHAS' },
      { name: 'Bank of America', placeholder: 'Routing 026009593 · A/C 4412345678', shortTag: 'BOFA' },
    ],
    mobileAccounts: [
      { name: 'Zelle', placeholder: '+1 415 555 0199 (Zelle)', shortTag: 'ZELL' },
      { name: 'Venmo', placeholder: '@username / +1 415 555 0199', shortTag: 'VENM' },
      { name: 'Apple Pay', placeholder: '+1 415 555 0199 (Apple Pay US)', shortTag: 'APAY' },
    ],
  },
  tr: {
    banks: [
      { name: 'Ziraat Bankası', placeholder: 'TR33 0001 0001 2345 6789 0001', shortTag: 'ZRT' },
      { name: 'Garanti BBVA', placeholder: 'TR12 0006 2000 1234 5678 9012', shortTag: 'GRNT' },
    ],
    mobileAccounts: [
      { name: 'Papara', placeholder: '+90 532 123 4567 (Papara)', shortTag: 'PAPR' },
      { name: 'Troy / Paycell', placeholder: '+90 532 123 4567 (Paycell)', shortTag: 'PYCL' },
    ],
  },
  my: {
    banks: [
      { name: 'Maybank', placeholder: 'Maybank A/C 1140 1234 5678', shortTag: 'MBB' },
      { name: 'CIMB Bank', placeholder: 'CIMB A/C 7012 3456 7890', shortTag: 'CIMB' },
    ],
    mobileAccounts: [
      { name: "Touch 'n Go eWallet", placeholder: '+60 12 345 6789 (TNG)', shortTag: 'TNG' },
      { name: 'DuitNow', placeholder: '+60 12 345 6789 (DuitNow)', shortTag: 'DUIT' },
    ],
  },
  id: {
    banks: [
      { name: 'Bank BCA', placeholder: 'BCA A/C 5210 1234 56', shortTag: 'BCA' },
      { name: 'Bank Mandiri', placeholder: 'Mandiri A/C 123 000 4567890', shortTag: 'MDRI' },
    ],
    mobileAccounts: [
      { name: 'GoPay', placeholder: '+62 812 3456 7890 (GoPay)', shortTag: 'GOPY' },
      { name: 'OVO / DANA', placeholder: '+62 812 3456 7890 (OVO)', shortTag: 'OVO' },
    ],
  },
  ca: {
    banks: [
      { name: 'RBC Royal Bank', placeholder: 'Transit 00012 · A/C 100-4567890', shortTag: 'RBC' },
      { name: 'TD Canada Trust', placeholder: 'Transit 00412 · A/C 521-4567890', shortTag: 'TD' },
    ],
    mobileAccounts: [
      { name: 'Interac e-Transfer', placeholder: 'pay@email.ca / +1 416 555 0199', shortTag: 'INTR' },
      { name: 'Apple Pay', placeholder: '+1 416 555 0199 (Apple Pay)', shortTag: 'APAY' },
    ],
  },
  au: {
    banks: [
      { name: 'CommBank (CBA)', placeholder: 'BSB 062-000 · A/C 1234 5678', shortTag: 'CBA' },
      { name: 'ANZ Bank', placeholder: 'BSB 012-000 · A/C 8765 4321', shortTag: 'ANZ' },
    ],
    mobileAccounts: [
      { name: 'PayID', placeholder: '+61 412 345 678 (PayID)', shortTag: 'PYID' },
      { name: 'Apple Pay', placeholder: '+61 412 345 678 (Apple Pay)', shortTag: 'APAY' },
    ],
  },
  sg: {
    banks: [
      { name: 'DBS Bank', placeholder: 'DBS A/C 003-912345-6', shortTag: 'DBS' },
      { name: 'OCBC Bank', placeholder: 'OCBC A/C 501-234567-001', shortTag: 'OCBC' },
    ],
    mobileAccounts: [
      { name: 'PayNow', placeholder: '+65 9123 4567 (PayNow)', shortTag: 'PYNW' },
      { name: 'GrabPay', placeholder: '+65 9123 4567 (GrabPay)', shortTag: 'GRAB' },
    ],
  },
  ng: {
    banks: [
      { name: 'GTBank', placeholder: 'GTBank NUBAN 0123456789', shortTag: 'GTB' },
      { name: 'Access Bank', placeholder: 'Access NUBAN 0045678912', shortTag: 'ACCS' },
    ],
    mobileAccounts: [
      { name: 'OPay', placeholder: '+234 803 123 4567 (OPay)', shortTag: 'OPAY' },
      { name: 'PalmPay', placeholder: '+234 803 123 4567 (PalmPay)', shortTag: 'PALM' },
    ],
  },
  ke: {
    banks: [
      { name: 'KCB Bank Kenya', placeholder: 'KCB A/C 1102345678', shortTag: 'KCB' },
      { name: 'Equity Bank', placeholder: 'Equity A/C 0180291234567', shortTag: 'EQTY' },
    ],
    mobileAccounts: [
      { name: 'M-Pesa', placeholder: '+254 712 345 678 (M-Pesa)', shortTag: 'MPSA' },
      { name: 'Airtel Money', placeholder: '+254 732 345 678 (Airtel)', shortTag: 'AIRT' },
    ],
  },
  de: {
    banks: [
      { name: 'Deutsche Bank', placeholder: 'DE89 3704 0044 0532 0130 00', shortTag: 'DB' },
      { name: 'Sparkasse', placeholder: 'DE44 5001 0517 5407 3249 31', shortTag: 'SPK' },
    ],
    mobileAccounts: [
      { name: 'Klarna / PayPal', placeholder: 'pay@domain.de (PayPal)', shortTag: 'PYPL' },
      { name: 'Apple Pay', placeholder: '+49 170 1234567 (Apple Pay)', shortTag: 'APAY' },
    ],
  },
  fr: {
    banks: [
      { name: 'BNP Paribas', placeholder: 'FR76 3000 4000 0312 3456 7890 143', shortTag: 'BNP' },
      { name: 'Crédit Agricole', placeholder: 'FR14 2004 1010 0505 0001 3M02 606', shortTag: 'CA' },
    ],
    mobileAccounts: [
      { name: 'Lydia / Wero', placeholder: '+33 6 12 34 56 78 (Wero)', shortTag: 'WERO' },
      { name: 'Apple Pay', placeholder: '+33 6 12 34 56 78 (Apple Pay)', shortTag: 'APAY' },
    ],
  },
  jo: {
    banks: [
      { name: 'Arab Bank', placeholder: 'JO94 CBJO 0010 0000 0000 0131 0003 02', shortTag: 'ARAB' },
      { name: 'Jordan Islamic Bank', placeholder: 'JO15 JIBA 0010 0000 0000 1234 5678 90', shortTag: 'JIB' },
    ],
    mobileAccounts: [
      { name: 'CliQ / Zain Cash', placeholder: '+962 79 123 4567 (Zain Cash)', shortTag: 'ZAIN' },
      { name: 'Orange Money', placeholder: '+962 77 123 4567 (Orange)', shortTag: 'ORNG' },
    ],
  },
  lk: {
    banks: [
      { name: 'Commercial Bank SL', placeholder: 'ComBank A/C 8001234567', shortTag: 'COMB' },
      { name: 'Sampath Bank', placeholder: 'Sampath A/C 100456789012', shortTag: 'SAMP' },
    ],
    mobileAccounts: [
      { name: 'eZ Cash', placeholder: '+94 77 123 4567 (eZ Cash)', shortTag: 'EZCS' },
      { name: 'FriMi', placeholder: '+94 77 123 4567 (FriMi)', shortTag: 'FRIM' },
    ],
  },
  np: {
    banks: [
      { name: 'Nabil Bank', placeholder: 'Nabil A/C 01010123456789', shortTag: 'NABL' },
      { name: 'Global IME Bank', placeholder: 'GIME A/C 02010123456789', shortTag: 'GIME' },
    ],
    mobileAccounts: [
      { name: 'eSewa', placeholder: '+977 9841234567 (eSewa)', shortTag: 'ESWA' },
      { name: 'Khalti', placeholder: '+977 9801234567 (Khalti)', shortTag: 'KHLT' },
    ],
  },
};

export function getCountryBankingConfig(countryCode?: string | null): CountryBankingConfig {
  const cc = (countryCode || 'ae').trim().toLowerCase();
  const normalizedCc = cc === 'all' ? 'ae' : cc;
  const country = getCountryByCode(normalizedCc);
  const entry = COUNTRY_BANK_DATA[normalizedCc];

  if (entry) {
    const banks: CountryBankOption[] = entry.banks.map((b) => ({
      name: b.name,
      kind: 'bank',
      placeholder: b.placeholder || `${country.code} Bank IBAN / A/C`,
      shortTag: b.shortTag || b.name.slice(0, 4).toUpperCase(),
    }));
    const mobileAccounts: CountryBankOption[] = entry.mobileAccounts.map((m) => ({
      name: m.name,
      kind: 'mobile_account',
      placeholder: m.placeholder || `${country.dialCode} ${country.phonePlaceholder}`,
      shortTag: m.shortTag || m.name.slice(0, 4).toUpperCase(),
    }));
    const allOptions = [...banks, ...mobileAccounts];
    return {
      countryCode: country.countryCode,
      countryName: country.name,
      flag: country.flag,
      currencyCode: country.code,
      banks,
      mobileAccounts,
      allOptions,
      defaultBank: banks[0]?.name || allOptions[0].name,
      defaultMobileAccount: mobileAccounts[0]?.name || 'Mobile Account',
      accountLabel: entry.accountLabel || `${country.name} IBAN / Account Number`,
      defaultAccountPlaceholder: entry.defaultAccountPlaceholder || banks[0]?.placeholder || `${cc.toUpperCase()}00 1234 5678 9012`,
      defaultMobilePlaceholder:
        entry.defaultMobilePlaceholder || mobileAccounts[0]?.placeholder || `${country.dialCode} ${country.phonePlaceholder}`,
    };
  }

  const shortIso = country.countryCode.toUpperCase();
  const banks: CountryBankOption[] = [
    {
      name: `${country.name} National Bank`,
      kind: 'bank',
      placeholder: `${shortIso}00 1020 3040 5060 7890`,
      shortTag: `${shortIso}BK`,
    },
    {
      name: `${country.code} Commercial Bank`,
      kind: 'bank',
      placeholder: `A/C 0045-8912-3401 (${country.code})`,
      shortTag: 'BANK',
    },
  ];
  const mobileAccounts: CountryBankOption[] = [
    {
      name: `${country.name} Mobile Pay`,
      kind: 'mobile_account',
      placeholder: `${country.dialCode} ${country.phonePlaceholder}`,
      shortTag: 'MOB',
    },
  ];
  return {
    countryCode: country.countryCode,
    countryName: country.name,
    flag: country.flag,
    currencyCode: country.code,
    banks,
    mobileAccounts,
    allOptions: [...banks, ...mobileAccounts],
    defaultBank: banks[0].name,
    defaultMobileAccount: mobileAccounts[0].name,
    accountLabel: `${country.name} Bank Account / IBAN`,
    defaultAccountPlaceholder: banks[0].placeholder,
    defaultMobilePlaceholder: mobileAccounts[0].placeholder,
  };
}
