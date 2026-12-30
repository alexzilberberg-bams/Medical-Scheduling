import type { Database, ID, Visit, VisitRequest, VisitStage, VisitType } from './types';
import { datePart } from './util';

// First visits and follow-ups can go to different provider types: for example
// a physician sees the patient first, then a PA, RN or MA does the follow-ups.

export const STAGE_LABEL: Record<VisitStage, string> = { first: 'First visit', follow_up: 'Follow-up' };

/** The visit type with the rules for this stage filled in, ready for matching. */
export function rulesFor(visitType: VisitType, stage: VisitStage): VisitType {
  if (stage !== 'follow_up' || !visitType.followUp) return visitType;
  return { ...visitType, specialty: visitType.followUp.specialty, providerTypeIds: visitType.followUp.providerTypeIds };
}

/**
 * Follow-up when the patient already has a completed or scheduled visit, before
 * the given date, of the same visit type or of another type in the same
 * specialty. A blood draw doesn't count as a first primary care visit.
 */
export function detectStage(db: Database, patientId: ID, visitType: VisitType, before: string, excludeVisitId?: ID): VisitStage {
  const seen = db.visits.some((v) => {
    if (v.patientId !== patientId || v.id === excludeVisitId || v.practiceId !== visitType.practiceId) return false;
    if (v.status !== 'completed' && !(v.status === 'scheduled' && v.start < before)) return false;
    if (v.visitTypeId === visitType.id) return true;
    const other = db.visitTypes.find((t) => t.id === v.visitTypeId);
    return !!visitType.specialty && other?.specialty === visitType.specialty;
  });
  return seen ? 'follow_up' : 'first';
}

/** What the office chose, or worked out from the patient's earlier visits. */
export function requestStage(db: Database, request: VisitRequest, visitType: VisitType): VisitStage {
  return request.visitStage ?? detectStage(db, request.patientId, visitType, request.preferredDate, request.visitId);
}

export function visitStageOf(db: Database, visit: Visit, visitType: VisitType): VisitStage {
  return visit.visitStage ?? detectStage(db, visit.patientId, visitType, datePart(visit.start), visit.id);
}

/** "MD" or "PA, RN, MA"; "any provider type" when there is no rule. */
export function typeNames(db: Database, ids: ID[]): string {
  return ids.map((id) => db.providerTypes.find((t) => t.id === id)?.abbreviation).filter(Boolean).join(', ') || 'any provider type';
}
