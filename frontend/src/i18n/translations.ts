import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppLanguage, ContributionRecord } from '../types';

const STORAGE_KEY = 'djf_portal_lang';

export const TRANSLATIONS = {
  en: {
    // Language Switcher
    langEnglish: 'EN',
    langTelugu: 'తెలుగు',

    // Navigation
    navOverview: 'Overview',
    navFundOverview: 'Fund Overview',
    navBatches: 'Batches',
    navBatchDetails: 'Batch Details',
    navExpenses: 'Expenses',
    navExpenseLog: 'Expense Log',
    navLedger: 'Committee Ledger',
    navEntry: 'Entry',
    navAdminEntry: 'Admin Entry',
    navReports: 'Reports',
    navApprovals: 'Admin Approvals',
    navPortalAccess: 'Portal Access',
    navCommitteeLogin: 'Committee Login',
    navPublicOverview: 'Public Overview',
    navFundTransparency: 'Fund Transparency',
    navCommitteeAdmin: 'Committee & Admin',
    publicAlumnusView: 'Public Alumnus View',
    signInForCommittee: 'Sign in for Committee Access',
    adminRoleShort: 'Admin (Treasurer Mode)',
    committeeRoleShort: 'Committee Member',

    // Header Actions
    exportExcel: 'Export Excel',
    pdfReport: 'PDF Report',

    // KPI Cards
    kpiMemberships: 'Memberships (₹1,000/ea)',
    kpiAlumniPaid: 'Alumni Paid',
    kpiDonations: 'Event Donations',
    kpiContributions: 'Contributions',
    kpiExpenses: 'Total Expenses',
    kpiBillsLogged: 'Bills Logged',
    kpiNetBalance: 'Net Balance in Hand',
    kpiVerifiedReserve: 'Verified Reserve',

    // Target Goal & Countdown
    fundraisingGoal: 'Fundraising Target Goal',
    ofTarget: 'of',
    contributeUpiQr: 'Contribute via UPI QR',
    remainingToGoal: 'remaining to reach celebration target',
    goalAchieved: 'Fundraising target goal achieved!',
    helpline: 'Helpline',
    daysToGo: 'Days to Go',
    tomorrow: 'Tomorrow',
    eventToday: 'Event Today!',
    celebrationCompleted: 'Celebration Completed',

    // Analytics
    fundAnalytics: 'Fund Analytics',
    top10thBatches: 'Top 10th Batches',
    expenseBreakdown: 'Expense Breakdown',
    topContributingBatches: 'Top Contributing 10th Batches',
    tapBarForDetails: 'Tap bar for details',
    expenseByCategory: 'Expense Breakdown by Category',
    bills: 'Bills',
    spent: 'Spent',

    // Completed Works Gallery (View Mode)
    workGalleryTitle: 'Completed Works & Event Progress',
    workGallerySubtitle: 'Verified on-ground milestones & preparation photos',
    postWorkUpdate: 'Post Work Update',
    workPhotosCount: 'Photos',
    completedOn: 'Completed on',
    postedBy: 'Posted by',
    tapPhotoToEnlarge: 'Tap any photo to enlarge',
    noWorkUpdates: 'No completed work updates have been posted yet.',
    allWorks: 'All Updates',
    viewAllPhotos: 'View Photos',

    // Donor Recognition Wall
    donorWallTitle: 'Donor Recognition Wall',
    donorWallSubtitle: 'Honoring generous Diamond Jubilee patrons & sponsors',
    tierAll: 'All Tiers',
    tierDiamond: 'Diamond Patron',
    tierGold: 'Gold Sponsor',
    tierSilver: 'Silver Supporter',
    tierDiamondRange: '₹50,000+',
    tierGoldRange: '₹25,000+',
    tierSilverRange: '₹10,000+',
    anonymousDonor: 'Anonymous Well-Wisher',
    anonymousPublicBadge: 'Anonymous Publicly',
    noTierDonors: 'No donors in this tier yet. Contributions of ₹10,000+ appear automatically here.',
    totalDonated: 'Total Contributed',

    // Batch Coordinators Directory
    captainsTitle: 'Batch Coordinators (10th Batch Captains)',
    captainsSubtitle: 'Reach your batch captain directly for queries & reunion coordination',
    captainsSearchPlaceholder: 'Search captain name or 10th batch (e.g. 2002)...',
    addCaptain: 'Add Captain',
    call: 'Call',
    whatsApp: 'WhatsApp',
    noCaptains: 'No batch coordinators matched your search.',

    // Leaderboard & Search
    leaderboardTitle: 'Batch-Wise Leaderboard',
    topBatches: 'Top Batches',
    batchesCount: 'Batches',
    searchPlaceholderPublic: 'Search name, phone, batch, or amount (e.g. 25000)...',
    searchPlaceholderStaff: 'Search name, phone, batch, amount (e.g. 25000), or UTR...',
    matchingContributions: 'Matching Contributions',
    matchedPublic: 'Matched across name, phone, batch & amount',
    matchedStaff: 'Matched across name, phone, batch, amount & UTR',
    noMatchingContributions: 'No individual contributions matched',
    noMatchingBatch: 'No matching 10th batch found. Try searching e.g. 2002-2003, Priya, 9845, or 25000.',
    batchLabel: 'Batch',
    members: 'Members',
    memberships: 'Memberships',
    donations: 'Donations',
    combined: 'Combined',
    receipt: 'Receipt',

    // Batch Detail Screen
    batchDetailsSuffix: 'Batch Details',
    tenthGradBatch: '10th Graduation Batch',
    rankLabel: 'Rank',
    totalCollected: 'Total Collected',
    goalLabel: 'Goal',
    remaining: 'remaining',
    batchGoalAchieved: 'Batch goal achieved!',
    filterAll: 'All',
    filterMembership: 'Membership ₹1,000',
    filterDonation: 'Event Donation',
    verified: 'Verified',
    copySummary: 'Copy Summary',

    // Receipt & UPI Modals
    officialReceiptTitle: 'Official Contribution Receipt',
    receiptNumber: 'Receipt #',
    alumnus: 'Alumnus',
    tenthBatch: '10th Batch',
    phone: 'Phone',
    modeAndDate: 'Mode & Date',
    date: 'Date',
    utrRefId: 'UTR / Ref ID',
    downloadPng: 'Download PNG',
    preparing: 'Preparing...',
    shareWhatsApp: 'Share on WhatsApp',
    copyText: 'Copy Text',
    done: 'Done',
    upiModalTitle: 'Official Fund UPI & Bank',
    selectQrAmount: 'Select QR Amount',
    anyAmount: 'Any ₹',
    copy: 'Copy',
    upiInstructions:
      'Scan using Google Pay, PhonePe, Paytm, or BHIM. Share your payment screenshot with your batch committee member so they can auto-verify your UTR receipt.',
    directBankTransfer: 'Direct Bank Transfer (NEFT / IMPS)',
    committeeHelpline: 'Committee Helpline',
  },
  te: {
    // Language Switcher
    langEnglish: 'EN',
    langTelugu: 'తెలుగు',

    // Navigation
    navOverview: 'అవలోకనం',
    navFundOverview: 'నిధి అవలోకనం',
    navBatches: 'బ్యాచ్‌లు',
    navBatchDetails: 'బ్యాచ్ వివరాలు',
    navExpenses: 'ఖర్చులు',
    navExpenseLog: 'ఖర్చుల పట్టిక',
    navLedger: 'కమిటీ లెడ్జర్',
    navEntry: 'నమోదు',
    navAdminEntry: 'కమిటీ నమోదు',
    navReports: 'నివేదికలు',
    navApprovals: 'అడ్మిన్ ఆమోదాలు',
    navPortalAccess: 'పోర్టల్ లాగిన్',
    navCommitteeLogin: 'కమిటీ లాగిన్',
    navPublicOverview: 'ప్రజా అవలోకనం',
    navFundTransparency: 'నిధి పారదర్శకత',
    navCommitteeAdmin: 'కమిటీ & అడ్మిన్',
    publicAlumnusView: 'పూర్వ విద్యార్థి వీక్షణ',
    signInForCommittee: 'కమిటీ లాగిన్ కోసం ఇక్కడ నొక్కండి',
    adminRoleShort: 'అడ్మిన్ (కోశాధికారి)',
    committeeRoleShort: 'కమిటీ సభ్యుడు',

    // Header Actions
    exportExcel: 'ఎక్సెల్',
    pdfReport: 'పీడీఎఫ్',

    // KPI Cards
    kpiMemberships: 'సభ్యత్వాలు (₹1,000/ఒకరికి)',
    kpiAlumniPaid: 'మంది చెల్లించారు',
    kpiDonations: 'కార్యక్రమ విరాళాలు',
    kpiContributions: 'విరాళాలు',
    kpiExpenses: 'మొత్తం ఖర్చులు',
    kpiBillsLogged: 'బిల్లులు నమోదయ్యాయి',
    kpiNetBalance: 'ప్రస్తుత నికర నిల్వ',
    kpiVerifiedReserve: 'ధృవీకరించబడిన నిధి',

    // Target Goal & Countdown
    fundraisingGoal: 'నిధి సేకరణ లక్ష్యం',
    ofTarget: 'లక్ష్యం:',
    contributeUpiQr: 'UPI QR ద్వారా విరాళం',
    remainingToGoal: 'లక్ష్యం చేరుకోవడానికి ఇంకా అవసరం',
    goalAchieved: 'నిధి సేకరణ లక్ష్యం పూర్తయింది!',
    helpline: 'హెల్ప్‌లైన్',
    daysToGo: 'రోజులు మిగిలి ఉన్నాయి',
    tomorrow: 'రేపు కార్యక్రమం',
    eventToday: 'ఈరోజే వేడుక!',
    celebrationCompleted: 'వేడుక పూర్తయింది',

    // Analytics
    fundAnalytics: 'నిధి విశ్లేషణ',
    top10thBatches: 'అగ్ర 10వ తరగతి బ్యాచ్‌లు',
    expenseBreakdown: 'ఖర్చుల వివరాలు',
    topContributingBatches: 'అత్యధిక విరాళాలిచ్చిన బ్యాచ్‌లు',
    tapBarForDetails: 'వివరాలకు బార్‌పై నొక్కండి',
    expenseByCategory: 'విభాగాల వారీగా ఖర్చులు',
    bills: 'బిల్లులు',
    spent: 'ఖర్చు',

    // Completed Works Gallery (View Mode)
    workGalleryTitle: 'పూర్తయిన పనులు & వేడుక సన్నాహాలు',
    workGallerySubtitle: 'పాఠశాలలో పూర్తయిన పనుల ఫోటోలు మరియు తేదీ వివరాలు',
    postWorkUpdate: 'పని ఫోటో అప్‌లోడ్',
    workPhotosCount: 'ఫోటోలు',
    completedOn: 'పూర్తయిన తేదీ',
    postedBy: 'నమోదు చేసినవారు',
    tapPhotoToEnlarge: 'పెద్దగా చూడటానికి ఫోటోపై నొక్కండి',
    noWorkUpdates: 'ఇంకా పూర్తయిన పనుల ఫోటోలు నమోదు కాలేదు.',
    allWorks: 'అన్ని అప్‌డేట్‌లు',
    viewAllPhotos: 'ఫోటోలు చూడండి',

    // Donor Recognition Wall
    donorWallTitle: 'దాతల గౌరవ ఫలకం',
    donorWallSubtitle: 'వజ్రోత్సవ వేడుకకు ఉదారంగా సహకరించిన దాతలకు అభినందనలు',
    tierAll: 'అన్ని శ్రేణులు',
    tierDiamond: 'డైమండ్ పోషకులు',
    tierGold: 'గోల్డ్ స్పాన్సర్లు',
    tierSilver: 'సిల్వర్ మద్దతుదారులు',
    tierDiamondRange: '₹50,000+',
    tierGoldRange: '₹25,000+',
    tierSilverRange: '₹10,000+',
    anonymousDonor: 'అజ్ఞాత దాత (శ్రేయోభిలాషి)',
    anonymousPublicBadge: 'పేరు గోప్యంగా ఉంచబడింది',
    noTierDonors: 'ఈ శ్రేణిలో ఇంకా దాతలు లేరు. ₹10,000+ విరాళాలు స్వయంచాలకంగా ఇక్కడ కనిపిస్తాయి.',
    totalDonated: 'మొత్తం విరాళం',

    // Batch Coordinators Directory
    captainsTitle: 'బ్యాచ్ కోఆర్డినేటర్లు (10వ తరగతి కెప్టెన్లు)',
    captainsSubtitle: 'సందేహాలు మరియు సమన్వయం కోసం మీ బ్యాచ్ కెప్టెన్‌ను సంప్రదించండి',
    captainsSearchPlaceholder: 'కెప్టెన్ పేరు లేదా 10వ బ్యాచ్ వెతకండి (ఉదా: 2002)...',
    addCaptain: 'కెప్టెన్ చేర్చండి',
    call: 'కాల్',
    whatsApp: 'వాట్సాప్',
    noCaptains: 'మీ శోధనకు సరిపోయే బ్యాచ్ కోఆర్డినేటర్లు లేరు.',

    // Leaderboard & Search
    leaderboardTitle: 'బ్యాచ్ వారీగా పట్టిక',
    topBatches: 'అగ్ర బ్యాచ్‌లు',
    batchesCount: 'బ్యాచ్‌లు',
    searchPlaceholderPublic: 'పేరు, ఫోన్, బ్యాచ్ లేదా మొత్తం (ఉదా: 25000) వెతకండి...',
    searchPlaceholderStaff: 'పేరు, ఫోన్, బ్యాచ్, మొత్తం లేదా UTR వెతకండి...',
    matchingContributions: 'సరిపోలిన విరాళాలు',
    matchedPublic: 'పేరు, ఫోన్, బ్యాచ్ & మొత్తం ఆధారంగా',
    matchedStaff: 'పేరు, ఫోన్, బ్యాచ్, మొత్తం & UTR ఆధారంగా',
    noMatchingContributions: 'సరిపోలిన విరాళాలు లేవు:',
    noMatchingBatch: 'సరిపోయే 10వ తరగతి బ్యాచ్ కనుగొనబడలేదు.',
    batchLabel: 'బ్యాచ్',
    members: 'సభ్యులు',
    memberships: 'సభ్యత్వాలు',
    donations: 'విరాళాలు',
    combined: 'మొత్తం',
    receipt: 'రశీదు',

    // Batch Detail Screen
    batchDetailsSuffix: 'బ్యాచ్ వివరాలు',
    tenthGradBatch: '10వ తరగతి బ్యాచ్',
    rankLabel: 'ర్యాంక్',
    totalCollected: 'మొత్తం సేకరణ',
    goalLabel: 'లక్ష్యం',
    remaining: 'మిగిలింది',
    batchGoalAchieved: 'బ్యాచ్ లక్ష్యం పూర్తయింది!',
    filterAll: 'అన్నీ',
    filterMembership: 'సభ్యత్వం ₹1,000',
    filterDonation: 'విరాళం',
    verified: 'ధృవీకరించబడింది',
    copySummary: 'సారాంశం కాపీ',

    // Receipt & UPI Modals
    officialReceiptTitle: 'అధికారిక విరాళ రశీదు',
    receiptNumber: 'రశీదు #',
    alumnus: 'పూర్వ విద్యార్థి',
    tenthBatch: '10వ బ్యాచ్',
    phone: 'ఫోన్ నంబర్',
    modeAndDate: 'విధానం & తేదీ',
    date: 'తేదీ',
    utrRefId: 'UTR / రిఫరెన్స్ ID',
    downloadPng: 'PNG డౌన్‌లోడ్',
    preparing: 'సిద్ధమవుతోంది...',
    shareWhatsApp: 'వాట్సాప్‌లో షేర్',
    copyText: 'టెక్స్ట్ కాపీ',
    done: 'పూర్తయింది',
    upiModalTitle: 'అధికారిక నిధి UPI & బ్యాంక్',
    selectQrAmount: 'QR మొత్తం ఎంచుకోండి',
    anyAmount: 'ఏదైనా ₹',
    copy: 'కాపీ',
    upiInstructions:
      'Google Pay, PhonePe, Paytm లేదా BHIM తో స్కాన్ చేయండి. చెల్లింపు స్క్రీన్‌షాట్‌ను మీ బ్యాచ్ కమిటీ సభ్యుడికి పంపండి.',
    directBankTransfer: 'నేరుగా బ్యాంక్ బదిలీ (NEFT / IMPS)',
    committeeHelpline: 'కమిటీ హెల్ప్‌లైన్',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'te' ? 'te' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors in restricted iframes
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === 'te' ? 'te' : 'en';
  }, [language]);

  const t = useCallback(
    (key: TranslationKey): string => TRANSLATIONS[language][key] ?? TRANSLATIONS.en[key],
    [language]
  );

  return React.createElement(
    LanguageContext.Provider,
    { value: { language, setLanguage, t } },
    children
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}

/**
 * Returns the privacy-respecting donor display name:
 * - Public visitors see "Anonymous Well-Wisher" / "అజ్ఞాత దాత" when `isAnonymous` is true.
 * - Approved Committee & Admin always see the real alumnus name for accounting.
 */
export function getDisplayDonorName(
  contribution: Pick<ContributionRecord, 'alumnusName' | 'isAnonymous'>,
  isStaff: boolean,
  language: AppLanguage = 'en'
): string {
  if (contribution.isAnonymous && !isStaff) {
    return TRANSLATIONS[language].anonymousDonor;
  }
  return contribution.alumnusName;
}
