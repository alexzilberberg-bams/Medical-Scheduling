import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { CollectionName, Database, ID, Practice, RecordOf, User } from './types';
import { buildDemoDatabase, emptyDatabase } from './seed';

// Local-first store. The whole database lives in memory and is saved to
// AsyncStorage (localStorage on the web). Every record carries a practiceId,
// so this layer can later be swapped for a hosted database (e.g. Supabase)
// with row-level security per practice.

const STORAGE_KEY = 'medsched.db.v1';
export const DB_VERSION = 1;

interface StoreValue {
  db: Database;
  ready: boolean;
  /** Apply a change to the whole database (pure function). */
  transact: (fn: (db: Database) => Database) => void;
  upsert: <C extends CollectionName>(collection: C, record: RecordOf<C>) => void;
  remove: (collection: CollectionName, id: ID) => void;
  signIn: (userId: ID) => void;
  signOut: () => void;
  /** Loads the demo practice; signs in as its admin unless signIn is false. */
  loadDemo: (signIn?: boolean) => void;
  resetAll: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

/** Replaces any earlier demo practice with a fresh one and keeps practices the user created. Signs in as the demo admin. */
function mergeDemo(d: Database): Database {
  const demo = buildDemoDatabase();
  const keep = <C extends CollectionName>(c: C) =>
    (d[c] as { practiceId?: ID; id: ID }[]).filter((r) => (c === 'practices' ? !r.id.startsWith('demo') : !(r.practiceId ?? '').startsWith('demo')));
  const merged: Database = { ...demo };
  (Object.keys(demo) as (keyof Database)[]).forEach((k) => {
    if (k === 'version' || k === 'session') return;
    (merged as any)[k] = [...keep(k as CollectionName), ...(demo as any)[k]];
  });
  return merged;
}

export function upsertIn<C extends CollectionName>(db: Database, collection: C, record: RecordOf<C>): Database {
  const list = db[collection] as RecordOf<C>[];
  const idx = list.findIndex((r) => r.id === record.id);
  const next = idx === -1 ? [...list, record] : list.map((r, i) => (i === idx ? record : r));
  return { ...db, [collection]: next };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<Database>(emptyDatabase);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Database;
          if (parsed.version === DB_VERSION) {
            // A demo practice saved before the first-visit and follow-up rules gets the
            // new demo data (PAs, phlebotomists); other practices stay as they are.
            const oldDemo = parsed.practices.some((p) => p.id === 'demo_prc') && !parsed.providerTypes.some((t) => t.id === 'demo_pt_pa');
            if (oldDemo) {
              const merged = mergeDemo(parsed);
              const keepSession = merged.users.some((u) => u.id === parsed.session.userId);
              setDb({ ...merged, session: keepSession ? parsed.session : merged.session });
            } else setDb(parsed);
          }
        }
      } catch {
        // Corrupt or unavailable storage: start empty.
      } finally {
        loaded.current = true;
        setReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(db)).catch(() => {});
  }, [db]);

  const transact = useCallback((fn: (d: Database) => Database) => setDb((d) => fn(d)), []);

  const value = useMemo<StoreValue>(
    () => ({
      db,
      ready,
      transact,
      upsert: (collection, record) => setDb((d) => upsertIn(d, collection, record)),
      remove: (collection, id) =>
        setDb((d) => ({ ...d, [collection]: (d[collection] as { id: ID }[]).filter((r) => r.id !== id) })),
      signIn: (userId) => setDb((d) => ({ ...d, session: { userId } })),
      signOut: () => setDb((d) => ({ ...d, session: { userId: null } })),
      loadDemo: (signIn = true) => setDb((d) => { const m = mergeDemo(d); return signIn ? m : { ...m, session: d.session }; }),
      resetAll: () => setDb(emptyDatabase()),
    }),
    [db, ready, transact],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export function useSession(): { user: User | null; practice: Practice | null } {
  const { db } = useStore();
  const user = db.users.find((u) => u.id === db.session.userId) ?? null;
  const practice = user ? db.practices.find((p) => p.id === user.practiceId) ?? null : null;
  return { user, practice };
}

/** Records of a collection that belong to the signed-in practice. */
export function usePracticeRecords<C extends Exclude<CollectionName, 'practices'>>(collection: C): RecordOf<C>[] {
  const { db } = useStore();
  const { practice } = useSession();
  return useMemo(
    () => (practice ? (db[collection] as RecordOf<C>[]).filter((r: any) => r.practiceId === practice.id) : []),
    [db, collection, practice],
  );
}

/** Requires a signed-in practice; screens only render inside the signed-in layouts. */
export function usePractice(): Practice {
  const { practice } = useSession();
  if (!practice) throw new Error('No practice in session');
  return practice;
}
