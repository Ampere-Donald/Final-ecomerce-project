import assert from "node:assert/strict";
import { test } from "node:test";
import translations from "../src/storefront/projectTranslations.json" with { type: "json" };
import {
  projectDocumentTitle,
  projectMaterialRole,
  projectNarrative,
} from "../src/storefront/projectTranslation.js";

const [id, entry] = Object.entries(translations)[0];
const project = {
  id,
  slug: entry.slug,
  objectif: entry.objectif[0],
  prerequis: entry.prerequis[0],
  contraintes: entry.contraintes[0],
};
const [lineId, role] = Object.entries(entry.roles)[0];
const line = { id: lineId, role: role.text[0], referenceAttendue: role.reference };
const [url, doc] = Object.entries(entry.documents)[0];
const document = { url, titre: doc[0] };

test("English project details read from matching, independently versioned French source text", () => {
  assert.deepEqual(projectNarrative(project, "en"), {
    objective: { value: entry.objectif[1], lang: "en" },
    prerequisites: { value: entry.prerequis[1], lang: "en" },
    constraints: { value: entry.contraintes[1], lang: "en" },
  });
  assert.deepEqual(projectNarrative(project, "fr").objective, { value: project.objectif, lang: "fr" });
  const edited = projectNarrative({ ...project, objectif: "Objectif mis à jour" }, "en");
  assert.deepEqual(edited.objective, { value: "Objectif mis à jour", lang: "fr" });
  assert.equal(edited.constraints.lang, "en");
  assert.equal(projectNarrative({ ...project, id: "autre-projet" }, "en").objective.lang, "fr");
});

test("material and document translations keep their exact source identities", () => {
  assert.deepEqual(projectMaterialRole(project, line, "en"), { value: role.text[1], lang: "en" });
  assert.deepEqual(projectDocumentTitle(project, document, "en"), { value: doc[1], lang: "en" });
  assert.deepEqual(projectMaterialRole(project, { ...line, referenceAttendue: "nouveau" }, "en"), { value: line.role, lang: "fr" });
  assert.deepEqual(projectDocumentTitle(project, { ...document, url: "https://example.com/replaced" }, "en"), { value: document.titre, lang: "fr" });
});
