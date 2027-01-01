// A seller's own private page, at /sell/<token>. Before they are open it walks
// them from their shop's address to an agreed share, each step saved as it is
// done. Afterwards it is where they and Teajia both see what sold. The link is
// theirs alone: made in Manage (People, Sellers) or with invite_seller.
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import { useParams } from 'react-router-dom';
import { Button } from '../components/shared/Button';
import { LoadFailed } from '../components/shared/LoadFailed';
import { Modal } from '../components/shared/Modal';
import { PageOutline } from '../components/shared/SectionSkeleton';
import { usePhotoEditor } from '../components/shared/usePhotoEditor';
import { TeaLedgerRow } from '../components/shop/TeaLedger';
import { Band, BandLine, TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import { COUNTRIES, countryName, goesOnlyTo } from '../lib/countries';
import { mediaUrl } from '../lib/mediaUrl';
import { changeSellerPage, giveSellerFile, readSellerPage, type SellerPageChange, type SellerPageData, type SellerPageTea } from '../lib/sellerPageApi';
import { sellerMoney } from '../lib/sellerShop';
import { TEA_TYPES } from '../wisdom/vocabulary';
import { QUIET_LINK } from './wisdom/frame';

const NOTE = 'font-body text-ui-14 leading-relaxed text-tea-text-sec';
const LABEL = 'block font-body text-ui-14 text-tea-text-sec';
const day = (value: string) => new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

interface StepProps {
  page: SellerPageData;
  save: (change: SellerPageChange) => Promise<unknown>;
  give: (slot: 'portrait' | 'voice', file: File) => Promise<unknown>;
}

/** One press, saying what it is doing and, right under it, what went wrong. */
function useStep() {
  return useMutation({ mutationFn: (work: () => Promise<unknown>) => work() });
}
const Trouble = ({ step }: { step: { error: Error | null } }) => step.error && <p role="alert" className="font-body text-ui-14 text-tea-error">{step.error.message}</p>;

/** Their shop is given and its teas are on the way: they come in a moment after, all at once. */
const comingIn = (page: SellerPageData | null | undefined) => Boolean(page?.shop && !page.shop.last_read && !page.shop.trouble);

export default function SellPage() {
  const { token = '' } = useParams();
  const queryClient = useQueryClient();
  const key = ['seller-page', token];
  const read = useQuery({ queryKey: key, queryFn: () => readSellerPage(token), retry: false, staleTime: 0, refetchInterval: ({ state }) => comingIn(state.data) ? 3000 : state.data?.photos_coming ? 12_000 : false });
  const keep = async (answer: Promise<SellerPageData>) => { queryClient.setQueryData(key, await answer); };
  const page = read.data;
  return (
    <TeaSpaceRoot testId="sell-page" revealDeps={[page?.stage]} padNav>
      <Helmet>
        <title>{page ? `${page.name} · Teajia` : 'Teajia'}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>
      {read.isPending ? <PageOutline /> : page ? (
        <Steps page={page} save={change => keep(changeSellerPage(token, change))} give={(slot, file) => keep(giveSellerFile(token, slot, file))} />
      ) : (
        <Band centered heading={read.isError ? undefined : 'This link is not open'}>
          {read.isError
            ? <LoadFailed centred sentence="This could not be opened just now." onRetry={() => { void read.refetch(); }} />
            : <BandLine>Ask Teajia for a new one.</BandLine>}
        </Band>
      )}
    </TeaSpaceRoot>
  );
}

function Steps(props: StepProps) {
  const { page } = props;
  const { stage, share } = page;
  const opening = {
    invited: 'Give your shop’s address and your teas come in. Nobody sees anything until you agree the share and Teajia opens your page.',
    choosing: 'Nobody else can see this. Your teas show once you agree the share and Teajia opens your page.',
    agreed: 'All done from your side. Teajia looks it over and opens your page. You can still change anything here.',
    open: page.paused ? 'Your page is open, and orders are paused for now.' : 'Your page is open. Prices and what is on sale follow your shop by themselves.',
  }[stage];
  return (
    <>
      <Band kicker={stage === 'open' ? 'Your sales through Teajia' : 'Your teas on Teajia'} heading={page.shop?.name ?? page.name}>
        <BandLine>{opening}</BandLine>
        {page.shop && page.web_address && <p className={`${NOTE} mt-3`}>Your own address here {stage === 'open' ? 'is' : 'will be'} <span className="text-tea-text">{page.web_address}</span></p>}
        {page.view_link && <a href={page.view_link} className={`${QUIET_LINK} tap-target mt-3 inline-flex items-center`}>See your store as buyers will</a>}
      </Band>
      {stage === 'open' && <Sales page={page} />}
      <Shop {...props} />
      {page.shop?.last_read && (
        <>
          <Teas {...props} />
          <Shipping {...props} />
          <You {...props} />
          {(stage !== 'open' || share.offered !== share.agreed) && <Share {...props} />}
          <Counting {...props} />
          {stage !== 'open' && page.sales.orders.length > 0 && <Sales page={page} />}
        </>
      )}
    </>
  );
}

const Step = ({ title, done, children }: { title: string; done?: string; children: ReactNode }) => (
  <Band heading={title} label={title}>
    <div className="mt-5 max-w-2xl space-y-4">
      {done && <p className="font-body text-ui-14 text-tea-text"><span aria-hidden="true" className="text-tea-gold">✓ </span>{done}</p>}
      {children}
    </div>
  </Band>
);

function Shop({ page, save }: StepProps) {
  const [address, setAddress] = useState('');
  const step = useStep();
  if (page.shop) {
    return (
      <Step title="Your shop" done={`${page.shop.name || page.name} is connected at ${page.shop.address}`}>
        {comingIn(page) && <p role="status" className={NOTE}>Your teas are coming in. This page fills by itself in a moment.</p>}
        {page.shop.trouble && <p role="status" className="font-body text-ui-14 text-tea-error">{page.shop.trouble}</p>}
      </Step>
    );
  }
  return (
    <Step title="Your shop">
      <form className="space-y-3" onSubmit={event => { event.preventDefault(); step.mutate(() => save({ shop_address: address })); }}>
        <label className={LABEL} htmlFor="sell-shop">Your shop&rsquo;s web address</label>
        <input id="sell-shop" className="checkout-input" inputMode="url" autoComplete="url" placeholder="yourshop.com" value={address} onChange={event => setAddress(event.target.value)} required />
        <Trouble step={step} />
        <Button type="submit" loading={step.isPending}>Bring my teas in</Button>
        {step.isPending && <p role="status" className={NOTE}>Reading your shop. A big one takes a moment.</p>}
      </form>
    </Step>
  );
}

const nameOf = (tea: SellerPageTea) => tea.given_name || tea.product_name;

function Teas({ page, save }: StepProps) {
  const step = useStep();
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  // The ones that need something from them come first.
  const here = page.teas.filter(tea => tea.gap !== 'gone').sort((a, b) => Number(needsWeight(b)) - Number(needsWeight(a)));
  const waiting = here.filter(needsWeight).length;
  const picked = here.filter(tea => tea.picked);
  const reading = here.find(tea => tea.id === open);
  return (
    <Step title="Your teas" done={picked.length ? `${picked.length} of ${here.length} chosen` : undefined}>
      <p className={NOTE}>Choose what sells here. This is how each one reads in your store.{waiting > 0 && ` ${waiting} ${waiting === 1 ? 'needs its' : 'need their'} weight first.`}{page.photos_coming > 0 && ` ${page.photos_coming} of your photographs are still on their way in, a few at a time while this page is open.`}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" size="sm" disabled={step.isPending || picked.length === here.length} onClick={() => step.mutate(() => save({ pick: here.map(tea => tea.id) }))}>Choose all</Button>
        {picked.length > 0 && <Button variant="quiet" size="sm" disabled={step.isPending} onClick={() => step.mutate(() => save({ unpick: here.map(tea => tea.id) }))}>Choose none</Button>}
      </div>
      <Trouble step={step} />
      <div>
        {(all ? here : here.slice(0, 8)).map(tea => {
          const sizes = tea.packs.filter(pack => pack.available);
          const cheapest = sizes[0] ?? tea.packs[0];
          return (
            <div key={tea.id}>
              <TeaLedgerRow
                item={{ name: nameOf(tea), year: tea.year == null ? '' : String(tea.year), type: tea.type, origin: '', description: tea.description ?? '' }}
                showType saved={tea.picked} tileAction={tea.picked ? 'Chosen' : 'Choose'}
                onToggleSave={() => step.mutate(() => save(tea.picked ? { unpick: [tea.id] } : { pick: [tea.id] }))}
                onOpen={() => setOpen(tea.id)} openLabel={`Read ${nameOf(tea)}`}
                photoLook="leaf" photo={mediaUrl(tea.image_url ?? undefined) ?? null}
                trailing={cheapest && (
                  <span className="text-right">
                    <span className="num block text-ui-14 text-tea-text">{sizes.length ? sellerMoney(cheapest.price_amount, cheapest.price_currency) : 'Sold out'}</span>
                    <span className="block font-sans text-ui-11 text-tea-text-sec">{sizes.length > 1 ? `${sizes.length} sizes` : cheapest.label}</span>
                  </span>
                )}
                below={needsWeight(tea) ? <span className="font-body text-ui-13 text-tea-text">{tea.gap === 'weight' ? 'Needs its weight before it can sell' : 'Some sizes need its weight before they can sell'}</span> : undefined}
              />
              {needsWeight(tea) && tea.picked && <Weight tea={tea} save={save} />}
            </div>
          );
        })}
      </div>
      {!all && here.length > 8 && <Button variant="quiet" onClick={() => setAll(true)}>See all {here.length}</Button>}
      {page.not_teas.length > 0 && <Unsorted page={page} save={save} />}
      <Modal isOpen={Boolean(reading)} onClose={() => setOpen(null)} title={reading ? nameOf(reading) : ''}>
        {reading && <Words tea={reading} />}
      </Modal>
    </Step>
  );
}

function Weight({ tea, save }: { tea: SellerPageTea; save: StepProps['save'] }) {
  const [grams, setGrams] = useState('');
  const step = useStep();
  // "25g each" is a set: how many are in it says what it weighs.
  const set = tea.packs.some(pack => /\beach\b/i.test(pack.label));
  return (
    <form className="flex flex-wrap items-end gap-3 border-b border-tea-border pb-5 pt-3" onSubmit={event => { event.preventDefault(); step.mutate(() => save({ whole_grams: { [tea.id]: Number(grams) } })); }}>
      <span>
        <label className={LABEL} htmlFor={`grams-${tea.id}`}>{set ? 'How many teas are in the set' : 'What one whole piece weighs, in grams'}</label>
        <input id={`grams-${tea.id}`} className="checkout-input" inputMode="decimal" value={grams} onChange={event => setGrams(event.target.value)} placeholder={set ? '6' : '357'} />
      </span>
      <Button type="submit" variant="secondary" size="sm" loading={step.isPending} disabled={!(Number(grams) > 0)}>Save</Button>
      <Trouble step={step} />
    </form>
  );
}

/** Nothing of it, or not every size of it, can sell until someone says what a whole piece weighs. */
const needsWeight = (tea: SellerPageTea) => tea.gap === 'weight' || (tea.type !== 'Teaware' && tea.packs.some(pack => pack.available && pack.grams === null && !/\beach\b/i.test(pack.label)));

/** A tea's words here beside the ones in the seller's own shop, which stay as they wrote them. */
function Words({ tea }: { tea: SellerPageTea }) {
  return (
    <div className="space-y-5 p-5">
      <div className="space-y-1">
        <h3 className="font-display text-ui-18 text-tea-text">On Teajia</h3>
        <p className={`${NOTE} whitespace-pre-line`}>{tea.description || 'No words yet.'}</p>
      </div>
      <div className="space-y-1">
        <h3 className="font-display text-ui-18 text-tea-text">In your shop: {tea.original_name}</h3>
        <p className={`${NOTE} whitespace-pre-line`}>{tea.original_words || 'No words.'}</p>
      </div>
      {tea.health_words.length > 0 && <p className={NOTE}>Teajia leaves out what a tea does for the body: &ldquo;{tea.health_words.join(' ')}&rdquo;</p>}
    </div>
  );
}

function Unsorted({ page, save }: Pick<StepProps, 'page' | 'save'>) {
  const step = useStep();
  return (
    <div className="border-t border-tea-border pt-4">
      <h3 className="font-display text-ui-18 text-tea-text">Left out for now</h3>
      <p className={NOTE}>Their names did not say what kind of tea they are. Choose one to bring it in.</p>
      <Trouble step={step} />
      <ul className="mt-2">
        {page.not_teas.map(({ id, name }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-3 border-b border-tea-border py-2">
            <span className="min-w-0 break-words font-body text-ui-14 text-tea-text">{name}</span>
            <select aria-label={`What ${name} is`} className="checkout-currency" value="" disabled={step.isPending} onChange={event => { const kind = event.target.value; step.mutate(() => save({ kinds: { [id]: kind } })); }}>
              <option value="">Leave it out</option>
              {[...TEA_TYPES, 'Teaware'].map(kind => <option key={kind} value={kind}>{kind}</option>)}
            </select>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Shipping({ page, save }: StepProps) {
  const step = useStep();
  const reach = page.ships_to.length;
  return (
    <Step title="Shipping" done={page.ships_from ? `Ships from ${countryName(page.ships_from)}` : undefined}>
      <span className="block">
        <label className={LABEL} htmlFor="sell-from">The country you ship from</label>
        <select id="sell-from" className="checkout-input" value={page.ships_from ?? ''} disabled={step.isPending} onChange={event => { const from = event.target.value; step.mutate(() => save({ ships_from: from })); }}>
          <option value="" disabled>Choose a country</option>
          {COUNTRIES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        </select>
      </span>
      <Trouble step={step} />
      <p className={NOTE}>
        {page.ships_limited ? `Through Teajia your teas go ${goesOnlyTo(page.ships_to)} for now. Buyers elsewhere see that before they add a tea.`
          : reach === 0 ? 'Your shop does not say where it ships, so buyers find out at your checkout.'
          : reach > 12 ? `Your shop ships to ${reach} countries. Buyers see whether theirs is one before they add a tea.`
          : `Your shop ships to ${page.ships_to.map(countryName).join(', ')}. Buyers see this before they add a tea.`}
        {!page.ships_limited && ' You change that in your shop, and it follows here.'}
      </p>
    </Step>
  );
}

function You({ page, save, give }: StepProps) {
  const person = page.person;
  const [story, setStory] = useState(person?.story ?? '');
  const step = useStep();
  const files = useStep();
  const { editPhoto, photoEditor } = usePhotoEditor();
  const portrait = mediaUrl(person?.portrait_url ?? undefined);
  const voice = mediaUrl(person?.voice_clip_url ?? undefined);
  const opened = page.stage === 'open';
  const take = async (slot: 'portrait' | 'voice', file: File) => {
    const ready = slot === 'portrait' ? await editPhoto(file) : file;
    if (ready) files.mutate(() => give(slot, ready));
  };
  const choose = (slot: 'portrait' | 'voice', label: string, accept: string) => (
    <label className="btn-secondary btn-sm tap-target cursor-pointer">
      {label}
      <input type="file" accept={accept} className="sr-only" disabled={files.isPending} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void take(slot, file); }} />
    </label>
  );
  return (
    <Step title="You">
      <p className={NOTE}>People buy tea from a person. Your page opens on your picture and your own words.</p>
      <div className="flex flex-wrap items-center gap-4">
        {portrait && <img src={portrait} alt="Your portrait" className="h-24 w-24 object-cover" />}
        {choose('portrait', portrait ? 'Change your picture' : 'Add your picture', 'image/*')}
        {choose('voice', voice ? 'Change your voice note' : 'Add a voice note', 'audio/*')}
        {files.isPending && <span role="status" className={NOTE}>Saving…</span>}
      </div>
      {photoEditor}
      {voice && <audio controls src={voice} className="w-full" aria-label="Your voice note" />}
      <Trouble step={files} />
      {opened ? <p className={`${NOTE} whitespace-pre-line`}>{person?.story}</p> : (
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); step.mutate(() => save({ story })); }}>
          <label className={LABEL} htmlFor="sell-story">How you came to tea, and how you find yours. Leave out where you buy it: that stays yours.</label>
          <textarea id="sell-story" className="checkout-input block" rows={7} maxLength={4000} value={story} onChange={event => setStory(event.target.value)} />
          <Trouble step={step} />
          <Button type="submit" variant="secondary" loading={step.isPending} disabled={story === (person?.story ?? '')}>Save my words</Button>
        </form>
      )}
    </Step>
  );
}

function Share({ page, save }: StepProps) {
  const { offered, agreed, agreed_at } = page.share;
  const [allows, setAllows] = useState(false);
  const step = useStep();
  const settled = agreed !== null && agreed === offered;
  const missing = [!page.ships_from && 'where you ship from', !page.teas.some(tea => tea.picked) && 'your teas'].filter(Boolean);
  return (
    <Step title="The share" done={settled ? `You agreed ${agreed}% on ${day(agreed_at!)}` : undefined}>
      {offered === null ? <p className={NOTE}>Teajia has not set the share yet. It shows here once you have talked about it.</p> : (
        <>
          <p className={NOTE}>
            Teajia&rsquo;s share is <span className="text-tea-text">{offered}%</span> of the tea in each order that comes through Teajia. Shipping, tax, discounts and refunds are not counted. Buyers pay you, and Teajia sends one invoice a month.
          </p>
          {!settled && (
            <>
              <label className="flex min-h-tap items-start gap-3 font-body text-ui-14 text-tea-text">
                <input type="checkbox" checked={allows} onChange={event => setAllows(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--tea-gold)]" />
                Teajia may show the photographs and words from my shop, my picture and my voice note while I sell here.
              </label>
              {missing.length > 0 && <p className={NOTE}>First choose {missing.join(' and ')}.</p>}
              <Trouble step={step} />
              <Button type="button" loading={step.isPending} disabled={!allows || missing.length > 0} onClick={() => step.mutate(() => save({ agree: offered }))}>Agree to {offered}%</Button>
            </>
          )}
        </>
      )}
    </Step>
  );
}

function Counting({ page, save }: StepProps) {
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState(false);
  const step = useStep();
  const { address, key_saved, last_heard } = page.alerts;
  return (
    <Step title="Keep stock and sales in step" done={last_heard ? `Working. Your shop last wrote on ${day(last_heard)}` : key_saved ? 'Set up. It shows here once your shop writes' : undefined}>
      {!key_saved && <>
        <p className={NOTE}>With this, a tea that sells out in your shop is sold out here a moment later, and sales count themselves. You can skip it and still sell: Teajia then looks at your shop once a day, and sales are counted by hand from the orders marked Teajia.</p>
        <ol className={`${NOTE} mt-2 list-decimal space-y-2 pl-5`}>
          <li>Open Settings, then Notifications, then Webhooks.</li>
          <li>
            Create three, all in JSON: one for <span className="text-tea-text">Product update</span>, one for <span className="text-tea-text">Order payment</span> and one for <span className="text-tea-text">Refund create</span>. Give each this address:
            <span className="mt-1 flex flex-wrap items-center gap-3">
              <code className="min-w-0 break-all text-ui-13 text-tea-text">{address}</code>
              <Button variant="quiet" size="sm" type="button" onClick={() => { void navigator.clipboard?.writeText(address).then(() => setCopied(true)); }}>{copied ? 'Copied' : 'Copy'}</Button>
            </span>
          </li>
          <li>Under them, Shopify shows the key your webhooks are signed with. Paste it here.</li>
        </ol>
        <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); step.mutate(async () => { await save({ webhook_secret: secret }); setSecret(''); }); }}>
          <span className="min-w-0 flex-1">
            <label className={LABEL} htmlFor="sell-key">Signing key</label>
            <input id="sell-key" className="checkout-input" autoComplete="off" spellCheck={false} value={secret} onChange={event => setSecret(event.target.value)} />
          </span>
          <Button type="submit" variant="secondary" loading={step.isPending} disabled={!secret.trim()}>Save the key</Button>
        </form>
        <Trouble step={step} />
      </>}
    </Step>
  );
}

function Sales({ page }: { page: SellerPageData }) {
  const { orders, invoices, not_invoiced, currency } = page.sales;
  const money = (amount: number) => sellerMoney(amount, currency);
  const row = 'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-tea-border py-3';
  return (
    <Step title="What sold">
      {orders.length === 0 ? <p className={NOTE}>No order has come through Teajia yet.</p> : (
        <>
          <p className="font-display text-ui-22 text-tea-text">{money(not_invoiced)} <span className="font-body text-ui-14 text-tea-text-sec">owed to Teajia, not invoiced yet</span></p>
          <ul aria-label="Orders">
            {orders.map(order => (
              <li key={order.order_number} className={row}>
                <span className="min-w-0">
                  <span className="block font-body text-ui-16 text-tea-text">{order.teas.map(tea => `${tea.quantity > 1 ? `${tea.quantity} × ` : ''}${tea.name}`).join(', ')}</span>
                  <span className="block font-body text-ui-13 text-tea-text-sec">{order.order_number} · {day(order.ordered_at)}</span>
                </span>
                <span className="text-right">
                  <span className="num block text-ui-16 text-tea-text">{money(order.tea_total)}</span>
                  <span className="num block text-ui-13 text-tea-text-sec">{order.refunded > 0 ? `${money(order.refunded)} refunded · ` : ''}{money(order.share)} at {order.rate_percent}%</span>
                </span>
              </li>
            ))}
          </ul>
          {invoices.length > 0 && (
            <ul aria-label="Invoices">
              {invoices.map(invoice => (
                <li key={invoice.invoice_number} className={row}>
                  <span className="font-body text-ui-14 text-tea-text">{monthName(invoice.month)}, invoice {invoice.invoice_number}</span>
                  <span className="num text-ui-14 text-tea-text-sec">{money(invoice.owed)} · {invoice.paid ? 'paid' : 'not paid yet'}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Step>
  );
}
