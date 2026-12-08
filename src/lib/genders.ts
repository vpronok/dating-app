export const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "non-binary", label: "Non-binary" },
  { value: "other", label: "Other" },
] as const

export type GenderValue = (typeof GENDER_OPTIONS)[number]["value"]

export const GENDER_VALUES = GENDER_OPTIONS.map((g) => g.value)
