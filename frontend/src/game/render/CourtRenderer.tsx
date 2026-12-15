import React from "react";

import type { GameSimulation } from "../sim/GameSimulation";
import type { Projector } from "./perspective";
import { GameCanvas, type SpriteProps } from "./GameCanvas";

export interface CourtRendererProps {
  sim: GameSimulation;
  projector: Projector;
  width: number;
  height: number;
  frame: number;
  court?: string; // config.court (selects the painted court)
  onReady?: () => void; // court image decoded (first frame can be shown)
  sprites?: SpriteProps;
  matchKey?: string; // matchId: a new match remounts the canvas (court + sheets reload behind the cover)
}

// PHONE court: Skia is ready immediately, so the canvas renders directly.
// The browser version (CanvasKit loader) is CourtRenderer.web.tsx.
export function CourtRenderer(props: CourtRendererProps) {
  return <GameCanvas key={props.matchKey} {...props} />;
}
