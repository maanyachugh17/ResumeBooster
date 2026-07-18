import { parseResumeFile } from "../src/parser.js";
import { extractSignals } from "../src/text.js";
import { loadCorpus, searchCorpus } from "../src/search.js";

const resumePath = process.argv[2] ?? "data/uploads/MaanyaChughResume2026 (3).pdf";
const text = await parseResumeFile(resumePath);
const signals = extractSignals(text);
const corpus = await loadCorpus();
const peers = searchCorpus(corpus, text, 8);
const peerSignals = peers.map((p) => p.resume.signals);
const avg = (key: "wordCount" | "bulletCount" | "quantifiedBulletRatio" | "actionVerbRatio") =>
  peerSignals.reduce((sum, item) => sum + item[key], 0) / Math.max(peerSignals.length, 1);

console.log("===RESUME_TEXT_START===");
console.log(text);
console.log("===RESUME_TEXT_END===");
console.log("===SIGNALS===");
console.log(
  JSON.stringify(
    {
      yours: signals,
      peerAverages: {
        wordCount: Number(avg("wordCount").toFixed(1)),
        bulletCount: Number(avg("bulletCount").toFixed(1)),
        quantifiedBulletRatio: Number(avg("quantifiedBulletRatio").toFixed(3)),
        actionVerbRatio: Number(avg("actionVerbRatio").toFixed(3)),
      },
      peers: peers.map((p) => ({
        id: p.resume.id,
        score: Number(p.score.toFixed(2)),
        quantified: Number(p.resume.signals.quantifiedBulletRatio.toFixed(2)),
        action: Number(p.resume.signals.actionVerbRatio.toFixed(2)),
        sections: p.resume.signals.detectedSections,
        excerpt: p.resume.text.slice(0, 500).replace(/\s+/g, " "),
      })),
    },
    null,
    2,
  ),
);
