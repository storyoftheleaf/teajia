import type React from 'react';
import {
  AlertTriangle,
  Archive,
  CheckSquare,
  
  Droplets,
  EyeOff,
  FlaskConical,
  Globe,
  PackageX,
} from 'lucide-react';
import { TeaCup } from '../../../components/TeaCupIcon';
import type { BulkEditField, ColDef, InventoryViewConfig } from './types';
import { INVENTORY_TEA_TYPES, NON_TEA_TYPES } from '../../../wisdom';

export const VIEW_ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  AlertTriangle,
  EyeOff,
  CheckSquare,
  FlaskConical,
  Archive,
  TeaCup,
  Globe,
  Droplets,
  PackageX,
};

export const VIEW_FILTER_LABELS: Record<string, string> = {
  All: 'All',
  Working: 'Working',
  ForSale: 'Selling',
  Alerts: 'Alerts',
  Unpublished: 'Hidden',
  Unverified: 'Verify',
  Samples: 'Samples',
  Personal: 'Personal',
  Archived: 'Archived',
  SoldOut: 'Sold',
  Untasted: 'Untasted',
  Tasted: 'Tasted',
  HasWriting: 'Has writing',
  NeedsWriting: 'Needs writing',
  HasProductTasting: 'Has tasting profile',
  NeedsProductTasting: 'Needs tasting profile',
  NeedsDevelopment: 'Needs development',
  ToTaste: 'To taste',
  Reorder: 'Reorder',
  LowStock: 'Low stock',
  MissingLocation: 'Missing location',
};

export const TEA_COLUMN_DEFS = [
  { key: 'productName', label: 'Product', defaultWidth: 'w-[28%]', alwaysVisible: true },
  // Narrow: a kind is one or two short words (Adrian, 2026-12-18).
  { key: 'type', label: 'Type', defaultWidth: 'w-[9%]' },
  { key: 'year', label: 'Year', defaultWidth: 'w-[7%]' },
  { key: 'originRegion', label: 'Origin', defaultWidth: 'w-[13%]' },
  { key: 'stockGrams', label: 'Stock', defaultWidth: 'w-[7%]' },
  { key: 'verified', label: 'Verified', defaultWidth: 'w-[7%]' },
  { key: 'costAmount', label: 'Cost', defaultWidth: 'w-[8%]' },
  { key: 'costPerGramUSD', label: 'Cost/g', defaultWidth: 'w-[8%]' },
  // Freight, in USD per kilo, the way Adrian quotes it. On the list rather
  // than only inside the edit panel because it is part of what a tea cost and
  // it used to be invisible: unentered rates priced at nothing while the
  // panel showed a number that was never stored.
  { key: 'shippingRatePerKg', label: 'Ship $/kg', defaultWidth: 'w-[8%]' },
  { key: 'pricePerGramUSD', label: 'Retail', defaultWidth: 'w-[8%]' },
  { key: 'vendor', label: 'Source', defaultWidth: 'w-[12%]' },
  { key: 'form', label: 'Leaf', defaultWidth: 'w-[10%]' },
] as const satisfies readonly ColDef[];

// On a phone the default All view scrolls sideways, so column ORDER is what the
// eye meets first as it swipes. Adrian's priority for that first read:
// Product (pinned) → Year → Type → Stock → Cost → Source → Origin. This order is
// applied ONLY to the mobile swipe table for the All view; desktop keeps the
// TEA_COLUMN_DEFS order above. Keys not listed here fall back to their natural
// position after these.
export const MOBILE_TEA_ALL_ORDER: readonly string[] = [
  'productName', 'stockGrams', 'pricePerGramUSD', 'type', 'costAmount', 'vendor', 'originRegion', 'form', 'year',
];

export const TEAWARE_COLUMN_DEFS = [
  { key: 'productName', label: 'Product', defaultWidth: 'w-[28%]', alwaysVisible: true },
  { key: 'teawareCategory', label: 'Category', defaultWidth: 'w-[12%]' },
  { key: 'material', label: 'Material', defaultWidth: 'w-[14%]' },
  { key: 'capacityMl', label: 'Capacity', defaultWidth: 'w-[10%]' },
  { key: 'quantityUnits', label: 'Units', defaultWidth: 'w-[8%]' },
  { key: 'verified', label: 'Verified', defaultWidth: 'w-[7%]' },
  { key: 'costAmount', label: 'Cost', defaultWidth: 'w-[10%]' },
  { key: 'pricePerGramUSD', label: 'Retail', defaultWidth: 'w-[8%]' },
] as const satisfies readonly ColDef[];

/** The two groupings offered beside the filters, in this order. Stage left
 *  them when the tabs and the Show words took its place (Adrian, 2026-12-23). */
export const STOCK_GROUP_SWITCH = [
  { value: 'vendor', label: 'Supplier' },
  { value: 'type', label: 'Type' },
] as const;

/** 'stage' is the Published / Ready / Incoming / Needs preparation / Archived
 *  groups; 'none' is one flat list. Stock opens on 'vendor'. */
export const GROUPBY_OPTIONS = [
  { value: 'vendor', label: 'Supplier' },
  { value: 'type', label: 'Type' },
  { value: 'stage', label: 'Stage' },
  { value: 'none', label: 'None' },
  { value: 'status', label: 'Status' },
  { value: 'originCountry', label: 'Origin Country' },
  { value: 'ownerUserId', label: 'Owner' }, // stock spine step 2, group by whose stock it is
] as const;

export const DEFAULT_TEA_VIEWS: InventoryViewConfig[] = [
  {
    id: 'default-all',
    name: 'All',
    icon: null,
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'costAmount', 'pricePerGramUSD', 'vendor', 'form'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'All',
    groupBy: null,
  },
  {
    id: 'default-forsale',
    name: 'Working',
    icon: 'Globe',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'pricePerGramUSD'],
    sortConfig: [{ key: 'stockGrams', direction: 'asc' }],
    filterType: 'Working',
    groupBy: null,
  },
  {
    id: 'default-low-stock',
    name: 'Needs development',
    icon: 'AlertTriangle',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'costAmount', 'pricePerGramUSD'],
    sortConfig: [{ key: 'stockGrams', direction: 'asc' }],
    filterType: 'NeedsDevelopment',
    groupBy: null,
  },
  {
    id: 'default-to-taste',
    name: 'To taste',
    icon: 'Droplets',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'vendor'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'ToTaste',
    groupBy: null,
  },
  {
    id: 'default-reorder',
    name: 'Reorder',
    icon: 'PackageX',
    columns: ['productName', 'type', 'stockGrams', 'vendor', 'costAmount'],
    sortConfig: [{ key: 'stockGrams', direction: 'asc' }],
    filterType: 'Reorder',
    groupBy: null,
  },
  {
    id: 'default-low-stock-action',
    name: 'Low stock',
    icon: 'AlertTriangle',
    columns: ['productName', 'type', 'stockGrams', 'lowStockThreshold', 'vendor'],
    sortConfig: [{ key: 'stockGrams', direction: 'asc' }],
    filterType: 'LowStock',
    groupBy: null,
  },
  {
    id: 'default-missing-location',
    name: 'Missing location',
    icon: 'Archive',
    columns: ['productName', 'type', 'stockGrams', 'vendor'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'MissingLocation',
    groupBy: null,
  },
  {
    id: 'default-unpublished',
    name: 'Hidden',
    icon: 'EyeOff',
    columns: ['productName', 'type', 'stockGrams', 'pricePerGramUSD'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'Unpublished',
    groupBy: null,
  },
  {
    id: 'default-stock-check',
    name: 'Verify',
    icon: 'CheckSquare',
    columns: ['productName', 'type', 'stockGrams', 'verified'],
    sortConfig: [{ key: 'stockGrams', direction: 'asc' }],
    filterType: 'Unverified',
    groupBy: null,
  },
  {
    id: 'default-samples',
    name: 'Samples',
    icon: 'FlaskConical',
    // Same columns as All: Samples is a view of the one table, not its own layout.
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'costAmount', 'pricePerGramUSD', 'vendor', 'form'],
    sortConfig: [{ key: 'year', direction: 'desc' }],
    filterType: 'Samples',
    groupBy: null,
  },
  {
    id: 'default-personal',
    name: 'Personal',
    icon: 'TeaCup',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'costAmount'],
    sortConfig: [{ key: 'year', direction: 'desc' }],
    filterType: 'Personal',
    groupBy: null,
  },
  {
    id: 'default-untasted',
    name: 'Untasted',
    icon: 'Droplets',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'pricePerGramUSD'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'Untasted',
    groupBy: null,
  },
  {
    id: 'default-tasted',
    name: 'Tasted',
    icon: 'Droplets',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'pricePerGramUSD'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'Tasted',
    groupBy: null,
  },
  {
    id: 'default-needs-writing',
    name: 'Needs writing',
    icon: 'AlertTriangle',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'vendor'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'NeedsWriting',
    groupBy: null,
  },
  {
    id: 'default-has-writing',
    name: 'Has writing',
    icon: 'CheckSquare',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'vendor'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'HasWriting',
    groupBy: null,
  },
  {
    id: 'default-needs-tasting-profile',
    name: 'Needs tasting profile',
    icon: 'FlaskConical',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'vendor'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'NeedsProductTasting',
    groupBy: null,
  },
  {
    id: 'default-archived',
    name: 'Archived',
    icon: 'Archive',
    columns: ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'costAmount'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'Archived',
    groupBy: null,
  },
  {
    id: 'default-soldout',
    name: 'Sold',
    icon: 'PackageX',
    columns: ['productName', 'type', 'year', 'originRegion', 'vendor', 'pricePerGramUSD'],
    sortConfig: [{ key: 'type', direction: 'asc' }],
    filterType: 'SoldOut',
    groupBy: null,
  },
];

export const DEFAULT_TEAWARE_VIEWS: InventoryViewConfig[] = [
  {
    id: 'default-teaware-all',
    name: 'All',
    columns: ['productName', 'teawareCategory', 'material', 'capacityMl', 'quantityUnits', 'costAmount', 'pricePerGramUSD'],
    sortConfig: [{ key: 'teawareCategory', direction: 'asc' }],
    filterType: 'All',
    groupBy: null,
  },
  {
    id: 'default-teaware-working',
    name: 'Working',
    icon: 'Globe',
    columns: ['productName', 'teawareCategory', 'material', 'quantityUnits', 'costAmount', 'pricePerGramUSD'],
    sortConfig: [{ key: 'teawareCategory', direction: 'asc' }],
    filterType: 'Working',
    groupBy: null,
  },
  {
    id: 'default-teaware-samples',
    name: 'Samples',
    icon: 'FlaskConical',
    columns: ['productName', 'teawareCategory', 'material', 'quantityUnits', 'costAmount'],
    sortConfig: [{ key: 'teawareCategory', direction: 'asc' }],
    filterType: 'Samples',
    groupBy: null,
  },
  {
    id: 'default-teaware-personal',
    name: 'Personal',
    icon: 'TeaCup',
    columns: ['productName', 'teawareCategory', 'material', 'quantityUnits', 'costAmount'],
    sortConfig: [{ key: 'teawareCategory', direction: 'asc' }],
    filterType: 'Personal',
    groupBy: null,
  },
  {
    id: 'default-teaware-reorder',
    name: 'Reorder',
    icon: 'PackageX',
    columns: ['productName', 'teawareCategory', 'material', 'quantityUnits', 'costAmount'],
    sortConfig: [{ key: 'quantityUnits', direction: 'asc' }],
    filterType: 'Reorder',
    groupBy: null,
  },
  {
    id: 'default-teaware-low-stock',
    name: 'Low stock',
    icon: 'AlertTriangle',
    columns: ['productName', 'teawareCategory', 'material', 'quantityUnits'],
    sortConfig: [{ key: 'quantityUnits', direction: 'asc' }],
    filterType: 'LowStock',
    groupBy: null,
  },
  {
    id: 'default-teaware-missing-location',
    name: 'Missing location',
    icon: 'Archive',
    columns: ['productName', 'teawareCategory', 'material', 'quantityUnits'],
    sortConfig: [{ key: 'teawareCategory', direction: 'asc' }],
    filterType: 'MissingLocation',
    groupBy: null,
  },
  {
    id: 'default-teaware-unpublished',
    name: 'Hidden',
    columns: ['productName', 'teawareCategory', 'material', 'costAmount', 'pricePerGramUSD'],
    sortConfig: [{ key: 'teawareCategory', direction: 'asc' }],
    filterType: 'Unpublished',
    groupBy: null,
  },
  {
    id: 'default-teaware-archived',
    name: 'Archived',
    columns: ['productName', 'teawareCategory', 'material', 'costAmount', 'pricePerGramUSD'],
    sortConfig: [{ key: 'teawareCategory', direction: 'asc' }],
    filterType: 'Archived',
    groupBy: null,
  },
];

// Teaware/Misc are not tea types, so they're composed on top of the shared
// wisdom vocabulary rather than redeclared. See docs/TEA_WISDOM_BASE.md.
export const TYPE_OPTIONS = [...INVENTORY_TEA_TYPES, ...NON_TEA_TYPES] as const;

export const BULK_EDIT_FIELDS: readonly BulkEditField[] = [
  { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Archived', 'Sold Out', 'Draft'] },
  { key: 'isPublic', label: 'Public', type: 'boolean' },
  { key: 'isFeatured', label: 'Featured', type: 'boolean' },
  { key: 'isPersonal', label: 'Personal', type: 'boolean' },
  { key: 'canReorder', label: 'Can Reorder', type: 'boolean' },
];
