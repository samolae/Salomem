import { SocialCase, type Media, type SocialCaseData } from './social-case';
import { md, cm, cmReels, gt, ar } from './social-media';

/*
 * The social media brands, each told as its own case on the shared
 * template. Copy stays to what the posts themselves show.
 */
const CLD = 'https://res.cloudinary.com/dgfn598qb';
const im = (src: string, w: number, h: number, alt = ''): Media => ({ src, w, h, alt });
const up = (p: string, w: number, h: number, alt = '') => im(`${CLD}/image/upload/f_auto,q_auto/${p}`, w, h, alt);
const film = (p: string, alt = ''): Media => ({
  src: `${CLD}/video/upload/f_auto,q_auto/${p}.mp4`,
  poster: `${CLD}/video/upload/so_1,w_720/${p}.jpg`,
  video: true, w: 9, h: 16, alt,
});
const L = (en: string, ka: string) => ({ en, ka });
const SOCIAL = L('Social media', 'სოციალური მედია');
const ADS = L('Ad design', 'სარეკლამო დიზაინი');
const fact = (k: [string, string], v: [string, string]): [{ en: string; ka: string }, { en: string; ka: string }] => [L(...k), L(...v)];
const CLIENT: [string, string] = ['Client', 'კლიენტი'];
const SECTOR: [string, string] = ['Sector', 'სექტორი'];
const WORK: [string, string] = ['Work', 'სამუშაო'];
const FORMAT: [string, string] = ['Formats', 'ფორმატები'];

/* ── Mardi Holding ────────────────────────────────────────────────── */
export const MARDI: SocialCaseData = {
  path: '/projects/mardi', brand: 'Mardi Holding', handle: 'mardi.holding',
  // Salome is Mardi's graphic designer across its many projects: presentations, sales
  // content, renders and visual direction come first, and the posts this page shows
  // are a small part. The brief leads with the many projects and the international
  // brands and partners, as she asked
  kind: L('Graphic Design', 'გრაფიკული დიზაინი'),
  avatar: `${CLD}/image/upload/f_auto,q_auto/v1773916799/mardi_dzhmgm.webp`,
  tags: [L('Investor presentations', 'ინვესტორების პრეზენტაციები'), L('Sales-oriented content', 'გაყიდვაზე ორიენტირებული კონტენტი'), L('Renders', 'რენდერები'), L('Visual direction', 'ვიზუალური მიმართულება'), SOCIAL, L('AI visuals', 'AI ვიზუალები'), L('Real estate', 'უძრავი ქონება')],
  facts: [fact(CLIENT, ['Mardi Holding', 'მარდი ჰოლდინგი']), fact(['Role', 'როლი'], ['Graphic designer', 'გრაფიკული დიზაინერი']), fact(SECTOR, ['Resort real estate, Batumi', 'საკურორტო უძრავი ქონება, ბათუმი']), fact(WORK, ['Investor presentations, sales-oriented content, renders, visual direction, social media', 'ინვესტორების პრეზენტაციები, გაყიდვაზე ორიენტირებული კონტენტი, რენდერები, ვიზუალური მიმართულება, სოციალური მედია'])],
  seo: { title: 'Mardi Holding | Graphic Design Case Study', description: 'Graphic design across the many projects of Mardi Holding, a resort developer in Batumi with international brands and partners: investor presentations, sales-oriented content, renders and visual direction.', keywords: 'Mardi Holding, Batumi, real estate, graphic design, investor presentations, renders, visual direction, social media, Salome Mosiava' },
  cover: { bg: '#1e3328', reels: [md[1], md[0], md[2]], line: L('Resort living, Batumi', 'საკურორტო ცხოვრება, ბათუმი') },
  brief: L('Mardi Holding develops resort real estate on the Black Sea coast in Batumi: many projects, with international brands and partners. I\u00a0work across these projects as their graphic designer: investor presentations, sales-oriented content, renders and visual direction. Each project is different, the interiors have a distinctive style, and the company’s news is international. Social media, shown on this page, is a small part of the work.', 'მარდი ჰოლდინგი შავი ზღვის სანაპიროზე, ბათუმში, საკურორტო უძრავ ქონებას ავითარებს: ბევრი პროექტი, საერთაშორისო ბრენდებთან და პარტნიორებთან ერთად. ამ პროექტებს შორის გრაფიკულ დიზაინერად ვმუშაობ: ინვესტორების პრეზენტაციები, გაყიდვაზე ორიენტირებული კონტენტი, რენდერები და ვიზუალური მიმართულება. ყველა პროექტი განსხვავებულია, ინტერიერს განსაკუთრებული სტილი აქვს, კომპანიის ამბები კი საერთაშორისოა. სოციალური მედია, რომელიც ამ გვერდზეა, სამუშაოს მცირე ნაწილია.'),
  challenge: L('Sell a place that is partly still being built, and make it feel like a life, not a price per square metre.', 'გაყიდო ადგილი, რომელიც ნაწილობრივ ჯერ შენდება, და ის ცხოვრებად აჩვენო და არა კვადრატული მეტრის ფასად.'),
  strategy: L('On social media: AI-made scenes of the buildings in light and greenery, one short English line each (Resort living, Investment is not just numbers), a calm green frame, and Georgian posts for the holidays.', 'სოციალურ მედიაში: AI-ით შექმნილი სცენები შენობებით სინათლესა და სიმწვანეში, თითოზე ერთი მოკლე ინგლისური ფრაზა (Resort living, Investment is not just numbers), მშვიდი მწვანე ჩარჩო და ქართული პოსტები დღესასწაულებისთვის.'),
  feed: md, pair: [md[3], md[4]], strip: [md[0], md[1], md[2], md[3], md[4]], wallBg: '#1e3328',
};

/* ── Carmall ──────────────────────────────────────────────────────── */
export const CARMALL: SocialCaseData = {
  path: '/projects/carmall', brand: 'Carmall', handle: 'carmall.ge',
  year: '2024',
  avatar: `${CLD}/image/upload/f_auto,q_auto/v1773917412/carmall_m1az2j.webp`,
  tags: [SOCIAL, L('Motion', 'მოუშენი'), ADS],
  facts: [fact(CLIENT, ['Carmall', 'ქარმოლი']), fact(['Year', 'წელი'], ['2024', '2024']), fact(SECTOR, ['Car sales', 'ავტომობილების გაყიდვა']), fact(WORK, ['Posts, reels, motion', 'პოსტები, რილსები, მოუშენი']), fact(FORMAT, ['1:1, 9:16, cover', '1:1, 9:16, ქავერი'])],
  seo: { title: 'Carmall | Social Media Case Study', description: 'Social media for Carmall, a car dealer in Georgia: price-led car posts, warranty and holiday posts, and short motion reels.', keywords: 'Carmall, cars, social media, reels, motion, Georgia, Salome Mosiava' },
  cover: { bg: '#0b1f44', reels: [cmReels[1], cmReels[0], cmReels[3]], line: L('Cars, with a warranty', 'ავტომობილები გარანტიით') },
  brief: L('Carmall sells cars in Georgia. The feed had to move stock, say clearly that every car comes with a warranty, and keep the brand present between offers.', 'ქარმოლი საქართველოში ავტომობილებს ყიდის. ფიდს მანქანები უნდა გაეყიდა, მკაფიოდ ეთქვა, რომ ყველა მანქანას გარანტია აქვს, და ბრენდი შეთავაზებებს შორისაც ჩანდეს.'),
  challenge: L('Car posts all look alike: a car, a price, a phone number. Carmall needed to be recognised before the price was read.', 'მანქანების პოსტები ერთმანეთს ჰგავს: მანქანა, ფასი, ტელეფონი. ქარმოლი ფასის წაკითხვამდე უნდა გეცნო.'),
  strategy: L('The car large, the model name set big behind it, the price in one corner and the same red bar at the foot of every post. Reels carry the motion, and holiday posts keep the night-time, cinematic mood.', 'მანქანა დიდად, მოდელის სახელი უკან დიდი შრიფტით, ფასი ერთ კუთხეში და ერთი და იგივე წითელი ზოლი ყველა პოსტის ბოლოში. მოძრაობას რილსები ატარებს, სადღესასწაულო პოსტები კი ღამის, კინემატოგრაფიულ განწყობას ინარჩუნებს.'),
  // films keep their own tall proportion inside the feed
  feed: [cm[0], cmReels[0], cm[1], cmReels[1], cm[2], cmReels[2], cmReels[3]], pair: [cmReels[2], cm[0]], strip: [cmReels[0], cm[1], cmReels[1], cm[2], cmReels[3], cm[0]], closing: [cm[3]], wallBg: '#0b1f44',
};

/* ── GTCC ─────────────────────────────────────────────────────────── */
export const GTCC: SocialCaseData = {
  path: '/projects/gtcc', brand: 'GTCC', handle: 'gtcc.georgia',
  avatar: `${CLD}/image/upload/f_auto,q_auto/v1773916799/gtcc_sk1wrg.webp`,
  tags: [SOCIAL, L('Event campaign', 'ღონისძიების კამპანია'), L('Motorsport', 'მოტოსპორტი')],
  facts: [fact(CLIENT, ['GTCC', 'GTCC']), fact(SECTOR, ['Motorsport', 'მოტოსპორტი']), fact(WORK, ['Race-week countdown', 'რბოლის კვირის უკუთვლა']), fact(FORMAT, ['4:5', '4:5'])],
  seo: { title: 'GTCC | Social Media Case Study', description: 'A race-week countdown for GTCC and the Setanta Racing Series: one post a day, the number of days left set huge.', keywords: 'GTCC, Racing Series, motorsport, countdown, social media, Georgia, Salome Mosiava' },
  cover: { bg: '#b3121f', reels: [gt[1], gt[0], gt[4]], line: L('5, 4, 3, 2, race day', '5, 4, 3, 2, რბოლის დღე') },
  brief: L('A stage of the Setanta Racing Series. The week before the race, the feed had to build the wait and make the date impossible to miss.', 'Setanta Racing Series-ის ეტაპი. რბოლამდე ერთი კვირით ადრე ფიდს მოლოდინი უნდა აეწია და თარიღი დაუვიწყარი გაეხადა.'),
  challenge: L('Five posts in five days about the same race, each needing a reason to stop and look.', 'ხუთი პოსტი ხუთ დღეში ერთსა და იმავე რბოლაზე, და თითოს ჰქონოდა მიზეზი, რომ შეგაჩეროს.'),
  strategy: L('A countdown. The number of days left fills the post, a different car and colour each day, the date and time always in the same place, and the partners lined up at the foot.', 'უკუთვლა. დარჩენილი დღეების რიცხვი მთელ პოსტს ავსებს, ყოველ დღე სხვა მანქანა და ფერი, თარიღი და დრო ყოველთვის ერთ ადგილას, პარტნიორები კი ქვემოთ, ერთ ხაზზე.'),
  feed: gt, pair: [gt[1], gt[4]], strip: [gt[1], gt[2], gt[3], gt[4], gt[0]], wallBg: '#b3121f',
};

/* ── Arena ────────────────────────────────────────────────────────── */
export const ARENA: SocialCaseData = {
  path: '/projects/arena', brand: 'Arena', handle: 'arena.sports',
  year: '2025',
  avatar: `${CLD}/image/upload/f_auto,q_auto/v1773916799/arena_ydenyt.webp`,
  tags: [SOCIAL, ADS, L('Sport', 'სპორტი')],
  facts: [fact(CLIENT, ['Arena Sports Complex', 'არენა']), fact(['Year', 'წელი'], ['2025', '2025']), fact(SECTOR, ['Sport and leisure', 'სპორტი და დასვენება']), fact(WORK, ['Posts, events, offers', 'პოსტები, ღონისძიებები, შეთავაზებები']), fact(FORMAT, ['4:5, landscape', '4:5, ჰორიზონტალური'])],
  seo: { title: 'Arena Sports Complex | Social Media Case Study', description: 'Social media for Arena Sports Complex: one bold Georgian line and one sport per post, from swimming and squash to bowling and dance.', keywords: 'Arena, sports complex, social media, ad design, Georgia, Salome Mosiava' },
  cover: { bg: '#1557d6', reels: [ar[0], ar[8]], line: L('One place, many sports', 'ერთი ადგილი, ბევრი სპორტი') },
  brief: L('Arena is a sports complex with a pool, courts, a climbing wall, bowling, a shooting range and events. The feed had to show how much is under one roof and bring people in for each of them.', 'არენა სპორტული კომპლექსია აუზით, კორტებით, საცოცი კედლით, ბოულინგით, სასროლეთით და ღონისძიებებით. ფიდს უნდა ეჩვენებინა, რამდენი რამაა ერთ სახურავქვეშ, და ხალხი თითოეულისთვის მოეყვანა.'),
  challenge: L('Many activities, many audiences, one brand. Each post had to speak to its own crowd and still look like Arena.', 'ბევრი აქტივობა, ბევრი აუდიტორია, ერთი ბრენდი. თითო პოსტს თავის აუდიტორიასთან უნდა ელაპარაკა და მაინც არენასავით გამოჩენილიყო.'),
  strategy: L('One sport, one person in motion and one bold Georgian line per post, on the same blue and orange. Events and offers keep the frame, so the feed reads as one place.', 'თითო პოსტზე ერთი სპორტი, ერთი ადამიანი მოძრაობაში და ერთი თამამი ქართული ფრაზა, ერთსა და იმავე ლურჯ და ნარინჯისფერზე. ღონისძიებები და შეთავაზებებიც იმავე ჩარჩოშია, ამიტომ ფიდი ერთ ადგილად იკითხება.'),
  feed: ar, pair: [ar[3], ar[5]], strip: [ar[4], ar[1], ar[6], ar[2], ar[7]], closing: [ar[0], ar[8]], wallBg: '#1557d6',
};

export const MardiCase = () => <SocialCase d={MARDI} />;
export const CarmallCase = () => <SocialCase d={CARMALL} />;
export const GtccCase = () => <SocialCase d={GTCC} />;
export const ArenaCase = () => <SocialCase d={ARENA} />;
