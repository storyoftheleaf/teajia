// The public shape of a poured tea on a session, shared by the worker that
// builds it and the pages that draw it (worker/src/sessionTeas.ts).

export type SessionTeaOffer = {
  /** Which shop sells it, so the tea page opens in that shop. */
  store: string;
  /** "pack" for a personal offer (one exact pack), "weigh" for a shop tea. */
  count: 'pack' | 'weigh';
  /** The shop's public product, exactly as /api/s/:slug/products returns it. */
  product: Record<string, unknown>;
};

/**
 * A tea of Teajia's own shop that is not for sale on this sit: `wisdom` is the
 * site path of its Wisdom page where one exists, `ask` the shop's WhatsApp
 * number for "Ask about this tea".
 */
export type SessionTeaAsk = {
  wisdom?: string;
  ask?: string;
  /** Who brought it, for a tea a pourer brought to the gathering (worker/src/gatheringPourers.ts). */
  by?: string;
  /** A brought tea its pourer offered to this gathering's guests: the price, its currency and the grams it buys; `ask` is then the pourer's WhatsApp. */
  price?: { amount: number; currency: string; grams: number };
};

/**
 * A name-only tea carries its name only. A real tea carries its page, year,
 * type and place, and an `offer` (with the price) only when its owner marked
 * it for sale.
 */
export type PublicSessionTea =
  | { kind: 'name'; id: string | null; name: string } & SessionTeaAsk
  | SessionTeaAsk & {
    kind: 'tea'; id: string | null; name: string; href: string | null;
    year: string | null; type: string | null; place: string | null;
    offer?: SessionTeaOffer;
  };

export type SessionSignature = { name: string; part: 'host' | 'guest'; slug?: string };
export type SessionPerson = { slug: string; name: string; role: string };
export type SessionPhotograph = {
  src: string; alt: string; by: SessionSignature | null;
  /** A guest's one line on their own photograph. */
  words?: string;
  /** What the guest said is in it, as shown: the tea, the space, the people by first name. */
  tags?: string[];
};
export type SessionGuestItem =
  | { kind: 'photo'; src: string; alt: string; by: SessionSignature; words?: string; tags?: string[] }
  | { kind: 'note'; text: string; by: SessionSignature };

/** A guest's one line on their photograph of a sit. */
export const SIT_PHOTO_WORDS_LIMIT = 140;
export type SitTagKind = 'tea' | 'space' | 'person';
export type SitTag = { kind: SitTagKind; ref: string };
/** What a guest may name on a photograph of a sit they were at (worker/src/sitTablePhotos.ts). */
export type SitTagOptions = {
  teas: { id: string; name: string }[];
  space: { id: string; name: string } | null;
  people: { id: string; name: string }[];
};
