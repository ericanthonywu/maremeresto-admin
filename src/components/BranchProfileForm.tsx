import React, { useEffect, useRef, useState } from 'react'
import { adminApi, errorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import type { Branch, GeocodeResult } from '../types'

const SEARCH_DEBOUNCE_MS = 450
const MIN_QUERY_LENGTH = 3

interface Props {
  branch: Branch
  whatsappNumber: string
  description: string
  halalCertificateId: string
  onWhatsappChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onHalalCertificateIdChange: (value: string) => void
  onSaveOutletDetails: (options?: { silent?: boolean }) => Promise<boolean>
  outletDetailsSaving: boolean
}

/**
 * Edits the outlet's public identity (name/address/coordinates).
 * This used to only be settable once, at seed time, with no admin UI at all.
 */
export const BranchProfileForm: React.FC<Props> = ({
  branch,
  whatsappNumber,
  description,
  halalCertificateId,
  onWhatsappChange,
  onDescriptionChange,
  onHalalCertificateIdChange,
  onSaveOutletDetails,
  outletDetailsSaving,
}) => {
  const { refreshBranches } = useAuth()
  const { toast } = useToast()

  const [name, setName] = useState(branch.name)
  const [address, setAddress] = useState(branch.address)
  const [coords, setCoords] = useState({ lat: branch.latitude, lon: branch.longitude })

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GeocodeResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  // Reset local state whenever the active branch changes (owner switching outlets).
  useEffect(() => {
    setName(branch.name)
    setAddress(branch.address)
    setCoords({ lat: branch.latitude, lon: branch.longitude })
    setQuery('')
    setResults([])
  }, [branch.id, branch.name, branch.address, branch.latitude, branch.longitude])

  // Debounced address search against the same geocoder the customer app uses,
  // so a picked result carries real coordinates instead of a hand-typed guess.
  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < MIN_QUERY_LENGTH) {
      abortRef.current?.abort()
      setResults([])
      setSearching(false)
      setSearchError(null)
      return
    }

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setSearching(true)
      setSearchError(null)
      try {
        const found = await adminApi.searchAddress(trimmed, controller.signal)
        setResults(found)
      } catch (err) {
        if (!controller.signal.aborted) {
          setResults([])
          setSearchError(errorMessage(err, 'Pencarian alamat gagal.'))
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, SEARCH_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [query])

  const pickResult = (result: GeocodeResult) => {
    setAddress(result.full_address || result.label)
    setCoords({ lat: result.latitude, lon: result.longitude })
    setQuery('')
    setResults([])
  }

  const handleSave = async () => {
    if (!name.trim()) {
      const msg = 'Nama outlet wajib diisi.'
      setError(msg)
      toast.error(msg)
      return
    }
    if (!address.trim()) {
      const msg = 'Alamat outlet wajib diisi.'
      setError(msg)
      toast.error(msg)
      return
    }
    if (coords.lat === 0 && coords.lon === 0) {
      const msg = 'Cari alamat di atas untuk menentukan koordinat outlet.'
      setError(msg)
      toast.error(msg)
      return
    }

    setSaving(true)
    setError(null)
    try {
      await adminApi.updateBranchProfile(branch.id, {
        name: name.trim(),
        address: address.trim(),
        // The customer contact number is managed once, in the WhatsApp field
        // in Settings. Keep this legacy branch value unchanged here.
        phone: branch.phone,
        latitude: coords.lat,
        longitude: coords.lon,
      })
      await refreshBranches()
      if (!(await onSaveOutletDetails({ silent: true }))) {
        const msg = 'Profil outlet tersimpan, tetapi detail publik belum dapat disimpan. Silakan coba lagi.'
        setError(msg)
        toast.error(msg)
        return
      }
      setSaved(true)
      toast.success('Profil outlet berhasil diperbarui.')
      window.setTimeout(() => setSaved(false), 2500)
    } catch (err) {
      const msg = errorMessage(err, 'Gagal menyimpan profil outlet.')
      setError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif font-bold text-sm text-stone-900">Profil Outlet</h3>
          <p className="text-[11px] text-stone-500">
            Kelola identitas, WhatsApp pelanggan, sertifikat halal, dan deskripsi outlet di satu tempat.
          </p>
        </div>
        {saved && (
          <span className="text-xs text-emerald-600 font-bold bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200 shrink-0">
            <i className="fa-solid fa-check mr-1" aria-hidden="true"></i> Tersimpan
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
          {error}
        </p>
      )}

      <div>
        <label htmlFor="branch-name" className="text-xs font-bold text-stone-600 mb-1 block">
          Nama outlet
        </label>
        <input
          id="branch-name"
          type="text"
          autoComplete="organization"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-4 py-2 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm font-semibold focus:outline-none focus:border-brand-500"
        />
      </div>

      <div>
        <label htmlFor="branch-whatsapp" className="text-xs font-bold text-stone-600 mb-1 block">
          WhatsApp outlet *
        </label>
        <input
          id="branch-whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={whatsappNumber}
          onChange={(event) => onWhatsappChange(event.target.value)}
          placeholder="081234567890"
          className="w-full px-4 py-2 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm font-mono focus:outline-none focus:border-brand-500"
        />
        <p className="text-[10px] text-stone-500 mt-1">Nomor ini tampil sebagai tombol WhatsApp admin untuk pelanggan.</p>
      </div>

      <div className="space-y-2">
        <label htmlFor="branch-address" className="text-xs font-bold text-stone-600 mb-1 block">
          Alamat outlet
        </label>
        <textarea
          id="branch-address"
          rows={2}
          autoComplete="street-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full px-4 py-2 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm focus:outline-none focus:border-brand-500"
        ></textarea>
        <p className="text-[10px] text-stone-500 font-mono">
          {coords.lat.toFixed(6)}, {coords.lon.toFixed(6)}
        </p>

        <div className="relative">
          <i
            className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500 text-xs"
            aria-hidden="true"
          ></i>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari alamat baru untuk memperbarui koordinat..."
            autoComplete="off"
            className="w-full pl-9 pr-9 py-2.5 text-base sm:text-sm bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:border-brand-500 focus:bg-white transition-colors"
          />
          {searching && (
            <i
              className="fa-solid fa-circle-notch fa-spin absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-600 text-xs"
              aria-hidden="true"
            ></i>
          )}
        </div>

        {searchError && <p className="text-[11px] text-red-600 font-medium">{searchError}</p>}

        {results.length > 0 && (
          <ul className="space-y-1 max-h-48 overflow-y-auto border border-stone-200 rounded-xl p-1.5">
            {results.map((result, idx) => (
              <li key={`${result.latitude}-${result.longitude}-${idx}`}>
                <button
                  type="button"
                  onClick={() => pickResult(result)}
                  className="w-full text-left p-2 rounded-lg hover:bg-brand-50 text-stone-700 hover:text-brand-900 text-xs flex items-start gap-2 transition-colors"
                >
                  <i className="fa-solid fa-map-pin text-brand-600 text-xs mt-0.5 shrink-0" aria-hidden="true"></i>
                  <span className="min-w-0">
                    <span className="block font-semibold">{result.label}</span>
                    <span className="block text-[10px] text-stone-500 truncate">{result.full_address}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <label htmlFor="branch-description" className="text-xs font-bold text-stone-600 mb-1 block">
          Deskripsi outlet
        </label>
        <textarea
          id="branch-description"
          rows={2}
          maxLength={500}
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          placeholder="Contoh: Kedai kopi dan makanan di Solo."
          className="w-full px-4 py-2 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm placeholder-stone-500 focus:outline-none focus:border-brand-500"
        ></textarea>
      </div>

      <div>
        <label htmlFor="halal-certificate-id" className="text-xs font-bold text-stone-600 mb-1 block">
          ID sertifikat halal
        </label>
        <input
          id="halal-certificate-id"
          type="text"
          maxLength={160}
          value={halalCertificateId}
          onChange={(event) => onHalalCertificateIdChange(event.target.value)}
          placeholder="Contoh: ID3211000XXXXX"
          className="w-full px-4 py-2 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm font-mono placeholder-stone-500 focus:outline-none focus:border-brand-500"
        />
        <p className="text-[10px] text-stone-500 mt-1">Ditampilkan bersama logo halal pada halaman pelanggan.</p>
      </div>

      <button
        onClick={handleSave}
        disabled={saving || outletDetailsSaving}
        className="w-full py-3 bg-stone-900 hover:bg-black disabled:opacity-40 text-white font-bold rounded-2xl text-xs shadow-md flex items-center justify-center gap-2 transition-colors"
      >
        <i className={`fa-solid ${saving || outletDetailsSaving ? 'fa-circle-notch fa-spin' : 'fa-floppy-disk'}`} aria-hidden="true"></i>
        <span>{saving || outletDetailsSaving ? 'Menyimpan...' : 'Simpan profil outlet'}</span>
      </button>
    </div>
  )
}
