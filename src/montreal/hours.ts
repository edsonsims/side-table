// Monday first. A local schedule is evidence of regular service, never a live availability claim.
type Week = [string, string, string, string, string, string, string];
const hours: Record<string, Week> = {
  tsuku: regularWeek("11:30-14:30 17:00-21:30", "12:00-21:30"),
  bishop: [
    "11:30-14:30 17:00-21:30",
    "11:30-14:30 17:00-21:30",
    "11:30-14:30 17:00-21:30",
    "11:30-14:30 17:00-21:30",
    "11:30-14:30 17:00-22:00",
    "12:00-22:00",
    "12:00-21:30",
  ],
  lov: [
    "11:30-14:30 16:30-21:00",
    "11:30-14:30 16:30-21:00",
    "11:30-14:30 16:30-21:00",
    "11:30-14:30 16:30-21:30",
    "11:30-14:30 16:30-22:00",
    "10:30-15:00 17:00-22:00",
    "10:30-15:00 17:00-21:00",
  ],
  magpie: [
    "",
    "11:30-15:00 17:00-22:00",
    "11:30-15:00 17:00-22:00",
    "11:30-15:00 17:00-23:00",
    "11:30-15:00 17:00-23:00",
    "17:00-23:00",
    "17:00-22:00",
  ],
  aux: regularWeek("11:00-22:00"),
  west: [
    "11:00-21:00",
    "11:00-21:00",
    "11:00-21:00",
    "11:00-21:00",
    "11:00-22:00",
    "11:00-22:00",
    "11:00-21:00",
  ],
  rosa: [
    "11:30-23:00",
    "11:30-23:00",
    "11:30-23:00",
    "11:30-23:00",
    "11:30-24:00",
    "10:00-24:00",
    "10:00-23:00",
  ],
  il: [
    "11:00-20:30",
    "11:00-20:30",
    "11:00-20:30",
    "11:00-21:00",
    "11:00-21:30",
    "12:00-21:30",
    "",
  ],
  gema: [
    "17:00-22:30",
    "17:00-22:30",
    "17:00-22:30",
    "11:30-14:00 17:00-22:30",
    "11:30-14:00 17:00-22:30",
    "11:30-14:00 17:00-22:30",
    "11:30-14:00 17:00-22:30",
  ],
  poule: [
    "",
    "11:00-21:00",
    "11:00-21:00",
    "11:00-21:00",
    "11:00-21:00",
    "11:00-21:00",
    "11:00-21:00",
  ],
};
hours.wellington = hours.rosa;
function regularWeek(d: string, w = d): Week {
  return [d, d, d, d, d, w, w];
}
const links: Record<string, string> = {
  il: "https://ilfocolaio.ca/contactez-nous/",
  rosa: "https://indiarosa.com/india-rosa-plateau",
  wellington: "https://indiarosa.com/en/india-rosa-griffintown",
  aux: "https://www.auxvivres.com/restaurants",
  west: "https://www.auxvivres.com/restaurants",
};
const week = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const localClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function schedule(id: string, locationPage: string) {
  if (!Object.hasOwn(hours, id)) return null;
  return {
    source: links[id] || locationPage,
    checked: "2026-12-12",
    kind: "regular",
    timeZone: "America/Toronto",
    weekly: Object.fromEntries(
      hours[id].map((ranges, i) => [week[i], ranges ? ranges.split(" ") : []]),
    ),
  };
}
export function serviceHours(id: string, fr: boolean, requested = "", now = new Date()) {
  if (!Object.hasOwn(hours, id)) return null;
  const parts = localClock.formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)?.value || "";
  const clock = part("hour") + ":" + part("minute");
  const tomorrow = Boolean(requested && requested < clock);
  const day = (week.indexOf(part("weekday")) + Number(tomorrow)) % 7;
  const ranges = hours[id][day];
  const time = requested || clock;
  const within = Boolean(
    ranges &&
    ranges.split(" ").some((period) => {
      const [start, end] = period.split("-");
      return time >= start && time < end;
    }),
  );
  const label = tomorrow ? (fr ? "Demain" : "Tomorrow") : fr ? "Aujourd’hui" : "Today";
  const times = ranges.replaceAll("-", "–").replace(" ", " / ") || (fr ? "fermé" : "closed");
  const description = fr ? "Horaire habituel" : "Regular hours";
  return { within, time, description: description + " · " + label + " · " + times };
}
