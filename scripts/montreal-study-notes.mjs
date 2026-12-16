// Human-readable annotations for these specific captures. The feelings are synthetic.
import { request } from "./setup-montreal-journey.mjs";
const step = (frame, label, mood, score, observation, reaction, action) => ({
  frame,
  label,
  mood,
  score,
  observation,
  reaction,
  action,
});
const entry = (start, intent) => [
  step(
    "start",
    "Map",
    "Curious",
    0,
    "The Centre-ville map opens with an empty concierge field.",
    start,
    { type: "type", text: request, label: "Type the lunch request" },
  ),
  step(
    "intent",
    "Ask",
    "Hopeful",
    1,
    "The field contains the dish, party size and total budget.",
    intent,
    { type: "press", key: "Enter", label: "Submit the request" },
  ),
];
export const people = {
  lea: {
    goal: "Find one burger, its restaurant and its individual price.",
    intro: entry(
      "I need a quick suggestion between classes.",
      "One answer I can send to my friends would be enough.",
    ),
  },
  marc: {
    goal: "Check a subtotal for three, then compare the next choice.",
    intro: entry(
      "Lunch is on me. What can I cover?",
      "I’ve given the whole table’s budget. Can I compare two options?",
    ),
  },
  ines: {
    goal: "Find a restaurant menu price among delivery listings.",
    intro: entry(
      "We’re sitting down for lunch.",
      "I’ll check where the price comes from before I suggest it.",
    ),
  },
};
export const before = {
  lea: {
    title: "One priced burger is easy to find",
    interpretation: "Keep the dish, branch and item price together.",
    steps: [
      step(
        "list",
        "Shortlist",
        "Ready",
        2,
        "The first row pairs the Classic Double Smash at Burger Bar Crescent with $18.",
        "I can send that to the group right away.",
      ),
    ],
  },
  marc: {
    title: "Only the selected table subtotal is visible",
    interpretation:
      "The first choice already answers the basic budget question. Comparing alternatives takes a selection and a glance back across the map.",
    steps: [
      step(
        "list",
        "Shortlist",
        "Hesitant",
        -1,
        "The concierge shows $54 before tax and tip for the first choice. The second row shows only $19.25 on Uber Eats.",
        "The first fits. What does the other one come to for three?",
        { type: "click", label: "Highlight Mini burger trio" },
      ),
      step(
        "detail",
        "Select",
        "Relieved",
        1,
        "Selecting the Mini burger trio replaces $54 with $57.75 on Uber Eats in the concierge panel.",
        "Both fit before extras, but I have to remember the first amount.",
      ),
    ],
  },
  ines: {
    title: "The $18 price has no source beside it",
    interpretation:
      "A restaurant photo credit doesn’t establish the source of a price. Show the menu channel where diners compare options.",
    steps: [
      step(
        "list",
        "Shortlist",
        "Unsure",
        -1,
        "Four rows say Uber Eats. The $18 Classic Double Smash has no source label.",
        "Is $18 from the restaurant, or is the label just missing?",
        { type: "click", label: "View menu at Burger Bar Crescent" },
      ),
      step(
        "detail",
        "Menu",
        "Doubtful",
        -2,
        "The menu repeats $18 CAD and credits the photo to Burger Bar Crescent.",
        "The photo has a credit. Where did the price come from?",
        { type: "click", label: "Sources & table" },
      ),
      step(
        "panel",
        "Sources",
        "Searching",
        -1,
        "Expanding Sources & dates exposes the price heading at the lower edge of the panel.",
        "The price is here. I still need the line below it.",
        { type: "press", key: "Tab", label: "Move focus past the price to reveal its caption" },
      ),
      step(
        "source",
        "Verify",
        "Relieved",
        1,
        "The price entry explicitly reads “Restaurant menu snapshot” beneath $18 CAD.",
        "That’s the menu source I needed. I’ll still confirm the current price.",
      ),
    ],
  },
};
// The panel frame follows two separate actions. Count and retain both.
before.ines.steps[1].actions = [
  before.ines.steps[1].action,
  { type: "click", label: "Expand Sources & dates" },
];
export const after = {
  lea: {
    title: "The individual price remains clear",
    interpretation:
      "The group figure sits beside the individual price. The same dish and branch still answer Léa’s question.",
    steps: [
      step(
        "list",
        "Shortlist",
        "Ready",
        2,
        "Burger Bar Crescent still leads. Its Classic Double Smash now reads $18 each alongside $54 for 3.",
        "I can still send the $18 burger without opening the menu.",
      ),
    ],
  },
  marc: {
    title: "All five subtotals can be compared at once",
    interpretation:
      "The group can compare both choices without switching the featured dish. Tax, tip and fees remain outside the food budget.",
    steps: [
      step(
        "list",
        "Shortlist",
        "Confident",
        2,
        "The first two rows show $54 for 3 and $57.75 for 3. The footer excludes tax, tip and fees.",
        "I can compare both at once. The first leaves more room for extras.",
      ),
    ],
  },
  ines: {
    title: "The restaurant price is labeled at the decision point",
    interpretation:
      "The channel is explicit before opening details. Dated evidence is still available in the menu for a closer check.",
    steps: [
      step(
        "list",
        "Shortlist",
        "Reassured",
        1,
        "The $18 burger carries the Restaurant menu label. The other four results say Uber Eats.",
        "I’ll suggest the restaurant listing and check the price when we arrive.",
      ),
    ],
  },
};
