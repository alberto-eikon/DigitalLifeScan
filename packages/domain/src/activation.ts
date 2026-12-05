import { DomainError, type ActivationEvent, type ActivationState, type PersonId, type SealedVersion } from './types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function openActivation(sealed: SealedVersion | undefined, requestedBy: PersonId, now: Date): ActivationState {
  if (!sealed) throw new DomainError('plan_sin_sellar', 'No hay un plan sellado que activar');
  if (!sealed.content.people.some((p) => p.id === requestedBy)) {
    throw new DomainError('no_es_persona_del_plan', 'Solo una persona designada puede abrir la solicitud');
  }
  return { tag: 'solicitada', requestedBy, at: now.toISOString() };
}

export function transition(state: ActivationState, event: ActivationEvent, sealed: SealedVersion): ActivationState {
  switch (event.type) {
    case 'VERIFICAR': {
      if (state.tag !== 'solicitada') break;
      if (!event.tenant.canVerifyDeaths) {
        throw new DomainError('entidad_sin_capacidad', 'Esta entidad no tramita siniestros y no puede verificar fallecimientos');
      }
      const releaseAt = new Date(event.now.getTime() + sealed.content.waitingDays * DAY_MS).toISOString();
      return { tag: 'verificada', requestedBy: state.requestedBy, verifiedBy: event.tenant.id, claimRef: event.claimRef, releaseAt };
    }
    case 'TICK': {
      if (state.tag !== 'verificada') return state;
      if (event.now.getTime() < Date.parse(state.releaseAt)) return state;
      return { tag: 'liberada', requestedBy: state.requestedBy, claimRef: state.claimRef, at: event.now.toISOString() };
    }
    case 'DETENER': {
      if (state.tag !== 'solicitada' && state.tag !== 'verificada') break;
      return { tag: 'detenida', by: event.by, reason: event.reason, at: event.now.toISOString() };
    }
  }
  throw new DomainError('transicion_invalida', `No se puede aplicar ${event.type} en estado ${state.tag}`);
}

export function isOpen(state: ActivationState | undefined): boolean {
  return state?.tag === 'solicitada' || state?.tag === 'verificada';
}
