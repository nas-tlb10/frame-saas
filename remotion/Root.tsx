import { Composition, type CalculateMetadataFunction } from "remotion";
import type { RenderPlan } from "../shared/plan";
import { PremiumVideo } from "./premium/PremiumVideo";
import { samplePlan } from "./sample-plan";

type Props = { plan: RenderPlan };

const fromPlan: CalculateMetadataFunction<Props> = ({ props }) => ({
  durationInFrames: props.plan.durationInFrames,
  fps: props.plan.fps,
  width: props.plan.width,
  height: props.plan.height,
});

export const Root = () => (
  <>
    <Composition
      id="premium"
      component={PremiumVideo}
      defaultProps={{ plan: samplePlan }}
      calculateMetadata={fromPlan}
      durationInFrames={samplePlan.durationInFrames}
      fps={30}
      width={1080}
      height={1920}
    />
  </>
);
