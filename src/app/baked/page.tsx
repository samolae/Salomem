import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { HomeSEO, ServicesSEO, ContactSEO, UxUiSEO, SocialMediaAdsSEO, SocialMediaMotionSEO, SEO } from '../components/seo';
import { useActiveSection } from '../components/active-section-context';
import { BakedShell } from './shell';
import { HomeContent } from './home';
import { useI18n } from './i18n';
import { LOAD, ready, type Part } from './parts';

/*
 * The home page carries none of the other pages' code: each content is its own
 * chunk (parts.ts). On a first visit it is preloaded with the page's HTML and
 * hydrates by itself; between pages the router has fetched it before the page
 * turns, so it is never empty.
 */
type Inner = Exclude<Part, 'home'>;
const LATER = Object.fromEntries(
  (['work', 'cases', 'services', 'contact', 'ads', 'motion'] as Inner[]).map((p) => [p, lazy(() => LOAD[p]().then((c) => ({ default: c })))]),
) as Record<Inner, ComponentType<any>>;

function Content({ part, ...props }: { part: Inner; initialTag?: string }) {
  // chosen once: a chunk that lands later must not swap the page that is already there
  const [C] = useState(() => ready[part] ?? LATER[part]);
  return <Suspense fallback={null}><C {...props} /></Suspense>;
}

const SECTIONS = new Set(['contact', 'services', 'work', 'work/ux-ui', 'work/case-studies', 'work/social-media-ads', 'work/social-media-motion']);

/**
 * Home, the work pages, services and contact. One module so a visit
 * between them never waits on another download.
 */
export function BakedPage() {
  const { bare } = useI18n();
  const { setActiveSection } = useActiveSection();
  const path = bare.replace(/^\/|\/$/g, '');
  const section = SECTIONS.has(path) ? path.replace('work/', '') : 'home';

  useEffect(() => { setActiveSection(section); }, [section, setActiveSection]);

  const [seo, content] =
    section === 'contact' ? [<ContactSEO />, <Content part="contact" />]
    : section === 'services' ? [<ServicesSEO />, <Content part="services" />]
    : section === 'work' ? [<SEO title="Work" description="Salome Mosiava's work by category: UX/UI, branding, social media ads and motion." />, <Content part="work" />]
    : section === 'ux-ui' ? [<UxUiSEO />, <Content part="cases" initialTag="UX/UI" />]
    : section === 'case-studies' ? [<SEO title="Case Studies" description="Branding and campaign case studies by Salome Mosiava, each told as one story: the brief, the idea, the work." />, <Content part="cases" />]
    : section === 'social-media-ads' ? [<SocialMediaAdsSEO />, <Content part="ads" />]
    : section === 'social-media-motion' ? [<SocialMediaMotionSEO />, <Content part="motion" />]
    : [<HomeSEO />, <HomeContent />];

  return (
    <BakedShell>
      {seo}
      <div key={section}>{content}</div>
    </BakedShell>
  );
}
