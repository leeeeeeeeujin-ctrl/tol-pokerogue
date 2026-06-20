import { SpeciesId } from "#enums/species-id";

export const ASCENSION_TEST_SPECIES_IDS = [
  SpeciesId.BULBASAUR,
  SpeciesId.IVYSAUR,
  SpeciesId.VENUSAUR,
  SpeciesId.CHARMANDER,
  SpeciesId.CHARMELEON,
  SpeciesId.SQUIRTLE,
  SpeciesId.WARTORTLE,
  SpeciesId.BLASTOISE,
  SpeciesId.CATERPIE,
  SpeciesId.WEEDLE,
  SpeciesId.KAKUNA,
  SpeciesId.TENTACOOL,
  SpeciesId.TENTACRUEL,
  SpeciesId.MANKEY,
  SpeciesId.PRIMEAPE,
  SpeciesId.ANNIHILAPE,
  SpeciesId.GEODUDE,
  SpeciesId.NOSEPASS,
  SpeciesId.DELIBIRD,
  SpeciesId.AZURILL,
  SpeciesId.VOLTORB,
  SpeciesId.SHUCKLE,
  SpeciesId.SNORUNT,
  SpeciesId.FROSLASS,
  SpeciesId.RIOLU,
  SpeciesId.LUCARIO,
  SpeciesId.WISHIWASHI,
  SpeciesId.MISMAGIUS,
] as const satisfies readonly SpeciesId[];

export const ASCENSION_TEST_ONLY_SPECIES_IDS = [
  SpeciesId.IVYSAUR,
  SpeciesId.VENUSAUR,
  SpeciesId.CHARMELEON,
  SpeciesId.WARTORTLE,
  SpeciesId.BLASTOISE,
  SpeciesId.KAKUNA,
  SpeciesId.TENTACRUEL,
  SpeciesId.PRIMEAPE,
  SpeciesId.ANNIHILAPE,
  SpeciesId.FROSLASS,
  SpeciesId.LUCARIO,
  SpeciesId.MISMAGIUS,
] as const satisfies readonly SpeciesId[];

export function isAscensionTestSpecies(speciesId: SpeciesId | number): speciesId is SpeciesId {
  return (ASCENSION_TEST_SPECIES_IDS as readonly number[]).includes(speciesId);
}

export function isAscensionTestOnlySpecies(speciesId: SpeciesId | number): speciesId is SpeciesId {
  return (ASCENSION_TEST_ONLY_SPECIES_IDS as readonly number[]).includes(speciesId);
}
