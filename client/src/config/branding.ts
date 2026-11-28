export const appBrand = {
  name: 'gymfitkhata',
  displayName: 'GymFitKhata',
  description: 'GymFitKhata membership and fee management',
  pageTitle: 'GymFitKhata — Gym administration',
} as const;

export function applyBrandMetadata(): void {
  document.title = appBrand.pageTitle;
  document.querySelector<HTMLMetaElement>('meta[name="description"]')
    ?.setAttribute('content', appBrand.description);
}
