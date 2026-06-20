import { globalScene } from "#app/global-scene";
import { getPokemonNameWithAffix } from "#app/messages";
import { BattlerIndex } from "#enums/battler-index";
import { BattlerTagType } from "#enums/battler-tag-type";
import { MoveId } from "#enums/move-id";
import { UiMode } from "#enums/ui-mode";
import type { Pokemon } from "#field/pokemon";
import { BattlePhase } from "#phases/battle-phase";
import type { OptionSelectItem } from "#ui/abstract-option-select-ui-handler";
import i18next from "i18next";

export class SelectBlackboxProtocolMovePhase extends BattlePhase {
  public readonly phaseName = "SelectBlackboxProtocolMovePhase";

  constructor(
    private readonly targetIndex: BattlerIndex,
    private readonly sourceId: number,
  ) {
    super();
  }

  start(): void {
    super.start();

    const target = globalScene.getField()[this.targetIndex];
    const source = globalScene.getPokemonById(this.sourceId);
    const moveset = target?.getMoveset().filter(move => move.moveId !== MoveId.NONE && move.moveId !== MoveId.STRUGGLE) ?? [];
    if (!target?.isActive(true) || moveset.length === 0) {
      this.end();
      return;
    }

    if (!source?.isPlayer()) {
      const selectedMove = moveset[target.randBattleSeedInt(moveset.length)]!.moveId;
      this.applySelection(target, selectedMove);
      this.end();
      return;
    }

    const options = moveset.map<OptionSelectItem>(pokemonMove => ({
      label: target.isMoveRevealed(pokemonMove.moveId) ? pokemonMove.getName() : "???",
      handler: () => {
        globalScene.ui.setMode(UiMode.MESSAGE);
        this.applySelection(target, pokemonMove.moveId);
        this.end();
        return true;
      },
    }));

    globalScene.ui.showText(i18next.t("moveTriggers:blackboxProtocolSelect"), null, () => {
      globalScene.ui.setMode(UiMode.OPTION_SELECT, {
        options,
        noCancel: true,
      });
    });
  }

  private applySelection(target: Pokemon, selectedMove: MoveId): void {
    target.removeTag(BattlerTagType.BLACKBOX_PROTOCOL);
    target.addTag(BattlerTagType.BLACKBOX_PROTOCOL, 2, selectedMove, this.sourceId);

    const source = globalScene.getPokemonById(this.sourceId);
    globalScene.phaseManager.queueMessage(
      i18next.t("moveTriggers:blackboxProtocolSet", {
        pokemonNameWithAffix: source ? getPokemonNameWithAffix(source) : "",
        targetNameWithAffix: getPokemonNameWithAffix(target),
      }),
    );
  }
}
