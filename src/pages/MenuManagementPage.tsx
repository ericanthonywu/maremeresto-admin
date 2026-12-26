import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { adminApi, errorMessage, formatRupiah } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { MenuItemFormModal } from '../components/MenuItemFormModal'
import { CategoryManagementModal } from '../components/CategoryManagementModal'
import { BulkMenuItemModal } from '../components/BulkMenuItemModal'
import type { Category, MenuItem } from '../types'

type AvailabilityFilter = 'all' | 'available' | 'unavailable' | 'best_seller'

export const MenuManagementPage: React.FC = () => {
  const { activeBranchId, activeBranch } = useAuth()

  const [items, setItems] = useState<MenuItem[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [searchParams] = useSearchParams()
  const initialAvailability = searchParams.get('availability')
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>(
    initialAvailability === 'available' ||
      initialAvailability === 'unavailable' ||
      initialAvailability === 'best_seller'
      ? initialAvailability
      : 'all'
  )

  const [formOpen, setFormOpen] = useState(false)
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [bulkModalOpen, setBulkModalOpen] = useState(false)
  const [editing, setEditing] = useState<MenuItem | null>(null)
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null)
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null)
  const [reorderingMenu, setReorderingMenu] = useState(false)

  const setBusy = (id: string, busy: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev)
      if (busy) next.add(id)
      else next.delete(id)
      return next
    })

  const showNotice = useCallback((msg: string) => {
    setNotice(msg)
    window.setTimeout(() => setNotice(null), 3000)
  }, [])

  const load = useCallback(async () => {
    if (!activeBranchId) {
      setItems([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const [menu, cats] = await Promise.all([
        adminApi.getMenuItems(activeBranchId),
        adminApi.getCategories(),
      ])
      setItems(menu)
      setCategories(cats)
    } catch (err) {
      setError(errorMessage(err, 'Gagal memuat daftar menu.'))
    } finally {
      setLoading(false)
    }
  }, [activeBranchId])

  useEffect(() => {
    void load()
  }, [load])

  const handleToggleAvailability = async (item: MenuItem) => {
    setBusy(item.id, true)
    // Optimistic flip, reverted if the request fails.
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, is_available: !i.is_available } : i))
    )
    try {
      await adminApi.toggleItemAvailability(item.id, !item.is_available)
      showNotice(`"${item.name}" ditandai ${!item.is_available ? 'tersedia' : 'habis'}.`)
    } catch (err) {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, is_available: item.is_available } : i))
      )
      setError(errorMessage(err, 'Gagal mengubah ketersediaan.'))
    } finally {
      setBusy(item.id, false)
    }
  }

  const handleToggleBestSeller = async (item: MenuItem) => {
    setBusy(item.id, true)
    const nextVal = !item.is_best_seller
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, is_best_seller: nextVal } : i))
    )
    try {
      await adminApi.toggleItemBestSeller(item.id, nextVal)
      showNotice(
        nextVal
          ? `"${item.name}" ditandai sebagai Best Seller.`
          : `Status Best Seller "${item.name}" dinonaktifkan.`
      )
    } catch (err) {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, is_best_seller: item.is_best_seller } : i))
      )
      setError(errorMessage(err, 'Gagal mengubah status Best Seller.'))
    } finally {
      setBusy(item.id, false)
    }
  }

  const handleDelete = async (item: MenuItem) => {
    if (
      !window.confirm(
        `Hapus "${item.name}" dari menu ${activeBranch?.name ?? 'outlet ini'}?\n\nTindakan ini tidak dapat dibatalkan. Untuk menyembunyikan sementara, gunakan tombol "Habis".`
      )
    ) {
      return
    }

    setBusy(item.id, true)
    try {
      await adminApi.deleteMenuItem(item.id)
      setItems((prev) => prev.filter((i) => i.id !== item.id))
      showNotice(`"${item.name}" dihapus.`)
    } catch (err) {
      setError(errorMessage(err, 'Gagal menghapus item.'))
    } finally {
      setBusy(item.id, false)
    }
  }

  const handleSaved = (saved: MenuItem, mode: 'created' | 'updated') => {
    setItems((prev) => {
      const exists = prev.some((i) => i.id === saved.id)
      return exists ? prev.map((i) => (i.id === saved.id ? saved : i)) : [...prev, saved]
    })
    showNotice(mode === 'created' ? `"${saved.name}" ditambahkan.` : `"${saved.name}" diperbarui.`)
  }

  const handleBulkSaved = (saved: MenuItem[]) => {
    setItems((current) => [...current, ...saved])
    showNotice(`${saved.length} menu berhasil ditambahkan.`)
  }

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (item: MenuItem) => {
    setEditing(item)
    setFormOpen(true)
  }

  const categoryOrderMap = useMemo(() => {
    const map = new Map<string, number>()
    categories.forEach((c, idx) => {
      map.set(c.id, c.sort_order ?? idx)
    })
    return map
  }, [categories])

  const sortedItems = useMemo(() => {
    return [...items].sort(
      (a, b) =>
        (categoryOrderMap.get(a.category_id) ?? 9999) -
          (categoryOrderMap.get(b.category_id) ?? 9999) ||
        a.sort_order - b.sort_order ||
        a.name.localeCompare(b.name)
    )
  }, [items, categoryOrderMap])

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return sortedItems.filter((i) => {
      if (categoryFilter !== 'all' && i.category_id !== categoryFilter) return false
      if (availabilityFilter === 'available' && !i.is_available) return false
      if (availabilityFilter === 'unavailable' && i.is_available) return false
      if (availabilityFilter === 'best_seller' && !i.is_best_seller) return false
      if (!query) return true
      return (
        i.name.toLowerCase().includes(query) ||
        i.description.toLowerCase().includes(query) ||
        (i.category?.name ?? '').toLowerCase().includes(query) ||
        (i.tag ?? '').toLowerCase().includes(query)
      )
    })
  }, [sortedItems, categoryFilter, availabilityFilter, searchQuery])

  const grouped = useMemo(() => {
    const map = new Map<string, MenuItem[]>()
    for (const item of filteredItems) {
      const key = item.category?.name ?? 'Tanpa kategori'
      const bucket = map.get(key)
      if (bucket) bucket.push(item)
      else map.set(key, [item])
    }
    return map
  }, [filteredItems])

  const persistCategoryMenuOrder = async (categoryId: string, nextCategoryItems: MenuItem[]) => {
    const previousItems = items
    const prevSortMap = new Map(previousItems.map((i) => [i.id, i.sort_order]))

    const updatedCategoryItems = nextCategoryItems.map((item, idx) => ({
      ...item,
      sort_order: idx + 1,
    }))
    const updatedById = new Map(updatedCategoryItems.map((i) => [i.id, i]))

    // Optimistic update
    setItems((prev) =>
      prev.map((item) => (item.category_id === categoryId ? updatedById.get(item.id) ?? item : item))
    )

    const changed = updatedCategoryItems.filter((i) => prevSortMap.get(i.id) !== i.sort_order)
    if (changed.length === 0) return

    setReorderingMenu(true)
    setError(null)
    try {
      await Promise.all(
        changed.map((it) => adminApi.updateMenuItem(it.id, { sort_order: it.sort_order }))
      )
      showNotice('Urutan tampil menu berhasil disimpan.')
    } catch (err) {
      setItems(previousItems)
      setError(errorMessage(err, 'Gagal menyimpan urutan menu.'))
    } finally {
      setReorderingMenu(false)
    }
  }

  const handleMenuDragStart = (e: React.DragEvent<HTMLElement>, itemId: string) => {
    setDraggedItemId(itemId)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', itemId)
  }

  const handleMenuDragOver = (e: React.DragEvent<HTMLElement>, targetItem: MenuItem) => {
    if (!draggedItemId) return
    const draggedItem = items.find((i) => i.id === draggedItemId)
    if (!draggedItem || draggedItem.category_id !== targetItem.category_id) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverItemId !== targetItem.id && draggedItemId !== targetItem.id) {
      setDragOverItemId(targetItem.id)
    }
  }

  const handleMenuDragLeave = (targetItemId: string) => {
    if (dragOverItemId === targetItemId) {
      setDragOverItemId(null)
    }
  }

  const handleMenuDrop = (e: React.DragEvent<HTMLElement>, targetItem: MenuItem) => {
    e.preventDefault()
    const sourceId = draggedItemId || e.dataTransfer.getData('text/plain')
    setDraggedItemId(null)
    setDragOverItemId(null)

    if (!sourceId || sourceId === targetItem.id) return
    const sourceItem = items.find((i) => i.id === sourceId)
    if (!sourceItem || sourceItem.category_id !== targetItem.category_id) return

    const catItemsAll = sortedItems.filter((i) => i.category_id === targetItem.category_id)
    const fromIndex = catItemsAll.findIndex((i) => i.id === sourceId)
    const toIndex = catItemsAll.findIndex((i) => i.id === targetItem.id)
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return

    const next = [...catItemsAll]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)

    void persistCategoryMenuOrder(targetItem.category_id, next)
  }

  const handleMenuDragEnd = () => {
    setDraggedItemId(null)
    setDragOverItemId(null)
  }

  const nextSortOrderForNewItem = useMemo(() => {
    if (items.length === 0) return 1
    return Math.max(...items.map((i) => i.sort_order), 0) + 1
  }, [items])

  const unavailableCount = items.filter((i) => !i.is_available).length

  if (!activeBranchId) {
    return (
      <div className="bg-white rounded-3xl p-12 text-center border border-stone-200 shadow-sm">
        <i className="fa-solid fa-store text-3xl text-stone-300 mb-2" aria-hidden="true"></i>
        <h3 className="font-bold text-stone-800 text-sm">Pilih outlet terlebih dahulu</h3>
        <p className="text-xs text-stone-500 mt-1">
          Gunakan pemilih outlet di sidebar untuk menentukan menu yang dikelola.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-stone-900">Kelola Menu</h1>
          <p className="text-xs text-stone-500 flex items-center gap-2 flex-wrap">
            <span>
              {activeBranch?.name} · {items.length} item
              {unavailableCount > 0 && ` · ${unavailableCount} habis`}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
              {reorderingMenu ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin text-brand-600" aria-hidden="true"></i>
                  <span>Menyimpan urutan...</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-grip-vertical text-stone-500" aria-hidden="true"></i>
                  <span>Drag & drop kartu untuk ubah urutan tampil</span>
                </>
              )}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setBulkModalOpen(true)}
            className="px-4 py-2.5 bg-white hover:bg-stone-50 text-stone-700 border border-stone-300 rounded-2xl text-xs font-bold shadow-sm flex items-center gap-2 transition-colors active:scale-95"
          >
            <i className="fa-solid fa-table-list text-brand-600" aria-hidden="true"></i>
            <span>Tambah bulk</span>
          </button>
          <button
            onClick={() => setCategoryModalOpen(true)}
            className="px-4 py-2.5 bg-white hover:bg-stone-50 text-stone-700 border border-stone-300 rounded-2xl text-xs font-bold shadow-sm flex items-center gap-2 transition-colors active:scale-95"
          >
            <i className="fa-solid fa-tags text-brand-600" aria-hidden="true"></i>
            <span>Kelola Kategori</span>
          </button>

          <button
            onClick={openCreate}
            className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl text-xs font-bold shadow-md flex items-center gap-2 transition-colors active:scale-95"
          >
            <i className="fa-solid fa-plus" aria-hidden="true"></i>
            <span>Tambah menu</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-semibold flex items-center gap-2"
        >
          <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs font-semibold flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
            {error}
          </span>
          <button onClick={() => setError(null)} className="underline shrink-0">
            Tutup
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white p-3 rounded-2xl border border-stone-200/90 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[14rem]">
          <label htmlFor="menu-admin-search" className="sr-only">
            Cari menu
          </label>
          <i
            className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500 text-xs"
            aria-hidden="true"
          ></i>
          <input
            id="menu-admin-search"
            type="search"
            inputMode="search"
            autoComplete="off"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, deskripsi, atau label..."
            className="w-full pl-9 pr-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm placeholder-stone-500 focus:outline-none focus:border-brand-500 focus:bg-white transition-colors"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter kategori"
          className="px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm font-semibold focus:outline-none focus:border-brand-500 transition-colors cursor-pointer"
        >
          <option value="all">Semua kategori ({categories.length})</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji} {c.name}
            </option>
          ))}
        </select>

        {/* Availability Filter Pills */}
        <div className="flex items-center bg-stone-100 p-1 rounded-xl gap-1 border border-stone-200/60 flex-wrap">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'available', label: 'Tersedia' },
              { id: 'unavailable', label: 'Habis' },
              { id: 'best_seller', label: '⭐ Best Seller' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setAvailabilityFilter(opt.id)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                availabilityFilter === opt.id
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <i className="fa-solid fa-circle-notch fa-spin text-3xl text-brand-600" aria-hidden="true"></i>
          <span className="sr-only">Memuat menu</span>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-stone-200 shadow-sm space-y-3">
          <i className="fa-solid fa-utensils text-4xl text-stone-300" aria-hidden="true"></i>
          <h3 className="font-bold text-stone-800 text-sm">Outlet ini belum punya menu</h3>
          <p className="text-xs text-stone-500">Tambahkan item pertama agar pelanggan dapat memesan.</p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl text-xs font-bold shadow-md"
          >
            <i className="fa-solid fa-plus" aria-hidden="true"></i>
            <span>Tambah menu</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-stone-200 shadow-sm">
          <i className="fa-solid fa-filter-circle-xmark text-3xl text-stone-300 mb-2" aria-hidden="true"></i>
          <h3 className="font-bold text-stone-800 text-sm">Tidak ada menu yang cocok dengan filter</h3>
        </div>
      ) : (
        <div className="space-y-6">
          {[...grouped.entries()].map(([catName, catItems]) => (
            <section key={catName}>
              <h3 className="font-bold text-sm text-stone-700 mb-3 flex items-center gap-2">
                <span>{catName}</span>
                <span className="text-[10px] text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                  {catItems.length}
                </span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {catItems.map((item) => {
                  const busy = busyIds.has(item.id)
                  const isDragging = draggedItemId === item.id
                  const isDragOver = dragOverItemId === item.id && draggedItemId !== item.id
                  const canDrag = !busy && !reorderingMenu

                  return (
                    <article
                      key={item.id}
                      draggable={canDrag}
                      onDragStart={(e) => canDrag && handleMenuDragStart(e, item.id)}
                      onDragOver={(e) => canDrag && handleMenuDragOver(e, item)}
                      onDragLeave={() => handleMenuDragLeave(item.id)}
                      onDrop={(e) => canDrag && handleMenuDrop(e, item)}
                      onDragEnd={handleMenuDragEnd}
                      className={`bg-white rounded-2xl p-4 border shadow-sm flex items-start gap-2.5 transition-colors ${
                        isDragOver
                          ? 'border-brand-500 ring-2 ring-brand-400/50 bg-brand-50/30 scale-[1.01]'
                          : item.is_available
                          ? 'border-stone-200 hover:border-stone-300'
                          : 'border-red-200 bg-red-50/30'
                      } ${busy ? 'opacity-60' : ''} ${isDragging ? 'opacity-40 scale-95' : ''} ${
                        canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                      }`}
                    >
                      <span
                        className="text-stone-300 hover:text-stone-500 pt-3 px-0.5 shrink-0 transition-colors"
                        title="Geser (drag & drop) untuk mengubah urutan tampil"
                        aria-hidden="true"
                      >
                        <i className="fa-solid fa-grip-vertical text-xs"></i>
                      </span>

                      <div
                        className={`w-12 h-12 rounded-xl ${item.icon_bg_class} flex items-center justify-center text-xl text-brand-700 shrink-0 overflow-hidden`}
                      >
                        {item.image_url ? (
                          <img src={item.image_url} alt="" width={320} height={240} decoding="async" loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <i className={`fa-solid ${item.icon}`} aria-hidden="true"></i>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-stone-900 text-xs truncate">{item.name}</h4>
                          {item.is_best_seller && (
                            <span className="bg-amber-700 text-white text-[10px] font-black px-1.5 py-0.5 rounded uppercase flex items-center gap-1 shadow-sm">
                              <i className="fa-solid fa-star text-[7px]" aria-hidden="true"></i>
                              <span>Best Seller</span>
                            </span>
                          )}
                          {item.tag && (
                            <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase">
                              {item.tag}
                            </span>
                          )}
                        </div>

                        <p className="text-[10px] text-stone-500 line-clamp-2 mt-0.5">
                          {item.description || <span className="italic">Tanpa deskripsi</span>}
                        </p>

                        <div className="flex items-center justify-between mt-2 gap-2 flex-wrap">
                          <span className="font-extrabold text-xs text-brand-700 tabular-nums">
                            {formatRupiah(item.price)}
                          </span>

                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            {/* Best Seller quick toggle */}
                            <button
                              type="button"
                              onClick={() => handleToggleBestSeller(item)}
                              disabled={busy}
                              title={item.is_best_seller ? 'Hapus status Best Seller' : 'Tandai sebagai Best Seller'}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-bold border transition-colors cursor-pointer ${
                                item.is_best_seller
                                  ? 'bg-amber-700 text-white border-amber-700 shadow-sm hover:bg-amber-800'
                                  : 'bg-stone-50 hover:bg-amber-50 text-stone-600 hover:text-amber-700 border-stone-200 hover:border-amber-200'
                              } ${busy ? 'opacity-50 pointer-events-none' : ''}`}
                            >
                              <i className="fa-solid fa-star text-[9px]" aria-hidden="true"></i>
                              <span>{item.is_best_seller ? 'Best Seller' : 'Set Best'}</span>
                            </button>

                            {/* Quick action button / checkbox to hide item if stock is out */}
                            <label
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-bold border transition-colors cursor-pointer select-none ${
                                item.is_available
                                  ? 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                                  : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
                              } ${busy ? 'opacity-50 pointer-events-none' : ''}`}
                              title={
                                item.is_available
                                  ? 'Centang untuk hide menu ini dari pesanan (stok habis)'
                                  : 'Klik untuk mengaktifkan kembali menu (tersedia)'
                              }
                            >
                              <input
                                type="checkbox"
                                checked={!item.is_available}
                                onChange={() => handleToggleAvailability(item)}
                                disabled={busy}
                                className="w-3.5 h-3.5 rounded text-red-600 border-stone-300 focus:ring-red-500 cursor-pointer"
                              />
                              <span>{!item.is_available ? 'Stok Habis' : 'Tersedia'}</span>
                            </label>

                            <button
                              onClick={() => openEdit(item)}
                              disabled={busy}
                              title="Ubah menu"
                              aria-label={`Ubah ${item.name}`}
                              className="p-1.5 text-stone-500 hover:text-brand-600 disabled:opacity-50 transition-colors"
                            >
                              <i className="fa-solid fa-pen text-[10px]" aria-hidden="true"></i>
                            </button>

                            <button
                              onClick={() => handleDelete(item)}
                              disabled={busy}
                              title="Hapus menu"
                              aria-label={`Hapus ${item.name}`}
                              className="p-1.5 text-stone-500 hover:text-red-500 disabled:opacity-50 transition-colors"
                            >
                              <i className="fa-solid fa-trash text-[10px]" aria-hidden="true"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <MenuItemFormModal
        isOpen={formOpen}
        item={editing}
        branchId={activeBranchId}
        categories={categories}
        nextSortOrder={nextSortOrderForNewItem}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <BulkMenuItemModal
        isOpen={bulkModalOpen}
        branchId={activeBranchId}
        categories={categories}
        onClose={() => setBulkModalOpen(false)}
        onSaved={handleBulkSaved}
      />

      <CategoryManagementModal
        isOpen={categoryModalOpen}
        categories={categories}
        menuItems={items}
        onClose={() => setCategoryModalOpen(false)}
        onCategoriesChanged={() => void load()}
      />
    </div>
  )
}
