// Your place (Adrian, 2026-12-13, look A of round 4): after someone says yes
// to pour at a gathering, Your Table opens with it, then the one next thing
// worth doing, each with why. The rows come one after another as each
// becomes useful (a tea first, then who they are); nothing is counted,
// nothing says "finish your profile". Selling is not asked here (Adrian,
// 2026-12-15: "many of the people might not even have tea businesses or want
// to sell their tea"): it is a door a person opens on a tea of their own. Plan:
// todo/plans/pour-invite-and-your-place.md, slice 3.
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import type { MyPouring } from '../../../lib/hostingApi';
import { clockWords } from '../../../lib/tableWords';
import { ADD_CHEST_TEA_PATH } from '../../../lib/teaChestTypes';
import { buildTeaMasterReadiness, type PersonReadinessInput, type TeaMasterStepId } from '../../readiness/teaMasterReadiness';
import { usePersonReadiness } from '../../readiness/usePersonReadiness';
import { POURINGS_KEY, PouringTeas } from './PouringTeas';
import { LedgerBlock, LedgerGo, LedgerRow, LedgerTile, dayMark, dayWords } from './ledgerParts';

export type PlaceStep = { id: 'tea' | 'you'; title: string; why: string; to: string };

/** The steps still worth doing, in order; the first is the one offered now. Who they are is read from the shared readiness list, so this and Your Table's setup never disagree. */
export function placeSteps({ hasTea, person }: { hasTea: boolean; person: PersonReadinessInput }): PlaceStep[] {
  const { steps } = buildTeaMasterReadiness({ person, shop: null });
  const open = (id: TeaMasterStepId) => steps.find(step => step.id === id && !step.done);
  const identity = open('identity');
  return [
    ...(hasTea ? [] : [{ id: 'tea' as const, title: 'Add a tea you’ll pour', why: 'It goes in your Tea Chest, and guests will see what you poured. A name is enough to begin.', to: ADD_CHEST_TEA_PATH }]),
    ...(identity ? [{ id: 'you' as const, title: 'Your name and a line about you', why: 'So guests know who is pouring.', to: identity.route }] : []),
  ];
}

/** "Sat 20 Dec · there 3:00 to 6:00 · Sayan" */
export function pouringMeta(pouring: MyPouring): string {
  const hours = pouring.arrive_from && pouring.arrive_until ? `there ${clockWords(pouring.arrive_from)} to ${clockWords(pouring.arrive_until)}` : null;
  return [dayWords(pouring.event_date, pouring.timezone), hours, pouring.area].filter(Boolean).join(' · ');
}

export function YourPlace({ signedIn, hasTea }: { signedIn: boolean; hasTea: boolean }) {
  const pourings = useQuery({ queryKey: POURINGS_KEY, queryFn: () => api.tables.myPourings(), enabled: signedIn, staleTime: 60_000, retry: false });
  const list = pourings.data?.pourings ?? [];
  const person = usePersonReadiness(signedIn && list.length > 0);
  if (list.length === 0) return null;
  const steps = person.isLoaded ? placeSteps({ hasTea, person }) : [];
  return (
    <LedgerBlock id="your-place" label="Your place" line="Your teas and the tables you pour at.">
      <ul className="m-0 list-none p-0">
        {list.map(pouring => {
          const path = `/event/${encodeURIComponent(pouring.slug)}`;
          return (
            <React.Fragment key={pouring.slug}>
            <LedgerRow testId="your-place-pouring"
              tile={<LedgerTile mark={dayMark(pouring.event_date, pouring.timezone)} />}
              title={`You’re pouring at ${pouring.title}`}
              meta={pouringMeta(pouring)}
              to={path}
              end={<LedgerGo to={path}>Open</LedgerGo>} />
            <PouringTeas pouring={pouring} />
            </React.Fragment>
          );
        })}
        {steps.map((step, index) => (
          <LedgerRow key={step.id} testId={`your-place-${step.id}`} under
            tile={<LedgerTile small mark={[index === 0 ? '+' : '·']} />}
            title={step.title}
            note={step.why}
            to={step.to}
            end={index === 0 ? <LedgerGo to={step.to} gold>Begin</LedgerGo> : undefined} />
        ))}
      </ul>
    </LedgerBlock>
  );
}
