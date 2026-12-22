type DemoNote = { title: string; content: string }

/**
 * Example notes from everyday life (friends, study, reading, a trip, a home project). The question
 * pre-filled in the welcome search (`onboarding.step_aha_example`: a present for Léa) finds its answer
 * in the first one, which never uses the word « present ». No emoji, no exclamation marks.
 */
const DEMO_NOTES: Record<string, DemoNote[]> = {
  fr: [
    {
      title: 'Déjeuner avec Léa',
      content: `<h2>Déjeuner avec Léa</h2>
<p>Léa fête ses trente ans le 14 mars. Elle rêve de s'essayer à la poterie depuis des mois, et il y a un atelier à deux rues de chez elle.</p>
<ul>
  <li>Elle n'a plus de place pour des livres, elle préfère les moments aux objets</li>
  <li>Je lui ai promis la recette du gâteau au citron</li>
  <li>Se revoir avant la fin du mois, plutôt un jeudi soir</li>
</ul>`,
    },
    {
      title: 'Cours de biologie : la photosynthèse',
      content: `<h2>Cours de biologie : la photosynthèse</h2>
<p>Les plantes fabriquent du glucose à partir d'eau, de dioxyde de carbone et de lumière. Elles rejettent du dioxygène.</p>
<ul>
  <li>Lieu : les chloroplastes, grâce à la chlorophylle</li>
  <li>Phase claire : la lumière est captée, l'eau est décomposée</li>
  <li>Cycle de Calvin : le dioxyde de carbone devient du sucre</li>
</ul>
<p>À revoir avant le contrôle : la différence entre les deux phases.</p>`,
    },
    {
      title: 'Lecture : apprendre et retenir',
      content: `<h2>Lecture : apprendre et retenir</h2>
<ul>
  <li>Se poser des questions sur un texte aide plus à le retenir que le relire</li>
  <li>Plusieurs séances courtes valent mieux qu'une longue la veille</li>
  <li>Expliquer une idée avec ses propres mots montre ce qu'on n'a pas compris</li>
</ul>
<p>À essayer sur le cours de biologie.</p>`,
    },
    {
      title: 'Week-end à Lisbonne',
      content: `<h2>Week-end à Lisbonne</h2>
<ul>
  <li>Samedi : l'Alfama à pied le matin, coucher de soleil au Miradouro da Senhora do Monte</li>
  <li>Dimanche : Belém, la tour et les pastéis de nata</li>
  <li>Prévoir de bonnes chaussures, les rues montent beaucoup</li>
</ul>
<p>Il reste à réserver le train pour l'aéroport et l'hôtel.</p>`,
    },
    {
      title: 'Refaire la cuisine',
      content: `<h2>Refaire la cuisine</h2>
<p>Budget : 6 000 € au maximum, électroménager compris.</p>
<ul>
  <li>Garder les meubles du bas, changer les façades et le plan de travail</li>
  <li>Demander deux devis avant la fin du mois</li>
  <li>Encore à décider : plaque à induction ou gaz</li>
</ul>`,
    },
  ],
  en: [
    {
      title: 'Lunch with Léa',
      content: `<h2>Lunch with Léa</h2>
<p>Léa turns thirty on 14 March. She has been dreaming of trying pottery for months, and there is a studio two streets from her place.</p>
<ul>
  <li>She has no room left for books, and prefers experiences to objects</li>
  <li>I promised her the lemon cake recipe</li>
  <li>Meet again before the end of the month, ideally on a Thursday evening</li>
</ul>`,
    },
    {
      title: 'Biology class: photosynthesis',
      content: `<h2>Biology class: photosynthesis</h2>
<p>Plants make glucose from water, carbon dioxide and light. They release oxygen.</p>
<ul>
  <li>Where: in the chloroplasts, thanks to chlorophyll</li>
  <li>Light reactions: light is captured, water is split</li>
  <li>Calvin cycle: carbon dioxide becomes sugar</li>
</ul>
<p>To review before the test: the difference between the two stages.</p>`,
    },
    {
      title: 'Reading: learning and remembering',
      content: `<h2>Reading: learning and remembering</h2>
<ul>
  <li>Asking yourself questions about a text helps you remember it more than rereading it</li>
  <li>Several short sessions beat one long one the night before</li>
  <li>Explaining an idea in your own words shows what you have not understood</li>
</ul>
<p>Try this on the biology class.</p>`,
    },
    {
      title: 'Weekend in Lisbon',
      content: `<h2>Weekend in Lisbon</h2>
<ul>
  <li>Saturday: Alfama on foot in the morning, sunset at Miradouro da Senhora do Monte</li>
  <li>Sunday: Belém, the tower and the pastéis de nata</li>
  <li>Bring good shoes, the streets are steep</li>
</ul>
<p>Still to book: the train to the airport and the hotel.</p>`,
    },
    {
      title: 'Redoing the kitchen',
      content: `<h2>Redoing the kitchen</h2>
<p>Budget: 6,000 EUR at most, appliances included.</p>
<ul>
  <li>Keep the lower units, change the doors and the worktop</li>
  <li>Ask for two quotes before the end of the month</li>
  <li>Still to decide: induction or gas hob</li>
</ul>`,
    },
  ],
  fa: [
    {
      title: 'ناهار با Léa',
      content: `<h2>ناهار با Léa</h2>
<p>Léa روز ۱۴ مارس سی‌ساله می‌شود. ماه‌هاست آرزو دارد سفالگری را امتحان کند و کارگاهی دو خیابان آن‌طرف‌تر از خانه‌اش هست.</p>
<ul>
  <li>دیگر جایی برای کتاب ندارد و تجربه را به وسیله ترجیح می‌دهد</li>
  <li>قول دادم دستور کیک لیمویی را برایش بفرستم</li>
  <li>دیدار دوباره پیش از پایان ماه، ترجیحاً پنج‌شنبه شب</li>
</ul>`,
    },
    {
      title: 'درس زیست‌شناسی: فتوسنتز',
      content: `<h2>درس زیست‌شناسی: فتوسنتز</h2>
<p>گیاهان با آب، کربن دی‌اکسید و نور، گلوکز می‌سازند و اکسیژن آزاد می‌کنند.</p>
<ul>
  <li>محل: کلروپلاست‌ها، به کمک کلروفیل</li>
  <li>واکنش‌های نوری: نور جذب و آب تجزیه می‌شود</li>
  <li>چرخه کالوین: کربن دی‌اکسید به قند تبدیل می‌شود</li>
</ul>
<p>مرور پیش از امتحان: تفاوت این دو مرحله.</p>`,
    },
    {
      title: 'مطالعه: یاد گرفتن و به خاطر سپردن',
      content: `<h2>مطالعه: یاد گرفتن و به خاطر سپردن</h2>
<ul>
  <li>پرسیدن سؤال از خود درباره یک متن، بیشتر از دوباره خواندن به یادسپاری کمک می‌کند</li>
  <li>چند نوبت کوتاه بهتر از یک نوبت طولانی در شب امتحان است</li>
  <li>توضیح یک فکر با کلمات خودمان نشان می‌دهد چه چیزی را نفهمیده‌ایم</li>
</ul>
<p>روی درس زیست‌شناسی امتحان شود.</p>`,
    },
    {
      title: 'آخر هفته در لیسبون',
      content: `<h2>آخر هفته در لیسبون</h2>
<ul>
  <li>شنبه: صبح پیاده‌روی در آلفاما، غروب آفتاب در Miradouro da Senhora do Monte</li>
  <li>یکشنبه: بلم، برج و شیرینی pastéis de nata</li>
  <li>کفش مناسب بردارم، خیابان‌ها شیب زیادی دارند</li>
</ul>
<p>هنوز باید رزرو شود: قطار فرودگاه و هتل.</p>`,
    },
    {
      title: 'بازسازی آشپزخانه',
      content: `<h2>بازسازی آشپزخانه</h2>
<p>بودجه: حداکثر ۶٬۰۰۰ یورو، همراه با لوازم برقی.</p>
<ul>
  <li>کابینت‌های پایین بمانند، درها و صفحه کابینت عوض شوند</li>
  <li>گرفتن دو پیشنهاد قیمت پیش از پایان ماه</li>
  <li>هنوز باید تصمیم بگیرم: اجاق القایی یا گازی</li>
</ul>`,
    },
  ],
}

export function getDemoNotes(locale: string): DemoNote[] {
  return DEMO_NOTES[locale.split('-')[0].toLowerCase()] ?? DEMO_NOTES.en
}
