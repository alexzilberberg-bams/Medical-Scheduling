import { useMemo } from 'react';
import { usePracticeRecords } from './store';
import type { ID, Patient, Provider, ProviderType, VisitType } from './types';

export interface Lookups {
  provider: (id: ID) => Provider | undefined;
  providerType: (id: ID) => ProviderType | undefined;
  typeOfProvider: (providerId: ID) => ProviderType | undefined;
  patient: (id: ID) => Patient | undefined;
  visitType: (id: ID) => VisitType | undefined;
}

export function useLookups(): Lookups {
  const providers = usePracticeRecords('providers');
  const types = usePracticeRecords('providerTypes');
  const patients = usePracticeRecords('patients');
  const visitTypes = usePracticeRecords('visitTypes');
  return useMemo(() => {
    const m = <T extends { id: ID }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
    const pm = m(providers);
    const tm = m(types);
    const patm = m(patients);
    const vm = m(visitTypes);
    return {
      provider: (id) => pm.get(id),
      providerType: (id) => tm.get(id),
      typeOfProvider: (pid) => {
        const p = pm.get(pid);
        return p ? tm.get(p.providerTypeId) : undefined;
      },
      patient: (id) => patm.get(id),
      visitType: (id) => vm.get(id),
    };
  }, [providers, types, patients, visitTypes]);
}
