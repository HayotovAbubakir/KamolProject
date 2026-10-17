const DATABASE = 'kamol-project-upload-queue'
const STORE = 'tasks'
const VERSION = 1

let databasePromise

function openDatabase() {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('persistent_upload_storage_unavailable'))
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE, VERSION)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) {
          request.result.createObjectStore(STORE, { keyPath: 'requestId' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error || new Error('upload_storage_open_failed'))
    })
  }
  return databasePromise
}

async function withStore(mode, callback) {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode)
    const store = transaction.objectStore(STORE)
    let value
    try {
      value = callback(store)
    } catch (error) {
      reject(error)
      return
    }
    transaction.oncomplete = () => resolve(value?.result)
    transaction.onerror = () => reject(transaction.error || new Error('upload_storage_failed'))
    transaction.onabort = () => reject(transaction.error || new Error('upload_storage_aborted'))
  })
}

export function saveProjectUpload(task) {
  return withStore('readwrite', (store) => store.put(task))
}

export function listProjectUploads() {
  return withStore('readonly', (store) => store.getAll())
}

export function removeProjectUpload(requestId) {
  return withStore('readwrite', (store) => store.delete(requestId))
}
