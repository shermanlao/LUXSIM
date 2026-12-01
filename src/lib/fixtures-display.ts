/** Lighting fixture symbols are shown unless the user has hidden them. */
export function showFixturesFromUi(ui: { showFixtures?: boolean } | null | undefined): boolean {
  return ui?.showFixtures !== false;
}
