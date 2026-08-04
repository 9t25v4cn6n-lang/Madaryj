/**
 * Presentation data only. Replace this object with the application's source-data mapping.
 * The component contains no narrator-specific layout coordinates except optional map pins.
 */
export default {
  name: 'قبيصة بن ذؤيب بن حلحلة',
  kunya: 'أبو إسحاق، ويقال: أبو سعيد',
  status: 'له رؤية',
  death: { fromAH: 86, toAH: 89, label: '٨٦–٨٩ هـ' },
  tabaqah: { number: 2, label: 'كبار التابعين' },
  grade: { key: 'saduq', label: 'صدوق' },
  geography: {
    origin: 'المدينة المنورة',
    primaryAssociation: 'دمشق',
    // "image" reproduces the approved design most closely. Supply a generated map asset per narrator.
    // "pins" uses the same base image and draws labels/pins from data.
    mode: 'image',
    imageUrl: './assets/map-placeholder.png',
    pins: [
      { label: 'دمشق', x: 50, y: 16 },
      { label: 'المدينة المنورة', x: 52, y: 76 }
    ]
  },
  relations: {
    teacher: { eyebrow: 'من شيوخه', name: 'عكرمة مولى ابن عباس' },
    student: { eyebrow: 'من تلاميذه', name: 'زيد بن ثابت' }
  },
  memorableFact: 'مدني الأصل، سكن الشام، وروى عن أهل المدينة، كثيراً من الصحابة.',
  timeline: {
    // Visual labels are configurable because the approved mock-up uses a focused contextual scale.
    labels: [
      { label: '٥٠ هـ', position: 8 },
      { label: '٩٠ هـ', position: 28 },
      { label: '٩٥ هـ', position: 47 },
      { label: '١١٠ هـ', position: 69 },
      { label: '١٣٥ هـ', position: 91 }
    ],
    rangeStart: 41,
    rangeEnd: 53
  }
};
