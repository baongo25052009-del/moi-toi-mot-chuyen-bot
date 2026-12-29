import React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import { CharacterSheet } from "./dev/CharacterSheet";
import { StoryVideo } from "./Video";
import { W, H, FPS, canvasSize } from "./theme";
import { buildTimeline } from "./timeline";
import { envTestStory } from "./dev/envtest";
import { demo } from "./dev/demo";
import type { Timeline } from "./schema";
import { LocationsPreview, SHOT_FRAMES } from "./location3d/LocationsPreview";
import type { LocationSet } from "./location3d/schema";
import { ThumbnailStudio, THUMB_W, THUMB_H, type ThumbnailProps } from "./dev/ThumbnailStudio";
import { CupButtonVastShort, type CupButtonVastProps } from "./vastshort/CupButtonVastShort";
import { VillageV55Short, VILLAGE_V55_FRAMES } from "./v55-village/VillageShort";

const calc: CalculateMetadataFunction<Timeline> = ({ props }) => {
  const { w, h } = canvasSize(props.story?.format);
  return { width: w, height: h, durationInFrames: Math.max(1, props.durationInFrames), fps: props.fps || FPS };
};

const calcLocations: CalculateMetadataFunction<LocationSet> = ({ props }) => ({ durationInFrames: Math.max(1, props.locations.length) * SHOT_FRAMES });

export const Root: React.FC = () => (
  <>
    <Composition id="Story" component={StoryVideo} width={W} height={H} fps={FPS} durationInFrames={300}
      defaultProps={buildTimeline(demo as never, null, null, null)} calculateMetadata={calc} />
    <Composition id="VillageV55" component={VillageV55Short} width={1080} height={1920} fps={30} durationInFrames={VILLAGE_V55_FRAMES} />
    <Composition id="CupButtonVast" component={CupButtonVastShort} width={1080} height={1920} fps={30} durationInFrames={450}
      defaultProps={{ location: null as unknown as CupButtonVastProps["location"], objects: {}, audioSrc: "" }} />
    <Composition id="Thumbnail" component={ThumbnailStudio} width={THUMB_W} height={THUMB_H} fps={FPS} durationInFrames={1}
      defaultProps={{ story: demo as never, location: null, objects: {} } as ThumbnailProps} />
    <Composition id="EnvTest" component={StoryVideo} width={W} height={H} fps={FPS} durationInFrames={300}
      defaultProps={buildTimeline(envTestStory, null, null, null)} calculateMetadata={calc} />
    <Composition id="LocationsPreview" component={LocationsPreview} width={W} height={H} fps={FPS} durationInFrames={SHOT_FRAMES}
      defaultProps={{ locations: [], objects: {} } as LocationSet} calculateMetadata={calcLocations} />
    <Composition id="SheetExpr" component={CharacterSheet} width={W} height={H} fps={FPS} durationInFrames={60} defaultProps={{ mode: "expr" as const }} />
    <Composition id="SheetPose" component={CharacterSheet} width={W} height={H} fps={FPS} durationInFrames={60} defaultProps={{ mode: "pose" as const }} />
    <Composition id="SheetCast" component={CharacterSheet} width={W} height={H} fps={FPS} durationInFrames={60} defaultProps={{ mode: "cast" as const }} />
  </>
);
