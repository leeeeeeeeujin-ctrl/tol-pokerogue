import { applyAbAttrs } from "#abilities/apply-ab-attrs";
import { globalScene } from "#app/global-scene";
import { getPokemonNameWithAffix } from "#app/messages";
import { Status } from "#data/status-effect";
import { AbilityId } from "#enums/ability-id";
import { BattlerTagType } from "#enums/battler-tag-type";
import { HitResult } from "#enums/hit-result";
import { MoveId } from "#enums/move-id";
import { StatusEffect } from "#enums/status-effect";
import { SwitchType } from "#enums/switch-type";
import type { Pokemon } from "#field/pokemon";
import { BooleanHolder } from "#utils/common";
import i18next from "i18next";

type TransferableTagSnapshot = {
  tagType: BattlerTagType;
  turnCount: number;
  sourceMove?: MoveId;
  sourceId?: number;
};

type DarkAgeTransferSnapshot = {
  status?: Status;
  tags: TransferableTagSnapshot[];
};

export type DarkAgeStackInfo = {
  isPlayer: boolean;
  stack: number;
  threshold: number;
};

const DARK_AGE_THRESHOLD = 3;

const darkAgeStacks = new Map<number, number>();
const protectedFailureMarkers = new WeakSet<object>();
const pendingDarkAgeTransfers = new Map<number, DarkAgeTransferSnapshot>();

const TRANSFERABLE_TAG_TYPES = new Set<BattlerTagType>([
  BattlerTagType.CONFUSED,
  BattlerTagType.INFATUATED,
  BattlerTagType.SEEDED,
  BattlerTagType.NIGHTMARE,
  BattlerTagType.DROWSY,
  BattlerTagType.OCTOLOCK,
  BattlerTagType.BIND,
  BattlerTagType.WRAP,
  BattlerTagType.FIRE_SPIN,
  BattlerTagType.WHIRLPOOL,
  BattlerTagType.CLAMP,
  BattlerTagType.SAND_TOMB,
  BattlerTagType.MAGMA_STORM,
  BattlerTagType.SNAP_TRAP,
  BattlerTagType.THUNDER_CAGE,
  BattlerTagType.INFESTATION,
  BattlerTagType.SALT_CURED,
  BattlerTagType.CURSED,
  BattlerTagType.TAR_SHOT,
  BattlerTagType.HEAL_BLOCK,
  BattlerTagType.TORMENT,
  BattlerTagType.TAUNT,
  BattlerTagType.IMPRISON,
]);

function findOpposingAbilityPokemon(pokemon: Pokemon, abilityId: AbilityId): Pokemon | undefined {
  return pokemon.getOpponents().find(opponent => opponent.hasAbility(abilityId, true, true));
}

function queueAbilityActivation(pokemon: Pokemon, abilityId: AbilityId): void {
  const passive = pokemon.hasPassive() && pokemon.getPassiveAbility().id === abilityId && pokemon.getAbility().id !== abilityId;
  globalScene.phaseManager.queueAbilityDisplay(pokemon, passive, true);
  globalScene.phaseManager.queueAbilityDisplay(pokemon, passive, false);
}

function getPartyFor(pokemon: Pokemon): Pokemon[] {
  return pokemon.isPlayer() ? globalScene.getPlayerParty() : globalScene.getEnemyParty();
}

export function getActiveDarkAgeStackInfo(): DarkAgeStackInfo[] {
  return globalScene
    .getField(true)
    .filter(pokemon => pokemon.hasAbility(AbilityId.DARK_AGE, true, true))
    .map(pokemon => ({
      isPlayer: pokemon.isPlayer(),
      stack: darkAgeStacks.get(pokemon.id) ?? 0,
      threshold: DARK_AGE_THRESHOLD,
    }));
}

function getSwitchCandidateIndex(target: Pokemon): number {
  const party = getPartyFor(target);
  const targetTrainerSlot = (target as Pokemon & { trainerSlot?: unknown }).trainerSlot;

  return party.findIndex(pokemon => {
    if (!pokemon.isAllowedInBattle() || pokemon.isOnField()) {
      return false;
    }

    if (target.isPlayer()) {
      return true;
    }

    return (pokemon as Pokemon & { trainerSlot?: unknown }).trainerSlot === targetTrainerSlot;
  });
}

function canDarkAgeForceSwitch(target: Pokemon): boolean {
  if (target.hp <= 0 || getSwitchCandidateIndex(target) < 0) {
    return false;
  }

  const blockedByAbility = new BooleanHolder(false);
  applyAbAttrs("ForceSwitchOutImmunityAbAttr", { pokemon: target, cancelled: blockedByAbility });
  return !blockedByAbility.value;
}

function snapshotDarkAgeTransfer(target: Pokemon): DarkAgeTransferSnapshot {
  const status =
    target.status && target.status.effect !== StatusEffect.FAINT
      ? new Status(target.status.effect, target.status.toxicTurnCount, target.status.sleepTurnsRemaining)
      : undefined;

  const tags = target.summonData.tags
    .filter(tag => TRANSFERABLE_TAG_TYPES.has(tag.tagType))
    .map(tag => {
      const snapshot: TransferableTagSnapshot = {
        tagType: tag.tagType,
        turnCount: Math.max(1, tag.turnCount),
      };

      if (tag.sourceMove !== undefined) {
        snapshot.sourceMove = tag.sourceMove;
      }
      if (tag.sourceId !== undefined) {
        snapshot.sourceId = tag.sourceId;
      }

      return snapshot;
    });

  return status ? { status, tags } : { tags };
}

function forceDarkAgeSwitch(darkNoa: Pokemon, target: Pokemon): void {
  if (!canDarkAgeForceSwitch(target)) {
    return;
  }

  const switchCandidateIndex = getSwitchCandidateIndex(target);
  if (switchCandidateIndex < 0) {
    return;
  }

  darkAgeStacks.set(darkNoa.id, 0);
  pendingDarkAgeTransfers.set(target.id, snapshotDarkAgeTransfer(target));

  queueAbilityActivation(darkNoa, AbilityId.DARK_AGE);
  globalScene.phaseManager.queueMessage(
    i18next.t("battle:darkAgeForceSwitch", {
      pokemonNameWithAffix: getPokemonNameWithAffix(darkNoa),
      targetNameWithAffix: getPokemonNameWithAffix(target),
    }),
  );

  if (target.isPlayer()) {
    globalScene.phaseManager.queueDeferred("SwitchPhase", SwitchType.FORCE_SWITCH, target.getFieldIndex(), true, true);
    return;
  }

  globalScene.phaseManager.queueDeferred(
    "SwitchSummonPhase",
    SwitchType.FORCE_SWITCH,
    target.getFieldIndex(),
    switchCandidateIndex,
    false,
    false,
  );
}

export function spreadHeedlessnessConfusionDamage(target: Pokemon, damage: number): void {
  if (damage <= 0) {
    return;
  }

  const darkNoa = findOpposingAbilityPokemon(target, AbilityId.EMULATION_HEEDLESSNESS);
  if (!darkNoa) {
    return;
  }

  queueAbilityActivation(darkNoa, AbilityId.EMULATION_HEEDLESSNESS);
  globalScene.phaseManager.queueMessage(
    i18next.t("battle:emulationHeedlessnessSpread", {
      pokemonNameWithAffix: getPokemonNameWithAffix(darkNoa),
      targetNameWithAffix: getPokemonNameWithAffix(target),
    }),
  );

  getPartyFor(target)
    .slice(0, 3)
    .filter(pokemon => pokemon !== target && !pokemon.isFainted())
    .forEach(pokemon => {
      if (pokemon.isOnField()) {
        pokemon.damageAndUpdate(damage, { result: HitResult.INDIRECT, source: darkNoa });
        return;
      }

      pokemon.damage(damage, false, true, true);
      if (pokemon.isFainted()) {
        pokemon.doSetStatus(StatusEffect.FAINT);
      }
      pokemon.updateInfo(true);
    });
}

export function recordDarkAgeActionFailure(
  failedPokemon: Pokemon,
  reason: "confusion" | "freeze" | "paralysis" | "protect" | "blackbox",
  dedupeKey?: object,
): void {
  if (dedupeKey) {
    if (protectedFailureMarkers.has(dedupeKey)) {
      return;
    }
    protectedFailureMarkers.add(dedupeKey);
  }

  const darkNoa = findOpposingAbilityPokemon(failedPokemon, AbilityId.DARK_AGE);
  if (!darkNoa) {
    return;
  }

  const nextStack = Math.min(DARK_AGE_THRESHOLD, (darkAgeStacks.get(darkNoa.id) ?? 0) + 1);
  darkAgeStacks.set(darkNoa.id, nextStack);

  queueAbilityActivation(darkNoa, AbilityId.DARK_AGE);
  globalScene.phaseManager.queueMessage(
    i18next.t("battle:darkAgeStack", {
      pokemonNameWithAffix: getPokemonNameWithAffix(darkNoa),
      targetNameWithAffix: getPokemonNameWithAffix(failedPokemon),
      count: nextStack,
      threshold: DARK_AGE_THRESHOLD,
      reason,
    }),
  );

  if (nextStack >= DARK_AGE_THRESHOLD) {
    forceDarkAgeSwitch(darkNoa, failedPokemon);
  }
}

export function applyPendingDarkAgeTransfer(previousPokemon: Pokemon, switchedInPokemon: Pokemon): void {
  const snapshot = pendingDarkAgeTransfers.get(previousPokemon.id);
  if (!snapshot) {
    return;
  }

  pendingDarkAgeTransfers.delete(previousPokemon.id);

  if (snapshot.status && !switchedInPokemon.status && !switchedInPokemon.isFainted()) {
    switchedInPokemon.doSetStatus(snapshot.status.effect, snapshot.status.sleepTurnsRemaining);
    const appliedStatus = switchedInPokemon.status as Status | null;
    if (appliedStatus) {
      appliedStatus.toxicTurnCount = snapshot.status.toxicTurnCount;
    }
    switchedInPokemon.updateInfo(true);
  }

  for (const tag of snapshot.tags) {
    switchedInPokemon.addTag(tag.tagType, tag.turnCount, tag.sourceMove ?? MoveId.NONE, tag.sourceId ?? previousPokemon.id);
  }

  if (snapshot.status || snapshot.tags.length > 0) {
    globalScene.phaseManager.queueMessage(
      i18next.t("battle:darkAgeTransfer", {
        pokemonNameWithAffix: getPokemonNameWithAffix(switchedInPokemon),
      }),
    );
  }
}
