import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { CollectionName, Database, ID, Practice, RecordOf, User } from './types';
import type { PlanData } from './plan';
import { GROUP_ID, buildGroupDemo } from './planSeed';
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
  /** Loads the sample specialty group for the weekly plan. */
  loadGroupDemo: () => void;
  resetAll: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

/** Replaces any earlier demo practice with a fresh one and keeps practices the user created. Signs in as the demo admin. */
function mergeDemo(d: Database): Database {
  const demo = buildDemoDatabase();
  const keep = <C extends CollectionName>(c: C) =>
    (d[c] as { practiceId?: ID; id: ID }[]).filter((r) => (c === 'practices' ? r.id !== 'demo_prc' : r.practiceId !== 'demo_prc'));
  const merged: Database = { ...demo };
  (Object.keys(demo) as (keyof Database)[]).forEach((k) => {
    if (k === 'version' || k === 'session') return;
    (merged as any)[k] = [...keep(k as CollectionName), ...(demo as any)[k]];
  });
  return merged;
}

/** Loads a fresh copy of the sample specialty group and signs in to it. Everything else stays as it is. */
function withGroupDemo(d: Database): Database {
  const { practice, user, plan } = buildGroupDemo();
  return {
    ...d,
    practices: [...d.practices.filter((p) => p.id !== GROUP_ID), practice],
    users: [...d.users.filter((u) => u.practiceId !== GROUP_ID), user],
    plans: [...d.plans.filter((p) => p.practiceId !== GROUP_ID), plan],
    session: { userId: user.id },
  };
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
          // Collections added since the data was saved start empty.
          const parsed = { ...emptyDatabase(), ...(JSON.parse(raw) as Database) };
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
      loadGroupDemo: () => setDb(withGroupDemo),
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

/** The signed-in group's weekly plan, and a way to change it. */
export function usePlan(): { plan: PlanData | undefined; change: (fn: (p: PlanData) => PlanData) => void } {
  const { transact } = useStore();
  const plan = usePracticeRecords('plans')[0];
  const id = plan?.id;
  const change = useCallback(
    (fn: (p: PlanData) => PlanData) => transact((d) => ({ ...d, plans: d.plans.map((p) => (p.id === id ? fn(p) : p)) })),
    [transact, id],
  );
  return { plan, change };
}
