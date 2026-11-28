import { useEffect } from 'react';
import { Language } from './i18n';

const EN_TO_BN_EXACT: Record<string, string> = {
  // Navigation & Global Header
  Home: 'হোম',
  'News Feed': 'নিউজ ফিড',
  Friends: 'বন্ধু',
  Reels: 'রিলস',
  Watch: 'ওয়াচ',
  'Juktora Watch': 'যুক্তরা ওয়াচ',
  'Juktora Small Video': 'যুক্তরা ছোট ভিডিও',
  'Reels & Small Video': 'রিলস ও ছোট ভিডিও',
  'Small Video / Reels': 'রিলস ও ছোট ভিডিও',
  'Watch & Videos (5m)': 'ওয়াচ ও ভিডিও (৫ মি.)',
  'Watch & Long Video': 'ওয়াচ ও লং ভিডিও',
  Groups: 'গ্রুপসমূহ',
  Marketplace: 'মার্কেটপ্লেস',
  Gaming: 'গেমিং',
  Pages: 'পেজসমূহ',
  Events: 'ইভেন্টস',
  Saved: 'সংরক্ষিত',
  Memories: 'স্মৃতিসমূহ',
  Menu: 'মেনু',
  'Menu & Features': 'মেনু ও ফিচারসমূহ',
  Notifications: 'নোটিফিকেশন',
  Profile: 'প্রোফাইল',
  Account: 'অ্যাকাউন্ট',
  Chats: 'চ্যাট',
  Messenger: 'মেসেঞ্জার',
  Create: 'তৈরি করুন',
  Social: 'সোশ্যাল',
  Search: 'খুঁজুন',
  Close: 'বন্ধ করুন',
  Back: 'ফিরে যান',
  'Back to Home': 'হোমে ফিরুন',
  'Back to Feed': 'ফিডে ফিরুন',
  'Back to Settings': 'সেটিংসে ফিরে যান',
  'See All': 'সব দেখুন',
  'See all': 'সব দেখুন',
  'See All →': 'সব দেখুন →',
  'See more': 'আরও দেখুন',
  'See less': 'কম দেখুন',
  Cancel: 'বাতিল',
  Save: 'সেভ করুন',
  'Save Changes': 'পরিবর্তন সেভ করুন',
  Done: 'সম্পন্ন',
  Edit: 'এডিট',
  Update: 'আপডেট',
  Delete: 'মুছে ফেলুন',
  Remove: 'সরান',
  Confirm: 'নিশ্চিত করুন',
  Submit: 'জমা দিন',
  Continue: 'এগিয়ে যান',
  Next: 'পরবর্তী',
  Previous: 'পূর্ববর্তী',
  Undo: 'পূর্বাবস্থায় ফেরান',
  Copy: 'কপি করুন',
  Copied: 'কপি হয়েছে',
  'Copy link': 'লিঙ্ক কপি করুন',
  'Copy Link': 'লিঙ্ক কপি করুন',

  // Header Mega Menu & Subtitles
  'Organize or find events': 'ইভেন্ট তৈরি করুন বা খুঁজুন',
  'Search for friends or requests': 'বন্ধু বা ফ্রেন্ড রিকোয়েস্ট খুঁজুন',
  'Communities of shared interests': 'পছন্দের কমিউনিটি ও গ্রুপসমূহ',
  'See relevant posts and updates': 'প্রাসঙ্গিক পোস্ট ও আপডেট দেখুন',
  'Discover & create business pages': 'বিজনেস ও ক্রিয়েটর পেজ খুঁজুন বা খুলুন',
  'Buy and sell in your community': 'আপনার এলাকায় কেনাবেচা করুন',
  'Find posts and items you saved': 'আপনার সংরক্ষিত পোস্ট ও আইটেম দেখুন',
  'Marketplace Listing': 'মার্কেটপ্লেস বিজ্ঞাপন',
  'Choose what you want to create': 'আপনি কী তৈরি করতে চান তা বেছে নিন',

  // Create Options & Modals
  Post: 'পোস্ট',
  Story: 'স্টোরি',
  'Create story': 'স্টোরি তৈরি করুন',
  'Create Story': 'স্টোরি তৈরি করুন',
  'Create Post': 'পোস্ট তৈরি করুন',
  'Create post': 'পোস্ট তৈরি করুন',
  'Live Video': 'লাইভ ভিডিও',
  'Live video': 'লাইভ ভিডিও',
  'Go Live': 'লাইভে যান',
  'Daily Note': 'ডেইলি নোট',
  'Create Note': 'নোট লিখুন',
  Event: 'ইভেন্ট',
  Page: 'পেজ',
  Group: 'গ্রুপ',
  'Photo/video': 'ছবি/ভিডিও',
  'Feeling/activity': 'অনুভূতি/অ্যাক্টিভিটি',
  'Add to your post:': 'আপনার পোস্টে যুক্ত করুন:',
  'Colors:': 'রঙ:',
  'Tag Friends': 'বন্ধুদের ট্যাগ করুন',
  'Popular Cities in Bangladesh:': 'বাংলাদেশের জনপ্রিয় শহর:',
  'Uploading...': 'আপলোড হচ্ছে...',
  'Share an update, photo, video, or feeling on your feed & timeline':
    'আপনার ফিড ও টাইমলাইনে স্ট্যাটাস, ছবি, ভিডিও বা অনুভূতি শেয়ার করুন',
  'Share a photo or write text that stays visible for 24 hours':
    'ছবি বা লেখা শেয়ার করুন যা ২৪ ঘণ্টা দৃশ্যমান থাকবে',
  'Short vertical video clip (under 5 minute policy) with music & effects':
    'মিউজিক ও ইফেক্টসহ ছোট ভার্টিক্যাল ভিডিও ক্লিপ (৫ মিনিটের নিচে)',
  'HD episodes, documentaries & series compliant with 5 min policy':
    '৫ মিনিট নীতিমালা অনুযায়ী এইচডি পর্ব, ডকুমেন্টারি ও ভিডিও',
  'Broadcast real-time live streaming with camera, mic & live viewer reactions':
    'ক্যামেরা ও মাইক্রোফোন দিয়ে সরাসরি লাইভ স্ট্রিমিং করুন',
  'Share a quick thought or daily mood bubble that friends can see':
    'ছোট নোট বা আজকের অনুভূতি শেয়ার করুন যা বন্ধুরা দেখতে পাবে',
  'Host an online or in-person event, invite friends & manage attendees':
    'অনলাইন বা সরাসরি ইভেন্ট আয়োজন করুন ও বন্ধুদের আমন্ত্রণ জানান',

  // Feed, PostCard, Reactions & Comments
  Like: 'লাইক',
  Love: 'লাভ',
  Care: 'কেয়ার',
  Haha: 'হাহা',
  Wow: 'ওয়াও',
  Sad: 'স্যাড',
  Angry: 'অ্যাংরি',
  Comment: 'মন্তব্য',
  Comments: 'মন্তব্যসমূহ',
  Share: 'শেয়ার',
  'Send Stars': 'স্টার পাঠান',
  Stars: 'স্টার',
  Save_post: 'পোস্ট সেভ করুন',
  'Save post': 'পোস্ট সেভ করুন',
  'Unsave post': 'সেভ সরান',
  'Save video': 'ভিডিও সেভ করুন',
  'Save photo': 'ছবি সেভ করুন',
  'Edit post': 'পোস্ট এডিট করুন',
  'Delete post': 'পোস্ট মুছে ফেলুন',
  'Pin post': 'পোস্ট পিন করুন',
  'Unpin post': 'পিন সরান',
  'Hide post': 'পোস্ট লুকান',
  'Post hidden': 'পোস্ট লুকানো হয়েছে',
  'Hiding posts helps Juktora personalize your Feed.':
    'পোস্ট লুকালে আপনার ফিড আরও পছন্দমতো সাজাতে সুবিধা হয়।',
  'Report post': 'পোস্ট রিপোর্ট করুন',
  'Boost Post': 'পোস্ট বুস্ট করুন',
  'Boost post': 'পোস্ট বুস্ট করুন',
  'Sponsored · Boosted Post': 'স্পনসরড · বুস্টেড পোস্ট',
  Sponsored: 'স্পনসরড',
  'Just now': 'এইমাত্র',
  Reply: 'উত্তর দিন',
  'View more comments': 'আরও মন্তব্য দেখুন',
  'No comments yet. Be the first to comment!': 'এখনও কোনো মন্তব্য নেই। প্রথম মন্তব্যটি আপনিই করুন!',
  'Saved Posts': 'সংরক্ষিত পোস্টসমূহ',
  'Items you saved to view later.': 'পরে দেখার জন্য সংরক্ষিত পোস্টসমূহ।',
  'No saved posts yet': 'এখনও কোনো পোস্ট সংরক্ষণ করা হয়নি',
  'Click the 3 dots on any post and choose "Save post", "Save photo", or "Save video".':
    'যেকোনো পোস্টের ৩-ডট মেনুতে ক্লিক করে "পোস্ট সেভ করুন" বেছে নিন।',
  'Translate to Bengali': 'বাংলায় অনুবাদ দেখুন',
  'Translate to English': 'ইংরেজিতে অনুবাদ দেখুন',
  'Translating...': 'অনুবাদ হচ্ছে...',
  'See original': 'মূল লেখা দেখুন',
  Translated: 'অনূদিত',
  Public: 'পাবলিক',
  'Only me': 'শুধু আমি',
  'Only Me': 'শুধু আমি',
  '🌍 Public': '🌍 পাবলিক',
  '👥 Friends': '👥 বন্ধু',
  '🔒 Only Me': '🔒 শুধু আমি',

  // Friends, People You May Know & Contacts
  'People You May Know': 'আপনার পরিচিত হতে পারেন',
  'Find Friends Quickly': 'সহজেই বন্ধু খুঁজুন',
  'All Friends': 'সব বন্ধু',
  'Friend Requests': 'ফ্রেন্ড রিকোয়েস্ট',
  Suggestions: 'পরামর্শ',
  'Sent Requests': 'পাঠানো রিকোয়েস্ট',
  'Custom Lists': 'কাস্টম লিস্ট',
  'Add Friend': 'বন্ধু যোগ করুন',
  Add: 'অ্যাড',
  Sent: 'পাঠানো হয়েছে',
  'Request Sent': 'রিকোয়েস্ট পাঠানো হয়েছে',
  'Cancel Request': 'রিকোয়েস্ট বাতিল',
  Unfriend: 'আনফ্রেন্ড',
  Follow: 'ফলো করুন',
  Following: 'ফলো করছেন',
  Followers: 'ফলোয়ার',
  Subscribe: 'সাবস্ক্রাইব',
  Subscribed: 'সাবস্ক্রাইবড',
  Message: 'মেসেজ',
  'Audio Call': 'অডিও কল',
  'Video Call': 'ভিডিও কল',
  'Active now': 'এখন সক্রিয়',
  Online: 'অনলাইন',
  Contacts: 'কন্টাক্টস',
  'Your shortcuts': 'আপনার শর্টকাট',
  'Group conversations': 'গ্রুপ কথোপকথন',
  'Suggested New Users': 'সাজেস্টেড নতুন ইউজার',
  'Same City': 'একই শহর',
  'Mutual Friends': 'মিউচুয়াল বন্ধু',
  'New Users': 'নতুন ইউজার',

  // Small Video (Reels) & Watch (Long Video)
  All: 'সব',
  Unread: 'অপঠিত',
  Liked: 'পছন্দ করা',
  Shared: 'শেয়ার করা',
  Watched: 'দেখা হয়েছে',
  'Live Videos': 'লাইভ ভিডিও',
  'Up Next': 'পরবর্তী ভিডিও',
  'Close Theater': 'থিয়েটার বন্ধ করুন',
  'Upload Video': 'ভিডিও আপলোড করুন',
  'Upload Reel': 'রিলস আপলোড করুন',
  'Vertical clips under 5m': '৫ মিনিটের নিচের ভার্টিক্যাল ভিডিও',
  '5 min policy episodes': '৫ মিনিট নীতিমালার ভিডিও পর্ব',
  'Permanent Video': 'স্থায়ী ভিডিও',
  'Live Replay': 'লাইভ রিপ্লে',

  // Mobile Menu & Settings
  'See your profile': 'আপনার প্রোফাইল দেখুন',
  'Edit Profile': 'প্রোফাইল এডিট করুন',
  'Settings & Privacy': 'সেটিংস ও প্রাইভেসি',
  'Language & Translation, Accounts Center & Privacy':
    'ভাষা ও অনুবাদ, অ্যাকাউন্টস সেন্টার এবং প্রাইভেসি',
  'Smooth on low internet': 'কম ইন্টারনেটেও দ্রুত চলে',
  'Lite Mode (Data Saver)': 'লাইট মোড (ডেটা সেভার)',
  'Log Out': 'লগ আউট',
  Communities: 'কমিউনিটি',
  'Local deals & buy': 'স্থানীয় কেনাবেচা ও অফার',
  'Interactive games': 'ইন্টারঅ্যাক্টিভ গেমস',
  'Brands & creators': 'ব্র্যান্ড ও ক্রিয়েটর',
  'Local meetups': 'স্থানীয় ইভেন্ট ও মিটআপ',
  'Saved articles and posts': 'সংরক্ষিত লেখা ও পোস্ট',
  'Accounts Center': 'অ্যাকাউন্টস সেন্টার',
  'Name, contact & verification': 'নাম, যোগাযোগ ও ভেরিফিকেশন',
  'Language & Translation': 'ভাষা ও অনুবাদ',
  Preferences: 'পছন্দসমূহ',
  'Theme & feed favorites': 'থিম ও ফিড পছন্দ',
  'Audience & Visibility': 'অডিয়েন্স ও প্রাইভেসি',
  'Profile lock & post privacy': 'প্রোফাইল লক ও পোস্ট প্রাইভেসি',
  'Push, sound & email alerts': 'পুশ, সাউন্ড ও ইমেইল অ্যালার্ট',
  'Media & 5m Policy': 'মিডিয়া ও ৫ মি. নীতিমালা',
  'HD quality & autoplay': 'এইচডি কোয়ালিটি ও অটোপ্লে',
  Permissions: 'পারমিশনসমূহ',
  'Camera, mic & storage': 'ক্যামেরা, মাইক ও স্টোরেজ',
  'Your Information': 'আপনার তথ্য',
  'Download copy & clear cache': 'তথ্য ডাউনলোড ও ক্যাশ পরিষ্কার',
  'Community Standards': 'কমিউনিটি নীতিমালা',
  'Platform rules & safety': 'প্ল্যাটফর্মের নিয়ম ও নিরাপত্তা',
  'Juktora Accounts Center': 'যুক্তরা অ্যাকাউন্টস সেন্টার',
  'Active Account': 'সক্রিয় অ্যাকাউন্ট',
  'Full Name': 'পূর্ণ নাম',
  'Contact Info': 'যোগাযোগের তথ্য',
  Confirmed: 'নিশ্চিতকৃত',
  'Verification Badge': 'ভেরিফিকেশন ব্যাজ',
  '(Not verified)': '(ভেরিফাইড নয়)',
  'Get Verified': 'ভেরিফাইড হোন',
  Manage: 'ম্যানেজ করুন',
  'Password & Security': 'পাসওয়ার্ড ও নিরাপত্তা',
  'Feed & Content Preferences': 'ফিড ও কনটেন্ট পছন্দসমূহ',
  'Appearance / Theme': 'অ্যাপিয়ারেন্স / থিম',
  'Permanent Dark': 'স্থায়ী ডার্ক মোড',
  'Messenger Floating Chat Bubbles': 'মেসেঞ্জার ফ্লোটিং চ্যাট বাবলস',
  'Messenger Chat Bubbles': 'মেসেঞ্জার চ্যাট বাবলস',
  'Favorites on Feed': 'ফিডে প্রিয় তালিকা',
  'Manage Favorites': 'প্রিয় তালিকা ম্যানেজ করুন',
  'Audience and Visibility': 'অডিয়েন্স ও প্রাইভেসি নিয়ন্ত্রণ',
  'Lock Profile': 'প্রোফাইল লক করুন',
  'Who can see your future posts?': 'আপনার ভবিষ্যতের পোস্ট কারা দেখতে পাবে?',
  'Who can send you friend requests?': 'কে আপনাকে ফ্রেন্ড রিকোয়েস্ট পাঠাতে পারবে?',
  Everyone: 'সবাই',
  'Friends of friends': 'বন্ধুর বন্ধুরা',
  'Notification Settings': 'নোটিফিকেশন সেটিংস',
  'Push Notifications': 'পুশ নোটিফিকেশন',
  'Sound & Vibrations': 'সাউন্ড ও ভাইব্রেশন',
  'Email Notifications': 'ইমেইল নোটিফিকেশন',
  'Autoplay Videos': 'ভিডিও অটোপ্লে',
  'On Wi-Fi only': 'শুধু ওয়াই-ফাইতে',
  'On Mobile Data & Wi-Fi': 'মোবাইল ডেটা ও ওয়াই-ফাইতে',
  'Never Autoplay': 'কখনো অটোপ্লে নয়',
  'Data Saver Mode': 'ডেটা সেভার মোড',
  'Upload Videos in HD': 'এইচডি কোয়ালিটিতে ভিডিও আপলোড',
  'Device Permissions': 'ডিভাইস পারমিশনসমূহ',
  'Camera & Microphone': 'ক্যামেরা ও মাইক্রোফোন',
  'Device Storage & Photos': 'ডিভাইস স্টোরেজ ও ছবি',
  Allowed: 'অনুমোদিত',
  'Your Information and Log': 'আপনার তথ্য ও অ্যাক্টিভিটি লগ',
  'Download Your Information': 'আপনার তথ্য ডাউনলোড করুন',
  'Request Copy': 'কপি রিকোয়েস্ট করুন',
  'Clear Cached App Data': 'অ্যাপের ক্যাশ পরিষ্কার করুন',
  'Clear Cache': 'ক্যাশ পরিষ্কার করুন',
  'Community Standards & Policies': 'কমিউনিটি নীতিমালা ও শর্তাবলী',

  // Profile, Groups, Pages, Marketplace, Events, Gaming & Wallet
  Posts: 'পোস্টসমূহ',
  About: 'সম্পর্কে',
  Photos: 'ছবি',
  Videos: 'ভিডিও',
  'Add Nickname': 'নিকনেম যুক্ত করুন',
  'Edit Nickname': 'নিকনেম পরিবর্তন করুন',
  'Add Story': 'স্টোরি যোগ করুন',
  'Create New Group': 'নতুন গ্রুপ তৈরি করুন',
  'Your Groups': 'আপনার গ্রুপসমূহ',
  'Discover Groups': 'গ্রুপ খুঁজুন',
  'Join Group': 'গ্রুপে যোগ দিন',
  Joined: 'যুক্ত আছেন',
  Invite: 'আমন্ত্রণ জানান',
  'Create Page': 'পেজ তৈরি করুন',
  'Like Page': 'পেজে লাইক দিন',
  'Sell Something': 'পণ্য বিক্রি করুন',
  'Create Listing': 'বিজ্ঞাপন দিন',
  'Contact Seller': 'বিক্রেতাকে মেসেজ দিন',
  'Create Event': 'ইভেন্ট তৈরি করুন',
  Going: 'যাবো',
  Interested: 'আগ্রহী',
  'Play Now': 'এখন খেলুন',
  'Stars & Juktora Coin': 'স্টার ও যুক্তরা কয়েন',
  'Received Stars': 'প্রাপ্ত স্টার',
  'Giftable Stars': 'গিফটযোগ্য স্টার',
  'Juktora Coins': 'যুক্তরা কয়েন',
  Convert: 'রূপান্তর করুন',
  Withdraw: 'উইথড্র করুন',
  'Buy Stars': 'স্টার কিনুন',
  'Add Coins': 'কয়েন যোগ করুন',
  'Mark all read': 'সব পঠিত করুন',
  'No notifications right now': 'এই মুহূর্তে কোনো নোটিফিকেশন নেই',
  'No results found': 'কোনো ফলাফল পাওয়া যায়নি',
};

const PLACEHOLDER_EN_TO_BN: Record<string, string> = {
  'Search Juktora...': 'যুক্তরা-তে খুঁজুন...',
  'Search posts, people, pages, groups...': 'পোস্ট, মানুষ, পেজ ও গ্রুপ খুঁজুন...',
  'Search @username, name, posts, pages, groups...': 'নাম, @username, পোস্ট, পেজ বা গ্রুপ খুঁজুন...',
  'Search @username or name...': '@username বা নাম দিয়ে খুঁজুন...',
  'Search reels, creators, topics...': 'রিলস, ক্রিয়েটর বা বিষয় খুঁজুন...',
  'Search Watch videos, creators...': 'ওয়াচ ভিডিও বা ক্রিয়েটর খুঁজুন...',
  'Search friends to tag...': 'ট্যাগ করার জন্য বন্ধু খুঁজুন...',
  'Write a comment...': 'মন্তব্য লিখুন...',
  'Write a reply...': 'উত্তর লিখুন...',
  'Type a message...': 'মেসেজ লিখুন...',
  'Search in conversation': 'কথোপকথনে খুঁজুন...',
  'Reply to story...': 'স্টোরিতে উত্তর দিন...',
  Aa: 'মেসেজ লিখুন...',
};

function toBengaliDigits(numStr: string): string {
  const map: Record<string, string> = {
    '0': '০',
    '1': '১',
    '2': '২',
    '3': '৩',
    '4': '৪',
    '5': '৫',
    '6': '৬',
    '7': '৭',
    '8': '৮',
    '9': '৯',
  };
  return numStr.replace(/[0-9]/g, (d) => map[d] || d);
}

function translateUITextToBangla(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Preserve leading/trailing whitespace
  const leadMatch = raw.match(/^\s*/)?.[0] || '';
  const trailMatch = raw.match(/\s*$/)?.[0] || '';

  if (EN_TO_BN_EXACT[trimmed]) {
    return `${leadMatch}${EN_TO_BN_EXACT[trimmed]}${trailMatch}`;
  }

  // Dynamic bounded UI patterns
  let m: RegExpMatchArray | null = null;

  if ((m = trimmed.match(/^What's on your mind,\s*(.+)\?$/i))) {
    return `${leadMatch}আপনার মনে কী চলছে, ${m[1]}?${trailMatch}`;
  }
  if ((m = trimmed.match(/^See all results for\s+"(.+)"$/i))) {
    return `${leadMatch}"${m[1]}"-এর সব ফলাফল দেখুন${trailMatch}`;
  }
  if ((m = trimmed.match(/^(All|People|Posts|Pages|Groups)\s*\((\d+)\)$/))) {
    const labelMap: Record<string, string> = {
      All: 'সব',
      People: 'মানুষ',
      Posts: 'পোস্ট',
      Pages: 'পেজ',
      Groups: 'গ্রুপ',
    };
    return `${leadMatch}${labelMap[m[1]]} (${toBengaliDigits(m[2])})${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+friends?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} বন্ধু${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+mutual friends?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} মিউচুয়াল বন্ধু${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+members?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} সদস্য${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+followers?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} ফলোয়ার${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+subscribers?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} সাবস্ক্রাইবার${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+likes?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} লাইক${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+comments?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} মন্তব্য${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d[\d,]*)\s+shares?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} শেয়ার${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d+)\s*m(?:\s+ago)?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} মি. আগে${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d+)\s*h(?:\s+ago)?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} ঘণ্টা আগে${trailMatch}`;
  }
  if ((m = trimmed.match(/^(\d+)\s*d(?:\s+ago)?$/i))) {
    return `${leadMatch}${toBengaliDigits(m[1])} দিন আগে${trailMatch}`;
  }
  if ((m = trimmed.match(/^Group\s*·\s*(\d[\d,]*)\s+members?$/i))) {
    return `${leadMatch}গ্রুপ · ${toBengaliDigits(m[1])} সদস্য${trailMatch}`;
  }
  if ((m = trimmed.match(/^Page\s*·\s*(.+)$/i))) {
    return `${leadMatch}পেজ · ${m[1]}${trailMatch}`;
  }

  return null;
}

const textNodeStore = new WeakMap<Text, { en: string; bn: string }>();
const attrNodeStore = new WeakMap<Element, { placeholder?: string; title?: string }>();

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  const tag = el.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'CODE' || tag === 'PRE') {
    return true;
  }
  if (el.closest('[data-no-ui-translate="true"]')) {
    return true;
  }
  if ((el as HTMLElement).isContentEditable) {
    return true;
  }
  return false;
}

function applyLocalizationToSubtree(root: Node, lang: Language) {
  if (typeof document === 'undefined') return;

  // 1. Walk Text Nodes
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode() as Text | null;

  while (node) {
    const parent = node.parentElement;
    if (!shouldSkipElement(parent)) {
      const currentVal = node.nodeValue || '';
      const stored = textNodeStore.get(node);

      if (lang === 'bn') {
        if (stored) {
          // If React updated the underlying English text dynamically, re-evaluate
          if (currentVal !== stored.bn && currentVal !== stored.en) {
            const nextBn = translateUITextToBangla(currentVal);
            if (nextBn) {
              textNodeStore.set(node, { en: currentVal, bn: nextBn });
              node.nodeValue = nextBn;
            } else {
              textNodeStore.delete(node);
            }
          } else if (currentVal === stored.en) {
            node.nodeValue = stored.bn;
          }
        } else {
          const bnVal = translateUITextToBangla(currentVal);
          if (bnVal && bnVal !== currentVal) {
            textNodeStore.set(node, { en: currentVal, bn: bnVal });
            node.nodeValue = bnVal;
          }
        }
      } else if (stored && currentVal === stored.bn) {
        node.nodeValue = stored.en;
      }
    }
    node = walker.nextNode() as Text | null;
  }

  // 2. Walk Placeholder & Title Attributes
  if (root instanceof Element || root instanceof Document) {
    const elements = root.querySelectorAll('input[placeholder], textarea[placeholder], [title]');
    elements.forEach((el) => {
      if (el.closest('[data-no-ui-translate="true"]')) return;
      const saved = attrNodeStore.get(el) || {};

      const ph = el.getAttribute('placeholder');
      if (ph !== null) {
        if (lang === 'bn') {
          const origPh = saved.placeholder || ph;
          let bnPh = PLACEHOLDER_EN_TO_BN[origPh];
          if (!bnPh && origPh.startsWith("What's on your mind")) {
            bnPh = 'আপনার মনে কী চলছে? লিখুন বা ছবি/ভিডিও যুক্ত করুন...';
          }
          if (bnPh && ph !== bnPh) {
            saved.placeholder = origPh;
            attrNodeStore.set(el, saved);
            el.setAttribute('placeholder', bnPh);
          }
        } else if (saved.placeholder && ph !== saved.placeholder) {
          el.setAttribute('placeholder', saved.placeholder);
        }
      }

      const ttl = el.getAttribute('title');
      if (ttl !== null) {
        if (lang === 'bn') {
          const origTitle = saved.title || ttl;
          const bnTitle = EN_TO_BN_EXACT[origTitle];
          if (bnTitle && ttl !== bnTitle) {
            saved.title = origTitle;
            attrNodeStore.set(el, saved);
            el.setAttribute('title', bnTitle);
          }
        } else if (saved.title && ttl !== saved.title) {
          el.setAttribute('title', saved.title);
        }
      }
    });
  }
}

export function useGlobalBanglaDOMSync(lang: Language) {
  useEffect(() => {
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';
    applyLocalizationToSubtree(document.body, lang);

    if (lang !== 'bn') return;

    let rafId: number | null = null;
    const observer = new MutationObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyLocalizationToSubtree(document.body, 'bn');
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [lang]);
}
