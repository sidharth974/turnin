/** Dial codes for the phone sign-in country picker (most common for Turnin's audience first). */
export type Country = { iso: string; name: string; dial: string };

export const COUNTRIES: Country[] = [
  { iso: 'IN', name: 'India', dial: '+91' },
  { iso: 'US', name: 'United States', dial: '+1' },
  { iso: 'GB', name: 'United Kingdom', dial: '+44' },
  { iso: 'CA', name: 'Canada', dial: '+1' },
  { iso: 'AU', name: 'Australia', dial: '+61' },
  { iso: 'AE', name: 'United Arab Emirates', dial: '+971' },
  { iso: 'SG', name: 'Singapore', dial: '+65' },
  { iso: 'NP', name: 'Nepal', dial: '+977' },
  { iso: 'LK', name: 'Sri Lanka', dial: '+94' },
  { iso: 'BD', name: 'Bangladesh', dial: '+880' },
  { iso: 'PK', name: 'Pakistan', dial: '+92' },
  { iso: 'DE', name: 'Germany', dial: '+49' },
  { iso: 'FR', name: 'France', dial: '+33' },
  { iso: 'NL', name: 'Netherlands', dial: '+31' },
  { iso: 'ES', name: 'Spain', dial: '+34' },
  { iso: 'IT', name: 'Italy', dial: '+39' },
  { iso: 'BR', name: 'Brazil', dial: '+55' },
  { iso: 'MX', name: 'Mexico', dial: '+52' },
  { iso: 'ZA', name: 'South Africa', dial: '+27' },
  { iso: 'NG', name: 'Nigeria', dial: '+234' },
  { iso: 'KE', name: 'Kenya', dial: '+254' },
  { iso: 'ID', name: 'Indonesia', dial: '+62' },
  { iso: 'MY', name: 'Malaysia', dial: '+60' },
  { iso: 'PH', name: 'Philippines', dial: '+63' },
  { iso: 'JP', name: 'Japan', dial: '+81' },
  { iso: 'KR', name: 'South Korea', dial: '+82' },
  { iso: 'CN', name: 'China', dial: '+86' },
];
export const DEFAULT_COUNTRY = COUNTRIES[0];
