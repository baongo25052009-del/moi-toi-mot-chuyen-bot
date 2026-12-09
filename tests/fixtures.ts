import { StorySchema, type Timeline, type ResolvedShot } from "../src/schema";
import { LocationSchema } from "../src/location3d/schema";

export function fixture(): Timeline {
  const story = StorySchema.parse({ title: "Synthetic fixture", cast: { worker: { color: "#3976b7" }, guest: { color: "#bd673c", build: "tall" } }, shots: [{ say: "Anh đứng chờ.", location: "room", actors: [{ id: "worker" }], camera: "static", transition: "cut" }] });
  const shot: ResolvedShot = { ...story.shots[0], from: 0, duration: 120, words: [], beatsResolved: [], index: 0, setups: [0] };
  const location = LocationSchema.parse({ name: "Synthetic room", sky: "#a8d8ee", ground: "#d8b992", camera: { from: [0, 3, 8], to: [1, 3, 8], look: [0, 1, 0] }, stage: [0, 0, 0], clouds: 0, wind: 0, parts: [{ box: [8, 0.1, 8], at: [0, -0.11, 0], color: "#d8b992" }] });
  return { story, fps: 30, durationInFrames: 120, voiceSrc: null, musicSrc: null, words: [], shots: [shot], sfx: [], locations: { room: location }, objects: {} };
}
export const stand = () => ({ sentence: 1, text: "Anh đứng chờ.", tIn: 0, tOut: 3.9, shot: 0, actor: "worker", action: "stand" });
