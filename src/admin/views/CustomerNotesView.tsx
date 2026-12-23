import { PageTop } from '../../components/shared/PageTop';
import { CustomerNotesReview } from '../components/CustomerNotesReview';

export default function CustomerNotesView() {
  return (
    <section className="mx-auto w-full max-w-prose px-4 pb-6 lg:px-6">
      <PageTop room title="Guest notes" line="Approve guest excerpts, then choose where each appears." />
      <div>
        <CustomerNotesReview />
      </div>
    </section>
  );
}
