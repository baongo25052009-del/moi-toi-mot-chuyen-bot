import { StorySchema } from "../schema";
/** Code-only default so a clean source handover builds without private stories. */
export const demo = StorySchema.parse({ title: "Animation engine preview", music: "curious", cast: { demo: { color: "#3976b7" } }, shots: [{ say: "Animation engine preview.", actors: [{ id: "demo", pose: "wave" }], camera: "static" }] });
