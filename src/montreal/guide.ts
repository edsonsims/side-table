import type { Table } from "./planner";

// Speech has a shorter path than the text wizard. A blank default is not a guest's answer.
export function diningGuide(table: Table, speaker: number, menu: boolean, fr: boolean) {
  const tr = (en: string, french: string) => (fr ? french : en);
  const step = (stage: string, label: string, question: string, guestIndex?: number) => ({
    stage,
    label,
    question,
    guestIndex,
  });
  if (table.warning)
    return step(
      "check",
      tr("Dietary check", "Restrictions"),
      tr(
        "Please check the restriction directly with the restaurant.",
        "Vérifiez cette restriction auprès du restaurant.",
      ),
    );
  const people = table.people;
  if (!people.length)
    return menu
      ? step(
          "menu",
          tr("Your taste", "Vos goûts"),
          tr("What sounds good on this menu?", "Qu’est-ce qui vous tente dans ce menu ?"),
        )
      : step(
          "party",
          tr("Your table", "Votre table"),
          tr("How many of you are dining?", "Vous êtes combien à table ?"),
        );
  const sequence = people.map((_, i) => (speaker + i) % people.length);
  for (const i of sequence) {
    const p = people[i];
    const self = p.name === "You";
    const name = self ? tr("You", "Vous") : fr ? p.name.replace(/^Guest /, "Invité ") : p.name;
    const taste = !table.q && !p.wish && !p.flexible && !table.skipped?.includes("dish");
    const diet = p.diet === "any" && !p.dietChecked;
    if (taste || diet) {
      const question = taste
        ? self
          ? tr("What are you in the mood for?", "De quoi avez-vous envie ?")
          : tr(
              "What would " + name + " love to eat?",
              "Qu’est-ce qui ferait plaisir à " + name + " ?",
            )
        : self
          ? tr("Anything you need to avoid?", "Des aliments à éviter ?")
          : tr(
              "Anything " + name + " needs to avoid?",
              "Des aliments à éviter pour " + name + " ?",
            );
      return step(taste ? "taste" : "diet", name, question, i);
    }
  }
  if (table.budget === null && !table.skipped?.includes("budget"))
    return step(
      "budget",
      tr("Budget", "Budget"),
      tr("What feels comfortable per person?", "Quel budget par personne ?"),
    );
  if (!menu && !table.time && !table.skipped?.includes("time"))
    return step(
      "time",
      tr("Dinner time", "L’heure"),
      tr("What time works for you?", "Quelle heure vous convient ?"),
    );
  if (!menu && !table.skipped?.includes("origins") && people.some((p) => p.origin)) {
    const i = people.findIndex((p) => !p.origin);
    if (i >= 0)
      return step(
        "origins",
        tr("Getting there", "Trajet"),
        tr("Where is " + people[i].name + " starting from?", "D’où part " + people[i].name + " ?"),
        i,
      );
  }
  return menu
    ? step("dishes", tr("Your dishes", "Vos plats"), "")
    : step("places", tr("Your shortlist", "Vos adresses"), "");
}

// Keep the form's next question out of ordinary voice results. A completed
// map action shouldn't prompt another round of the interview.
export function voiceGuide(table: Table, speaker: number, menu: boolean, fr: boolean) {
  const { stage, guestIndex, question } = diningGuide(table, speaker, menu, fr);
  return {
    stage,
    guestIndex,
    question: stage === "party" || stage === "menu" || stage === "check" ? question : undefined,
  };
}

export const navigationKinds = [
  "menu",
  "dish",
  "guest",
  "filters",
  "map",
  "party",
  "pick",
] as const;
export type NavigationKind = (typeof navigationKinds)[number];
