/** The list a lazy Manage screen consumes on mount. Detail views own their reads. */
export function adminListDemand(pathname: string, search: string) {
  const path = pathname.replace(/\/$/, '');
  if (path === '/admin/events' || path === '/admin/tasting-events/new') return 'events';
  if (path === '/admin/people') {
    const tab = new URLSearchParams(search).get('tab');
    if (!tab || tab === 'customers' || tab === 'sources' || tab === 'tags') return 'customers';
  }
  return null;
}
