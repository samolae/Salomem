/*
 * Client and employer websites, so a reader (and a search engine or AI
 * assistant) can check a claim on the spot. Keyed by the name exactly as the
 * pages print it, in English and Georgian. Only addresses confirmed to belong
 * to that company are listed; a name without an entry stays plain text.
 *
 * rel has no "noreferrer" on purpose: the client sees samole.ge in their
 * own analytics as the source of the visit.
 */
import { OutArrow } from '../components/arrows';

const SITES: Record<string, string> = {
  'Gagua Clinic': 'https://gaguaclinic.ge',
  'გაგუას კლინიკა': 'https://gaguaclinic.ge',
  Scope: 'https://scope.ge',
  'Mardi Holding': 'https://mardi.ge',
  'მარდი ჰოლდინგი': 'https://mardi.ge',
  AURUM: 'https://aurum.ge',
  UniLab: 'https://unilab.iliauni.edu.ge',
  'Unilab / Ilia State Uni.': 'https://unilab.iliauni.edu.ge',
  'TBC Tech School': 'https://tbcbank.ge/en/tbc-education/tech-school',
};

export function clientSite(name: string): string | undefined {
  return SITES[name];
}

const CLIENT_LABELS = new Set(['Client', 'კლიენტი']);

/** The name as a link to the company's site when it is known, else plain text */
export function ClientName({ name, className }: { name: string; className?: string }) {
  const href = SITES[name];
  if (!href) return <>{name}</>;
  // the last word and the arrow never part: on a narrow phone the arrow used to stand on a line of its own
  const cut = name.lastIndexOf(' ') + 1;
  const line = 'underline decoration-1 underline-offset-[3px] decoration-current/30 group-hover:decoration-current transition-colors';
  return (
    <a href={href} target="_blank" rel="noopener" className={`group ${className ?? ''}`}>
      {/* underline on the name only, so the arrow sits clear of it */}
      {cut > 0 && <span className={line}>{name.slice(0, cut)}</span>}
      <span className="whitespace-nowrap"><span className={line}>{name.slice(cut)}</span><OutArrow className="ml-[0.3em]" /></span>
      <span className="sr-only"> (opens the {name} website)</span>
    </a>
  );
}

/** For fact rows: links the value only when the row is the client */
export function FactValue({ label, value }: { label: string; value: string }) {
  return CLIENT_LABELS.has(label) ? <ClientName name={value} /> : <>{value}</>;
}
