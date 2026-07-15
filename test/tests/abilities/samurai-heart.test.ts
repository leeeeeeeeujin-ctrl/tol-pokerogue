import { AbilityId } from "#enums/ability-id";
import { BattlerIndex } from "#enums/battler-index";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("Abilities - Samurai Heart", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({
      type: Phaser.HEADLESS,
    });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
    game.override
      .battleStyle("single")
      .ability(AbilityId.SAMURAI_HEART)
      .enemyAbility(AbilityId.BALL_FETCH)
      .startingLevel(20)
      .enemyLevel(20)
      .criticalHits(false);
  });

  it("activates after taking damage from an opposing move", async () => {
    game.override.enemyMoveset(MoveId.TACKLE).moveset(MoveId.SPLASH);
    await game.classicMode.startBattle(SpeciesId.BLISSEY);

    const pokemon = game.field.getPlayerPokemon();

    game.move.select(MoveId.SPLASH);
    await game.setTurnOrder([BattlerIndex.ENEMY, BattlerIndex.PLAYER]);
    await game.phaseInterceptor.to("TurnEndPhase");

    expect(pokemon.battleData.samuraiHeartActivated).toBe(true);
  });

  it("does not activate when the opposing move deals no damage", async () => {
    game.override.enemyMoveset(MoveId.TAIL_WHIP).moveset(MoveId.SPLASH);
    await game.classicMode.startBattle(SpeciesId.BLISSEY);

    const pokemon = game.field.getPlayerPokemon();

    game.move.select(MoveId.SPLASH);
    await game.phaseInterceptor.to("TurnEndPhase");

    expect(pokemon.battleData.samuraiHeartActivated).toBe(false);
  });

  it("boosts subsequent Fire-type attacks by 50 percent", async () => {
    game.override.enemyMoveset(MoveId.TACKLE).moveset(MoveId.EMBER);
    await game.classicMode.startBattle(SpeciesId.BLISSEY);

    const enemy = game.field.getEnemyPokemon();
    const initialHp = 1000;
    enemy.hp = initialHp;

    game.move.select(MoveId.EMBER);
    await game.setTurnOrder([BattlerIndex.PLAYER, BattlerIndex.ENEMY]);
    await game.phaseInterceptor.to("TurnEndPhase");
    const originalDamage = initialHp - enemy.hp;

    expect(game.field.getPlayerPokemon().battleData.samuraiHeartActivated).toBe(true);
    enemy.hp = initialHp;

    game.move.select(MoveId.EMBER);
    await game.setTurnOrder([BattlerIndex.PLAYER, BattlerIndex.ENEMY]);
    await game.phaseInterceptor.to("TurnEndPhase");
    const boostedDamage = initialHp - enemy.hp;

    expect(boostedDamage).toBeGreaterThan(originalDamage);
    expect(boostedDamage / originalDamage).toBeCloseTo(1.5, 1);
  });
});
