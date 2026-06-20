import { AbilityId } from "#enums/ability-id";
import type { Pokemon } from "#field/pokemon";

export const SNOW_SCAR_MAX_PP_INCREASE = 5;

export function getSnowScarPpIncrease(user: Pokemon, targets?: Pokemon[]): number {
  const extraPp = Math.min(user.summonData.snowScarWeatherDamageCount ?? 0, SNOW_SCAR_MAX_PP_INCREASE);
  if (extraPp <= 0) {
    return 0;
  }

  const affectedBySnowScar = user
    .getOpponents(true)
    .some(opponent => (!targets || targets.includes(opponent)) && opponent.hasAbility(AbilityId.SNOW_SCAR));

  return affectedBySnowScar ? extraPp : 0;
}
