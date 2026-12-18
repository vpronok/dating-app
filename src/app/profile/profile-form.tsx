"use client"

import { useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  BadgeCheck,
  Camera,
  Clock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import { GENDER_OPTIONS } from "@/lib/genders"
import { COUNTRY_OPTIONS } from "@/lib/countries"

type Photo = {
  id: string
  url: string
  isPrimary: boolean
  status?: "PENDING" | "APPROVED" | "REJECTED" | string
}

type Profile = {
  displayName: string
  bio: string | null
  birthDate: string | Date
  gender: string
  city: string | null
  country?: string | null
  phoneNumber?: string | null
  interests: string[]
  isVerified?: boolean
  photos: Photo[]
} | null

type VerificationInfo = {
  id: string
  status: "PENDING" | "APPROVED" | "REJECTED" | string
  selfieUrl: string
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

function parseInitialDob(raw?: string | Date) {
  if (!raw) return { year: "", month: "", day: "" }
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return { year: "", month: "", day: "" }
  return {
    year: String(d.getUTCFullYear()),
    month: String(d.getUTCMonth() + 1),
    day: String(d.getUTCDate()),
  }
}

function daysInMonth(year: number, month: number) {
  if (!month) return 31
  const y = year || 2000
  return new Date(y, month, 0).getDate()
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

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?"
  )
}

export default function ProfileForm({
  initialProfile,
  initialVerification = null,
  accountEmail = "",
  initialPendingEmail = null,
}: {
  initialProfile: Profile
  initialVerification?: VerificationInfo
  accountEmail?: string
  initialPendingEmail?: string | null
}) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const selfieRef = useRef<HTMLInputElement>(null)

  const initialDob = parseInitialDob(initialProfile?.birthDate)
  const [hasProfile, setHasProfile] = useState(Boolean(initialProfile))
  const [isVerified] = useState(Boolean(initialProfile?.isVerified))
  const [verification, setVerification] = useState<VerificationInfo>(
    initialVerification
  )
  const [verifying, setVerifying] = useState(false)
  const [displayName, setDisplayName] = useState(initialProfile?.displayName ?? "")
  const [bio, setBio] = useState(initialProfile?.bio ?? "")
  const [dobYear, setDobYear] = useState(initialDob.year)
  const [dobMonth, setDobMonth] = useState(initialDob.month)
  const [dobDay, setDobDay] = useState(initialDob.day)
  const [gender, setGender] = useState(
    initialProfile?.gender ? initialProfile.gender.trim().toLowerCase() : ""
  )
  const [city, setCity] = useState(initialProfile?.city ?? "")
  const [country, setCountry] = useState(initialProfile?.country ?? "")
  const [phoneNumber, setPhoneNumber] = useState(initialProfile?.phoneNumber ?? "")
  const [pendingEmail, setPendingEmail] = useState<string | null>(initialPendingEmail)
  const [newEmailInput, setNewEmailInput] = useState("")
  const [emailPassword, setEmailPassword] = useState("")
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailMsg, setEmailMsg] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [interests, setInterests] = useState<string[]>(initialProfile?.interests ?? [])
  const [interestInput, setInterestInput] = useState("")
  const [photos, setPhotos] = useState<Photo[]>(initialProfile?.photos ?? [])
  const [uploadingPreview, setUploadingPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const currentYear = new Date().getFullYear()
  const years = useMemo(() => {
    const arr: number[] = []
    for (let y = currentYear - 18; y >= currentYear - 99; y--) arr.push(y)
    return arr
  }, [currentYear])

  const maxDay = daysInMonth(Number(dobYear), Number(dobMonth))
  const days = useMemo(
    () => Array.from({ length: maxDay }, (_, i) => i + 1),
    [maxDay]
  )

  const age = calcAge(dobYear, dobMonth, dobDay)

  const primaryPhoto = useMemo(() => {
    const active = photos.filter((p) => p.status !== "REJECTED")
    return active.find((p) => p.isPrimary) ?? active[0] ?? photos[0] ?? null
  }, [photos])

  function handleMonthChange(nextMonth: string) {
    setDobMonth(nextMonth)
    const nextMax = daysInMonth(Number(dobYear), Number(nextMonth))
    if (Number(dobDay) > nextMax) setDobDay(String(nextMax))
  }

  function handleYearChange(nextYear: string) {
    setDobYear(nextYear)
    const nextMax = daysInMonth(Number(nextYear), Number(dobMonth))
    if (Number(dobDay) > nextMax) setDobDay(String(nextMax))
  }

  function addInterest(raw: string) {
    const value = raw.trim()
    if (!value) return
    if (interests.some((i) => i.toLowerCase() === value.toLowerCase())) return
    if (interests.length >= 12) return
    setInterests((prev) => [...prev, value])
  }

  function removeInterest(tag: string) {
    setInterests((prev) => prev.filter((i) => i !== tag))
  }

  function handleInterestKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault()
      addInterest(interestInput)
      setInterestInput("")
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setFeedback(null)

    if (!dobYear || !dobMonth || !dobDay) {
      setFeedback({ type: "error", text: "Please select your full date of birth." })
      return
    }
    if (age !== null && age < 18) {
      setFeedback({ type: "error", text: "You must be at least 18 years old." })
      return
    }
    if (!gender) {
      setFeedback({ type: "error", text: "Please select your gender." })
      return
    }
    if (!country.trim()) {
      setFeedback({ type: "error", text: "Please select your country." })
      return
    }
    if (!city.trim()) {
      setFeedback({ type: "error", text: "Please enter your city." })
      return
    }

    const birthDate = `${dobYear}-${dobMonth.padStart(2, "0")}-${dobDay.padStart(2, "0")}`

    // Include any uncommitted interest text sitting in the input box
    const finalInterests = [...interests]
    if (interestInput.trim()) {
      for (const part of interestInput.split(",")) {
        const cleaned = part.trim()
        if (
          cleaned &&
          !finalInterests.some((i) => i.toLowerCase() === cleaned.toLowerCase())
        ) {
          finalInterests.push(cleaned)
        }
      }
      setInterests(finalInterests)
      setInterestInput("")
    }

    setSaving(true)
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          bio: bio.trim(),
          birthDate,
          gender,
          city: city.trim(),
          country: country.trim(),
          phoneNumber: phoneNumber.trim() || null,
          interests: finalInterests,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setHasProfile(true)
        setFeedback({ type: "success", text: "Profile saved!" })
        router.refresh()
      } else {
        setFeedback({ type: "error", text: data.error ?? "Could not save profile." })
      }
    } catch {
      setFeedback({ type: "error", text: "Network error while saving profile." })
    } finally {
      setSaving(false)
    }
  }

  async function requestEmailChange(e: React.FormEvent) {
    e.preventDefault()
    setEmailMsg(null)
    if (!newEmailInput.trim() || !emailPassword) {
      setEmailMsg({
        type: "error",
        text: "Enter your new email address and current password.",
      })
      return
    }
    setEmailBusy(true)
    try {
      const res = await fetch("/api/account/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newEmail: newEmailInput.trim(),
          currentPassword: emailPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setPendingEmail(data.pendingEmail ?? newEmailInput.trim())
        setNewEmailInput("")
        setEmailPassword("")
        setEmailMsg({
          type: "success",
          text:
            data.message ??
            "Verification link sent to your new email. It remains pending until verified.",
        })
        router.refresh()
      } else {
        setEmailMsg({
          type: "error",
          text: data.error ?? "Could not request email update.",
        })
      }
    } catch {
      setEmailMsg({ type: "error", text: "Network error updating email." })
    } finally {
      setEmailBusy(false)
    }
  }

  async function cancelPendingEmail() {
    setEmailBusy(true)
    setEmailMsg(null)
    try {
      const res = await fetch("/api/account/email", { method: "DELETE" })
      if (res.ok) {
        setPendingEmail(null)
        setEmailMsg({ type: "success", text: "Pending email update cancelled." })
        router.refresh()
      }
    } finally {
      setEmailBusy(false)
    }
  }

  async function uploadPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFeedback(null)

    if (!hasProfile) {
      setFeedback({
        type: "error",
        text: "Save your profile details first before uploading photos.",
      })
      if (e.target) e.target.value = ""
      return
    }

    const localUrl = URL.createObjectURL(file)
    setUploadingPreview(localUrl)

    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/profile/photo", { method: "POST", body: fd })
      const data = await res.json()

      if (res.ok && data.photo) {
        setPhotos((prev) => {
          const exists = prev.some((p) => p.id === data.photo.id)
          if (exists) return prev
          return [...prev, data.photo]
        })
        setFeedback({ type: "success", text: "Photo uploaded!" })
        router.refresh()
      } else {
        setFeedback({ type: "error", text: data.error ?? "Photo upload failed." })
      }
    } catch {
      setFeedback({ type: "error", text: "Network error while uploading photo." })
    } finally {
      URL.revokeObjectURL(localUrl)
      setUploadingPreview(null)
      if (e.target) e.target.value = ""
    }
  }

  async function makePrimary(id: string) {
    setPhotoBusyId(id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/profile/photo/${id}`, { method: "PATCH" })
      if (res.ok) {
        setPhotos((prev) =>
          prev
            .map((p) => ({ ...p, isPrimary: p.id === id }))
            .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
        )
        setFeedback({ type: "success", text: "Main profile photo updated!" })
        router.refresh()
      } else {
        setFeedback({ type: "error", text: "Could not update main photo." })
      }
    } finally {
      setPhotoBusyId(null)
    }
  }

  async function deletePhoto(id: string) {
    if (!confirm("Remove this photo from your profile?")) return
    setPhotoBusyId(id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/profile/photo/${id}`, { method: "DELETE" })
      if (res.ok) {
        setPhotos((prev) => {
          const remaining = prev.filter((p) => p.id !== id)
          if (remaining.length > 0 && !remaining.some((p) => p.isPrimary)) {
            remaining[0] = { ...remaining[0], isPrimary: true }
          }
          return remaining
        })
        setFeedback({ type: "success", text: "Photo removed." })
        router.refresh()
      } else {
        setFeedback({ type: "error", text: "Could not delete photo." })
      }
    } finally {
      setPhotoBusyId(null)
    }
  }

  async function submitSelfie(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFeedback(null)

    if (!hasProfile) {
      setFeedback({
        type: "error",
        text: "Save your profile details first before verifying.",
      })
      if (e.target) e.target.value = ""
      return
    }

    setVerifying(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/profile/verify", {
        method: "POST",
        body: fd,
      })
      const data = await res.json()
      if (res.ok && data.request) {
        setVerification({
          id: data.request.id,
          status: data.request.status,
          selfieUrl: data.request.selfieUrl,
        })
        setFeedback({
          type: "success",
          text: "Verification selfie submitted! An admin will review it shortly.",
        })
        router.refresh()
      } else {
        setFeedback({
          type: "error",
          text: data.error ?? "Could not submit verification selfie.",
        })
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while uploading verification selfie.",
      })
    } finally {
      setVerifying(false)
      if (e.target) e.target.value = ""
    }
  }

  const genderLabel =
    GENDER_OPTIONS.find((g) => g.value === gender)?.label ?? (gender || null)

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left column: Live Profile Card + Photo Manager */}
      <section className="space-y-5 lg:col-span-5">
        {/* Live Profile Preview Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="relative aspect-[4/3] w-full bg-gradient-to-br from-pink-100 via-rose-50 to-slate-100">
            {uploadingPreview && photos.length === 0 ? (
              <img
                src={uploadingPreview}
                alt="Uploading preview"
                className="h-full w-full object-cover opacity-80"
              />
            ) : primaryPhoto ? (
              <img
                src={primaryPhoto.url}
                alt={displayName || "Profile photo"}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-2xl font-bold text-white shadow-sm">
                  {getInitials(displayName || "You")}
                </div>
                <span className="text-xs font-medium text-slate-500">
                  Add a photo so matches can see you
                </span>
              </div>
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-4 pt-12 text-white">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-xl font-bold">
                  {displayName.trim() || "Your Name"}
                </h2>
                {age !== null && age >= 18 && (
                  <span className="text-lg font-normal text-white/90">{age}</span>
                )}
                {isVerified && (
                  <BadgeCheck
                    aria-label="Verified profile"
                    className="h-5 w-5 shrink-0 fill-sky-500 text-white"
                  />
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-white/85">
                {city.trim() && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {city.trim()}
                  </span>
                )}
                {genderLabel && (
                  <span className="rounded-full bg-white/20 px-2 py-0.5 backdrop-blur-xs">
                    {genderLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {bio.trim() && (
            <div className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
              {bio.trim()}
            </div>
          )}
        </div>

        {/* Photo Manager Grid */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Your Photos
              </h2>
              <p className="text-xs text-slate-500">
                {photos.length} uploaded · Tap a photo to set as main or remove
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={Boolean(uploadingPreview)}
              className="inline-flex items-center gap-1.5 rounded-full bg-pink-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-pink-600 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload</span>
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            onChange={uploadPhoto}
            className="hidden"
          />

          <div className="grid grid-cols-3 gap-2.5">
            {photos.map((p) => (
              <div
                key={p.id}
                className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
              >
                <img
                  src={p.url}
                  alt="Profile upload"
                  className="h-full w-full object-cover"
                />

                {/* Top badges */}
                <div className="absolute left-1.5 top-1.5 flex flex-wrap gap-1">
                  {p.isPrimary && (
                    <span className="rounded-full bg-pink-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                      Main
                    </span>
                  )}
                  {p.status === "PENDING" && (
                    <span className="rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-medium text-white shadow-xs">
                      Pending
                    </span>
                  )}
                  {p.status === "REJECTED" && (
                    <span className="rounded-full bg-red-600/90 px-2 py-0.5 text-[10px] font-medium text-white shadow-xs">
                      Rejected
                    </span>
                  )}
                </div>

                {/* Actions bar (always accessible on mobile, hover-enhanced on desktop) */}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/75 via-black/45 to-transparent p-1.5 pt-5">
                  {!p.isPrimary ? (
                    <button
                      type="button"
                      disabled={photoBusyId === p.id}
                      onClick={() => makePrimary(p.id)}
                      className="rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-900 transition hover:bg-white disabled:opacity-50"
                    >
                      Set main
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    disabled={photoBusyId === p.id}
                    onClick={() => deletePhoto(p.id)}
                    aria-label="Delete photo"
                    className="inline-flex items-center justify-center rounded-md bg-black/60 p-1 text-white transition hover:bg-red-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}

            {uploadingPreview && (
              <div className="relative aspect-square overflow-hidden rounded-xl border border-pink-300 bg-slate-100">
                <img
                  src={uploadingPreview}
                  alt="Uploading"
                  className="h-full w-full object-cover opacity-60"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                  <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-pink-600 shadow-xs">
                    Uploading…
                  </span>
                </div>
              </div>
            )}

            {/* Add Photo Tile */}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={Boolean(uploadingPreview)}
              className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 text-slate-500 transition hover:border-pink-400 hover:bg-pink-50/50 hover:text-pink-600 disabled:opacity-50"
            >
              <Plus className="h-5 w-5" />
              <span className="text-xs font-medium">Add photo</span>
            </button>
          </div>

          {!hasProfile && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Save your profile details on the right first, then upload your photos.
            </p>
          )}
        </div>

        {/* Profile Selfie Verification Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <span>Profile Verification</span>
                {isVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 ring-1 ring-sky-200">
                    <BadgeCheck className="h-3.5 w-3.5 fill-sky-500 text-white" />
                    Verified
                  </span>
                )}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isVerified
                  ? "Your profile has a verified badge visible on Discover, Matches, and Chat."
                  : verification?.status === "PENDING"
                    ? "Your verification selfie is under review by an admin."
                    : "Upload a quick selfie to earn a verified checkmark badge on your profile."}
              </p>
            </div>
          </div>

          {!isVerified && verification?.status === "PENDING" && (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5">
              <img
                src={verification.selfieUrl}
                alt="Submitted verification selfie"
                className="h-12 w-12 rounded-lg object-cover ring-1 ring-amber-200"
              />
              <div className="text-xs text-amber-900">
                <div className="font-semibold">Pending admin review</div>
                <div className="text-amber-700">
                  We&apos;ll compare this with your profile photo shortly.
                </div>
              </div>
            </div>
          )}

          {!isVerified && verification?.status !== "PENDING" && (
            <div className="mt-3">
              {verification?.status === "REJECTED" && (
                <p className="mb-2.5 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  Previous verification selfie was rejected. Try uploading a clear,
                  well-lit photo of your face.
                </p>
              )}
              <input
                ref={selfieRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                capture="user"
                onChange={submitSelfie}
                className="hidden"
              />
              <button
                type="button"
                disabled={verifying || !hasProfile}
                onClick={() => selfieRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 py-2.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                <span>
                  {verifying ? "Uploading selfie…" : "Submit verification selfie"}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right column: Profile Details Form */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
        <form onSubmit={saveProfile} className="space-y-5">
          {feedback && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-medium ${
                feedback.type === "success"
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Display Name */}
          <div>
            <label
              htmlFor="displayName"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Display name
            </label>
            <input
              id="displayName"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
              placeholder="How should matches call you?"
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </div>

          {/* Date of Birth — Desktop & Mobile Friendly Selectors */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">
                Date of birth
              </span>
              {age !== null && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    age >= 18
                      ? "bg-pink-50 text-pink-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {age >= 18 ? `${age} years old` : "Must be 18+"}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <select
                aria-label="Birth day"
                value={dobDay}
                onChange={(e) => setDobDay(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
              >
                <option value="">Day</option>
                {days.map((d) => (
                  <option key={d} value={String(d)}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                aria-label="Birth month"
                value={dobMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
              >
                <option value="">Month</option>
                {MONTHS.map((m) => (
                  <option key={m.value} value={String(m.value)}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Birth year"
                value={dobYear}
                onChange={(e) => handleYearChange(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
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

          {/* Gender */}
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-slate-700">
              Gender
            </legend>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {GENDER_OPTIONS.map((opt) => {
                const selected = gender === opt.value
                return (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                      selected
                        ? "border-pink-500 bg-pink-50 text-pink-700 ring-1 ring-pink-500"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="gender"
                      value={opt.value}
                      checked={selected}
                      onChange={(e) => setGender(e.target.value)}
                      className="sr-only"
                    />
                    {opt.label}
                  </label>
                )
              })}
            </div>
          </fieldset>

          {/* Country & City (Required) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="country"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Country <span className="text-pink-500">*</span>
              </label>
              <select
                id="country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
              >
                <option value="">Select country</option>
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="city"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                City <span className="text-pink-500">*</span>
              </label>
              <input
                id="city"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
                placeholder="e.g. Nairobi, Mombasa, London"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
          </div>

          {/* Phone Number (Private personal detail) */}
          <div>
            <label
              htmlFor="phoneNumber"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700"
            >
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              <span>Phone number</span>
              <span className="text-xs font-normal text-slate-400">
                (private · never shown publicly)
              </span>
            </label>
            <input
              id="phoneNumber"
              type="tel"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
              placeholder="e.g. +254712345678"
              maxLength={30}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </div>

          {/* Bio */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="bio"
                className="text-sm font-medium text-slate-700"
              >
                About me
              </label>
              <span className="text-xs text-slate-400">{bio.length} / 500</span>
            </div>
            <textarea
              id="bio"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
              placeholder="Share a bit about yourself, what you enjoy, or what you're looking for…"
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={4}
            />
          </div>

          {/* Interests */}
          <div>
            <label
              htmlFor="interestInput"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Interests
            </label>

            {interests.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {interests.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-3 py-1 text-xs font-medium text-pink-700 ring-1 ring-pink-200"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeInterest(tag)}
                      aria-label={`Remove ${tag}`}
                      className="ml-0.5 text-pink-500 hover:text-pink-800"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <input
                id="interestInput"
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
                placeholder="Type an interest and press Enter…"
                value={interestInput}
                onChange={(e) => setInterestInput(e.target.value)}
                onKeyDown={handleInterestKeyDown}
              />
              <button
                type="button"
                onClick={() => {
                  addInterest(interestInput)
                  setInterestInput("")
                }}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Add
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SUGGESTED_INTERESTS.filter(
                (s) => !interests.some((i) => i.toLowerCase() === s.toLowerCase())
              ).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => addInterest(suggestion)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition hover:border-pink-300 hover:bg-pink-50 hover:text-pink-700"
                >
                  + {suggestion}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
          >
            {saving ? "Saving profile…" : "Save profile"}
          </button>
        </form>

        {/* Account Email Card (Pending Until Verified) */}
        <form
          onSubmit={requestEmailChange}
          className="mt-6 space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Mail className="h-4 w-4 text-pink-500" />
                <span>Account Email</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Current verified email:{" "}
                <strong className="text-slate-800">{accountEmail || "—"}</strong>
              </p>
            </div>
          </div>

          {pendingEmail && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                Pending verification: <strong>{pendingEmail}</strong> (check your inbox)
              </span>
              <button
                type="button"
                disabled={emailBusy}
                onClick={cancelPendingEmail}
                className="font-semibold underline hover:no-underline"
              >
                Cancel
              </button>
            </div>
          )}

          {emailMsg && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                emailMsg.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {emailMsg.text}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="newEmail"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                New email address
              </label>
              <input
                id="newEmail"
                type="email"
                value={newEmailInput}
                onChange={(e) => setNewEmailInput(e.target.value)}
                placeholder="you@newdomain.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-pink-500"
                required
              />
            </div>
            <div>
              <label
                htmlFor="emailPassword"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Current password
              </label>
              <input
                id="emailPassword"
                type="password"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                placeholder="Confirm your password"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-pink-500"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={emailBusy}
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {emailBusy ? "Sending verification…" : "Update Email (Verification Required)"}
          </button>
        </form>
      </section>
    </div>
  )
}
