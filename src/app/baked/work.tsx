import { Layers, Megaphone, Play } from 'lucide-react';
import { cld } from '../lib/cld';
import { CtaLink, PageIntro } from './ui';
import { Folders, type Folder } from './folder';
import { adsBrands, adsMardi1, adsTerminal1, motionReels } from './data';
import { useI18n } from './i18n';
import { CaseGrid, STUDY_COUNT } from './case-studies';

/*
 * All work, as a row of desktop folders in the @areuli.design style. Point
 * at one and it opens, its projects peeking out above (folder.tsx).
 * Below, the projects told in full, marked "full case" rather than relying
 * on the visitor knowing the term "case study".
 */

/** first frame of a Cloudinary video, as a small still */
const still = (mp4: string) => mp4.replace('/video/upload/f_auto,q_auto/', '/video/upload/so_1,w_320,c_limit,f_jpg/').replace(/\.mp4$/, '.jpg');

// macOS-style desktop folders with snake_case names, as on @areuli.design
const FOLDERS: Folder[] = [
  /* Dasturi hidden for now
  { id: 'brand', to: '/projects/dasturi', label: 'brand_design', en: 'Branding', ka: 'ბრენდინგი', countEn: '1 brand', countKa: '1 ბრენდი', color: ['#ffd25e', '#f6c03a', '#e5a91d'],
    thumbs: ['/cases/dasturi/labels/saperavi-gold.jpg', '/cases/dasturi/lineup-1000.jpg', '/cases/dasturi/labels/kisi-bordeaux.jpg'] },
  */
  { id: 'cases', to: '/work/case-studies', label: 'case_studies', en: 'Case studies', ka: 'ქეისები', countEn: `${STUDY_COUNT} cases`, countKa: `${STUDY_COUNT} ქეისი`, icon: Layers, tone: { back: ['#f0ad22', '#d98f0c'], front: ['#ffdf7d', '#ffcb45', '#f9b321'], deep: '#b36c00' },
    thumbs: ['/cases/gv/lounge-1200.jpg', '/cases/fitmeal/picnic-bowl-800.jpg', '/cases/dasturi/lineup-1000.jpg'] },
  { id: 'ads', to: '/work/social-media-ads', label: 'soc_media_ads', en: 'Ads', ka: 'რეკლამა', countEn: `${adsBrands.length} brands`, countKa: `${adsBrands.length} ბრენდი`, icon: Megaphone, tone: { back: ['#2fa65c', '#1b8646'], front: ['#86e3a0', '#4fcb77', '#2fb05c'], deep: '#0b6a35' },
    thumbs: [adsTerminal1, adsBrands[0].items[2].src, adsMardi1].map((s) => cld(s, 240)) },
  { id: 'motion', to: '/work/social-media-motion', label: 'motion', en: 'Motion', ka: 'მოუშენი', countEn: `${motionReels.length} reels`, countKa: `${motionReels.length} რილსი`, icon: Play, tone: { back: ['#f0680f', '#da4d03'], front: ['#ffb27a', '#ff863c', '#fb6417'], deep: '#b03a00' },
    thumbs: motionReels.slice(1, 4).map((r) => still(r.src)) },
];

export function WorkContent() {
  const { tx } = useI18n();

  return (
    <>
      <PageIntro title={tx('Work', 'ნამუშევრები')}>
        {tx('Pick a folder to see what is inside.', 'აირჩიე საქაღალდე და ნახე, რა არის შიგნით.')}
      </PageIntro>

      <section aria-label={tx('Categories', 'კატეგორიები')} className="px-1.5 pt-6">
        <div className="rounded-md bg-[#f2f2f2]">
          <Folders list={FOLDERS} />
        </div>
      </section>

      <section aria-labelledby="full" className="pt-16">
        <h2 id="full" className="px-2 pb-3 text-[14px] text-[#6e6e6e]">{tx('Case studies', 'ქეისები')}</h2>
        <CaseGrid />
        <div className="pt-12 flex justify-center"><CtaLink /></div>
      </section>
    </>
  );
}
