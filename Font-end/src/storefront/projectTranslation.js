import projectTranslations from "./projectTranslations.json" with { type: "json" };

function matchingProject(project, lang) {
  const translation = Object.hasOwn(projectTranslations, project.id)
    ? projectTranslations[project.id]
    : null;
  return lang === "en" && translation?.slug === project.slug ? translation : null;
}

function matchingText(source, pair) {
  return pair?.[0] === source
    ? { value: pair[1], lang: "en" }
    : { value: source, lang: "fr" };
}

export function projectNarrative(project, lang) {
  const translation = matchingProject(project, lang);
  return {
    objective: matchingText(project.objectif, translation?.objectif),
    prerequisites: matchingText(project.prerequis, translation?.prerequis),
    constraints: matchingText(project.contraintes, translation?.contraintes),
  };
}

export function projectMaterialRole(project, line, lang) {
  const role = matchingProject(project, lang)?.roles[line.id];
  return matchingText(
    line.role,
    role?.reference === line.referenceAttendue ? role?.text : null,
  );
}

export function projectDocumentTitle(project, document, lang) {
  const documents = matchingProject(project, lang)?.documents;
  const title = documents && Object.hasOwn(documents, document.url)
    ? documents[document.url]
    : null;
  return matchingText(document.titre, title);
}
