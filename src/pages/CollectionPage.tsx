import React from 'react';
import { ReceivedCards } from '../components/account/ReceivedCards';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MyCollection } from '../components/AccountPanel/MyCollection';
import type { InventoryItem } from '../types';
import { PersonalTeaLinks } from '../components/account/PersonalTeaLinks';
import { SharedCollectionsSection } from './SharedCollectionsPage';

export default function CollectionPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  if (params.get('card')) return (
    <div className="page-column pt-6 pb-nav-gap-lg">
      <ReceivedCards />
    </div>
  );
  return (
    <div className="page-column pb-nav-gap-lg">
      <MyCollection
        onBack={() => navigate(-1)}
        onViewItem={(item: InventoryItem) => navigate(`/shop/product/${item.id}`)}
      />
      <ReceivedCards />
      {/* Remember holds everything kept: teas you favourited, and collections
          someone shared with you (their own tile until 2026-09-29). */}
      <div className="mt-12">
        <SharedCollectionsSection embedded />
      </div>
      <PersonalTeaLinks current="favorites" />
    </div>
  );
}
