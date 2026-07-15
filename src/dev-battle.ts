import { getGameMode } from "#app/game-mode";
import { globalScene } from "#app/global-scene";
import { starterColors } from "#app/global-vars/starter-colors";
import Overrides from "#app/overrides";
import { isBeta, isDev } from "#constants/app-constants";
import { SpeciesFormChangeMoveLearnedTrigger } from "#data/form-change-triggers";
import { Gender } from "#data/gender";
import { AbilityAttr } from "#enums/ability-attr";
import { AbilityId } from "#enums/ability-id";
import { BattleType } from "#enums/battle-type";
import { BiomeId } from "#enums/biome-id";
import { DexAttr } from "#enums/dex-attr";
import { GameModes } from "#enums/game-modes";
import { MoveId } from "#enums/move-id";
import { Nature } from "#enums/nature";
import { Passive as PassiveAttr } from "#enums/passive";
import { SpeciesId } from "#enums/species-id";
import { overrideHeldItems, overrideModifiers } from "#modifiers/modifier";
import { RibbonData } from "#system/ribbons/ribbon-data";
import type { Starter, StarterMoveset } from "#types/save-data";
import { getPokemonSpecies } from "#utils/pokemon-utils";

type NumericEnum = Record<string, number | string>;
type RuntimeBattleStyle = "single" | "double" | "even-doubles" | "odd-doubles";
type MutableOverrides = { -readonly [K in keyof typeof Overrides]: (typeof Overrides)[K] };

interface DevBattleConfig {
  party: SpeciesId[];
  enemy: SpeciesId;
  seed: string;
  wave: number;
  level: number;
  enemyLevel: number;
  biome: BiomeId;
  money: number;
  battleStyle: RuntimeBattleStyle;
  playerMoves?: StarterMoveset | undefined;
  enemyMoves?: StarterMoveset | undefined;
  ability?: AbilityId | undefined;
  enemyAbility?: AbilityId | undefined;
  passive?: AbilityId | undefined;
  enemyPassive?: AbilityId | undefined;
  formIndex?: number | undefined;
  enemyHealthSegments?: number | undefined;
}

declare global {
  interface Window {
    __DEV_BATTLE_STATE__?: Record<string, unknown>;
  }
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);

const DEFAULT_DEV_BATTLE: DevBattleConfig = {
  party: [SpeciesId.IVYSAUR],
  enemy: SpeciesId.JOLTEON,
  seed: "dev-battle",
  wave: 1,
  level: 40,
  enemyLevel: 40,
  biome: BiomeId.TOWN,
  money: 1000,
  battleStyle: "single",
  playerMoves: [MoveId.EMULATE_HORIZON],
  enemyMoves: [MoveId.TACKLE],
  ability: AbilityId.EMULATE,
};

const PRESETS: Record<string, Partial<DevBattleConfig>> = {
  MENTAL_NOA: DEFAULT_DEV_BATTLE,
  TACTICAL_NOA: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.VENUSAUR],
    enemy: SpeciesId.ALAKAZAM,
    seed: "dev-battle-tactical-noa",
    playerMoves: [MoveId.SORTIE_ORDER, MoveId.AEGIS_SYSTEM, MoveId.TAILWIND, MoveId.AIR_SLASH],
    enemyMoves: [MoveId.PSYCHIC, MoveId.SHADOW_BALL, MoveId.RECOVER, MoveId.CALM_MIND],
    ability: AbilityId.COMMAND_LINE,
  },
  NATURE_NOA: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.CHARMANDER],
    enemy: SpeciesId.WARTORTLE,
    seed: "dev-battle-nature-noa",
    playerMoves: [MoveId.HANGING_GARDENS_OF_BABYLON, MoveId.REFLECT, MoveId.LIGHT_SCREEN, MoveId.ENERGY_BALL],
    enemyMoves: [MoveId.TACKLE, MoveId.WATER_GUN, MoveId.WITHDRAW, MoveId.PROTECT],
    ability: AbilityId.EMULATION_EPICURUS,
  },
  DARK_NOA: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.CHARMELEON],
    enemy: SpeciesId.ESPEON,
    seed: "dev-battle-dark-noa",
    playerMoves: [MoveId.BLACKBOX_PROTOCOL, MoveId.DARK_PULSE, MoveId.TAUNT, MoveId.FLASH_CANNON],
    enemyMoves: [MoveId.CONFUSION, MoveId.QUICK_ATTACK, MoveId.SWIFT, MoveId.SAND_ATTACK],
    ability: AbilityId.EMULATION_HEEDLESSNESS,
  },
  VEIL: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.SQUIRTLE],
    enemy: SpeciesId.PIDGEY,
    seed: "dev-battle-veil-base",
    level: 20,
    enemyLevel: 20,
    playerMoves: [MoveId.QUICK_ATTACK, MoveId.LOW_SWEEP, MoveId.DRAGON_BREATH, MoveId.DETECT],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST],
    ability: AbilityId.INNER_FOCUS,
  },
  VEIL_BASE: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.SQUIRTLE],
    enemy: SpeciesId.PIDGEY,
    seed: "dev-battle-veil-base",
    level: 20,
    enemyLevel: 20,
    playerMoves: [MoveId.QUICK_ATTACK, MoveId.LOW_SWEEP, MoveId.DRAGON_BREATH, MoveId.DETECT],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST],
    ability: AbilityId.INNER_FOCUS,
  },
  VEIL_FIRST: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.WARTORTLE],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-veil-first",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.DARKLIGHT_BLADE, MoveId.LIGHTSPEED_DRAW, MoveId.DRAGON_TAIL, MoveId.DETECT],
    enemyMoves: [MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.INNER_FOCUS,
  },
  VEIL_IAI: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.WARTORTLE],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-veil-first",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.DARKLIGHT_BLADE, MoveId.LIGHTSPEED_DRAW, MoveId.DRAGON_TAIL, MoveId.DETECT],
    enemyMoves: [MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.INNER_FOCUS,
  },
  VEIL_FINAL: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.BLASTOISE],
    enemy: SpeciesId.PIDGEOT,
    seed: "dev-battle-veil-final",
    level: 65,
    enemyLevel: 65,
    playerMoves: [MoveId.DARKLIGHT_BLADE, MoveId.LIGHTSPEED_DRAW, MoveId.EXTREME_LIGHTSPEED_FLASH, MoveId.SACRED_SWORD],
    enemyMoves: [MoveId.QUICK_ATTACK, MoveId.AIR_SLASH, MoveId.ROOST, MoveId.WHIRLWIND],
    ability: AbilityId.EXTREME_LIGHTSPEED_STYLE,
  },
  HAKUREN: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.CATERPIE],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-hakuren",
    level: 35,
    enemyLevel: 35,
    playerMoves: [MoveId.PROTECT, MoveId.CONFUSE_RAY, MoveId.WILL_O_WISP, MoveId.DESTINY_BOND],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.WONDER_GUARD,
  },
  VESPER_MIN: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.AZURILL],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-vesper-min",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.EMOTION_FUSION_WAVE, MoveId.AQUA_JET, MoveId.SOAK, MoveId.LIFE_DEW],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.JELLY_SPIRITS,
  },
  CARROT: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.NOSEPASS],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-carrot",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.DIG, MoveId.THIS_IS_HOT_SPRING_WATER, MoveId.COME_ON_LETS_FIGHT, MoveId.ROCK_SLIDE],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.THIS_IS_KNOWHOW,
  },
  CARROT_YOUNG: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.GEODUDE],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-carrot-young",
    level: 24,
    enemyLevel: 24,
    playerMoves: [MoveId.DIG, MoveId.THIS_IS_HOT_SPRING_WATER, MoveId.ROCK_THROW, MoveId.DEFENSE_CURL],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.THIS_IS_KNOWHOW,
  },
  CHARMING: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.DELIBIRD],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-charming",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.SNOW_COLD_WAVE_SURVIVAL, MoveId.MERCHANDISING, MoveId.FREEZE_DRY, MoveId.TAUNT],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.DEER_RAKSHASA,
  },
  UNNEKO: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.MANKEY],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-unneko",
    level: 24,
    enemyLevel: 24,
    playerMoves: [MoveId.CHAINSAW_TRIGGER, MoveId.FLAME_CHARGE, MoveId.FURY_SWIPES, MoveId.LEER],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.FLESH_FOR_BONE,
  },
  UNNEKO_MID: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.PRIMEAPE],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-unneko-mid",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.CHAINSAW_TRIGGER, MoveId.FIRE_PUNCH, MoveId.SHADOW_CLAW, MoveId.SWAGGER],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.FLESH_FOR_BONE,
  },
  UNNEKO_FINAL: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.ANNIHILAPE],
    enemy: SpeciesId.PIDGEOT,
    seed: "dev-battle-unneko-final",
    level: 55,
    enemyLevel: 55,
    playerMoves: [MoveId.CHAINSAW_TRIGGER, MoveId.FLARE_BLITZ, MoveId.PHANTOM_FORCE, MoveId.SCREECH],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.FLESH_FOR_BONE,
  },
  UNNEKO_HIDDEN: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.ANNIHILAPE],
    enemy: SpeciesId.PIDGEOT,
    seed: "dev-battle-unneko-hidden",
    level: 55,
    enemyLevel: 55,
    playerMoves: [MoveId.CHAINSAW_TRIGGER, MoveId.FLARE_BLITZ, MoveId.PHANTOM_FORCE, MoveId.SCREECH],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.ALLIANCE_IN_CHIMERA,
  },
  DDUTTA: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.VOLTORB],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-ddutta",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.ROTATING_BLACK_HOLE, MoveId.SINGULARITY_TOP, MoveId.WILD_CHARGE, MoveId.RAPID_SPIN],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.SPINNING_TOP_MASTER,
  },
  DDUTTA_SPECIAL: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.VOLTORB],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-ddutta-special",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.ROTATING_BLACK_HOLE, MoveId.SINGULARITY_TOP, MoveId.THUNDERBOLT, MoveId.RAPID_SPIN],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.HADRON_ENGINE,
    formIndex: 1,
  },
  TYRANO_CHAN: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.WISHIWASHI],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-tyrano-chan",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.PREDATORS_GAZE, MoveId.INSTINCT_POWER, MoveId.KINGS_ADVANCE, MoveId.TERRITORY_PROCLAMATION],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.SCHOOLING,
  },
  SMOQUEEN: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.MISMAGIUS],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-smoqueen",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.KILLING_MIST, MoveId.SIN_OF_LEPROSY, MoveId.SHADOW_BALL, MoveId.SLUDGE_BOMB],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.ASHEN_SMOKE_WITCH,
  },
  ANTIWAR: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.KAKUNA],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-antiwar",
    level: 35,
    enemyLevel: 35,
    playerMoves: [MoveId.STEEL_PIPE_BEATING, MoveId.BEAT_UP, MoveId.PIN_MISSILE, MoveId.THRASH],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.GROUP_RAMPAGE,
  },
  DETACHED_SENSES: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.SHUCKLE],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-detached-senses",
    level: 40,
    enemyLevel: 40,
    playerMoves: [MoveId.TRICK_ROOM, MoveId.PSYCHIC_TERRAIN, MoveId.POWER_TRICK, MoveId.WHIRLWIND],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.EXUVIATION,
  },
  HIBARIN_BASE: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.SNORUNT],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-hibarin-base",
    level: 30,
    enemyLevel: 30,
    playerMoves: [MoveId.ICY_WIND, MoveId.HEX, MoveId.PROTECT, MoveId.CONFUSE_RAY],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.SNOW_SCAR,
  },
  HIBARIN: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.FROSLASS],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-hibarin",
    level: 45,
    enemyLevel: 45,
    playerMoves: [MoveId.SNOW_REDNESS, MoveId.THRONE_ABDICATION, MoveId.SHADOW_BALL, MoveId.ICE_BEAM],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.SNOW_SCAR,
  },
  HIBARIN_AWAKENED: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.FROSLASS],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-hibarin-awakened",
    level: 55,
    enemyLevel: 55,
    playerMoves: [MoveId.SNOW_REDNESS, MoveId.THRONE_ABDICATION, MoveId.BLIZZARD, MoveId.SHADOW_BALL],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.SNOW_SCAR,
    formIndex: 1,
  },
  FIELD_MEDIC: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.TENTACOOL],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-field-medic",
    level: 30,
    enemyLevel: 30,
    playerMoves: [MoveId.UNLICENSED_EXPERIMENT, MoveId.TOXIC, MoveId.WATER_PULSE, MoveId.LIFE_DEW],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.ANTAGONISM,
  },
  PLAGUE_MEDIC: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.TENTACRUEL],
    enemy: SpeciesId.PIDGEOTTO,
    seed: "dev-battle-plague-medic",
    level: 45,
    enemyLevel: 45,
    playerMoves: [MoveId.UNLICENSED_EXPERIMENT, MoveId.TOXIC, MoveId.SLUDGE_BOMB, MoveId.SURF],
    enemyMoves: [MoveId.TACKLE, MoveId.GUST, MoveId.QUICK_ATTACK, MoveId.SAND_ATTACK],
    ability: AbilityId.PLAGUE_DOCTOR,
  },
  EMULATE: DEFAULT_DEV_BATTLE,
  MENTAL_FLIGHT: {
    ...DEFAULT_DEV_BATTLE,
    enemy: SpeciesId.ALAKAZAM,
    enemyMoves: [MoveId.CONFUSION],
    ability: AbilityId.FLIGHT_MENTAL_MODULE,
    seed: "dev-battle-mental-flight",
  },
  KIRA_TTYURAEGON: {
    ...DEFAULT_DEV_BATTLE,
    party: [SpeciesId.KIRA, SpeciesId.TTYURAEGON],
    enemy: SpeciesId.BLISSEY,
    seed: "dev-battle-kira-ttyuraegon",
    level: 50,
    enemyLevel: 50,
    playerMoves: undefined,
    enemyMoves: [MoveId.TACKLE],
    ability: undefined,
    enemyAbility: AbilityId.NONE,
  },
};

export function maybeStartDevBattleFromUrl(): boolean {
  const config = getDevBattleConfigFromUrl();
  if (!config) {
    return false;
  }

  startDevBattle(config);
  return true;
}

function getDevBattleConfigFromUrl(): DevBattleConfig | null {
  if (typeof window === "undefined" || (!isDev && !isBeta) || !LOCAL_HOSTS.has(window.location.hostname)) {
    return null;
  }

  const params = new URLSearchParams(window.location.search);
  const battleName = params.get("devBattle") ?? params.get("testBattle") ?? params.get("battle");
  if (!battleName || ["0", "false", "off"].includes(battleName.toLowerCase())) {
    return null;
  }

  const preset = PRESETS[normalizeName(battleName)] ?? {};
  const config: DevBattleConfig = {
    ...DEFAULT_DEV_BATTLE,
    ...preset,
  };

  return {
    ...config,
    party: parseEnumList<SpeciesId>(params.get("party") ?? params.get("player"), SpeciesId) ?? config.party,
    enemy: parseEnumValue<SpeciesId>(params.get("enemy"), SpeciesId, "enemy") ?? config.enemy,
    seed: params.get("seed") ?? config.seed,
    wave: parseIntParam(params.get("wave"), config.wave),
    level: parseIntParam(params.get("level"), config.level),
    enemyLevel: parseIntParam(params.get("enemyLevel") ?? params.get("enemy-level"), config.enemyLevel),
    biome: parseEnumValue<BiomeId>(params.get("biome"), BiomeId, "biome") ?? config.biome,
    money: parseIntParam(params.get("money"), config.money),
    battleStyle: parseBattleStyle(params.get("battleStyle") ?? params.get("style"), config.battleStyle),
    playerMoves: parseMoveset(params.get("moves") ?? params.get("playerMoves")) ?? config.playerMoves,
    enemyMoves: parseMoveset(params.get("enemyMoves") ?? params.get("enemy-moves")) ?? config.enemyMoves,
    ability: parseEnumValue<AbilityId>(params.get("ability"), AbilityId, "ability") ?? config.ability,
    enemyAbility:
      parseEnumValue<AbilityId>(params.get("enemyAbility") ?? params.get("enemy-ability"), AbilityId, "enemyAbility")
      ?? config.enemyAbility,
    passive: parseEnumValue<AbilityId>(params.get("passive"), AbilityId, "passive") ?? config.passive,
    enemyPassive:
      parseEnumValue<AbilityId>(params.get("enemyPassive") ?? params.get("enemy-passive"), AbilityId, "enemyPassive")
      ?? config.enemyPassive,
    formIndex: parseOptionalIntParam(params.get("formIndex") ?? params.get("form"), config.formIndex),
    enemyHealthSegments: parseOptionalIntParam(
      params.get("enemyHealthSegments") ?? params.get("segments") ?? params.get("boss"),
      config.enemyHealthSegments,
    ),
  };
}

function startDevBattle(config: DevBattleConfig): void {
  setDevBattleState("config-loaded", config);

  const mutableOverrides = Overrides as MutableOverrides;

  mutableOverrides.STARTING_WAVE_OVERRIDE = config.wave;
  mutableOverrides.STARTING_LEVEL_OVERRIDE = config.level;
  mutableOverrides.ENEMY_SPECIES_OVERRIDE = config.enemy;
  mutableOverrides.ENEMY_LEVEL_OVERRIDE = config.enemyLevel;
  mutableOverrides.BATTLE_STYLE_OVERRIDE = config.battleStyle;
  mutableOverrides.BATTLE_TYPE_OVERRIDE = BattleType.WILD;
  mutableOverrides.DISABLE_STANDARD_TRAINERS_OVERRIDE = true;
  mutableOverrides.MOVESET_OVERRIDE = config.playerMoves ?? [];
  mutableOverrides.ENEMY_MOVESET_OVERRIDE = config.enemyMoves ?? [];
  mutableOverrides.ABILITY_OVERRIDE = config.ability ?? AbilityId.NONE;
  mutableOverrides.ENEMY_ABILITY_OVERRIDE = config.enemyAbility ?? AbilityId.NONE;
  mutableOverrides.PASSIVE_ABILITY_OVERRIDE = config.passive ?? AbilityId.NONE;
  mutableOverrides.ENEMY_PASSIVE_ABILITY_OVERRIDE = config.enemyPassive ?? AbilityId.NONE;
  mutableOverrides.ENEMY_HEALTH_SEGMENTS_OVERRIDE = config.enemyHealthSegments ?? 0;

  globalScene.gameMode = getGameMode(GameModes.CLASSIC);
  registerDevBattleData(config);
  globalScene.setSeed(config.seed);
  globalScene.resetSeed();
  globalScene.money = config.money;
  globalScene.sessionSlotId = -1;
  globalScene.gameData.saveAll = async () => true;
  globalScene.newArena(config.biome);
  globalScene.arena.init();
  globalScene.ui.clearText();
  globalScene.phaseManager.clearPhaseQueue();
  globalScene.phaseManager.pushNew("EncounterPhase", false);

  initDevBattle(config);
  console.info("Starting dev battle from URL:", config);
}

function initDevBattle(config: DevBattleConfig): void {
  const party = globalScene.getPlayerParty();
  const loadPokemonAssets: Promise<void>[] = [];

  party.splice(0, party.length);

  for (const starter of createStarters(config)) {
    const species = getPokemonSpecies(starter.speciesId);
    const starterGender =
      species.malePercent === null ? Gender.GENDERLESS : starter.female ? Gender.FEMALE : Gender.MALE;
    const starterPokemon = globalScene.addPlayerPokemon(
      species,
      globalScene.gameMode.getStartingLevel(),
      starter.abilityIndex,
      starter.formIndex,
      starterGender,
      starter.shiny,
      starter.variant,
      starter.ivs,
      starter.nature,
    );

    if (starter.moveset) {
      starterPokemon.tryPopulateMoveset(starter.moveset, true);
    }
    if (starter.passive) {
      starterPokemon.passive = true;
    }
    if (starter.pokerus) {
      starterPokemon.pokerus = true;
    }
    starterPokemon.teraType = starter.teraType ?? starterPokemon.species.type1;
    starterPokemon.setVisible(false);

    party.push(starterPokemon);
    loadPokemonAssets.push(starterPokemon.loadAssets());
  }

  overrideModifiers();
  overrideHeldItems(party[0]);
  setDevBattleState("player-party-created", config);

  Promise.all(loadPokemonAssets)
    .then(() => {
      globalScene.time.delayedCall(500, () => globalScene.playBgm());
      globalScene.newBattle();
      globalScene.arena.init();
      globalScene.sessionPlayTime = 0;
      globalScene.lastSavePlayTime = 0;
      globalScene.getPlayerParty().forEach(pokemon => {
        globalScene.triggerPokemonFormChange(pokemon, SpeciesFormChangeMoveLearnedTrigger);
      });
      setDevBattleState("battle-created", config);
      globalScene.phaseManager.shiftPhase();
    })
    .catch(error => {
      console.error("Failed to start dev battle from URL:", error);
      setDevBattleState("error", config, error);
    });
}

function createStarters(config: DevBattleConfig): Starter[] {
  return config.party.map(speciesId => ({
    speciesId,
    shiny: false,
    variant: 0,
    formIndex: config.formIndex ?? 0,
    female: false,
    abilityIndex: 0,
    passive: false,
    nature: Nature.HARDY,
    moveset: config.playerMoves,
    pokerus: false,
    ivs: [31, 31, 31, 31, 31, 31],
  }));
}

function registerDevBattleData(config: DevBattleConfig): void {
  const unlockedDexAttr =
    DexAttr.NON_SHINY | DexAttr.MALE | DexAttr.FEMALE | DexAttr.DEFAULT_VARIANT | DexAttr.DEFAULT_FORM;
  const speciesIds = new Set<SpeciesId>([...config.party, config.enemy]);

  for (const speciesId of speciesIds) {
    const species = getPokemonSpecies(speciesId);
    const rootSpeciesId = species.getRootSpeciesId();

    for (const dexSpeciesId of new Set<SpeciesId>([speciesId, rootSpeciesId])) {
      globalScene.gameData.dexData[dexSpeciesId] ??= {
        seenAttr: 0n,
        caughtAttr: 0n,
        natureAttr: 0,
        seenCount: 0,
        caughtCount: 0,
        hatchedCount: 0,
        ivs: [0, 0, 0, 0, 0, 0],
        ribbons: new RibbonData(0),
      };

      const dexEntry = globalScene.gameData.dexData[dexSpeciesId];
      dexEntry.seenAttr |= unlockedDexAttr;
      dexEntry.caughtAttr |= unlockedDexAttr;
      dexEntry.natureAttr |= 1 << (Nature.HARDY + 1);
      dexEntry.seenCount = Math.max(dexEntry.seenCount, 1);
      dexEntry.caughtCount = Math.max(dexEntry.caughtCount, 1);
      dexEntry.ivs = dexEntry.ivs.map(iv => Math.max(iv, 31));
    }

    globalScene.gameData.starterData[rootSpeciesId] ??= {
      moveset: null,
      eggMoves: 0,
      candyCount: 0,
      friendship: 0,
      abilityAttr: 0,
      passiveAttr: 0,
      valueReduction: 0,
      classicWinCount: 0,
    };

    const starterEntry = globalScene.gameData.starterData[rootSpeciesId];
    starterEntry.abilityAttr |= AbilityAttr.ABILITY_1 | AbilityAttr.ABILITY_2 | AbilityAttr.ABILITY_HIDDEN;
    starterEntry.passiveAttr |= PassiveAttr.UNLOCKED | PassiveAttr.ENABLED;
    starterEntry.friendship = Math.max(starterEntry.friendship, 70);
    starterEntry.candyCount = Math.max(starterEntry.candyCount, 1);

    starterColors[rootSpeciesId] ??= ["bba7ff", "72f1ff"];
  }
}

function setDevBattleState(stage: string, config?: DevBattleConfig, error?: unknown): void {
  if (typeof window === "undefined") {
    return;
  }

  const currentPhase = globalScene.phaseManager.getCurrentPhase();
  window.__DEV_BATTLE_STATE__ = {
    stage,
    error: error instanceof Error ? `${error.name}: ${error.message}` : error,
    config,
    currentPhase: currentPhase?.phaseName,
    battleWave: globalScene.currentBattle?.waveIndex,
    battleType: globalScene.currentBattle?.battleType,
    isDouble: globalScene.currentBattle?.double,
    playerParty: globalScene.getPlayerParty().map(pokemon => ({
      species: pokemon.species.speciesId,
      name: pokemon.name,
      level: pokemon.level,
      moves: pokemon.getMoveset().map(move => move?.moveId),
    })),
    enemyParty: globalScene.getEnemyParty().map(pokemon => ({
      species: pokemon.species.speciesId,
      name: pokemon.name,
      level: pokemon.level,
      moves: pokemon.getMoveset().map(move => move?.moveId),
    })),
    seed: globalScene.seed,
    url: window.location.href,
  };
}

function parseEnumList<T extends number>(raw: string | null, enumObj: NumericEnum): T[] | undefined {
  if (!raw) {
    return;
  }

  const values = raw
    .split(",")
    .map(value => parseEnumValue<T>(value, enumObj, raw))
    .filter((value): value is T => value != null);
  return values.length > 0 ? values : undefined;
}

function parseMoveset(raw: string | null): StarterMoveset | undefined {
  const moves = parseEnumList<MoveId>(raw, MoveId);
  if (!moves) {
    return;
  }
  if (moves.length < 1 || moves.length > 4) {
    console.warn("Dev battle moveset must contain one to four moves:", raw);
    return;
  }
  return moves as StarterMoveset;
}

function parseEnumValue<T extends number>(raw: string | null, enumObj: NumericEnum, label: string): T | undefined {
  if (!raw) {
    return;
  }

  const numericValue = Number(raw);
  if (Number.isSafeInteger(numericValue) && Object.values(enumObj).includes(numericValue)) {
    return numericValue as T;
  }

  const enumValue = enumObj[normalizeName(raw)];
  if (typeof enumValue === "number") {
    return enumValue as T;
  }

  console.warn(`Unknown dev battle ${label}:`, raw);
}

function parseIntParam(raw: string | null, fallback: number): number {
  const value = parseOptionalIntParam(raw, fallback);
  return value ?? fallback;
}

function parseOptionalIntParam(raw: string | null, fallback?: number): number | undefined {
  if (!raw) {
    return fallback;
  }

  if (["true", "yes", "on"].includes(raw.toLowerCase())) {
    return 2;
  }

  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : fallback;
}

function parseBattleStyle(raw: string | null, fallback: RuntimeBattleStyle): RuntimeBattleStyle {
  if (!raw) {
    return fallback;
  }

  const normalized = normalizeName(raw).toLowerCase();
  if (normalized === "double" || normalized === "doubles") {
    return "double";
  }
  if (normalized === "single" || normalized === "singles") {
    return "single";
  }
  if (normalized === "even_doubles") {
    return "even-doubles";
  }
  if (normalized === "odd_doubles") {
    return "odd-doubles";
  }
  return fallback;
}

function normalizeName(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, "_").toUpperCase();
}
