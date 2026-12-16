/*
 * Almacén en el dispositivo (IndexedDB) para que la app funcione sin internet:
 * guarda la última copia de los datos de cada usuario y los cambios que aún no
 * se han subido. Si el navegador no permite IndexedDB, se usa la memoria y la
 * app sigue funcionando, solo que sin copia entre visitas.
 */

const DB_NAME = 'financontrol'
const STORE = 'kv'

let dbPromise: Promise<IDBDatabase | null> | null = null
const memory = new Map<string, unknown>()

const openDb = () => {
  if (!dbPromise) {
    dbPromise = new Promise(resolve => {
      try {
        const request = indexedDB.open(DB_NAME, 1)
        request.onupgradeneeded = () => request.result.createObjectStore(STORE)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => resolve(null)
        request.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return dbPromise
}

const run = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> => {
  const db = await openDb()
  if (!db) return undefined
  return new Promise(resolve => {
    try {
      const request = action(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result as T)
      request.onerror = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  })
}

export async function readLocal<T>(key: string): Promise<T | undefined> {
  const db = await openDb()
  if (!db) return memory.get(key) as T | undefined
  return run<T>('readonly', store => store.get(key))
}

export async function writeLocal(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  if (!db) {
    memory.set(key, value)
    return
  }
  await run('readwrite', store => store.put(value, key))
}

/** Borra todo lo guardado de un usuario (al cerrar sesión). */
export async function clearLocalFor(userId: string): Promise<void> {
  for (const key of [...memory.keys()]) if (key.includes(userId)) memory.delete(key)
  const db = await openDb()
  if (!db) return
  const keys = (await run<IDBValidKey[]>('readonly', store => store.getAllKeys())) ?? []
  await Promise.all(
    keys
      .filter(key => String(key).includes(userId))
      .map(key => run('readwrite', store => store.delete(key)))
  )
}
