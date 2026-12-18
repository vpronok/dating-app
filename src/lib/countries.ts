export const COUNTRY_OPTIONS = [
  "Kenya",
  "Uganda",
  "Tanzania",
  "Rwanda",
  "Ethiopia",
  "Nigeria",
  "South Africa",
  "Ghana",
  "Egypt",
  "United Kingdom",
  "United States",
  "Canada",
  "Germany",
  "France",
  "Netherlands",
  "Australia",
  "United Arab Emirates",
  "India",
  "Other",
] as const

export function isKenyaCountry(country?: string | null): boolean {
  return Boolean(country && country.trim().toLowerCase() === "kenya")
}
