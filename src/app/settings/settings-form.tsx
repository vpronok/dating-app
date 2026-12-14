"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { LocateFixed, MapPin, Monitor, Moon, Sun, Video } from "lucide-react"
import { GENDER_OPTIONS } from "@/lib/genders"
import { VIDEO_CALL_QUALITY_OPTIONS, type VideoCallQuality } from "@/lib/livekit"
import { useTheme, type ThemePreference } from "@/components/theme-provider"

type Pref = {
  minAge: number
  maxAge: number
  maxDistanceKm: number
  seekingGenders: string[]
  videoCallQuality?: string
} | null

type Loc = {
  latitude: number | null
  longitude: number | null
  city: string | null
  locationUpdatedAt: string | null
} | null

export default function SettingsForm({
  initialPref,
  initialLocation,
}: {
  initialPref: Pref
  initialLocation: Loc
}) {
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const [minAge, setMinAge] = useState(initialPref?.minAge ?? 18)
  const [maxAge, setMaxAge] = useState(initialPref?.maxAge ?? 99)
  const [maxDistanceKm, setMaxDistanceKm] = useState(
    initialPref?.maxDistanceKm ?? 50
  )
  const [seeking, setSeeking] = useState<string[]>(
    initialPref?.seekingGenders ?? []
  )
  const [videoCallQuality, setVideoCallQuality] = useState<VideoCallQuality>(
    (initialPref?.videoCallQuality as VideoCallQuality) || "DATA_SAVER"
  )
  const [city, setCity] = useState(initialLocation?.city ?? "")
  const [lat, setLat] = useState<number | null>(
    initialLocation?.latitude ?? null
  )
  const [lng, setLng] = useState<number | null>(
    initialLocation?.longitude ?? null
  )
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [locBusy, setLocBusy] = useState(false)
  const [prefMsg, setPrefMsg] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [locMsg, setLocMsg] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  function toggleGender(g: string) {
    setSeeking((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    )
  }

  async function savePrefs(e: React.FormEvent) {
    e.preventDefault()
    setPrefMsg(null)
    if (minAge > maxAge) {
      setPrefMsg({
        type: "error",
        text: "Minimum age cannot be greater than maximum age.",
      })
      return
    }

    setSavingPrefs(true)
    const res = await fetch("/api/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        minAge: Number(minAge),
        maxAge: Number(maxAge),
        maxDistanceKm: Number(maxDistanceKm),
        seekingGenders: seeking,
        videoCallQuality,
      }),
    })
    const data = await res.json()
    setSavingPrefs(false)

    if (res.ok) {
      setPrefMsg({ type: "success", text: "Preferences saved!" })
      router.refresh()
    } else {
      setPrefMsg({ type: "error", text: data.error ?? "Error saving preferences" })
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocMsg({
        type: "error",
        text: "Geolocation is not supported in this browser.",
      })
      return
    }
    setLocBusy(true)
    setLocMsg(null)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = pos.coords.latitude
        const longitude = pos.coords.longitude
        const res = await fetch("/api/profile/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude, longitude, city: city || undefined }),
        })
        const data = await res.json()
        setLocBusy(false)
        if (res.ok) {
          setLat(latitude)
          setLng(longitude)
          setLocMsg({ type: "success", text: "Location updated!" })
          router.refresh()
        } else {
          setLocMsg({
            type: "error",
            text: data.error ?? "Could not save location",
          })
        }
      },
      (err) => {
        setLocBusy(false)
        setLocMsg({
          type: "error",
          text: "Permission denied or unavailable: " + err.message,
        })
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  async function saveCity() {
    if (lat == null || lng == null) {
      setLocMsg({ type: "error", text: "Capture your GPS location first." })
      return
    }
    setLocBusy(true)
    const res = await fetch("/api/profile/location", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ latitude: lat, longitude: lng, city: city || undefined }),
    })
    setLocBusy(false)
    if (res.ok) {
      setLocMsg({ type: "success", text: "City label saved!" })
      router.refresh()
    } else {
      setLocMsg({ type: "error", text: "Could not save city label." })
    }
  }

  return (
    <div className="space-y-6">
      {/* Appearance / Dark Mode Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Appearance
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Switch between Light, Dark, or follow your device theme.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { value: "light", label: "Light", icon: Sun },
                { value: "dark", label: "Dark", icon: Moon },
                { value: "system", label: "System", icon: Monitor },
              ] as Array<{
                value: ThemePreference
                label: string
                icon: typeof Sun
              }>
            ).map(({ value, label, icon: Icon }) => {
              const active = theme === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTheme(value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-pink-500 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
      {/* Discovery Preferences Card */}
      <form
        onSubmit={savePrefs}
        className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Discovery Preferences
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Choose age range, distance radius, and who you want to see.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="minAge"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Min age
            </label>
            <input
              id="minAge"
              type="number"
              min={18}
              max={99}
              value={minAge}
              onChange={(e) => setMinAge(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            />
          </div>

          <div>
            <label
              htmlFor="maxAge"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Max age
            </label>
            <input
              id="maxAge"
              type="number"
              min={18}
              max={99}
              value={maxAge}
              onChange={(e) => setMaxAge(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="maxDistance"
              className="text-sm font-medium text-slate-700"
            >
              Maximum distance
            </label>
            <span className="rounded-full bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-700">
              {maxDistanceKm} km
            </span>
          </div>
          <input
            id="maxDistance"
            type="range"
            min={5}
            max={500}
            step={5}
            value={maxDistanceKm}
            onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
            className="w-full accent-pink-500"
          />
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>5 km</span>
            <span>250 km</span>
            <span>500 km</span>
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-medium text-slate-700">
            Show me
          </span>
          <div className="grid grid-cols-2 gap-2">
            {GENDER_OPTIONS.map((g) => {
              const checked = seeking.includes(g.value)
              return (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => toggleGender(g.value)}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                    checked
                      ? "border-pink-500 bg-pink-50 text-pink-700 ring-1 ring-pink-500"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {g.label}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Leave all unselected to see everyone.
          </p>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-medium text-slate-700">
            <Video className="h-4 w-4 text-pink-500" />
            <span>Voice &amp; Video Call Quality</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {VIDEO_CALL_QUALITY_OPTIONS.map((opt) => {
              const active = videoCallQuality === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setVideoCallQuality(opt.value)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-pink-500 bg-pink-50 ring-1 ring-pink-500"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {opt.description}
                  </div>
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Calls are never recorded. You can also adjust video quality anytime during a call.
          </p>
        </div>

        {prefMsg && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
              prefMsg.type === "success"
                ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {prefMsg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={savingPrefs}
          className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-pink-600 hover:to-rose-600 disabled:opacity-50"
        >
          {savingPrefs ? "Saving…" : "Save preferences"}
        </button>
      </form>

      {/* Location Card */}
      <section className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Location</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Used to calculate distance to nearby matches.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Current GPS status
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-800">
            {lat != null && lng != null ? (
              <>
                <MapPin className="h-4 w-4 shrink-0 text-pink-500" />
                <span>
                  {lat.toFixed(4)}, {lng.toFixed(4)}
                </span>
              </>
            ) : (
              "No location set — distance filtering is currently off."
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={locBusy}
          onClick={useMyLocation}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
        >
          <LocateFixed className="h-4 w-4" />
          <span>{locBusy ? "Updating location…" : "Use my current location"}</span>
        </button>

        <div className="border-t border-slate-100 pt-4">
          <label
            htmlFor="cityLabel"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            City label (optional)
          </label>
          <div className="flex gap-2">
            <input
              id="cityLabel"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Nairobi"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-pink-500 focus:ring-2 focus:ring-pink-200"
            />
            <button
              type="button"
              disabled={locBusy}
              onClick={saveCity}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>

        {locMsg && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
              locMsg.type === "success"
                ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {locMsg.text}
          </div>
        )}
      </section>
      </div>
    </div>
  )
}
