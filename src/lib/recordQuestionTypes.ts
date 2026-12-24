/** A small question about the shop's own records, for its owner to answer on Your Table (worker/src/recordQuestions.ts). */
export interface RecordQuestion {
  id: string;
  /** What it is about, in a few words: usually the tea's name. */
  about: string;
  question: string;
  /** One sentence on why it is asked, or what to look at. */
  why: string | null;
  /** Ready answers to tap; the owner may always write their own. */
  options: string[];
  /** Set while a fresh answer can still be changed. */
  answer: string | null;
  photo: string | null;
}
