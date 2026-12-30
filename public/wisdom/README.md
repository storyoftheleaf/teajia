# Teajia Tea Wisdom Base, open dataset

## What this is

A public export of Teajia's tea wisdom base: 110 cultivars with
breeding lineage and descriptions, 208 growing regions,
10 producers, 55 marks, 10 styles,
22 teas known only by the name they were given,
316 tea varieties, and the controlled vocabulary that ties
them together (25 terms across type, form, season and
storage). Field-level support is published through 1
research source records and 1 citations. This is the
account-agnostic layer behind teajia.com, true
regardless of who stocks or sells a tea. It is not a product catalog, a shop
export, or Adrian's own tasting notes.

## The standard

This is not everything. The goal is to be everything. If you know something
that isn't here, send it to hello@teajia.com.

## License

CC BY 4.0. See LICENSE.txt. Adrian's own tea write-ups and tasting notes are
not included in this dataset and remain his.

## Citation

Teajia Tea Wisdom Base (teajia.com), version 1.0.0, generated
2026-12-30, CC BY 4.0.

## Files

- `index.json`: **start here.** A contents page listing every holding, its
  size, where to fetch it, and every id it contains. Read this first and you
  never have to guess what exists or download something to find out.
- `tea-wisdom.json`: everything in one file, with a `meta` block carrying
  the version, a record count per holding, and the generation date. Roughly
  700 records. Compressed in transit, so it costs far less than its
  size on disk suggests.
- One file per record, at the same address as its human page with `.json`
  added: `cultivar/{id}.json`, `region/{id}.json`, `variety/{id}.json`,
  `producer/{id}.json`, `mark/{id}.json`, `style/{id}.json`,
  `named/{id}.json`. 731 of them. Asking about one plant should not
  mean downloading every plant.
- `tea-wisdom-*.csv`: flat, one file per holding, for spreadsheet tools.
- `LICENSE.txt`

The JSON bundle also includes `researchSources`, `citations`, and
`potentialProfiles`. A citation supports only the listed entry fields. It
does not certify an entire publisher or every field on an entry. Internal trust
classifications, private evidence references, and verification state are never
included.

## Which file do I want

| You want | Fetch |
|---|---|
| To know what exists | `index.json` |
| One specific thing | `cultivar/rou-gui.json` |
| Everything, once | `tea-wisdom.json` |
| A spreadsheet | `tea-wisdom-cultivars.csv` |

Every record file carries its own `holding`, `license` and `source`, so a
record stays attributable after it has been copied somewhere else.

## Schema

### cultivars

| Field | Meaning |
|---|---|
| id | Stable slug, unique |
| name | English name |
| chineseName | Chinese name, when recorded |
| altNames | Other spellings, semicolon-separated in CSV |
| originCountry, originRegion | Where the cultivar was developed |
| developedYear | Year of development, when recorded |
| parentage | Breeding lineage, e.g. "TRES-2022 x Tainung #80" |
| description, plantType, environment, processing, oxidation, roasting, versatility | Prose fields, drafted from research |
| distribution, expressions, sensory | Nested detail (JSON file only: growing distribution, named expressions, sensory notes) |
| authorshipRung | `drafted`, `reviewed`, or `authored`. See below. |

### regions

| Field | Meaning |
|---|---|
| id | Stable slug, unique |
| name | Region name |
| country | Country |
| province | Province or prefecture, when the name alone is ambiguous |
| altitude, climate | Growing conditions, when recorded |
| description | Qualified place or trade context, when cited |

### research provenance

| Field | Meaning |
|---|---|
| researchSources | Public bibliographic metadata for cited works and pages |
| citations | Entry id, exact supported fields, source ids, and any qualification |
| potentialProfiles | Taxonomy-valid potential character at the cited entry scope |

### teaVarieties

| Field | Meaning |
|---|---|
| id | Stable slug, unique (type and name combined) |
| type | One of the controlled tea types |
| name | Variety name |
| chineseName | Chinese name, when recorded |
| altNames | Other spellings, semicolon-separated in CSV |
| region | Typical origin, when recorded |

### vocabulary

| Field | Meaning |
|---|---|
| axis | Type, Form, Season, or Storage |
| value | The controlled word itself |

## Authorship rungs

Every cultivar entry carries one of three rungs, stated plainly rather than
hidden:

- `drafted`: published, sourced, not yet read by a human. This is the
  default, and covers nearly everything in this release.
- `reviewed`: read and corrected by a human, with a date.
- `authored`: written in a human's own words.

Check `authorshipRung` on a cultivar record before treating its description
as verified. An unreviewed entry is not wrong, only unverified.
