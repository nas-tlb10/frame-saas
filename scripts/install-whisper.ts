// Pre-downloads whisper.cpp and the model so the first generation is not slow.
import "dotenv/config";
import { ensureWhisper, whisperModel } from "../worker/whisper";

console.log(`Installation de whisper.cpp + modèle "${whisperModel()}"…`);
await ensureWhisper();
console.log("✓ whisper prêt");
