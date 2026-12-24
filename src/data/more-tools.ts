// "More free tools" —— 兄弟站 aivista.app 上已上线的免费工具（不重复造页面，直接外链到原页面）
// 和 codetiny 已有的同名工具（date-calculator / qr-code-generator / password-generator / barcode-generator /
// image-converter / keyboard-tester / placeholder-generator / compress-image）不在这里列，导航走站内原生页。
export type MoreTool = { slug: string; name: string; blurb: string };
export type MoreGroup = { id: string; label: string; note: string; tools: MoreTool[] };

export const MORE_BASE = 'https://aivista.app/tools';
export const moreToolUrl = (slug: string) => `${MORE_BASE}/${slug}/`;

export const MORE_GROUPS: MoreGroup[] = [
  {
    id: 'pdf',
    label: 'PDF & Documents',
    note: 'Merge, split, compress, convert and OCR PDFs in the browser.',
    tools: [
      { slug: 'pdf-merge', name: 'PDF Merge & Split', blurb: 'Merge PDFs in any order, split by page ranges or extract pages.' },
      { slug: 'pdf-split', name: 'Split PDF / Extract Pages', blurb: 'Extract selected pages or split every N pages into separate files.' },
      { slug: 'compress-pdf', name: 'Compress PDF', blurb: 'Shrink a PDF toward a target size, e.g. 200 KB or 1 MB.' },
      { slug: 'pdf-to-jpg', name: 'PDF to JPG', blurb: 'Turn every PDF page into a JPG or PNG image.' },
      { slug: 'jpg-to-pdf', name: 'JPG to PDF', blurb: 'Combine JPG, PNG or WebP images into one A4 or Letter PDF.' },
      { slug: 'scan-to-pdf', name: 'Scan to PDF', blurb: 'Turn phone photos of documents into a clean, straight PDF.' },
      { slug: 'pdf-organize', name: 'PDF Organizer', blurb: 'Reorder, rotate and delete PDF pages in your browser.' },
      { slug: 'extract-images-from-pdf', name: 'Extract Images from PDF', blurb: 'Save every embedded picture from a PDF at full quality.' },
      { slug: 'ocr-pdf', name: 'OCR PDF', blurb: 'Make a scanned PDF searchable and copyable.' },
      { slug: 'image-ocr', name: 'Image to Text (OCR)', blurb: 'Extract text from screenshots, scans and photos.' },
      { slug: 'invoice-generator', name: 'Invoice Generator', blurb: 'Invoices with logo, line items, tax, discount and PDF download.' },
      { slug: 'subtitle-converter', name: 'Subtitle Converter', blurb: 'Convert between SRT, VTT, ASS and TXT subtitles.' },
    ],
  },
  {
    id: 'media',
    label: 'Images & Media',
    note: 'Photos, audio and screen capture — processed on your device.',
    tools: [
      { slug: 'heic-to-jpg', name: 'HEIC to JPG', blurb: 'Batch convert iPhone HEIC/HEIF photos to JPG, no upload.' },
      { slug: 'duplicate-photo-finder', name: 'Duplicate Photo Finder', blurb: 'Find exact and near-duplicate photos on your device.' },
      { slug: 'video-to-gif', name: 'Video to GIF', blurb: 'Turn a clip of any MP4, WebM or MOV into a GIF.' },
      { slug: 'collage-maker', name: 'Photo Collage Maker', blurb: 'Combine 2–9 photos into grid collages.' },
      { slug: 'meme-generator', name: 'Meme Generator', blurb: 'Add top and bottom Impact text to any photo.' },
      { slug: 'avatar-maker', name: 'Pixel Avatar Maker', blurb: 'Deterministic 8-bit pixel avatar from any name or seed.' },
      { slug: 'wallpaper-generator', name: 'Wallpaper Generator', blurb: 'Abstract gradient wallpapers for phone and desktop.' },
      { slug: 'screen-recorder', name: 'Screen Recorder', blurb: 'Record your screen, tab or window — no watermark.' },
      { slug: 'audio-converter', name: 'Audio Converter', blurb: 'Convert MP3, M4A, OGG or FLAC to WAV with trim and gain.' },
      { slug: 'audio-speed-changer', name: 'Audio Speed Changer', blurb: 'Speed up or slow down audio while keeping the pitch.' },
      { slug: 'guitar-tuner', name: 'Guitar Tuner', blurb: 'Tune your guitar in the browser with your microphone.' },
    ],
  },
  {
    id: 'calc',
    label: 'Calculators & Money',
    note: 'Loans, bills, pay, health and travel numbers with the maths shown.',
    tools: [
      { slug: 'mortgage-calculator', name: 'Mortgage Calculator', blurb: 'Monthly payment, taxes, insurance and amortization.' },
      { slug: 'compound-interest-calculator', name: 'Compound Interest & ROI', blurb: 'Future value with monthly contributions and compounding.' },
      { slug: 'vat-calculator', name: 'VAT Calculator', blurb: 'Add or remove VAT with country presets.' },
      { slug: 'currency-converter', name: 'Currency Converter', blurb: 'Live ECB rates for 30+ currencies with a 30-day chart.' },
      { slug: 'salary-calculator', name: 'Take-Home Pay Calculator', blurb: 'Net pay per year, month, week and hour.' },
      { slug: 'tip-calculator', name: 'Tip Calculator', blurb: 'Work out the tip, total and split per person.' },
      { slug: 'split-bill', name: 'Split Bill Calculator', blurb: 'Split trip, dinner or rent costs and settle up.' },
      { slug: 'rent-split', name: 'Rent Split Calculator', blurb: 'Split rent fairly by income.' },
      { slug: 'fuel-calculator', name: 'Fuel & Freight Cost Calculator', blurb: 'Trip fuel cost from distance, efficiency and price.' },
      { slug: 'rental-property-roi', name: 'Rental Property ROI', blurb: 'Cash flow, cap rate and cash-on-cash return.' },
      { slug: 'airbnb-price-calculator', name: 'Airbnb Price Calculator', blurb: 'See the true nightly cost after fees.' },
      { slug: 'bmi-calculator', name: 'BMI Calculator', blurb: 'BMI category, BMR, TDEE and daily protein target.' },
      { slug: 'tdee-calculator', name: 'TDEE Calculator', blurb: 'Daily calorie needs and a deficit plan.' },
      { slug: 'marathon-pace-calculator', name: 'Marathon Pace Calculator', blurb: 'Splits, finish time and goal pace per km or mile.' },
      { slug: 'gpa-calculator', name: 'GPA Calculator', blurb: 'Weighted GPA on the 4.0 scale from letter grades.' },
      { slug: 'offer-comparison', name: 'Job Offer Comparison', blurb: 'Compare two offers on total pay and hourly value.' },
    ],
  },
  {
    id: 'device',
    label: 'Device Tests',
    note: 'Check your camera, microphone, speakers and screen in seconds.',
    tools: [
      { slug: 'webcam-test', name: 'Webcam Test', blurb: 'Live preview, resolution and frame rate check.' },
      { slug: 'mic-test', name: 'Microphone Test', blurb: 'Live level meter and recording test.' },
      { slug: 'speaker-test', name: 'Speaker Test', blurb: 'Play left, right or both to check audio.' },
      { slug: 'dead-pixel-test', name: 'Dead Pixel Test', blurb: 'Full-screen colour test for dead or stuck pixels.' },
    ],
  },
  {
    id: 'life',
    label: 'Work, Study & Life',
    note: 'Notes, study aids, trackers and small makers — no account needed.',
    tools: [
      { slug: 'notes-app', name: 'Notes App', blurb: 'Unlimited local notes with no account.' },
      { slug: 'flashcards', name: 'Spaced Repetition Flashcards', blurb: 'Study with spaced repetition — no account, no ads.' },
      { slug: 'mind-map-maker', name: 'Mind Map Maker', blurb: 'Keyboard-first mind maps with PNG export.' },
      { slug: 'reading-tracker', name: 'Reading Tracker', blurb: 'Track books, pages and your yearly goal.' },
      { slug: 'subscription-tracker', name: 'Subscription Tracker', blurb: 'Monthly and yearly recurring costs in one list.' },
      { slug: 'job-application-tracker', name: 'Job Application Tracker', blurb: 'Track application status, dates and follow-ups.' },
      { slug: 'food-diary', name: 'Food Diary', blurb: 'Ad-free calorie and macro tracker.' },
      { slug: 'schedule-maker', name: 'Work Schedule Maker', blurb: 'Weekly shift grid with auto-rotation and CSV export.' },
      { slug: 'certificate-maker', name: 'Certificate Maker', blurb: 'Achievement and completion certificates in 3 designs.' },
      { slug: 'invitation-maker', name: 'Invitation Maker', blurb: 'Party, birthday and wedding invitations in 4 themes.' },
      { slug: 'long-tail-keyword-generator', name: 'Long-Tail Keyword Generator', blurb: '100+ question and buyer-intent keyword ideas.' },
      { slug: 'gpx-analyzer', name: 'GPX Analyzer', blurb: 'Distance, elevation gain and hiking time from a GPX track.' },
    ],
  },
];

export const MORE_TOOLS: MoreTool[] = MORE_GROUPS.flatMap((g) => g.tools);