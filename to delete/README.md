# To delete

Unused shadcn/ui components from the original Figma Make export. Nothing in
`src/` imports them. Kept here until Salome confirms they can be deleted.

`sitemap.xml`: the old hand-written sitemap from `public/`. The build now
writes `dist/sitemap.xml` from `PRERENDER_PATHS` (scripts/prerender.mjs), so
this copy is no longer used.

`terminal-case.tsx`: Terminal as a case study (its page, its card on the case
grid and its routes), taken off the site on 2026-11-30. Terminal stays in the
Social media ads gallery. The file says where each piece goes if the case is
put back. Kept here until Salome confirms it can be deleted.
