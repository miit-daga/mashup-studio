import { reportError } from "../boundary/log";
import { loadMedley } from "./medley-data";
import { bindMenu, markCurrentSection } from "./menu";
import { runStage } from "./stage";

bindMenu();
markCurrentSection(["top", "mix", "benefits", "how", "transitions", "faq"]);

const stage = document.getElementById("mix");
if (stage !== null) {
  loadMedley("/data/medley.json")
    .then((data) => {
      runStage(stage, data);
    })
    .catch((error: unknown) => {
      // The caption already describes the first song, so the page still reads without the data.
      reportError("loading the sample medley", error);
    });
}
