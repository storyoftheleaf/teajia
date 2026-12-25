# Teajia documentation

Start with the [Pillar](PILLAR.md) to understand the product. Open [Consolidated Direction](CONSOLIDATED_DIRECTION.md) to choose work.

## Where a new piece of information goes

| Kind | Write it when | Its home and life cycle |
|---|---|---|
| Product promise | An owner decision changes who Teajia serves, what connects or who controls something | Update the [Pillar](PILLAR.md) in the change that alters the product. Put the operational detail in its domain contract. |
| Plan | A journey is chosen, or a dependency changes what can happen next | Edit [Direction](CONSOLIDATED_DIRECTION.md). Give the journey an observable finish. For a complex approved change, a scoped implementation brief may hold design detail. Link it from the journey and retire it after delivery. |
| Intake item | A gap, request or idea arrives before its priority is known | Add one sentence to [TODO](../TODO.md). Promote it into a journey, keep it conditional with a trigger, or close it. Capturing a request does not schedule it. |
| Contract or operator guide | More than one implementation depends on a rule, or a person needs a repeatable procedure | Maintain one domain reference. A contract defines permitted behavior. A guide gives the steps and recovery. Change the existing owner document first. |
| Evidence | A release, human journey, incident or experiment yields a result | Record the revision and environment in the release receipt, a dated change in the [changelog](CHANGELOG.md), and actual operator/reader/buyer results in [Launch Validation](LAUNCH_VALIDATION.md). Keep private material in its authorized system. |
| Historical decision | A plan has been replaced and its rationale might matter again | Move any surviving rule or outstanding obligation to the appropriate home above, fix current links and remove the superseded file. Git history retains its dated wording. Historical plans and audit findings confer no build priority. |

## Keep the plan current as part of the work

When a change touches a planned item, reconcile its entry in the same change. If code and tests finish the implementation, remove the build instruction. If publication or a real buyer, host or reader still needs to confirm the result, keep only that outstanding check in its evidence record and link to it from the journey if it still gates the next step. Claim each outcome only when its evidence exists.

When an intake item becomes active, move it into Direction and remove the inbox entry. When a decision changes, replace the outdated rule in its owning document and update its callers. Retire a completed or abandoned brief after carrying forward any unique rule, unresolved obligation or evidence. Check inbound links and executable consumers before deleting it. Use Git history for old wording. If a finding has no bearing on a chosen journey, keep it only if you can name a concrete trigger for reconsideration.

## References by task

- **Bring in a new tea** from its package to the shop. [New tea checklist](agents/NEW-TEA.md)
- **Walk a tea's whole path as Adrian**, with what he cannot see, the redundancies and the simpler path. [Tea path walk](agents/TEA-PATH-WALK.md)
- **Walk what a person does, screen by screen**, and take the playbook's pictures again. [Journey walks](agents/JOURNEY-WALKS.md)
- **Trace one tea** through intake, purchase, Stock and return. [Tea system map](agents/TEA-SYSTEM-MAP.md) · [Curate contract](CURATE_CONSUMER_CONTRACT.md) · [Receiving procedure](PURCHASE_LOGISTICS.md)
- **Hand pieces between AR Create and Teajia**: AR Create keeps and shapes what Adrian shares; Teajia shows it, in his own view until he bumps it up. [AR Create handoff](agents/AR-CREATE-CONTENT-MACHINE.md)
- **Work with roles, accounts and money.** [Members and access](MEMBERS_AND_ACCESS_GUIDE.md) · [Architecture](ARCHITECTURE.md) · [Money rules](claude/money.md) · [Agent permissions](claude/mcp.md)
- **Operate a shop.** [Daily workflows](STORE_OPERATOR_DAILY_WORKFLOWS.md) · [Opening stock](OPENING_STOCK_CSV_GUIDE.md) · [Australia operator guide](AUSTRALIA_LAUNCH_PLAYBOOK.md)
- **Edit or publish.** [Contributor editor](CONTRIBUTOR_EDITOR.md) · [AR Create handoff](AR_CREATE_TEA_LINK_CONTRACT.md) · [Tea Wisdom](TEA_WISDOM_BASE.md) · [How a tea is told](TEA_LADDERS.md)
- **Change a screen or ship a release.** [Shared components](COMPONENTS.md) · [Homepage search text](HOMEPAGE_SEARCH_TEXT.md) · [Being found, switched off](claude/search.md) · [Design system](DESIGN_SYSTEM.md) · [Design tokens summary](../DESIGN.md) · [Colour rules](COLOR_RULES.md) · [Speed](claude/speed.md) · [Testing](claude/testing.md) · [Verified releases](VERIFIED_RELEASES.md)
- **Find where a file belongs.** [Where things live](STRUCTURE.md)
- **Recover an older decision.** [Historical plans and source material](plans/README.md) · [Dated audits](audits/) · [Supplier intake records](intake/)
