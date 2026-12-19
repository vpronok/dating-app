"use client"

import { useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Globe,
  Loader2,
  MapPin,
  Phone,
  Sparkles,
  User,
} from "lucide-react"
import { GENDER_OPTIONS } from "@/lib/genders"
import { COUNTRY_OPTIONS } from "@/lib/countries"

type InitialProfile = {
  displayName?: string | null
  bio?: string | null
  birthDate?: string | Date | null
  gender?: string | null
  city?: string | null
  country?: string | null
  phoneNumber?: string | null
  interests?: string[] | null
  photos?: { id: string; url: string }[]
} | null

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
]

const SUGGESTED_INTERESTS = [
  "Travel",
  "Coffee",
  "Music",
  "Fitness",
  "Foodie",
  "Hiking",
  "Movies",
  "Reading",
  "Art",
  "Tech",
]

const TOTAL_STEPS = 7

function parseDob(raw?: string | Date | null) {
  if (!raw) return { year: "", month: "", day: "" }
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return { year: "", month: "", day: "" }
  return {
    year: String(d.getUTCFullYear()),
    month: String(d.getUTCMonth() + 1),
    day: String(d.getUTCDate()),
  }
}

function calcAge(year: string, month: string, day: string): number | null {
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  if (!y || !m || !d) return null
  const today = new Date()
  let age = today.getFullYear() - y
  const monthDiff = today.getMonth() + 1 - m
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1
  }
  return age
}

export default function OnboardingWizard({
  initialProfile,
}: {
  initialProfile: InitialProfile
}) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const parsedDob = useMemo(
    () => parseDob(initialProfile?.birthDate),
    [initialProfile?.birthDate]
  )

  const [step, setStep] = useState(0)
  const [displayName, setDisplayName] = useState(
    initialProfile?.displayName ?? ""
  )
  const [birthYear, setBirthYear] = useState(parsedDob.year)
  const [birthMonth, setBirthMonth] = useState(parsedDob.month)
  const [birthDay, setBirthDay] = useState(parsedDob.day)
  const [gender, setGender] = useState(initialProfile?.gender ?? "")
  const [country, setCountry] = useState(initialProfile?.country ?? "")
  const [city, setCity] = useState(initialProfile?.city ?? "")
  const [phoneNumber, setPhoneNumber] = useState(
    initialProfile?.phoneNumber ?? ""
  )
  const [bio, setBio] = useState(initialProfile?.bio ?? "")
  const [interests, setInterests] = useState<string[]>(
    initialProfile?.interests ?? []
  )
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    initialProfile?.photos?.[0]?.url ?? null
  )

  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const currentYear = new Date().getFullYear()
  const years = useMemo(() => {
    const out: number[] = []
    for (let y = currentYear - 18; y >= currentYear - 95; y -= 1) {
      out.push(y)
    }
    return out
  }, [currentYear])

  const maxDay = useMemo(() => {
    const m = Number(birthMonth)
    if (!m) return 31
    return new Date(Number(birthYear) || 2000, m, 0).getDate()
  }, [birthYear, birthMonth])

  const age = calcAge(birthYear, birthMonth, birthDay)

  function validateStep(index: number): string | null {
    switch (index) {
      case 0:
        if (displayName.trim().length < 2) {
          return "Please enter your display name (at least 2 characters)."
        }
        return null
      case 1:
        if (!birthYear || !birthMonth || !birthDay) {
          return "Please select your full date of birth."
        }
        if (age !== null && age < 18) {
          return "You must be at least 18 years old to use SparkLovo."
        }
        return null
      case 2:
        if (!gender) {
          return "Please choose how you identify."
        }
        return null
      case 3:
        if (!country.trim()) {
          return "Please choose your country."
        }
        return null
      case 4:
        if (!city.trim()) {
          return "Please enter the city you live in."
        }
        return null
      case 5: {
        const cleaned = phoneNumber.trim()
        if (cleaned && cleaned.replace(/[^0-9+]/g, "").length < 7) {
          return "Please enter a valid phone number or tap Skip."
        }
        return null
      }
      default:
        return null
    }
  }

  function goNext() {
    const err = validateStep(step)
    if (err) {
      setError(err)
      return
    }
    setError(null)
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1)
    }
  }

  function goBack() {
    setError(null)
    if (step > 0) setStep((s) => s - 1)
  }

  function toggleInterest(tag: string) {
    setInterests((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : prev.length < 10
          ? [...prev, tag]
          : prev
    )
  }

  function onPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  async function finishSetup() {
    for (let i = 0; i <= 4; i += 1) {
      const err = validateStep(i)
      if (err) {
        setStep(i)
        setError(err)
        return
      }
    }

    setSaving(true)
    setError(null)
    try {
      const birthDate = `${birthYear}-${birthMonth.padStart(2, "0")}-${birthDay.padStart(2, "0")}`
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          birthDate,
          gender,
          country: country.trim(),
          city: city.trim(),
          phoneNumber: phoneNumber.trim() || null,
          bio: bio.trim() || null,
          interests,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "Could not save your profile. Please try again.")
        setSaving(false)
        return
      }

      if (photoFile) {
        const fd = new FormData()
        fd.append("file", photoFile)
        await fetch("/api/profile/photo", { method: "POST", body: fd }).catch(
          () => {}
        )
      }

      // Automatically redirect straight into Find your Match
      router.replace("/discover")
      router.refresh()
    } catch {
      setError("Network error while saving your profile. Please try again.")
      setSaving(false)
    }
  }

  const progressPct = Math.round(((step + 1) / TOTAL_STEPS) * 100)

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-xl flex-col justify-center px-4 py-8">
      {/* Progress Bar */}
      <div className="mb-8">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>
            Step {step + 1} of {TOTAL_STEPS}
          </span>
          <span className="text-pink-600">{progressPct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Single-Question Typeform Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-9">
        {step === 0 && (
          <div className="space-y-5">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                What should we call you?
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                This is the name people will see on your SparkLovo profile.
              </p>
            </div>
            <input
              type="text"
              autoFocus
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && goNext()}
              placeholder="e.g. Amina"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-4 text-lg font-medium text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                When&apos;s your birthday?
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Your profile only shows your age, never your exact date of birth.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">
                  Day
                </label>
                <select
                  value={birthDay}
                  onChange={(e) => setBirthDay(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-pink-500"
                >
                  <option value="">Day</option>
                  {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={String(d)}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">
                  Month
                </label>
                <select
                  value={birthMonth}
                  onChange={(e) => setBirthMonth(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-pink-500"
                >
                  <option value="">Month</option>
                  {MONTHS.map((m) => (
                    <option key={m.value} value={String(m.value)}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">
                  Year
                </label>
                <select
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-pink-500"
                >
                  <option value="">Year</option>
                  {years.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {age !== null && age >= 18 && (
              <p className="text-xs font-semibold text-emerald-600">
                You&apos;ll appear as {age} years old.
              </p>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                How do you identify?
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Choose the option that best describes you.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {GENDER_OPTIONS.map((opt) => {
                const selected = gender === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setGender(opt.value)
                      setError(null)
                    }}
                    className={`flex items-center justify-between rounded-2xl border px-5 py-4 text-left text-base font-semibold transition ${
                      selected
                        ? "border-pink-500 bg-pink-50 text-pink-700 ring-2 ring-pink-200"
                        : "border-slate-200 bg-white text-slate-800 hover:border-pink-200 hover:bg-slate-50"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <Check className="h-5 w-5 text-pink-600" />}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Which country are you in?
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Used to match you nearby and tailor local payment methods.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {["Kenya", "Uganda", "Tanzania", "Rwanda", "Nigeria", "South Africa"].map(
                (quick) => {
                  const selected = country === quick
                  return (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => {
                        setCountry(quick)
                        setError(null)
                      }}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? "border-pink-500 bg-pink-50 text-pink-700"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {quick}
                    </button>
                  )
                }
              )}
            </div>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-4 text-base font-medium text-slate-900 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            >
              <option value="">Select your country…</option>
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Which city do you live in?
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Helps people in Find your Match see how close you are.
              </p>
            </div>
            <input
              type="text"
              autoFocus
              maxLength={60}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && goNext()}
              placeholder={
                country === "Kenya" ? "e.g. Nairobi, Mombasa, Kisumu" : "e.g. Your city"
              }
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-4 text-lg font-medium text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            />
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
              <Phone className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Add your phone number
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Optional and strictly private — never displayed publicly on your profile.
              </p>
            </div>
            <input
              type="tel"
              autoFocus
              maxLength={30}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && goNext()}
              placeholder="+254 712 345 678"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-4 text-lg font-medium text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            />
          </div>
        )}

        {step === 6 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Add your finishing touches
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Optional — add a photo, a quick bio, or pick a few interests, then jump straight into Find your Match!
              </p>
            </div>

            {/* Quick Photo Picker */}
            <div className="flex items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-7 w-7 text-slate-400" />
                )}
              </div>
              <div className="space-y-1.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={onPhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-2 text-xs font-bold text-pink-700 transition hover:bg-pink-100"
                >
                  {photoPreview ? "Change photo" : "Add a profile photo"}
                </button>
                <p className="text-[11px] text-slate-500">
                  Profiles with photos get way more matches.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Short bio (optional)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell people a little about yourself…"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-600">
                Interests (optional)
              </label>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_INTERESTS.map((tag) => {
                  const active = interests.includes(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "border-pink-500 bg-pink-50 text-pink-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {tag}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="mt-8 flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={goBack}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {step === 5 && (
              <button
                type="button"
                onClick={() => {
                  setPhoneNumber("")
                  setError(null)
                  setStep(6)
                }}
                className="rounded-full px-4 py-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                Skip
              </button>
            )}

            {step < TOTAL_STEPS - 1 ? (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600"
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={finishSetup}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <span>Finish &amp; Find your Match</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
