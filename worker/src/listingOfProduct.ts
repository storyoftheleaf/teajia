/**
 * Picks the shop listing that mirrors a product. Binds one value: the product's id.
 *
 * A listing made with its product is called `list_<product id>`. One made by
 * carrying another shop's tea has an id of its own and points back through
 * `legacy_product_id`, so matching on the name alone leaves its grams and its
 * Sold Out behind.
 */
export const LISTING_OF_PRODUCT = `id IN (
  SELECT pl.id FROM products lp JOIN product_listings pl
    ON pl.account_id = lp.account_id AND (pl.legacy_product_id = lp.id OR pl.id = 'list_' || lp.id)
   WHERE lp.id = ?)`;
