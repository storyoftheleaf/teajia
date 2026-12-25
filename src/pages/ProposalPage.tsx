// A proposal for one client's tea space, at /proposal/<token>, written as the
// letter (Adrian, 2026-12-25). It holds only what the talk held, so a part
// nobody spoke about is not on the page, and a price only when it was said
// (0 is a price). Written by agents with write_space_proposal and opened with
// share_space_proposal (worker/src/clientProposals.ts).
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import { Link, useParams } from 'react-router-dom';
import { LetterCover, LetterEnd, LetterPhoto, LetterWords } from '../components/letter/Letter';
import { LoadFailed } from '../components/shared/LoadFailed';
import { PageOutline } from '../components/shared/SectionSkeleton';
import { Band, BandImage, TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import { isoCurrencyCode } from '../lib/currency';
import { mediaUrl } from '../lib/mediaUrl';
import { readProposal, type ClientProposal } from '../lib/proposalApi';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { teaSpacePath } from './teaHouses/teaSpacePath';

const COVER = '/photos/tea-spaces/hands-cup.webp';

/** "A courtyard in Fremantle" is set in two: the space, then where it is in italic. */
export function titleParts(title: string): { title: string; italic?: string } {
  const at = title.search(/ (in|at|by|on|for|near) (?!.* (in|at|by|on|for|near) )/i);
  return at > 0 ? { title: title.slice(0, at), italic: title.slice(at + 1) } : { title };
}

/** The price as it was said, in its own currency. A whole amount has no cents. */
export function priceWords({ amount, currency }: NonNullable<ClientProposal['price']>): string {
  return new Intl.NumberFormat('en', {
    style: 'currency', currency: isoCurrencyCode(currency), ...(Number.isInteger(amount) && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  }).format(amount);
}

const dayWords = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function ProposalPage() {
  const { token = '' } = useParams();
  const read = useQuery({ queryKey: ['proposal', token], queryFn: () => readProposal(token), retry: false, staleTime: 0 });
  if (read.isPending) return <PageOutline />;
  return (
    <TeaSpaceRoot testId="proposal-page" revealDeps={[read.data]} padNav>
      <Helmet>
        <title>{read.data ? `${read.data.title} · Teajia` : 'Teajia'}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>
      {read.data ? <Proposal proposal={read.data} /> : read.isError ? (
        <Band centered>
          <LoadFailed centred sentence="This could not be opened just now." onRetry={() => { void read.refetch(); }} />
        </Band>
      ) : (
        <Band heading="This link is no longer open" centered>
          <p className="tsb-meta"><Link to="/advise" className="ltr-link">Start a conversation</Link></p>
        </Band>
      )}
    </TeaSpaceRoot>
  );
}

function Proposal({ proposal }: { proposal: ClientProposal }) {
  const { client_name, title, talked_on, cover, heard, purpose, kept, brings, steps, after, price, whatsapp, like } = proposal;
  const reply = (words: string) => (whatsapp ? buildWhatsAppUrl(whatsapp, words) : '/advise');
  return (
    <>
      <LetterCover src={cover ? mediaUrl(cover) : COVER} kicker={`For ${client_name} · from Teajia`} {...titleParts(title)}
        lede={talked_on && `From our talk on ${dayWords(talked_on)}.`} />
      <LetterWords>
        <p className="ltr-to">{client_name},</p>
        {heard.length > 0 && (
          <>
            <h2 className="tsb-kicker">What we heard</h2>
            {heard.map((quote, i) => <blockquote key={i} className="ltr-quote"><p>“{quote}”</p></blockquote>)}
          </>
        )}
      </LetterWords>
      {purpose && <LetterWords close kicker="What the space is for" lead={purpose} />}
      {kept.length > 0 && (
        <LetterWords close kicker="What you have, and keep"><Lines lines={kept} /></LetterWords>
      )}
      {brings.length > 0 && (
        <>
          <LetterWords close kicker="What Teajia brings" />
          <ul className="ltr-brings" data-reveal="text">
            {brings.map((piece, i) => (
              <li key={i}>
                {piece.photo && <div className="ltr-frame"><BandImage src={mediaUrl(piece.photo)} /></div>}
                <div><h3>{piece.title}</h3>{piece.words && <p>{piece.words}</p>}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      {steps.length > 0 && (
        <LetterWords close kicker="How it unfolds">
          <ol className="ltr-steps">
            {steps.map((step, i) => (
              <li key={i}>
                {step.when && <span className="tsb-kicker">{step.when}</span>}
                <div><b>{step.title}</b>{step.words && <p>{step.words}</p>}</div>
              </li>
            ))}
          </ol>
        </LetterWords>
      )}
      {after.length > 0 && <LetterWords close kicker="After the opening"><Lines lines={after} /></LetterWords>}
      {price && <LetterWords close kicker="The price" lead={priceWords(price)} text={price.covers} testId="proposal-price" />}
      {like?.photo && (
        <LetterPhoto shape="band" src={mediaUrl(like.photo)} kicker="A space set up by Teajia" heading={like.name} line={like.line}>
          <Link className="ltr-link" to={teaSpacePath(like.id)}>See the space</Link>
        </LetterPhoto>
      )}
      <LetterEnd
        first={{ label: 'Say yes', to: reply(`Yes to ${title}.`) }}
        second={{ label: 'Write back', to: reply(`About ${title}: `) }}
        signed="Teajia"
        testId="proposal-answer"
      />
    </>
  );
}

const Lines = ({ lines }: { lines: string[] }) => <ul className="ltr-lines">{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>;
