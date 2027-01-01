// Draws a year of GitHub activity, as anyone can see it on the profile, as one line: a square a week, and for
// very narrow screens a square a month. The page adds Nostr to it, and the style sheet picks.
// Usage: node board.js [--sample] > board.html. Reads GITHUB_TOKEN.
import { describe } from "./client/square.js";

const LOGIN = "gugabfigueiredo";
const LEVELS = 4;
const DAY = 86400_000;
// GitHub's logo may link to a profile, in black or white only: https://brand.github.com/foundations/logo
const GITHUB = `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`;
// The Nostr icon is by Andrea Nicolini, CC0: https://github.com/mbarulli/nostr-logo
const NOSTR = `<svg width="15" height="15" viewBox="48 44 168 168" aria-hidden="true"><path d="M210.8 199.4c0 3.1-2.5 5.7-5.7 5.7h-68c-3.1 0-5.7-2.5-5.7-5.7v-15.5c.3-19 2.3-37.2 6.5-45.5 2.5-5 6.7-7.7 11.5-9.1 9.1-2.7 24.9-.9 31.7-1.2 0 0 20.4.8 20.4-10.7s-9.1-8.6-9.1-8.6c-10 .3-17.7-.4-22.6-2.4-8.3-3.3-8.6-9.2-8.6-11.2-.4-23.1-34.5-25.9-64.5-20.1-32.8 6.2.4 53.3.4 116.1v8.4c0 3.1-2.6 5.6-5.7 5.6H57.7c-3.1 0-5.7-2.5-5.7-5.7v-144c0-3.1 2.5-5.7 5.7-5.7h31.7c3.1 0 5.7 2.5 5.7 5.7 0 4.7 5.2 7.2 9 4.5 11.4-8.2 26-12.5 42.4-12.5 36.6 0 64.4 21.4 64.4 68.7v83.2ZM150 99.3c0-6.7-5.4-12.1-12.1-12.1s-12.1 5.4-12.1 12.1 5.4 12.1 12.1 12.1S150 106 150 99.3Z"/></svg>`;

const QUERY = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
  weeks { contributionDays { date contributionCount } } } } } }`;

async function fromGitHub(token) {
  if (!token) throw new Error("GITHUB_TOKEN is not set");
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${token}` },
    body: JSON.stringify({ query: QUERY, variables: { login: LOGIN } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const { data, errors } = await response.json();
  if (errors) throw new Error(errors.map((e) => e.message).join("; "));
  return data.user.contributionsCollection.contributionCalendar.weeks;
}

// Made-up weeks that end today, the same on every run: busy and quiet spells, little on weekends.
function sample() {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const first = today - (new Date(today).getUTCDay() + 52 * 7) * DAY;
  return Array.from({ length: 53 }, (_, week) => ({
    contributionDays: Array.from({ length: 7 }, (_, day) => ({
      date: isoDate(first + (week * 7 + day) * DAY),
      contributionCount: day % 6 ? Math.max(0, Math.round(4 + 5 * Math.sin(week / 4) + 3 * Math.sin(week * 2 + day))) : 0,
    })).filter(({ date }) => date <= isoDate(today)),
  }));
}

const isoDate = (time) => new Date(time).toISOString().slice(0, 10);
const format = (date, options) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const sum = (days) => days.reduce((total, day) => total + Number(day.contributionCount), 0);

// The shade is a period's place among the active ones, in quarters.
function squares(periods) {
  let names = 0;
  const active = periods.map((period) => period.count).filter(Boolean);
  return periods.map(({ name, label, from, days, count }) => {
    const level = count && Math.ceil((active.filter((other) => other <= count).length / active.length) * LEVELS);
    const month = label ? `<small>${label}</small>` : "";
    const second = label && names++ % 2 ? ' class="second"' : "";
    return `<span${second}>${month}<i class="l${level}" data-from="${from}" data-days="${days}" data-count="${count}" data-name="${name}" title="${describe(name, count)}"></i></span>`;
  }).join("\n");
}

export function draw(calendar) {
  const all = calendar.flatMap((week) => week.contributionDays);
  const wrong = all.find((day) => !/^\d{4}-\d\d-\d\d$/.test(day.date));
  if (wrong) throw new Error(`not a date: ${wrong.date}`);

  const weeks = calendar.map(({ contributionDays: days }) => {
    const starts = days.find((day) => day.date.endsWith("-01"));
    return {
      name: `Week of ${format(days[0].date, { day: "numeric", month: "long", year: "numeric" })}`,
      label: starts && format(starts.date, { month: "short" }).slice(0, 3),
      from: days[0].date,
      days: 7,
      count: sum(days),
    };
  });
  // A name needs room to its right.
  weeks.slice(-2).forEach((week) => { week.label = ""; });

  const months = [...Map.groupBy(all, (day) => day.date.slice(0, 7))].slice(-12).map(([month, days]) => {
    const [year, number] = month.split("-").map(Number);
    return {
      name: format(`${month}-01`, { month: "long", year: "numeric" }),
      label: format(`${month}-01`, { month: "short" }).slice(0, 3),
      from: `${month}-01`,
      days: new Date(Date.UTC(year, number, 0)).getUTCDate(),
      count: sum(days),
    };
  });

  const about = "A year of Git activity";
  return `<div class="board" data-board data-since="${all[0].date}">
<div class="key">
<a href="https://github.com/${LOGIN}" title="Activity on GitHub" aria-label="My GitHub profile"><i class="l3"></i>${GITHUB}</a>
<a data-nostr-key hidden title="Activity on Nostr" aria-label="My Nostr profile"><i class="l0 nostr"></i>${NOSTR}</a>
</div>
<div class="weeks" role="img" aria-label="${about}, by week">
${squares(weeks)}
</div>
<div class="months" role="img" aria-label="${about}, by month">
${squares(months)}
</div>
</div>`;
}

if (import.meta.main) {
  try {
    const weeks = process.argv.includes("--sample") ? sample() : await fromGitHub(process.env.GITHUB_TOKEN);
    console.log(draw(weeks));
  } catch (error) {
    console.error(`Git activity: ${error.message}`);
    process.exit(1);
  }
}
