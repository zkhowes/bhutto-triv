import { letters } from "@/lib/multi-select";
import { FormatTag } from "@/components/brand/FormatGlyph";
import type { ComposedQuestion } from "./types";

/** The question as players will see it, with the answer key the asker set. */
export default function Preview({ q }: { q: ComposedQuestion }) {
  const items = q.orderingItems ?? [];
  return (
    <figure className="pop-in rounded-2xl border-2 border-[#f2a33a99] bg-[var(--well)] p-4" aria-label="Question preview">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
        <span className="font-display text-xl text-[var(--saffron)]">{q.category}</span>
        <FormatTag format={q.answerFormat} />
      </div>
      {q.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={q.imageUrl} alt="" className="w-full max-h-48 object-cover rounded-xl mb-3" />
      )}
      <p className="text-xl font-bold leading-snug text-[var(--snow)]">{q.questionText}</p>

      <div className="mt-4 border-t border-[#3a3163] pt-3">
        <p className="text-sm text-[var(--mist)] mb-2">Answer key, hidden from players</p>
        {(q.answerFormat === "multiple_choice" || q.answerFormat === "multi_select") && (
          <ul className="grid gap-1.5">
            {[...letters.slice(0, q.answerFormat === "multi_select" ? items.length : 4)].map((k, i) => {
              const right = q.correctOption?.includes(k);
              return (
                <li key={k} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${right ? "bg-emerald-400/15 text-emerald-200" : "text-[var(--mist)]"}`}>
                  <span className={`grid place-items-center w-7 h-7 rounded-full text-sm font-bold ${right ? "bg-emerald-400 text-[#10231a]" : "bg-[#3a3163]"}`}>{right ? "✓" : k}</span>
                  {q.answerFormat === "multi_select" ? items[i] : q[`option${k}` as "optionA"]}
                </li>
              );
            })}
          </ul>
        )}
        {(q.answerFormat === "price_is_right" || q.answerFormat === "free_text") && (
          <p className="font-display text-3xl text-emerald-200">{q.correctAnswer} <span className="text-lg text-[var(--mist)]">{q.correctAnswerUnit}</span></p>
        )}
        {q.answerFormat === "free_text" && !!q.acceptableAnswers?.length && <p>Also accepted · {q.acceptableAnswers.join(", ")}</p>}
        {q.answerFormat === "ordering" && (
          <>
            <p className="text-[var(--snow)] mb-2">{q.orderingDirection ? q.orderingDirection[0].toUpperCase() + q.orderingDirection.slice(1) : ""}</p>
            <ol className="grid gap-1.5">
              {items.map((item, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl bg-[#ffffff08] px-3 py-2">
                  <span className="font-display text-lg w-5 text-[var(--mist)]">{i + 1}</span>
                  <span className="flex-1 text-[var(--snow)]">{item}</span>
                  <span className="text-sm text-[var(--haze)]">{q.orderingItemValues?.[i]}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </figure>
  );
}
