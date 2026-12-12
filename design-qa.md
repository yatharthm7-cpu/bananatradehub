# Circular navigation and text reveal QA

Source visual truth: `C:/Users/admin/AppData/Local/Temp/codex-clipboard-ba6ec729-d923-4b81-abfd-1b166a44312b.png` (open circular navigation) and `C:/Users/admin/AppData/Local/Temp/codex-clipboard-a9619ee6-06c1-42b0-b6d3-e608c41c35ae.png` (trigger).

Implementation: `http://127.0.0.1:3098/#market`, browser-rendered in the in-app browser on 2026-11-06. Implementation screenshots were returned directly in the browser tool output; the browser did not expose a screenshot file path.

Comparison state: open menu, dark theme, anonymous visitor. Source includes surrounding gallery/browser chrome. Comparison is confined to the circular navigation control. The reference circle is approximately 525 pixels across within a 1909 × 572 capture. Implementation circle is 480 CSS pixels on the 704 × 668 desktop preview and 358 CSS pixels on a 390 × 844 mobile preview. Compare circular proportions and item spacing rather than gallery chrome. Browser screenshots were viewed at the returned density; geometry was checked in CSS pixels.

## Findings and comparison history

- Initial mobile keyboard check found that Tab from the final close control could leave the page focus. Added explicit first/last Tab wrapping. Post-fix browser check confirmed forward Tab returns to Marketplace, reverse Tab returns to Close navigation, and focus stays inside the dialog.
- No remaining actionable P0/P1/P2 findings in the checked states.

## Fidelity surfaces

- Typography: readable icon labels, consistent existing Segoe UI/system font, 13px desktop and 12px mobile labels. Labels are actual marketplace destinations rather than the reference's unrelated news/sports sections.
- Spacing/layout: circular outline, perimeter links, central round close button, and dimmed background follow the reference. Circle scales to the viewport without cutting off controls. Five public destinations are evenly distributed. Admin adds a sixth destination for authorized users.
- Colors/tokens: black/grey surface retained. Purple/pink accents intentionally follow the existing BananaSMP brand. The active destination and center close control use these accents.
- Images/icons: official BananaSMP branding remains in the site. Lucide line icons supply navigation symbols. No gallery chrome, stock photos, or unrelated logos were copied.
- Content: Marketplace, Browse, My trades, Trading guide, and Post a listing use real existing routes/actions. Discord remains the only sign-in method. The source demo's portfolio copy and email destination are excluded.

## Interaction evidence

- Trigger opens a modal with correct accessible name and expanded state.
- Real Trading guide link closes the menu and opens `/#guide`.
- Arrow keys move between circular destinations.
- Escape and backdrop click dismiss the menu and return focus to Explore.
- Background scrolling is locked while open and restored after dismissal.
- Mobile screenshot confirms all five destinations and the close control fit.
- Two reveal wrappers render the hero and browse headings. After animation, computed content opacity is 1 and covers are scaled to 0.
- Reduced-motion fallback reviewed in component/CSS: animations are skipped/cancelled and text remains visible. OS motion settings were not changed during QA.
- Browser console error check returned no errors.
- TypeScript/Vercel asset build passed. Existing test suite: 36 passed.

## Test gaps

- The authenticated admin-only menu item was reviewed in code and type-checked; no real admin session was used for this UI check.
- Screenshot comparison uses the supplied reference and in-app browser captures. No pixel-diff score is claimed.

final result: passed
