import React, { useMemo } from 'react';
import { useStepParam } from '../../hooks/useStepParam';
import { useShopPrice } from '../../components/shop/shopPrice';
import { publicProductToInventoryItem } from '../../lib/adapters';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { Helmet } from 'react-helmet-async';
import { useTeaReferenceCatalogue } from '../../wisdom/reference/client';
import '../../wisdom/reference/wisdomDataEager';
import {
  AXIS_INDENT,
  FACT,
  HoldingRow,
  IndexList,
  MEASURE,
  PREVIEW_PAGE,
  PageHead,
  ProseSkeleton,
  SPACE,
  SectionHead,
  WisdomSubNav,
} from './wisdomShared';

const TeaTypeIndexPage: React.FC = () => {
  const { catalogue, products, isLoading, isError } = useTeaReferenceCatalogue();
  const shopPrice = useShopPrice();
  const [show, setShow] = useStepParam('show');
  /* What each type has on sale now: how many teas can be bought, the lowest 50g price, one photo. */
  const onSale = useMemo(() => {
    const items = new Map(products.map(product => [product.id, publicProductToInventoryItem(product)]));
    const out = new Map<string, { count: number; fromUsd: number; photo: string | null; only: string | null }>();
    for (const type of catalogue?.types ?? []) {
      const quotes = type.productIds.flatMap(id => {
        const item = items.get(id);
        const quote = item ? teaPurchaseQuote(item, 50) : null;
        return item && quote ? [{ item, totalUsd: quote.totalUsd }] : [];
      });
      if (!quotes.length) continue;
      const photo = quotes.find(quote => quote.item.image)?.item.image ?? null;
      /* One tea: its own page. Several: the type's page, at its list of them. */
      const only = quotes.length === 1 ? products.find(product => product.id === quotes[0].item.id) : null;
      out.set(type.id, { count: quotes.length, fromUsd: Math.min(...quotes.map(quote => quote.totalUsd)), photo, only: only ? buildPublicProductHref({ id: only.id, slug: only.slug }) : null });
    }
    return out;
  }, [catalogue, products]);
  const shopOnly = show === 'shop' && onSale.size > 0;

  return (
    <article className={PREVIEW_PAGE}>
      <Helmet>
        <title>Tea Types · The Wisdom Base · Teajia</title>
        <meta name="description" content="Tea families and the tea types they contain, connected to Teajia's public catalogue." />
      </Helmet>
      <WisdomSubNav active="types" />
      <div className="mt-7">
        <PageHead kind="Holding" title="Tea Types" note="Families first, then the tea identities they contain." />
      </div>

      {isLoading && !catalogue && <div className={`${SPACE.section} ${AXIS_INDENT}`}><ProseSkeleton /></div>}
      {isError && !catalogue && (
        <p role="status" className={`${FACT} ${MEASURE} ${AXIS_INDENT} ${SPACE.section}`}>
          The cited reference is unavailable. The rest of the Wisdom Base is still ready to browse.
        </p>
      )}

      {catalogue && (
        <>
          <section className={SPACE.section}>
            <SectionHead label="Tea families" count={catalogue.families.length || undefined} />
            <IndexList>
              {catalogue.families.map(family => {
                const children = catalogue.types.filter(type => type.familyId === family.id);
                return (
                  <HoldingRow
                    key={family.id}
                    to={`/wisdom/family/${family.id}`}
                    name={family.name}
                    cells={[children.length ? `${children.length} ${children.length === 1 ? 'type' : 'types'}` : undefined]}
                  />
                );
              })}
            </IndexList>
          </section>
          <section className={SPACE.section}>
            <SectionHead label="Tea types" count={catalogue.types.length || undefined} />
            {onSale.size > 0 && (
              <div data-types-show className="flex flex-wrap gap-x-6 gap-y-1 mb-2">
                {([['', `All ${catalogue.types.length}`], ['shop', `In the shop ${onSale.size}`]] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={shopOnly === (value === 'shop')}
                    onClick={() => setShow(value || null, { refine: true })} // history: refine
                    className={`tap-target font-sans text-ui-11 uppercase tracking-[0.14em] transition-colors hover:text-tea-text ${shopOnly === (value === 'shop') ? 'text-tea-text' : 'text-tea-text-dim'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <IndexList>
              {catalogue.types.filter(type => !shopOnly || onSale.has(type.id)).map(type => {
                const family = catalogue.families.find(entry => entry.id === type.familyId);
                const sale = onSale.get(type.id);
                return (
                  <HoldingRow
                    key={type.id}
                    to={`/wisdom/type/${type.id}`}
                    name={type.name}
                    cells={[family?.name]}
                    shop={sale ? { text: `${sale.count} ${sale.count === 1 ? 'tea' : 'teas'} in the shop, from ${shopPrice.symbolTotal(sale.fromUsd)}`, photo: sale.photo, to: sale.only ?? `/wisdom/type/${type.id}#teas` } : undefined}
                  />
                );
              })}
            </IndexList>
          </section>
        </>
      )}
    </article>
  );
};

export default TeaTypeIndexPage;
