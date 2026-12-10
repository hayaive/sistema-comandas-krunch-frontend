import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { DB } from './types'
import { getSnapshot, subscribe } from './repo'

const StoreCtx = createContext<DB | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const db = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return <StoreCtx.Provider value={db}>{children}</StoreCtx.Provider>
}

export function useDb(): DB {
  const db = useContext(StoreCtx)
  if (!db) throw new Error('useDb fuera de StoreProvider')
  return db
}
