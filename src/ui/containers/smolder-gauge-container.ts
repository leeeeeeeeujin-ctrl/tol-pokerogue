import { globalScene } from "#app/global-scene";
import { getPokemonNameWithAffix } from "#app/messages";
import { SpeciesFormChangeManualTrigger } from "#data/form-change-triggers";
import { pokemonFormChanges } from "#data/pokemon-forms";
import { AbilityId } from "#enums/ability-id";
import { SpeciesId } from "#enums/species-id";
import { TextStyle } from "#enums/text-style";
import { UiMode } from "#enums/ui-mode";
import type { MoveUsedEvent } from "#events/battle-scene";
import { BattleSceneEventType } from "#events/battle-scene";
import type { Pokemon } from "#field/pokemon";
import { addTextObject } from "#ui/text";
import { addWindow, WindowVariant } from "#ui/ui-theme";
import { fixedInt } from "#utils/common";

const DEFAULT_SMOLDER_GAUGE_MAX = 40;
const SMOLDER_LABEL = "\uBD88\uC5F0";
const SMOLDER_GAUGE_FILL_HEIGHT = 24;
const SMOLDER_GAUGE_INNER_HEIGHT = 22;
const SMOLDER_FACE_TEXTURE = "smoqueen_smolder_face";
const SMOLDER_PANEL_LABEL = "\uC2A4\uBAA8\uD038";
const SMOLDER_READY_LABEL = "\uB4F1\uC7A5 \uB300\uAE30 \uC644\uB8CC";

type GaugeState = {
  value: number;
  transformedPokemonIds: Set<number>;
  announcedPokemonIds: Set<number>;
  revealedPokemonIds: Set<number>;
};

const gaugeState: GaugeState = {
  value: 0,
  transformedPokemonIds: new Set<number>(),
  announcedPokemonIds: new Set<number>(),
  revealedPokemonIds: new Set<number>(),
};

function findSmolderPokemon(player: boolean): Pokemon | undefined {
  const party = (player ? globalScene.getPlayerParty() : globalScene.getEnemyParty()) ?? [];
  return party.find(
    pokemon =>
      pokemon?.species?.speciesId === SpeciesId.MISMAGIUS
      && !pokemon.isFainted()
      && pokemon.hasAbility(AbilityId.ASHEN_SMOKE_WITCH, false, true),
  );
}

function shouldShowGauge(player: boolean): boolean {
  return !!findSmolderPokemon(player);
}

function isBattleUiReadyForSmolder(): boolean {
  return globalScene.ui?.getMode() === UiMode.COMMAND;
}

export type SmolderGaugeInfo = {
  isPlayer: boolean;
  value: number;
  max: number;
};

export function getActiveSmolderGaugeInfo(): SmolderGaugeInfo[] {
  const max = getSmolderGaugeMax();
  const value = Math.min(gaugeState.value, max);
  return ([true, false] as const)
    .map(player => ({ player, pokemon: findSmolderPokemon(player) }))
    .filter(({ pokemon }) => !!pokemon && gaugeState.revealedPokemonIds.has(pokemon.id))
    .map(({ player }) => ({ isPlayer: player, value, max }));
}

function queueSmolderActivation(pokemon: Pokemon, onRevealed: () => void): void {
  if (gaugeState.announcedPokemonIds.has(pokemon.id)) {
    return;
  }

  gaugeState.announcedPokemonIds.add(pokemon.id);

  if (pokemon.isOnField()) {
    const passive = pokemon.hasPassive()
      && pokemon.getPassiveAbility().id === AbilityId.ASHEN_SMOKE_WITCH
      && pokemon.getAbility().id !== AbilityId.ASHEN_SMOKE_WITCH;
    globalScene.phaseManager.queueAbilityDisplay(pokemon, passive, true);
    globalScene.phaseManager.queueAbilityDisplay(pokemon, passive, false);
  }

  globalScene.phaseManager.queueMessage(`${getPokemonNameWithAffix(pokemon)}\uC774 \uD68C\uC5F0\uC758 \uB9C8\uB140\uAC00 \uB418\uAE30 \uC704\uD574 \uD798\uC744 \uBAA8\uC740\uB2E4.`);
  globalScene.time.delayedCall(1200, () => {
    gaugeState.revealedPokemonIds.add(pokemon.id);
    onRevealed();
  });
}

function getSmolderGaugeMax(): number {
  const testValue = Number.parseInt(new URLSearchParams(globalThis.location?.search ?? "").get("smolderMax") ?? "", 10);
  if (Number.isFinite(testValue) && testValue > 0) {
    return testValue;
  }

  return DEFAULT_SMOLDER_GAUGE_MAX;
}

function triggerSmolderFormChange(pokemon: Pokemon): void {
  if (pokemon.formIndex === 1 || gaugeState.transformedPokemonIds.has(pokemon.id)) {
    return;
  }

  gaugeState.transformedPokemonIds.add(pokemon.id);
  if (!pokemon.isOnField()) {
    const formChange = pokemonFormChanges[SpeciesId.MISMAGIUS]?.find(fc => fc.formKey === "ashen-smoke-witch");
    if (formChange) {
      void pokemon.changeForm(formChange);
    }
    return;
  }

  globalScene.triggerPokemonFormChange(pokemon, SpeciesFormChangeManualTrigger, false);
}

export class SmolderGaugeContainer extends Phaser.GameObjects.Container {
  private readonly playerGauge: Phaser.GameObjects.Container;
  private readonly enemyGauge: Phaser.GameObjects.Container;
  private readonly playerFill: Phaser.GameObjects.Rectangle;
  private readonly enemyFill: Phaser.GameObjects.Rectangle;
  private readonly playerGlow: Phaser.GameObjects.Rectangle;
  private readonly enemyGlow: Phaser.GameObjects.Rectangle;
  private readonly playerValue: Phaser.GameObjects.Text;
  private readonly enemyValue: Phaser.GameObjects.Text;
  private readonly infoPanel: Phaser.GameObjects.Container;
  private refreshEvent: Phaser.Time.TimerEvent | null = null;
  private readonly suppressionSources = new Set<string>();

  private readonly onMoveUsedEvent = (event: Event) => this.onMoveUsed(event);
  private readonly onResetEvent = () => this.reset();

  constructor() {
    super(globalScene, 0, 0);

    this.playerGauge = this.createGauge(10, -90, 0x69b7ff);
    this.enemyGauge = this.createGauge(24, -90, 0xff6a6a);
    this.infoPanel = globalScene.add.container(10, -124);
    this.infoPanel.setAlpha(0);
    this.infoPanel.setVisible(false);

    this.enemyFill = this.enemyGauge.getByName("fill") as Phaser.GameObjects.Rectangle;
    this.playerFill = this.playerGauge.getByName("fill") as Phaser.GameObjects.Rectangle;
    this.enemyGlow = this.enemyGauge.getByName("glow") as Phaser.GameObjects.Rectangle;
    this.playerGlow = this.playerGauge.getByName("glow") as Phaser.GameObjects.Rectangle;
    this.enemyValue = this.enemyGauge.getByName("value") as Phaser.GameObjects.Text;
    this.playerValue = this.playerGauge.getByName("value") as Phaser.GameObjects.Text;

    this.add([this.enemyGauge, this.playerGauge, this.infoPanel]);
  }

  setSuppressed(suppressed: boolean, source = "default"): void {
    if (suppressed) {
      this.suppressionSources.add(source);
    } else {
      this.suppressionSources.delete(source);
    }
    this.updateDisplay();
  }

  toggleInfo(visible: boolean): void {
    if (visible) {
      this.updateInfoPanel();
      if (!this.infoPanel.visible) {
        return;
      }
    }

    globalScene.tweens.add({
      targets: this.infoPanel,
      duration: fixedInt(125),
      ease: "Sine.easeInOut",
      alpha: visible ? 1 : 0,
      onComplete: () => {
        if (!visible) {
          this.infoPanel.setVisible(false);
        }
      },
    });
  }

  setup(): this {
    globalScene.eventTarget.addEventListener(BattleSceneEventType.MOVE_USED, this.onMoveUsedEvent);
    globalScene.eventTarget.addEventListener(BattleSceneEventType.NEW_ARENA, this.onResetEvent);
    this.refreshEvent = globalScene.time.addEvent({
      delay: 120,
      loop: true,
      callback: () => this.updateDisplay(),
    });
    this.updateDisplay();
    return this;
  }

  override destroy(fromScene?: boolean): void {
    globalScene.eventTarget.removeEventListener(BattleSceneEventType.MOVE_USED, this.onMoveUsedEvent);
    globalScene.eventTarget.removeEventListener(BattleSceneEventType.NEW_ARENA, this.onResetEvent);
    this.refreshEvent?.remove();
    this.refreshEvent = null;
    super.destroy(fromScene);
  }

  private createGauge(x: number, y: number, fillColor: number): Phaser.GameObjects.Container {
    const gauge = globalScene.add.container(x, y);
    const bg = globalScene.add.rectangle(0, 0, 10, 50, 0x151217, 0.42).setOrigin(0.5);
    bg.setStrokeStyle(1, 0x8c7e78, 0.54);

    const fillBack = globalScene.add
      .rectangle(-2, -12, 5, SMOLDER_GAUGE_FILL_HEIGHT, 0x352e31, 0.72)
      .setOrigin(0, 0);
    const fill = globalScene.add.rectangle(-1, 10, 3, 0, fillColor, 0.78).setName("fill").setOrigin(0, 0);
    const glow = globalScene.add.rectangle(0, 10, 1, 0, 0xffffff, 0.35).setName("glow").setOrigin(0, 0);
    const fillFrame = globalScene.add
      .rectangle(-2, -12, 5, SMOLDER_GAUGE_FILL_HEIGHT, 0x000000, 0)
      .setOrigin(0, 0);
    fillFrame.setStrokeStyle(1, 0x0a0708, 0.65);

    const label = addTextObject(0, -20, SMOLDER_LABEL, TextStyle.BATTLE_INFO, { fontSize: "20px" }).setOrigin(0.5, 0.5);
    const value = addTextObject(0, 20, "0", TextStyle.BATTLE_INFO, { fontSize: "20px" })
      .setName("value")
      .setOrigin(0.5, 0.5);

    gauge.add([bg, fillBack, fill, glow, fillFrame, label, value]);
    return gauge;
  }

  private updateInfoPanel(): void {
    this.infoPanel.removeAll(true);

    const smolderInfo = getActiveSmolderGaugeInfo();
    if (!smolderInfo.length) {
      this.infoPanel.setVisible(false);
      return;
    }

    const info = smolderInfo.length > 1
      ? smolderInfo[Math.floor(globalScene.time.now / 2000) % smolderInfo.length]
      : smolderInfo[0];
    const remaining = Math.max(0, info.max - info.value);
    const ratio = Math.min(info.value, info.max) / info.max;
    const accentColor = info.isPlayer ? 0x69b7ff : 0xff6a6a;
    const sideLabel = info.isPlayer ? "\uC544\uAD70" : "\uC801";
    const statusText = remaining > 0 ? `\uB4F1\uC7A5\uAE4C\uC9C0 PP ${remaining} \uC18C\uBAA8` : SMOLDER_READY_LABEL;

    const panel = addWindow(0, 0, 158, 24, false, false, 0, 0, WindowVariant.THIN);
    panel.setOrigin(0, 0);

    const accent = globalScene.add.rectangle(5, 11, 3, 17, accentColor, 0.9).setOrigin(0.5);
    const portrait = globalScene.add.image(17, 11, SMOLDER_FACE_TEXTURE).setDisplaySize(15, 15);
    const status = addTextObject(30, 3, statusText, TextStyle.BATTLE_INFO).setOrigin(0, 0).setFontSize(48);
    const side = addTextObject(146, 3, sideLabel, TextStyle.BATTLE_INFO)
      .setOrigin(1, 0)
      .setTint(accentColor)
      .setFontSize(44);
    const name = addTextObject(30, 12, `${SMOLDER_PANEL_LABEL} - \uBCC0\uC2E0\uAE4C\uC9C0`, TextStyle.WINDOW)
      .setOrigin(0, 0)
      .setTint(0xd2c7c0)
      .setFontSize(36);
    const barBack = globalScene.add.rectangle(94, 17, 52, 4, 0x31282c, 0.95).setOrigin(0, 0.5);
    barBack.setStrokeStyle(1, 0x0a0708, 0.65);
    const barFill = globalScene.add.rectangle(94, 17, Math.floor(52 * ratio), 4, accentColor, 0.88).setOrigin(0, 0.5);

    this.infoPanel.add([panel, accent, portrait, status, side, name, barBack, barFill]);
    this.infoPanel.setVisible(true);
  }

  private reset(): void {
    gaugeState.value = 0;
    gaugeState.transformedPokemonIds.clear();
    gaugeState.announcedPokemonIds.clear();
    gaugeState.revealedPokemonIds.clear();
    this.updateDisplay();
  }

  private onMoveUsed(event: Event): void {
    const moveUsedEvent = event as MoveUsedEvent;
    if (!moveUsedEvent?.ppSpent || moveUsedEvent.ppSpent <= 0 || (!shouldShowGauge(true) && !shouldShowGauge(false))) {
      this.updateDisplay();
      return;
    }

    const max = getSmolderGaugeMax();
    gaugeState.value = Math.min(max, gaugeState.value + moveUsedEvent.ppSpent);

    if (gaugeState.value >= max) {
      const playerSmoqueen = findSmolderPokemon(true);
      const enemySmoqueen = findSmolderPokemon(false);
      if (playerSmoqueen) {
        triggerSmolderFormChange(playerSmoqueen);
      }
      if (enemySmoqueen) {
        triggerSmolderFormChange(enemySmoqueen);
      }
    }

    this.updateDisplay();
  }

  private updateDisplay(): void {
    const playerSmoqueen = findSmolderPokemon(true);
    const enemySmoqueen = findSmolderPokemon(false);
    const max = getSmolderGaugeMax();
    const ratio = Math.min(gaugeState.value, max) / max;
    const height = Math.floor(SMOLDER_GAUGE_INNER_HEIGHT * ratio);
    const value = `${Math.min(gaugeState.value, max)}/${max}`;

    if (isBattleUiReadyForSmolder() && playerSmoqueen) {
      queueSmolderActivation(playerSmoqueen, () => this.updateDisplay());
    }
    if (isBattleUiReadyForSmolder() && enemySmoqueen) {
      queueSmolderActivation(enemySmoqueen, () => this.updateDisplay());
    }

    const canShowHud = !this.suppressionSources.size && isBattleUiReadyForSmolder();
    this.playerGauge.setVisible(!!playerSmoqueen && gaugeState.revealedPokemonIds.has(playerSmoqueen.id) && canShowHud);
    this.enemyGauge.setVisible(!!enemySmoqueen && gaugeState.revealedPokemonIds.has(enemySmoqueen.id) && canShowHud);
    this.playerFill.y = 10 - height;
    this.enemyFill.y = 10 - height;
    this.playerGlow.y = 10 - height;
    this.enemyGlow.y = 10 - height;
    this.playerFill.height = height;
    this.enemyFill.height = height;
    this.playerGlow.height = height;
    this.enemyGlow.height = height;
    this.playerValue.setText(value);
    this.enemyValue.setText(value);
  }
}
