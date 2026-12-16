import { personalSellerApprovedSql } from './personalSellerApproval';

export const PUBLIC_PRODUCT_BASE_SQL =
  'p.is_public = 1 AND p.shown_in_shop = 1 AND p.personal_offer_withdrawn_at IS NULL';
export const PUBLIC_PRODUCT_DETAIL_STATUS_SQL = "p.status IN ('Active', 'Sold Out')";
/**
 * 1 when the shop's public reader would answer for product `p`, else 0: the
 * same rule as fetchPublicProductsForAccount, so a member's own records link a
 * tea only when its page opens for anyone (a draft or hidden tea gets no link).
 */
export const PUBLIC_PRODUCT_LINK_SQL = `(CASE WHEN p.id IS NOT NULL AND ${PUBLIC_PRODUCT_BASE_SQL} AND ${PUBLIC_PRODUCT_DETAIL_STATUS_SQL}
  AND EXISTS (SELECT 1 FROM accounts shop WHERE shop.id = p.account_id AND shop.status = 'active'
    AND shop.public_enabled = 1 AND ${personalSellerApprovedSql('shop')}) THEN 1 ELSE 0 END)`;
