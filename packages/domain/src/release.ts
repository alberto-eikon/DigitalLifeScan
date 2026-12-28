import { categoryOf, INSTRUCTIONS, serviceOf } from './catalog.js';
import {
  DomainError,
  type ActivationState,
  type Asset,
  type PersonId,
  type Release,
  type SealedVersion,
  type TrustedPerson,
} from './types.js';

export function guideFor(asset: Asset): string[] {
  const steps = (asset.serviceId && serviceOf(asset.serviceId)?.guide) || categoryOf(asset.category).guide;
  const head = asset.instruction
    ? `Voluntad del titular: ${INSTRUCTIONS[asset.instruction].toLowerCase()}.`
    : 'El titular no dejó instrucción: decide con el resto de herederos.';
  return [head, ...steps];
}

export function recipientsOf(asset: Asset, people: readonly TrustedPerson[]): TrustedPerson[] {
  const named = people.find((p) => p.id === asset.responsibleId);
  if (named) return [named];
  return people.filter((p) => p.role === 'heredero_digital');
}

export function releaseFor(sealed: SealedVersion, personId: PersonId): Release {
  const { people, assets } = sealed.content;
  const person = people.find((p) => p.id === personId);
  if (!person) throw new DomainError('no_es_persona_del_plan', 'Esta persona no figura en el plan sellado');
  const items = assets
    .filter((a) => recipientsOf(a, people).some((p) => p.id === personId))
    .map((asset) => ({ asset, steps: guideFor(asset) }));
  return { person, items };
}

export function releaseIfAllowed(state: ActivationState | undefined, sealed: SealedVersion, personId: PersonId): Release {
  if (state?.tag !== 'liberada') throw new DomainError('no_liberado', 'El plan todavía no se ha liberado');
  return releaseFor(sealed, personId);
}
