import type { BattleScene } from "#app/battle-scene";

export let globalScene: BattleScene;

declare global {
  interface Window {
    globalScene?: BattleScene;
  }
}

export function initGlobalScene(scene: BattleScene): void {
  globalScene = scene;
  if (typeof window !== "undefined") {
    window.globalScene = scene;
  }
}
