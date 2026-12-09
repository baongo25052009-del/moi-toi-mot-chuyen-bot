// Reads and validates everything in locations/.
import path from "node:path";
import fs from "node:fs";
import { LocationSchema, ObjectsSchema, type LocationData, type Objects, type Part } from "../src/location3d/schema";
import { showableSun } from "../src/location3d/sun";

// The library lives in locations/. BEAN_LOCATIONS points the engine at another folder (a second set of places, or a test set).
const dir = process.env.BEAN_LOCATIONS ? path.resolve(process.env.BEAN_LOCATIONS) : path.resolve(import.meta.dirname, "../locations");
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));

/** `notes` tell what the engine changed in a location while loading it (a sun moved to where a camera can show it). */
export const loadLibrary = (): { locations: LocationData[]; objects: Objects; errors: string[]; notes: Record<string, string> } => {
  const errors: string[] = [], notes: Record<string, string> = {};
  const report = (file: string, issues: { path: PropertyKey[]; message: string }[]) => {
    for (const i of issues) errors.push(`${file}: ${i.path.map(String).join(".") || "(top)"}: ${i.message}`);
  };

  const parsedObjects = ObjectsSchema.safeParse(read("_objects.json"));
  if (!parsedObjects.success) {
    report("_objects.json", parsedObjects.error.issues);
    return { locations: [], objects: {}, errors, notes };
  }
  const objects = parsedObjects.data;
  const checkUse = (file: string, where: string, parts: Part[], seen: string[]) => parts.forEach((p, i) => {
    if (!p.use) return;
    const obj = objects[p.use];
    if (!obj) report(file, [{ path: [where, i, "use"], message: `no object called "${p.use}" in _objects.json` }]);
    else if (seen.includes(p.use)) report(file, [{ path: [where, i, "use"], message: `"${p.use}" contains itself` }]);
    else checkUse(file, `${where}.${i}>${p.use}`, obj.parts, [...seen, p.use]);
  });
  for (const [name, o] of Object.entries(objects)) checkUse("_objects.json", name, o.parts, [name]);

  const locations: LocationData[] = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort()) {
    const parsed = LocationSchema.safeParse(read(file));
    if (!parsed.success) { report(file, parsed.error.issues); continue; }
    if (parsed.data.name !== file.replace(".json", "")) report(file, [{ path: ["name"], message: "must match the file name" }]);
    checkUse(file, "parts", parsed.data.parts, []);
    for (const [i, s] of parsed.data.scatter.entries()) if (!objects[s.use]) report(file, [{ path: ["scatter", i, "use"], message: `no object called "${s.use}" in _objects.json` }]);
    if (errors.length) { locations.push(parsed.data); continue; }
    const sunny = showableSun(parsed.data, objects);
    if (sunny.note) notes[parsed.data.name] = sunny.note;
    locations.push(sunny.location);
  }
  return { locations, objects, errors, notes };
};
