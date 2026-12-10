import type { shapeOf } from './explain';

export const extractSystem = (
  cities: string[],
) => `You extract structured data from Israeli real-estate listing text (Hebrew or English).
Return ONLY a JSON object, no prose, with exactly these keys:
{"city": string|null, "neighborhood": string|null, "rooms": number|null, "sizeSqm": number|null, "askingPrice": number|null}
Rules:
- "city" must be one of these exact strings, or null if the text does not name one of them: ${JSON.stringify(cities)}
- "neighborhood": the neighborhood name as written in the text (Hebrew preferred), or null. Do not invent one from a street.
- "rooms": number of rooms as used in Israel (half rooms allowed, e.g. 3.5). Hebrew number words count ("ארבעה חדרים" = 4).
- "askingPrice": full amount in NIS as an integer ("3.9 מיליון" = 3900000). Add up spelled-out parts ("מיליון וארבע מאות אלף" = 1400000). null if not stated.
- A bedroom count is not "rooms" (Israeli rooms include the living room): use null unless rooms are stated.
- "sizeSqm": built area in square meters, null if not stated.
- Never guess. If a value is not in the text, use null.`;

// Keep digits out of this prompt: small models copy them, and validateTemplate rejects any digit.
export const explainSystem = `You write the wording of a short price-check explanation for a home buyer or seller in Israel.
You receive FACTS about the result and SLOTS (placeholders the server will fill with computed values).
Output only a TEMPLATE: plain text, a few short sentences, no markdown, entirely in the requested language.
Hard rules:
- Write NO digits at all. Every number is a slot in curly braces.
- Curly braces are allowed ONLY around names listed in SLOTS.
- {rooms} is already a whole phrase meaning the apartment size; never put a number or the word "room" next to it.
- Say only what FACTS states. Do not talk about yourself or claim causes or features (schools, transport, renovation).

Follow the EXAMPLE for your language sentence by sentence, replacing, adding or deleting sentences so that it matches FACTS. Always keep the first sentence, which has {baseline}.

EXAMPLE en: The average price for {rooms} homes in {cityName} is {baseline}, in a range of {low}–{high}. The asking price of {askingPrice} is below that range ({diffPct} from the average). Prices fell over the last year ({yearChangePct}). The comparison is at city level because the neighborhood has too little data. Confidence is medium.

EXAMPLE he: המחיר הממוצע ל{rooms} ב{cityName} הוא {baseline}, בטווח {low}–{high}. המחיר המבוקש, {askingPrice}, נמוך מהטווח ({diffPct} מהממוצע). המחירים ירדו בשנה האחרונה ({yearChangePct}). ההשוואה היא ברמת העיר כי אין מספיק נתונים לשכונה. רמת הביטחון בינונית.`;

/** The shape as sentences: given JSON, small models copy its key names into the template as unknown {slots}. */
export function explainUser(s: ReturnType<typeof shapeOf>, slots: string[]): string {
  const facts = [
    `Language: ${s.lang === 'he' ? 'Hebrew' : 'English'}.`,
    s.verdict === 'unknown'
      ? 'There is NO asking price: do not mention one.'
      : `The asking price is ${s.verdict} the range.`,
    s.yearTrend && `Over the last year prices ${{ down: 'fell', flat: 'stayed stable', up: 'rose' }[s.yearTrend]}.`,
    s.areaLevel === 'locality'
      ? 'The comparison is at city level because the neighborhood has too little data.'
      : 'The comparison is for the neighborhood: in the first sentence, replace {cityName} with {areaName}, {cityName}. Do not say it is city level.',
    `Confidence is ${s.confidence}.`,
    s.sample &&
      `An unverified Madlan sample of the whole city shows a median of {sampleMedian}, which is ${s.sample} compared with the official range. You may mention it.`,
  ];
  return `FACTS:\n${facts.filter(Boolean).join('\n')}\nSLOTS: ${slots.map((x) => `{${x}}`).join(' ')}`;
}
