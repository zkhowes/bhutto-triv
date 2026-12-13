import { expect, it } from "vitest";
import { editorialFact } from "../editorial-facts";

it.each([
  ["Which element came first on the periodic table?", "Hydrogen"],
  ["Which city hosted the summer Olympics?", "Tokyo"],
  ["How many innings does a baseball game have?", "Nine"],
  ["When did the first electric car appear?", "Nineteenth century"],
  ["Where were the D-Day landings?", "Normandy"],
  ["Rank these tree species by height", "Fir, oak"],
  ["Who released this song?", "Taylor Swift"],
  ["Where was the Boy Scouts movement founded?", "Britain"],
  ["What flower appears at the Kentucky Derby?", "Rose"],
  ["When did Apollo 11 land?", "1969"],
  ["Who made this Japanese print?", "Hokusai"],
  ["Which scale is Fahrenheit named for?", "A thermometer"],
  ["Where is Arabica coffee grown?", "Colombia"],
  ["Which ski resort is in Idaho?", "Sun Valley"],
  ["What kind of aircraft was Enola Gay?", "B-29"],
  ["How far can a honey bee fly?", "Several miles"],
  ["Who directed Pulp Fiction?", "Quentin Tarantino"],
  ["Who was president during the First World War?", "Woodrow Wilson"],
])("returns a short card and two independent HTTPS sources for %s", (question, answer) => {
  const fact = editorialFact(question, answer);
  expect(fact).not.toBeNull();
  expect(fact!.text.length).toBeLessThan(200);
  expect(new URL(fact!.source).protocol).toBe("https:");
  expect(new URL(fact!.corroboratingSource).protocol).toBe("https:");
  expect(new URL(fact!.source).hostname).not.toBe(new URL(fact!.corroboratingSource).hostname);
});

it.each([
  ["Which table starts with A?", "Dining table"],
  ["What did our family drink at the coffee shop?", "Arabica coffee"],
  ["Which gallery shows my sister's Hokusai print?", "The den"],
  ["In this riddle what does a baseball cost?", "Ten cents"],
  ["Who designed this coffee table?", "An architect"],
  ["Who wore a baseball cap in the movie?", "Anna"],
  ["What was the band's stage name?", "Taylor Swift"],
  ["Which two compounds are in this puzzle?", "Coffee and baseball"],
  ["On the periodic table which gaps did Mendeleev leave?", "Undiscovered elements"],
  ["What animal has a hump?", "Camel"],
  ["What is the strongest baseball team?", ""],
])("declines private, incidental or already covered topics for %s", (question, answer) => {
  expect(editorialFact(question, answer)).toBeNull();
});

it("returns a stable choice for a replay and varies available cards across questions", () => {
  const choices = Array.from({ length: 8 }, (_, n) => {
    const q = `Who hosted the Olympics in year ${n}?`;
    const card = editorialFact(q, "France");
    expect(editorialFact(q, "France")).toEqual(card);
    return card?.text;
  });
  expect(new Set(choices).size).toBe(2);
});
