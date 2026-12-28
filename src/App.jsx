import { lazy, Suspense, useEffect, useState, useRef } from 'react';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Bell, Phone, Compass, Bookmark, Heart, ThumbsUp, ThumbsDown, ImagePlus, LogIn, MessageCircle, Plus, Send, ShieldCheck, Sparkles, UserRound, Settings, X, Search, Paperclip, Mic, Bot, Headphones, ChevronLeft, CornerDownLeft, Users, Radio, LockKeyhole, ArrowRight, LogOut, Crown, RotateCcw, Check, Copy, Share2, Smile, Video, MoreVertical, Pencil, Trash2, Download, Pin } from 'lucide-react';
import { supabase, supabaseReady } from './lib/supabase';
import AuthContactMethod from './core/auth/AuthContactMethod';
import AnonymousSupport from './shared/support/AnonymousSupport';
const VyroIntelligence = lazy(() => import('./modules/ai'));
const VyroOwnerAgents = lazy(() => import('./modules/ai/VyroOwnerAgents'));
import { createChatRepository } from './modules/chat';
import { readConversationCache, writeConversationCache, mergeConversationMessages } from './modules/chat/localChatCache';
import { ChatCallOverlay, useChatCalls } from './modules/chat/ChatCalls';

// UI scaffold stays hidden until explicitly enabled in the deployment environment.
const OTP_AUTH_UI_ENABLED = import.meta.env.VITE_VYRO_OTP_AUTH_UI_ENABLED === 'true';
const TURNSTILE_SITEKEY = '0x4AAAAAAGUmMk4AMNfb8FYc';

const seedConversations = [];
const serviceChatAccounts = [
 {id:'vyro-service-support',type:'direct',name:'AI Support',handle:'@ai_support',avatar:'support',last:'راهنمای هوشمند کاربران وایرو',time:'',unread:0,messages:[],isService:true,service:'support'}
];
const ownerAgentAccounts = [
 {id:'vyro-owner-agent-ai_support',type:'direct',name:'AI Support · مالک',handle:'@ai_support_owner',avatar:'support',last:'کانال خصوصی مالک برای مدیریت پشتیبانی',time:'',unread:0,messages:[],isService:true,agentKey:'ai_support'},
 {id:'vyro-owner-agent-live_kod',type:'direct',name:'Live Kod · مالک',handle:'@live_kod_owner',avatar:'code',last:'گزارش باگ‌ها و وضعیت مخزن',time:'',unread:0,messages:[],isService:true,agentKey:'live_kod'},
 {id:'vyro-owner-agent-edit_sorc',type:'direct',name:'Edit Sorce · مالک',handle:'@edit_sorc_owner',avatar:'code',last:'درخواست‌های تغییر کد با تأیید',time:'',unread:0,messages:[],isService:true,agentKey:'edit_sorc'}
];
const demoPosts = [];
const chatRepository = createChatRepository(supabase);
const chatOutboxKey = userId => 'vyro-chat-outbox-' + userId;
function readChatOutbox(userId) {
 if(!userId)return [];
 try {
  const rows=JSON.parse(localStorage.getItem(chatOutboxKey(userId))||'[]');
  return Array.isArray(rows)?rows.filter(row=>row&&row.clientMessageId&&row.conversationId&&row.senderId&&row.content):[];
 } catch { return []; }
}
function writeChatOutbox(userId,rows) {
 if(!userId)return;
 try { localStorage.setItem(chatOutboxKey(userId),JSON.stringify(rows)); }
 catch { throw new Error('فضای ذخیرهٔ پیش‌نویس دستگاه در دسترس نیست.'); }
}
function createChatClientMessageId() {
 if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
 return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
  const r=Math.random()*16|0;return(c==='x'?r:(r&0x3|0x8)).toString(16);
 });
}
function isChatNetworkError(error) {
 if(typeof navigator!=='undefined'&&!navigator.onLine)return true;
 const message=String(error?.message||error||'').toLowerCase();
 return /failed to fetch|network|timeout|timed out|connection|fetch failed|load failed|offline|websocket/.test(message);
}

const animatedEmojiFiles = {
 '😀':'U+1F600_1','😃':'U+1F603_1','😄':'U+1F604_1','😁':'U+1F601_1','😂':'U+1F602_1','🤣':'U+1F923_1',
 '😍':'U+1F60D_1','🥰':'U+1F970_1','😘':'U+1F618_1','😎':'U+1F60E_1','🥳':'U+1F973_1','😭':'U+1F62D_1',
 '😡':'U+1F621_1','👍':'U+1F44D_1','👎':'U+1F44E_1','🔥':'U+1F525_1','🎉':'U+1F389_1','💯':'U+1F4AF_1',
 '💀':'U+1F480_1','🙄':'U+1F644_1','😢':'U+1F622_1','🤔':'U+1F914_1','💋':'U+1F48B_1','💎':'U+1F48E_1'
};
const themePalettes = {
 gold:{bg:'#0b0b0b',lime:'#f2c300',panel:'#171717',line:'#4a3b08'},
 ocean:{bg:'#080d14',lime:'#55a8ff',panel:'#101a27',line:'#22384f'},
 violet:{bg:'#0d0a14',lime:'#b39aff',panel:'#171222',line:'#34274c'},
 mono:{bg:'#090909',lime:'#e4e4e4',panel:'#151515',line:'#303030'},
 rose:{bg:'#140a10',lime:'#ff83b4',panel:'#21121a',line:'#4b293a'},
 forest:{bg:'#0b0b0a',lime:'#FFA500',panel:'#12120f',line:'#302b18'},
 custom:{bg:'#111214',lime:'#ffd700',panel:'#191a1c',line:'#353020'}
};
export default function App(){
 const [session,setSession]=useState(null);
 const [authChecked,setAuthChecked]=useState(false);
 const [posts,setPosts]=useState(()=>{try{return JSON.parse(localStorage.getItem('vyro-posts')||'[]')}catch{return []}});
 const [tab,setTab]=useState('explore');
 const [exploreMode,setExploreMode]=useState('posts');
 const [composer,setComposer]=useState('');
 const [authMode,setAuthMode]=useState('welcome');
 const [email,setEmail]=useState('');
 const [authContactMethod,setAuthContactMethod]=useState('email');
 const [authContact,setAuthContact]=useState('');
 const [authOtpCode,setAuthOtpCode]=useState('');
 const [composerOpen,setComposerOpen]=useState(false);
 const [storyOpen,setStoryOpen]=useState(false);
 const [storyViewer,setStoryViewer]=useState(null);
 const [storyDraft,setStoryDraft]=useState('');
 const [storyMediaFile,setStoryMediaFile]=useState(null);
 const [editingPost,setEditingPost]=useState(null);
 const [editPostDraft,setEditPostDraft]=useState('');
 const [editingStory,setEditingStory]=useState(null);
 const [editStoryDraft,setEditStoryDraft]=useState('');
 const [stories,setStories]=useState(()=>{try{return JSON.parse(localStorage.getItem('vyro-stories')||'[]')}catch{return []}});
 const [mediaFile,setMediaFile]=useState(null);
 const [mediaPreview,setMediaPreview]=useState('');
 const [videoViewer,setVideoViewer]=useState(null);
 const [chatUsername,setChatUsername]=useState('');
 const [password,setPassword]=useState('');
 const [deleteUsername,setDeleteUsername]=useState('');
 const [deletePassword,setDeletePassword]=useState('');
 const [deletePasswordAgain,setDeletePasswordAgain]=useState('');
 const [referralCode,setReferralCode]=useState('');
 const [myInviteCode,setMyInviteCode]=useState('');
 const [inviteCount,setInviteCount]=useState(0);
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const [conversations,setConversations]=useState(seedConversations);
 const [chatCacheLoadedFor,setChatCacheLoadedFor]=useState('');
 const [chatId,setChatIdState]=useState(null);
 const setChatId=(nextId)=>{
  setChatIdState(nextId);
  const userId=session?.user?.id;
  if(!userId)return;
  try{
   const key='vyro-active-chat-'+userId;
   if(nextId)localStorage.setItem(key,String(nextId));
   else localStorage.removeItem(key);
  }catch{}
 };
 useEffect(()=>{
  const userId=session?.user?.id;
  if(!userId)return;
  try{
   const savedChatId=localStorage.getItem('vyro-active-chat-'+userId);
   setChatIdState(savedChatId||null);
  }catch{}
 },[session?.user?.id]);
 const [chatDraft,setChatDraft]=useState('');
 const [chatMessageSearch,setChatMessageSearch]=useState('');
 const [chatSearchOpen,setChatSearchOpen]=useState(false);
 const [chatSearchResults,setChatSearchResults]=useState(null);
 const [chatSearchLoading,setChatSearchLoading]=useState(false);
 const [messageMenuId,setMessageMenuId]=useState(null);
 const [selectedMessageIds,setSelectedMessageIds]=useState([]);
 const [selectedConversationIds,setSelectedConversationIds]=useState([]);
 const messagePressTimerRef=useRef(null);
 const conversationPressTimerRef=useRef(null);
 const longPressTriggeredRef=useRef(false);
 const [replyTarget,setReplyTarget]=useState(null);
 const [editingMessage,setEditingMessage]=useState(null);
 const [forwardingMessage,setForwardingMessage]=useState(null);
 const [pinnedMessageIds,setPinnedMessageIds]=useState(()=>{try{return JSON.parse(localStorage.getItem('vyro-pinned-messages')||'{}')}catch{return {}}});
 const [localMessageReactions,setLocalMessageReactions]=useState(()=>{try{return JSON.parse(localStorage.getItem('vyro-message-reactions')||'{}')}catch{return {}}});
 const [readMessageIds,setReadMessageIds]=useState([]);
 const [olderChatMessages,setOlderChatMessages]=useState({});
 const [chatHistoryHasMore,setChatHistoryHasMore]=useState({});
 const [historyLoading,setHistoryLoading]=useState(false);
 const chatFileInputRef=useRef(null);
 const replaceAttachmentInputRef=useRef(null);
 const [replaceAttachmentTarget,setReplaceAttachmentTarget]=useState(null);
 const chatRecorderRef=useRef(null);
 const chatStreamRef=useRef(null);
 const [recordingKind,setRecordingKind]=useState(null);
 const [stickerOpen,setStickerOpen]=useState(false);
 const [stickerMode,setStickerMode]=useState('emoji');
 const [stickerCategory,setStickerCategory]=useState('faces');
 const [stickerSearch,setStickerSearch]=useState('');
 const [gifUrlDraft,setGifUrlDraft]=useState('');
 const [customStickerPacks,setCustomStickerPacks]=useState([]);
 const [publicStickerPacks,setPublicStickerPacks]=useState([]);
 const [stickerLibraryMode,setStickerLibraryMode]=useState('mine');
 const [publicPackSearch,setPublicPackSearch]=useState('');
 const [gifResults,setGifResults]=useState([]);
 const [gifLoading,setGifLoading]=useState(false);
 const [gifError,setGifError]=useState('');
 const [activeCustomPackId,setActiveCustomPackId]=useState('');
 const [stickerPackNameDraft,setStickerPackNameDraft]=useState('');
 const [stickerPackTypeDraft,setStickerPackTypeDraft]=useState('sticker');
 const [customEmojiDraft,setCustomEmojiDraft]=useState('');
 const stickerPackFileRef=useRef(null);

 const [recentEmojis,setRecentEmojis]=useState(()=>{try{return JSON.parse(localStorage.getItem('vyro-recent-emojis')||'[]')}catch{return []}});
 const [chatKind,setChatKind]=useState('direct');
 const [chatSearch,setChatSearch]=useState('');
 const [userSearchResults,setUserSearchResults]=useState([]);
 const [followedUsers,setFollowedUsers]=useState([]);
 const [notifiedUsers,setNotifiedUsers]=useState([]);
 const [profileFollowerCount,setProfileFollowerCount]=useState(0);
 const [profileFollowingCount,setProfileFollowingCount]=useState(0);
 const [selectedAdminForPermissions,setSelectedAdminForPermissions]=useState(null);
 const [adminPermissionDraft,setAdminPermissionDraft]=useState(['users_view','users_suspend','users_delete']);
 const [chatName,setChatName]=useState('');
 const [chatMemberUsernames,setChatMemberUsernames]=useState('');
 const [chatMembers,setChatMembers]=useState([]);
 const [chatMemberDraft,setChatMemberDraft]=useState('');
 const [chatManageOpen,setChatManageOpen]=useState(false);
 const [createChatOpen,setCreateChatOpen]=useState(false);
 const [liked,setLiked]=useState([]);
 const [settings,setSettings]=useState({motion:true,chatMotion:true,toast:true,privateProfile:false,energySaver:false,energyAuto:false,animatedStickers:true,animatedEmoji:true,chatEffects:true,autoplayVideo:false,autoplayGif:true,particles:true,nightAuto:false,inAppBrowser:true,externalLinksInApp:true,sendWithEnter:true,showRecentShare:true,tapNextMedia:true,raiseToListen:false,raiseToSpeak:false,pauseMusicRecord:true,pauseMusicMedia:false,internalVoiceMic:true,chatCornerStyle:'rounded',chatListStyle:'two-line',appIconStyle:'default',swipeFolders:true,autoDownloadMobile:false,autoDownloadWifi:false,autoDownloadRoaming:false,saveGalleryPrivate:false,saveGalleryGroups:false,streaming:true,lowDataCalls:true});
 const [settingsLoaded,setSettingsLoaded]=useState(false);
 const [disabledFeature,setDisabledFeature]=useState('موسیقی');
 const [settingsPage,setSettingsPage]=useState('home');
 const [profileSection,setProfileSection]=useState('variou');
 const [aiDraft,setAiDraft]=useState('');
 const [aiMessages,setAiMessages]=useState([{role:'assistant',text:'سلام! من دستیار وایرو هستم. چطور میتونم کمکت کنم؟'}]);
 const [musicUrl,setMusicUrl]=useState('');
 const [musicName,setMusicName]=useState('');
 const [musicCover,setMusicCover]=useState('');
 const [musicArtist,setMusicArtist]=useState('');
 const [musicQueue,setMusicQueue]=useState([]);
 const [musicQueueIndex,setMusicQueueIndex]=useState(0);
 const [musicPlaylists,setMusicPlaylists]=useState([]);
 const [musicPlaylistName,setMusicPlaylistName]=useState('');
 const [activeMusicPlaylistId,setActiveMusicPlaylistId]=useState(null);
 const [chatFolder,setChatFolder]=useState('all');
 const [chatEditMode,setChatEditMode]=useState(false);
 const [archivedChatIds,setArchivedChatIds]=useState([]);
 const [pinnedConversationIds,setPinnedConversationIds]=useState([]);
 const [savedChatMessages,setSavedChatMessages]=useState([]);
 const [savedMessageItems,setSavedMessageItems]=useState([]);
 const [savedMessageDraft,setSavedMessageDraft]=useState('');
 const [savedMessageLoading,setSavedMessageLoading]=useState(false);
 const [savedSearch,setSavedSearch]=useState('');
 const [selectedSavedMessageIds,setSelectedSavedMessageIds]=useState([]);
 const savedFileInputRef=useRef(null);
 const [securityLoginEvents,setSecurityLoginEvents]=useState([]);
 const [serviceChatState,setServiceChatState]=useState({support:{unread:0,last:'راهنمای هوشمند کاربران وایرو',time:''},code:{unread:0,last:'گزارش‌های فنی Live Kod',time:''}});
 const [serviceAgentAccess,setServiceAgentAccess]=useState({});
 const [settingsSearch,setSettingsSearch]=useState('');
 const [savedNoteId,setSavedNoteId]=useState(null);
 const [savedNoteDraft,setSavedNoteDraft]=useState('');
 const [savedNoteLoading,setSavedNoteLoading]=useState(false);
 const [chatRowMenuId,setChatRowMenuId]=useState(null);
 const [profileViewer,setProfileViewer]=useState(null);
 const [profileViewerPosts,setProfileViewerPosts]=useState([]);
 const [profileExpanded,setProfileExpanded]=useState(false);
 const [profileTouchY,setProfileTouchY]=useState(0);
 const [aiTier,setAiTier]=useState('free');
 const [aiMoreOpen,setAiMoreOpen]=useState(false);
 const [aiPlanDuration,setAiPlanDuration]=useState(1);
 const [profileAvatar,setProfileAvatar]=useState('');
 const [profileAvatarHistory,setProfileAvatarHistory]=useState([]);
 const [profileBanner,setProfileBanner]=useState('');
 const [profileBio,setProfileBio]=useState('به دنیای وایرو خوش اومدی ✨');
 const [editingBio,setEditingBio]=useState(false);
 const [themeChoice,setThemeChoice]=useState('gold');
 const [customBg,setCustomBg]=useState('#111214');
 const [customAccent,setCustomAccent]=useState('#ffd700');
 const [appLanguage,setAppLanguage]=useState('فارسی');
 const [privacyChoices,setPrivacyChoices]=useState({lastSeen:'همه',calls:'همه',postMessages:'همه',profilePhoto:'همه',forwardedMessages:'همه',groups:'مخاطبین',phoneNumber:'هیچکس',birthday:'مخاطبین',exceptions:[]});
 const [blockedUsers,setBlockedUsers]=useState([]);
 const [notificationChoices,setNotificationChoices]=useState({private:{mode:'صدا دار',sound:'پیش‌فرض'},groups:{mode:'صدا دار',sound:'پیش‌فرض'},channels:{mode:'صدا دار',sound:'پیش‌فرض'},inAppSound:true,badgeMuted:true,unreadCount:true,inAppNotifications:true,inAppVibration:true,inAppPreview:true,inChatSounds:true,popupNotifications:false,pinnedNotifications:true});
 const [storageItems,setStorageItems]=useState([{name:'تصاویر',size:'۰ مگابایت'},{name:'ویدیوها',size:'۰ مگابایت'},{name:'فایل‌ها و اسناد',size:'۰ مگابایت'},{name:'موسیقی',size:'۰ مگابایت'},{name:'حافظهٔ موقت',size:'۰ مگابایت'}]);
 const [supportMessages,setSupportMessages]=useState([]);
 const [supportDraft,setSupportDraft]=useState('');
 const [supportBotMessages,setSupportBotMessages]=useState([{role:'assistant',text:'سلام! من پشتیبان وایرو هستم. برای راهنمایی ورود، کد دعوت، تنظیمات یا گزارش مشکل، پیام بده.'}]);
 const [supportBotDraft,setSupportBotDraft]=useState('');
 const [musicSection,setMusicSection]=useState('discover');
 const [musicFavorites,setMusicFavorites]=useState([]);
 const [musicAlbums,setMusicAlbums]=useState([]);
 const [musicAlbumName,setMusicAlbumName]=useState('');
 const [activeMusicAlbumId,setActiveMusicAlbumId]=useState(null);
 const [musicTrackMenuId,setMusicTrackMenuId]=useState(null);
 const [musicPlayerOpen,setMusicPlayerOpen]=useState(false);
 const [musicIsPlaying,setMusicIsPlaying]=useState(false);
 const [chatPreviewOpen,setChatPreviewOpen]=useState(false);
 const [notRobot,setNotRobot]=useState(false);
 const [turnstileToken,setTurnstileToken]=useState('');
 const turnstileWidgetRef=useRef(null);
 const turnstilePendingRef=useRef(null);
 const [termsAccepted,setTermsAccepted]=useState(false);
 const [showRules,setShowRules]=useState(false);
 const [aiLoading,setAiLoading]=useState(false);
 const [musicLoading,setMusicLoading]=useState(false);
 const [musicSearched,setMusicSearched]=useState(false);
 const [musicSearchError,setMusicSearchError]=useState('');
 const [youtubeResults,setYoutubeResults]=useState([]);
 const [youtubeFallbackUrl,setYoutubeFallbackUrl]=useState('');
 const [youtubePlayingId,setYoutubePlayingId]=useState('');

 const [adminView,setAdminView]=useState('home');
 const [adminSearch,setAdminSearch]=useState('');
 const [serverUsers,setServerUsers]=useState([]);
 const [currentServerRole,setCurrentServerRole]=useState('');
 const [currentIsVerified,setCurrentIsVerified]=useState(false);
 const [currentAdminPermissions,setCurrentAdminPermissions]=useState(['users_view','users_suspend']);
 const [postReactions,setPostReactions]=useState([]);
 const [postComments,setPostComments]=useState([]);
 const [commentDrafts,setCommentDrafts]=useState({});
 const [expandedComments,setExpandedComments]=useState({});
 const [adminMenu,setAdminMenu]=useState(null);
 const [newAdminUsername,setNewAdminUsername]=useState('');

 const [isOnline,setIsOnline]=useState(typeof navigator==='undefined'?true:navigator.onLine);
 const [backendOnline,setBackendOnline]=useState(false);
 const [deviceSessionInfo,setDeviceSessionInfo]=useState(null);
 const [deviceSessions,setDeviceSessions]=useState([]);
 const audioContextRef=useRef(null);
 const musicAudioRef=useRef(null);
 const chatInputRef=useRef(null);
 const chatCalls=useChatCalls({supabase,userId:session?.user?.id,enabled:supabaseReady});
 const chatIdRef=useRef(null);
 chatIdRef.current=chatId;
 const RULES_TEXT=['هر فعالیتی که در این اپلیکیشن انجام می‌شود مسئولیتش با خود کاربر است.','به عقاید و شخصیت یکدیگر احترام بگذارید؛ فرقی ندارد چه مذهبی دارید، احترام برای رفاه همه است.','ادب و رعایت نکات اخلاقی الزامی است؛ حتی برای ادمین‌های اپلیکیشن.','در صورت مشاهدهٔ باگ، مشکل یا داشتن اعتراض، از بخش پشتیبانی داخل وایرو با ادمین مطرح کنید.','در صورت رعایت نکردن قوانین فوق، با کاربر برخورد می‌شود.'];
 const verifiedBadge=(username,email='',role='',isVerified=false)=>{
  const id=String(username||'').replace(/^@/,'').toLowerCase();
  const resolvedRole=role|| (id&&id===currentUsername?currentServerRole:'user');
  if(!isVerified&&!['owner','admin'].includes(String(resolvedRole||'').toLowerCase()))return null;
  const rank=String(resolvedRole).toLowerCase();
  return <span className={'verified-badge '+(isVerified?'verified-user':'verified-'+rank)} title={rank==='owner'?'حساب مالک رسمی وایرو':'حساب مدیریتی تأییدشدهٔ وایرو'} aria-label={rank==='owner'?'مالک رسمی وایرو':'مدیر تأییدشدهٔ وایرو'}><ShieldCheck size={12}/></span>;
 };

 useEffect(()=>{if(!notice||!settings.toast)return;const t=setTimeout(()=>setNotice(''),6500);return()=>clearTimeout(t)},[notice,settings.toast]);
 useEffect(()=>{
  if(authMode!=='signup')return;
  let disposed=false,widgetId=null;
  const renderWidget=()=>{
   const node=document.getElementById('vyro-turnstile-widget');
   if(disposed||!node||!window.turnstile||widgetId!==null)return;
   widgetId=window.turnstile.render(node,{
    sitekey:TURNSTILE_SITEKEY,theme:'dark',size:'invisible',action:'signup',
    execution:'execute',appearance:'interaction-only',
    callback:token=>{setTurnstileToken(token);setNotRobot(true);turnstilePendingRef.current?.resolve(token);turnstilePendingRef.current=null},
    'expired-callback':()=>{setTurnstileToken('');setNotRobot(false);turnstilePendingRef.current?.reject(new Error('اعتبار بررسی امنیتی تمام شد؛ دوباره تلاش کن.'));turnstilePendingRef.current=null},
    'error-callback':()=>{setTurnstileToken('');setNotRobot(false);turnstilePendingRef.current?.reject(new Error('بررسی امنیتی در پس‌زمینه انجام نشد؛ اتصال را بررسی و دوباره تلاش کن.'));turnstilePendingRef.current=null}
   });
   turnstileWidgetRef.current=widgetId;
  };
  let script=document.querySelector('script[data-vyro-turnstile]');
  if(!script){script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;script.dataset.vyroTurnstile='true';script.onload=renderWidget;document.head.appendChild(script)}else{script.addEventListener('load',renderWidget);renderWidget()}
  return()=>{disposed=true;turnstilePendingRef.current?.reject(new Error('فرم ثبت‌نام بسته شد.'));turnstilePendingRef.current=null;if(widgetId!==null&&window.turnstile)window.turnstile.remove(widgetId);turnstileWidgetRef.current=null;script?.removeEventListener('load',renderWidget)};
 },[authMode]);
 useEffect(()=>{try{localStorage.removeItem('vyro-spotify-token');localStorage.removeItem('vyro-spotify-client-id');localStorage.removeItem('vyro-spotify-pkce-verifier');localStorage.removeItem('vyro-spotify-oauth-state')}catch{}},[]);
 useEffect(()=>{const key='vyro-music-favorites-'+(session?.user?.id||'guest');const remote=session?.user?.user_metadata?.music_favorites;if(Array.isArray(remote)){setMusicFavorites(remote);try{localStorage.setItem(key,JSON.stringify(remote))}catch{};return}try{setMusicFavorites(JSON.parse(localStorage.getItem(key)||'[]'))}catch{setMusicFavorites([])}},[session?.user?.id,session?.user?.user_metadata?.music_favorites]);
 useEffect(()=>{const key='vyro-music-albums-'+(session?.user?.id||'guest');const remote=session?.user?.user_metadata?.music_albums;if(Array.isArray(remote)){setMusicAlbums(remote);try{localStorage.setItem(key,JSON.stringify(remote))}catch{};return}try{setMusicAlbums(JSON.parse(localStorage.getItem(key)||'[]'))}catch{setMusicAlbums([])}},[session?.user?.id,session?.user?.user_metadata?.music_albums]);
 useEffect(()=>{const key='vyro-music-playlists-'+(session?.user?.id||'guest');const remote=session?.user?.user_metadata?.music_playlists;if(Array.isArray(remote)){setMusicPlaylists(remote);try{localStorage.setItem(key,JSON.stringify(remote))}catch{};return}try{setMusicPlaylists(JSON.parse(localStorage.getItem(key)||'[]'))}catch{setMusicPlaylists([])}},[session?.user?.id,session?.user?.user_metadata?.music_playlists]);
 useEffect(()=>{if(typeof navigator==='undefined'||!('mediaSession' in navigator))return;try{if(typeof MediaMetadata!=='undefined')navigator.mediaSession.metadata=new MediaMetadata({title:musicName||'موزیک وایرو',artist:musicArtist||'VYRO Muzio',album:'Muzio',artwork:musicCover?[{src:musicCover,sizes:'512x512',type:'image/jpeg'}]:[]});navigator.mediaSession.playbackState=musicIsPlaying?'playing':'paused';navigator.mediaSession.setActionHandler('play',()=>setMusicIsPlaying(true));navigator.mediaSession.setActionHandler('pause',()=>setMusicIsPlaying(false));navigator.mediaSession.setActionHandler('previoustrack',()=>playMusicQueue(-1));navigator.mediaSession.setActionHandler('nexttrack',()=>playMusicQueue(1));}catch{}return()=>{try{['play','pause','previoustrack','nexttrack'].forEach(action=>navigator.mediaSession.setActionHandler(action,null))}catch{}}},[musicName,musicArtist,musicCover,musicIsPlaying,musicQueue,musicQueueIndex]);
 useEffect(()=>{const audio=musicAudioRef.current;if(!audio)return;if(!musicUrl){audio.pause();return}if(musicIsPlaying){const playPromise=audio.play();if(playPromise?.catch)playPromise.catch(()=>setMusicIsPlaying(false))}else audio.pause()},[musicUrl,musicIsPlaying]);
 useEffect(()=>{if(musicUrl)setMusicIsPlaying(true)},[musicUrl]);
 useEffect(()=>{
  const userId=session?.user?.id;
  if(!userId){setConversations([]);setChatCacheLoadedFor('');return}
  let cached=[];
  try{cached=readConversationCache(window.localStorage,userId)}catch{}
  setConversations(cached);
  setChatCacheLoadedFor(userId);
 },[session?.user?.id]);
 useEffect(()=>{
  const userId=session?.user?.id;
  if(!userId||chatCacheLoadedFor!==userId)return;
  try{writeConversationCache(window.localStorage,userId,conversations)}catch{}
 },[conversations,session?.user?.id,chatCacheLoadedFor]);
   useEffect(()=>{if(!chatId){setChatDraft('');return}try{setChatDraft(localStorage.getItem('vyro-chat-draft-'+chatId)||'')}catch{setChatDraft('')}},[chatId]);
 
 useEffect(()=>{const input=chatInputRef.current;if(!input)return;input.style.height='auto';input.style.height=Math.min(input.scrollHeight,140)+'px'},[chatDraft,chatId]);
 useEffect(()=>{try{localStorage.setItem('vyro-pinned-messages',JSON.stringify(pinnedMessageIds))}catch{}},[pinnedMessageIds]);
 useEffect(()=>{try{localStorage.setItem('vyro-message-reactions',JSON.stringify(localMessageReactions))}catch{}},[localMessageReactions]);


 useEffect(()=>{const on=()=>setIsOnline(true),off=()=>{setIsOnline(false);setBackendOnline(false)};window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off)}},[]);
 useEffect(()=>{let active=true;const check=async()=>{if(!navigator.onLine||!supabaseReady){if(active)setBackendOnline(false);return}const {error}=await supabase.from('posts').select('id',{head:true,count:'exact'});if(active)setBackendOnline(!error)};check();const timer=window.setInterval(check,120000);return()=>{active=false;window.clearInterval(timer)}},[]);
 useEffect(()=>{try{localStorage.setItem('vyro-posts',JSON.stringify(posts))}catch{}},[posts]);
 useEffect(()=>{try{localStorage.setItem('vyro-stories',JSON.stringify(stories))}catch{}},[stories]);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem('vyro-settings')||'{}');if(saved.settings)setSettings(v=>({...v,...saved.settings}));if(saved.themeChoice)setThemeChoice(saved.themeChoice==='violet'?'gold':saved.themeChoice);if(saved.customBg)setCustomBg(saved.customBg);if(saved.customAccent)setCustomAccent(saved.customAccent);if(saved.appLanguage)setAppLanguage(saved.appLanguage);if(saved.privacyChoices)setPrivacyChoices(saved.privacyChoices);if(saved.notificationChoices)setNotificationChoices(saved.notificationChoices);if(saved.aiTier)setAiTier('free')}catch{}finally{setSettingsLoaded(true)}},[]);
 useEffect(()=>{if(!settingsLoaded)return;try{localStorage.setItem('vyro-settings',JSON.stringify({settings,themeChoice,customBg,customAccent,appLanguage,privacyChoices,notificationChoices,aiTier}))}catch{}},[settingsLoaded,settings,themeChoice,customBg,customAccent,appLanguage,privacyChoices,notificationChoices,aiTier]);
 useEffect(()=>{const root=document.documentElement;const color=themeChoice==='custom'?{bg:customBg,lime:customAccent,panel:customBg,line:customAccent+'55'}:(themePalettes[themeChoice]||themePalettes.gold);root.style.setProperty('--bg',color.bg);root.style.setProperty('--lime',color.lime);root.style.setProperty('--panel',color.panel);root.style.setProperty('--line',color.line);},[themeChoice,customBg,customAccent]);
 useEffect(()=>{if(!profileViewer?.id||!supabaseReady){setProfileViewerPosts(profileViewer?posts.filter(p=>p.username===profileViewer.username):[]);return}let active=true;const loadProfilePosts=async()=>{const {data,error}=await supabase.from('posts').select('id,content,media_url,media_type,created_at,user_id,profiles(username,display_name,avatar_url,banner_url,bio,role,is_verified)').eq('user_id',profileViewer.id).order('created_at',{ascending:false}).limit(50);if(!active)return;if(error){setProfileViewerPosts(posts.filter(p=>p.username===profileViewer.username));return}setProfileViewerPosts((data||[]).map(p=>({id:p.id,username:p.profiles?.username||profileViewer.username,display_name:p.profiles?.display_name||profileViewer.display_name||'عضو وایرو',avatar_url:p.profiles?.avatar_url||profileViewer.avatar_url||'',banner_url:p.profiles?.banner_url||profileViewer.banner_url||'',bio:p.profiles?.bio||profileViewer.bio||'',role:p.profiles?.role||'user',is_verified:p.profiles?.is_verified===true,user_id:p.user_id,time:new Date(p.created_at).toLocaleString('fa-IR'),content:p.content||'',media_url:p.media_url||'',media_type:p.media_type||''}))) };loadProfilePosts();return()=>{active=false}},[profileViewer?.id,session]);
 useEffect(()=>{if(!session||!supabaseReady||tab!=='messages'||!chatId||String(chatId).startsWith('local-')||String(chatId).startsWith('vyro-service-'))return;let active=true;
  const refresh=async()=>{
   const {data,error}=await supabase.from('messages').select('id,sender_id,content,file_url,message_type,created_at').eq('conversation_id',chatId).order('created_at',{ascending:false}).limit(200);
   if(error||!data||!active)return;
   setChatHistoryHasMore(v=>({...v,[chatId]:data.length>=200}));
   const rows=[...data].reverse();
   const senderIds=[...new Set(rows.map(m=>m.sender_id).filter(Boolean))];
   const {data:senderProfiles}=senderIds.length?await supabase.from('profiles').select('id,username,display_name,avatar_url,role,is_verified').in('id',senderIds):{data:[]};
   const senderMap=new Map((senderProfiles||[]).map(p=>[p.id,p]));
   const filePaths=[...new Set(rows.map(m=>m.file_url||'').filter(path=>path&&!/^https?:\/\//i.test(path)))];
   let signedFiles=new Map();
   if(filePaths.length){
    const {data:signedRows}=await supabase.storage.from('chat-files').createSignedUrls(filePaths,3600);
    signedFiles=new Map((signedRows||[]).map(item=>[item.path,item.signedUrl]).filter(item=>item[1]));
   }
   const messages=rows.map(m=>{
    const rawUrl=m.file_url||'';
    const fileUrl=rawUrl&&!rawUrl.startsWith('http://')&&!rawUrl.startsWith('https://')?(signedFiles.get(rawUrl)||''):rawUrl;
    const sender=senderMap.get(m.sender_id)||{};
    return {id:m.id,sender_id:m.sender_id,sender_username:sender.username||sender.display_name||'',sender_avatar:sender.avatar_url||'',created_at:m.created_at,from:m.sender_id===session.user.id?'me':'them',text:m.content||'',file_url:fileUrl,file_path:rawUrl,message_type:m.message_type||'text',time:new Date(m.created_at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'})};
   });
   if(!active)return;
   const ids=rows.map(m=>m.id);
   const unread=rows.filter(m=>m.sender_id!==session.user.id).map(m=>({message_id:m.id,user_id:session.user.id}));
   if(unread.length&&document.visibilityState==='visible'&&tab==='messages')await supabase.from('message_reads').upsert(unread,{onConflict:'message_id,user_id',ignoreDuplicates:true});
   const [reactionResult,pinResult,readResult]=await Promise.all([
    ids.length?supabase.from('message_reactions').select('message_id,user_id,emoji').in('message_id',ids):Promise.resolve({data:[],error:null}),
    supabase.from('conversation_pins').select('message_id').eq('conversation_id',chatId),
    ids.length?supabase.from('message_reads').select('message_id,user_id').in('message_id',ids):Promise.resolve({data:[],error:null})
   ]);
   if(!active)return;
   if(!reactionResult.error){setLocalMessageReactions(v=>{const next={...v};ids.forEach(id=>delete next[id]);(reactionResult.data||[]).forEach(r=>{next[r.message_id]={...(next[r.message_id]||{}),[r.user_id]:r.emoji}});return next})}
   if(!pinResult.error)setPinnedMessageIds(v=>({...v,[chatId]:(pinResult.data||[]).map(p=>p.message_id)}));
   if(!readResult.error){const sentIds=new Set(rows.filter(m=>m.sender_id===session.user.id).map(m=>m.id));setReadMessageIds((readResult.data||[]).filter(r=>r.user_id!==session.user.id&&sentIds.has(r.message_id)).map(r=>r.message_id))}
   const queued=readChatOutbox(session.user.id).filter(item=>item.conversationId===chatId).map(item=>({
    id:'pending-'+item.clientMessageId,client_message_id:item.clientMessageId,sender_id:item.senderId,from:'me',
    text:item.content,file_url:'',file_path:'',message_type:item.messageType||'text',
    time:new Date(item.createdAt).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'}),delivery_status:'pending'
   }));
   const last=messages[messages.length-1];
   const pendingLast=queued[queued.length-1];
   const mergedMessages=[...messages,...queued];
   setConversations(v=>v.map(x=>x.id===chatId?{...x,messages:mergedMessages,last:pendingLast?.text||last?.text||x.last,time:pendingLast?.time||last?.time||x.time,lastMessageAt:pendingLast?.created_at||last?.created_at||x.lastMessageAt}:x));
  };
  refresh();const channel=supabase.channel('vyro-chat-'+chatId).on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:'conversation_id=eq.'+chatId},()=>refresh()).on('postgres_changes',{event:'*',schema:'public',table:'message_reactions'},()=>refresh()).on('postgres_changes',{event:'*',schema:'public',table:'conversation_pins',filter:'conversation_id=eq.'+chatId},()=>refresh()).on('postgres_changes',{event:'*',schema:'public',table:'message_reads'},()=>refresh()).subscribe();const onVisibility=()=>{if(document.visibilityState==='visible')refresh()};document.addEventListener('visibilitychange',onVisibility);const timer=window.setInterval(refresh,60000);return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility);supabase.removeChannel(channel)}},[session?.user?.id,chatId,tab]);
 useEffect(()=>{
  const term=chatMessageSearch.trim();
  if(!term||!chatId||String(chatId).startsWith('local-')||String(chatId).startsWith('vyro-service-')||!session?.user?.id||!supabaseReady){
   setChatSearchResults(null);setChatSearchLoading(false);return;
  }
  let active=true;
  setChatSearchResults(null);
  const timer=window.setTimeout(async()=>{
   setChatSearchLoading(true);
   try{
    const rows=await chatRepository.searchMessages({conversationId:chatId,query:term,limit:100});
    if(!active)return;
    const filePaths=[...new Set(rows.map(row=>row.file_url||'').filter(path=>path&&!/^https?:\/\//i.test(path)))];
    let signedByPath=new Map();
    if(filePaths.length){
     const {data:signedRows}=await supabase.storage.from('chat-files').createSignedUrls(filePaths,3600);
     signedByPath=new Map((signedRows||[]).map(row=>[row.path,row.signedUrl]).filter(item=>item[1]));
    }
    const senderIds=[...new Set(rows.map(row=>row.sender_id).filter(Boolean))];
    let profilesById=new Map();
    if(senderIds.length){
     const {data:profiles}=await supabase.from('profiles').select('id,username').in('id',senderIds);
     profilesById=new Map((profiles||[]).map(profile=>[profile.id,profile]));
    }
    if(!active)return;
    setChatSearchResults(rows.map(row=>{
     const rawUrl=row.file_url||'';
     return {
      id:row.id,sender_id:row.sender_id,from:row.sender_id===session.user.id?'me':'them',
      text:row.content||'',file_url:rawUrl&&!/^https?:\/\//i.test(rawUrl)?(signedByPath.get(rawUrl)||''):rawUrl,
      file_path:rawUrl,message_type:row.message_type||'text',created_at:row.created_at,
      time:new Date(row.created_at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'}),
      sender_username:profilesById.get(row.sender_id)?.username||''
     };
    }));
   }catch(error){
    if(active){setChatSearchResults([]);setNotice('جست‌وجو در تاریخچهٔ گفتگو انجام نشد: '+(error?.message||'خطای نامشخص'))}
   }finally{if(active)setChatSearchLoading(false)}
  },280);
  return()=>{active=false;window.clearTimeout(timer)};
 },[chatMessageSearch,chatId,session?.user?.id,supabaseReady]);
 useEffect(()=>{
  if(!session?.user?.id||!supabaseReady){setArchivedChatIds([]);setPinnedConversationIds([]);setSavedChatMessages([]);return}
  let active=true;
  const userId=session.user.id;
  setArchivedChatIds([]);setSavedChatMessages([]);
  const loadPersonalChatState=async()=>{
   const [{data:archiveRows,error:archiveError},{data:savedRows,error:savedError}]=await Promise.all([
    supabase.from('conversation_user_settings').select('conversation_id,archived,pinned').eq('user_id',userId),
    supabase.from('saved_messages').select('message_id,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(300)
   ]);
   if(!active)return;
   if(archiveError||savedError){setNotice('همگام‌سازی بایگانی و پیام‌های ذخیره‌شده انجام نشد: '+(archiveError?.message||savedError?.message));return}
   setArchivedChatIds((archiveRows||[]).filter(x=>x.archived).map(x=>x.conversation_id));
   setPinnedConversationIds((archiveRows||[]).filter(x=>x.pinned).map(x=>x.conversation_id));
   const savedIds=(savedRows||[]).map(x=>x.message_id);
   if(!savedIds.length){setSavedChatMessages([]);return}
   const {data:messageRows,error:messageError}=await supabase.from('messages').select('id,conversation_id,content,file_url,message_type,created_at').in('id',savedIds);
   if(!active)return;
   if(messageError){setNotice('بارگذاری پیام‌های ذخیره‌شده انجام نشد: '+messageError.message);return}
   const conversationIds=[...new Set((messageRows||[]).map(x=>x.conversation_id))];
   const {data:conversationRows}=conversationIds.length?await supabase.from('conversations').select('id,title').in('id',conversationIds):{data:[]};
   const titleById=Object.fromEntries((conversationRows||[]).map(x=>[x.id,x.title||'گفت‌وگو']));
   const savedAtById=Object.fromEntries((savedRows||[]).map(x=>[x.message_id,x.created_at]));
   const mapped=await Promise.all((messageRows||[]).map(async m=>{
    let fileUrl=m.file_url||'';
    if(fileUrl&&!fileUrl.startsWith('http')){const {data:signed}=await supabase.storage.from('chat-files').createSignedUrl(fileUrl,3600);fileUrl=signed?.signedUrl||''}
    return{id:String(m.id),conversationId:m.conversation_id,conversationName:titleById[m.conversation_id]||'گفت‌وگو',text:m.content||'پیام رسانه‌ای',file_url:fileUrl,message_type:m.message_type||'text',savedAt:savedAtById[m.id]||m.created_at};
   }));
   if(active)setSavedChatMessages(mapped);
  };

  const loadSavedNote=async()=>{
   const {data,error}=await supabase.from('saved_message_notes').select('id,content').eq('user_id',userId).order('updated_at',{ascending:false}).limit(1).maybeSingle();
   if(!active)return;
   if(error){setNotice('یادداشت پیام‌های ذخیره‌شده بارگذاری نشد: '+error.message);return}
   setSavedNoteId(data?.id||null);setSavedNoteDraft(data?.content||'');
  };
  loadSavedNote();
  loadPersonalChatState();
  const channel=supabase.channel('vyro-chat-personal-state-'+userId)
   .on('postgres_changes',{event:'*',schema:'public',table:'saved_messages',filter:'user_id=eq.'+userId},loadPersonalChatState)
   .on('postgres_changes',{event:'*',schema:'public',table:'conversation_user_settings',filter:'user_id=eq.'+userId},loadPersonalChatState)
   .subscribe();
  return()=>{active=false;supabase.removeChannel(channel)};
 },[session?.user?.id]);
 useEffect(()=>{
  if(!session?.user?.id||!supabaseReady){setSavedMessageItems([]);return}
  let active=true;
  const load=async()=>{
   try{
    const mapped=await chatRepository.listSavedItems(session.user.id,300);
    if(active)setSavedMessageItems(mapped);
   }catch(error){
    if(active)setNotice('Saved Messages بارگذاری نشد: '+(error.message||'خطای نامشخص'));
   }
  };
  load();
  const channel=supabase.channel('vyro-saved-items-'+session.user.id).on('postgres_changes',{event:'*',schema:'public',table:'saved_message_items',filter:'user_id=eq.'+session.user.id},load).subscribe();
  return()=>{active=false;supabase.removeChannel(channel)};
 },[session?.user?.id]);
 useEffect(()=>{if(session){setProfileAvatar(session.user?.user_metadata?.avatar_url||'');setProfileAvatarHistory([...new Set([...(Array.isArray(session.user?.user_metadata?.avatar_history)?session.user.user_metadata.avatar_history:[]),session.user?.user_metadata?.avatar_url].filter(Boolean))].slice(-2));setProfileBanner(session.user?.user_metadata?.banner_url||'');setProfileBio(session.user?.user_metadata?.bio||'به دنیای وایرو خوش اومدی ✨')}},[session]);
 useEffect(()=>{if(session){setProfileAvatar(session.user?.user_metadata?.avatar_url||'');setProfileBanner(session.user?.user_metadata?.banner_url||'');setProfileBio(session.user?.user_metadata?.bio||'به دنیای وایرو خوش اومدی ✨')}},[session]);
 useEffect(()=>{if(!session||!supabaseReady)return;let active=true;const loadPrivacy=async()=>{const {data}=await supabase.from('profiles').select('post_message_access').eq('id',session.user.id).maybeSingle();if(!active||!data)return;const access=data.post_message_access||'all';setPrivacyChoices(v=>({...v,postMessages:access==='following'?'افرادی که دنبال می‌کنم':access==='none'?'هیچکس':'همه'}))};const loadFollowed=async()=>{const [{data},{count:followersCount,error:followersError},{count:followingCount,error:followingError}]=await Promise.all([supabase.from('profile_follows').select('following_id,notifications_enabled').eq('follower_id',session.user.id),supabase.from('profile_follows').select('follower_id',{count:'exact',head:true}).eq('following_id',session.user.id),supabase.from('profile_follows').select('following_id',{count:'exact',head:true}).eq('follower_id',session.user.id)]);if(!active)return;setFollowedUsers((data||[]).map(x=>x.following_id));setNotifiedUsers((data||[]).filter(x=>x.notifications_enabled).map(x=>x.following_id));setProfileFollowerCount(followersError?0:(followersCount||0));setProfileFollowingCount(followingError?0:(followingCount||0))};loadPrivacy();loadFollowed();return()=>{active=false}},[session]);
 useEffect(()=>{if(!session||!supabaseReady)return;let active=true;const checkAccountState=async()=>{const {data}=await supabase.from('profiles').select('account_status').eq('id',session.user.id).maybeSingle();if(!active||!data||data.account_status==='active')return;if(active){setNotice(data.account_status==='suspended'?'حساب تو توسط مدیریت تعلیق شده است.':'این حساب غیرفعال شده است.');await supabase.auth.signOut();setSession(null);setAuthMode('welcome')}};checkAccountState();return()=>{active=false}},[session]);
 useEffect(()=>{if(!session||!supabaseReady)return;let active=true;const loadReferral=async()=>{const [{data:profile},{count,error}]=await Promise.all([supabase.from('profiles').select('invite_code').eq('id',session.user.id).maybeSingle(),supabase.from('profiles').select('id',{count:'exact',head:true}).eq('invited_by',session.user.id)]);if(!active)return;setMyInviteCode(profile?.invite_code||'');setInviteCount(error?0:(count||0));};loadReferral();return()=>{active=false}},[session]);
 useEffect(()=>{if(!session)return;Filesystem.requestPermissions().catch(()=>{});Filesystem.mkdir({path:'VYRO/Downloads',directory:Directory.Documents,recursive:true}).catch(()=>{});},[session]);
 function playDefaultSound(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=audioContextRef.current||(audioContextRef.current=new AC());if(ctx.state==='suspended')ctx.resume();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.setValueAtTime(740,ctx.currentTime);osc.frequency.exponentialRampToValueAtTime(520,ctx.currentTime+0.11);gain.gain.setValueAtTime(0.0001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(0.12,ctx.currentTime+0.015);gain.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+0.19);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+0.2);}catch{}}
 function vyroLocalReasoner(raw){
  const q=String(raw||'').trim(); if(!q)return null;
  if(/^(سلام|درود|hi|hello|hey)(\s|[!،.!؟]*)$/i.test(q))return 'سلام! 👋 می‌توانم محاسبهٔ ساده انجام بدهم، متن را مرتب کنم یا برای حل یک مشکل قدم‌های روشن پیشنهاد بدهم.';
  const math=q.match(/^\s*(-?\d+(?:\.\d+)?)\s*([+*/×÷−-])\s*(-?\d+(?:\.\d+)?)\s*[=؟?]?\s*$/);
  if(math){const x=Number(math[1]),y=Number(math[3]),op=math[2];const z=op==='+'?x+y:(op==='-'||op==='−')?x-y:(op==='*'||op==='×')?x*y:(op==='/'||op==='÷')?(y===0?null:x/y):null;return z===null?'تقسیم بر صفر تعریف نشده است.':'نتیجه: '+String(Number(z.toFixed(8)));}
  if(/کد دعوت|کد معرف|دعوت/.test(q))return 'برای ثبت‌نام، کد دعوت معتبر یکی از کاربران وایرو لازم است. کد اختصاصی خودت را پس از ورود از پروفایل ← تنظیمات ← دعوت دوستان پیدا می‌کنی.';
  if(/موزیو|موسیقی|آهنگ|spotify|اسپاتیفای/i.test(q))return 'برای پیدا کردن آهنگ وارد بخش «موزیو» شو و نام آهنگ یا هنرمند را جست‌وجو کن. نتایج آنلاین به فعال بودن سرویس جست‌وجوی موسیقی وابسته‌اند.';
  if(/رمز|ورود|لاگین|ثبت.?نام|ایمیل/.test(q))return 'برای مشکل ورود، نام کاربری و رمز را بررسی کن. اگر پیام «Email not confirmed» می‌بینی، ایمیل باید از مسیر رسمی سرویس احراز هویت تأیید شود. رمز یا توکن را برای پشتیبانی نفرست.';
  if(/تنظیمات|زبان|ظاهر|رنگ|تم/.test(q))return 'از پروفایل وارد تنظیمات شو. بخش‌های حریم خصوصی، اعلان‌ها، زبان و تنظیمات گفت‌وگو آنجا قرار دارند.';
  if(/خطا|مشکل|کار نمی.?کن|باز نمی.?شود|خراب/.test(q))return 'برای عیب‌یابی: ۱) صفحه را تازه‌سازی کن؛ ۲) اتصال اینترنت را بررسی کن؛ ۳) نام بخش و متن دقیق خطا را بفرست. خطاهای سرور به بررسی سمت سرور نیاز دارند.';
  return null;
 }
 function vyroSupportReply(raw){const q=String(raw||'').trim();if(/^(سلام|درود|hi|hello)/i.test(q))return 'سلام! خوش اومدی 🌟 دقیق بگو در کدام بخش وایرو مشکل داری.';if(/کد دعوت|دعوت|ثبت.?نام/.test(q))return 'برای ثبت‌نام کد دعوت معتبر لازم است. کد را بدون فاصلهٔ اول و آخر وارد کن؛ اگر خطا ادامه داشت، متن خطا را بفرست.';if(/موزیو|موسیقی|آهنگ/.test(q))return 'در موزیو نام آهنگ یا هنرمند را جست‌وجو کن. اگر نتیجه‌ای نمی‌آید، ممکن است سرویس جست‌وجو یا کلید سرور تنظیم نشده باشد.';if(/رمز|ورود|ایمیل/.test(q))return 'نام کاربری و رمز را بررسی کن. رمزت را برای هیچ‌کس نفرست؛ فقط متن خطا را ثبت کن.';if(/ادمین|پشتیبان|انسان|واقعی/.test(q))return 'از گزینهٔ «پیام ناشناس با ادمین» یا «پیام مستقیم با ادمین» استفاده کن. ارسال واقعی به سرویس سمت سرور وابسته است.';return 'نام بخش و متن دقیق خطا را بنویس تا بهتر راهنمایی‌ات کنم. برای مشکلات حساب یا سرور ممکن است بررسی ادمین لازم باشد.';}
 async function askVyroAI(textValue){
  const isImage=textValue.startsWith('لطفاً برای این درخواست تصویر بساز:');
  let prompt=textValue.replace('لطفاً برای این درخواست تصویر بساز:','').trim();
  let linkedPost=null;
  const postMatch=prompt.match(/vyro:\/\/explore\/post\/([a-zA-Z0-9-]+)/i);
  if(postMatch){
   if(!session||!supabaseReady){setAiMessages(prev=>[...prev,{role:'user',text:textValue},{role:'assistant',text:'برای مشاهده و تحلیل پیوندهای داخلی وایرو، ابتدا وارد حساب خودت شو.'}]);return}
   const {data,error}=await supabase.from('posts').select('id,content,media_url,media_type,created_at,user_id,profiles(username,display_name)').eq('id',postMatch[1]).maybeSingle();
   if(error||!data){setAiMessages(prev=>[...prev,{role:'user',text:textValue},{role:'assistant',text:'این پست پیدا نشد یا اجازهٔ مشاهدهٔ آن را نداری. محتوای پیوند خارج از وایرو نمایش داده نمی‌شود.'}]);return}
   linkedPost=data;
   const extraRequest=prompt.replace(postMatch[0],'').trim();prompt='لطفاً محتوای این پست وایرو را تحلیل کن. نوع رسانه: '+(data.media_type||'نامشخص')+'. متن/کپشن: '+(data.content||'بدون کپشن')+'. نشانی رسانهٔ داخل وایرو: '+(data.media_url||'ندارد')+'. سازنده: @'+(data.profiles?.username||'نامشخص')+'. اگر رسانه موزیک‌ویدئو است، فقط بر اساس اطلاعاتی که واقعاً در دسترس داری، خواننده و نام آهنگ را شناسایی کن؛ اگر اطلاعات کافی نیست صریح بگو و حدس قطعی نزن. اگر آهنگ در Muzio پیدا شد، عنوان و هنرمند را برای جست‌وجوی مستقیم پیشنهاد بده. شناسه پست: '+data.id+(extraRequest?' درخواست تکمیلی کاربر: '+extraRequest:'');
  }
  const localAnswer=!isImage&&!linkedPost?vyroLocalReasoner(prompt):null;
  if(localAnswer){setAiMessages(prev=>[...prev,{role:'user',text:textValue},{role:'assistant',text:localAnswer}]);return;}
  const messages=[...aiMessages.map(m=>({role:m.role==='assistant'?'assistant':'user',content:m.text})),{role:'user',content:prompt}];
  setAiMessages(prev=>[...prev,{role:'user',text:textValue}]);setAiLoading(true);
  try{
   if(!supabaseReady)throw new Error('service unavailable');
   const {data,error}=await supabase.functions.invoke('vyro-ai',{body:isImage?{imagePrompt:prompt,tier:aiTier}:{messages,tier:aiTier}});
   if(error){const failure=new Error(error.message||'independent AI request failed');failure.context=error.context;throw failure;}
   const result=data||{};
   if(isImage){if(!result?.imageUrl)throw new Error('image unavailable');setAiMessages(prev=>[...prev,{role:'assistant',text:'تصویر آماده شد ✨',imageUrl:result.imageUrl}]);}
   else{const answer=result?.answer;if(!answer)throw new Error('empty response');setAiMessages(prev=>[...prev,{role:'assistant',text:answer}]);}
  }catch(err){
   let detail=null;try{detail=await err?.context?.clone?.().json()}catch{}
   const engineNotConfigured=detail?.code==='AI_ENGINE_NOT_CONFIGURED'||String(detail?.error||err?.message||'').includes('AI engine is not configured');
   const localAnswer=!isImage&&!linkedPost?vyroLocalReasoner(prompt):null;
   setAiMessages(prev=>[...prev,{role:'assistant',text:localAnswer?localAnswer:engineNotConfigured?'موتور هوش مصنوعی وایرو هنوز به یک سرور مدل متصل نشده است. برای راه‌اندازی بدون کلید OpenAI باید نشانی یک موتور میزبانی‌شدهٔ مستقل در تنظیمات امن سرور ثبت شود.':isImage?'ساخت تصویر آنلاین فعلاً در دسترس نیست؛ این قابلیت به سرویس و کلید سمت سرور نیاز دارد.':linkedPost?'اطلاعات پست دریافت شد، اما موتور تحلیل آنلاین فعلاً پاسخ نداد. تشخیص قطعی آهنگ به فعال بودن موتور چندرسانه‌ای نیاز دارد.':'این درخواست به هوش مصنوعی آنلاین نیاز دارد و سرویس فعلاً پاسخ نداد. اتصال سرور را بررسی کن یا یک کار ساده‌تر بپرس.'}]);
  }finally{setAiLoading(false);}
 }
 useEffect(()=>{let active=true;const timer=window.setTimeout(async()=>{const raw=chatSearch.trim();if(!session||!supabaseReady||!raw.startsWith('@')||raw.length<2){setUserSearchResults([]);return}const term=raw.slice(1).replace(/[^a-zA-Z0-9_.]/g,'');if(!term){setUserSearchResults([]);return}const {data,error}=await supabase.from('profiles').select('id,username,display_name,avatar_url,banner_url,bio,role,is_verified').ilike('username',term+'%').neq('id',session.user.id).order('username').limit(8);if(active)setUserSearchResults(error?[]:(data||[]))},140);return()=>{active=false;window.clearTimeout(timer)}},[chatSearch,session]);
 function playMusicTrack(track,queue=[]){if(!track)return;const source=Array.isArray(queue)&&queue.length?queue:[track];const id=String(track.id||track.url||track.title);const index=source.findIndex(item=>String(item.id||item.url||item.title)===id);setMusicQueue(source);setMusicQueueIndex(index>=0?index:0);setMusicName(track.title||track.name||'موزیک وایرو');setMusicArtist(track.artist||track.channelTitle||track.uploader||'');setMusicCover(track.thumbnail||track.image||'');if(track.source==='youtube'||(!track.preview_url&&String(track.url||'').includes('youtube.com'))){setMusicUrl('');setYoutubePlayingId(track.id||'')}else{setYoutubePlayingId('');setMusicUrl(track.preview_url||track.url||'')}setMusicIsPlaying(true)}
 function playMusicQueue(direction){if(!musicQueue.length){setNotice('ابتدا یک آهنگ از فهرست انتخاب کن.');return}const nextIndex=(musicQueueIndex+direction+musicQueue.length)%musicQueue.length;setMusicQueueIndex(nextIndex);playMusicTrack(musicQueue[nextIndex],musicQueue)}
 function toggleMusicFavorite(track){const key='vyro-music-favorites-'+(session?.user?.id||'guest');const id=String(track.id||track.url||track.title);const exists=musicFavorites.some(x=>String(x.id||x.url||x.title)===id);const next=exists?musicFavorites.filter(x=>String(x.id||x.url||x.title)!==id):[{...track,id},...musicFavorites];setMusicFavorites(next);try{localStorage.setItem(key,JSON.stringify(next))}catch{}if(session&&supabaseReady)supabase.auth.updateUser({data:{music_favorites:next}}).then(({error})=>{if(error)setNotice('علاقه‌مندی‌ها روی همین دستگاه ذخیره شد؛ همگام‌سازی آنلاین انجام نشد.')})}
 function saveMusicAlbums(next){setMusicAlbums(next);const key='vyro-music-albums-'+(session?.user?.id||'guest');try{localStorage.setItem(key,JSON.stringify(next))}catch{}if(session&&supabaseReady)supabase.auth.updateUser({data:{music_albums:next}}).then(({error})=>{if(error)setNotice('آلبوم‌ها روی همین دستگاه ذخیره شدند؛ همگام‌سازی آنلاین انجام نشد.')})}
 function saveMusicPlaylists(next){setMusicPlaylists(next);const key='vyro-music-playlists-'+(session?.user?.id||'guest');try{localStorage.setItem(key,JSON.stringify(next))}catch{}if(session&&supabaseReady)supabase.auth.updateUser({data:{music_playlists:next}}).then(({error})=>{if(error)setNotice('پلی‌لیست‌ها روی همین دستگاه ذخیره شدند؛ همگام‌سازی آنلاین انجام نشد.')})}
 function createMusicPlaylist(){const name=musicPlaylistName.trim();if(!name){setNotice('برای پلی‌لیست یک نام وارد کن.');return}if(musicPlaylists.some(p=>p.name.toLowerCase()===name.toLowerCase())){setNotice('پلی‌لیستی با این نام از قبل وجود دارد.');return}const playlist={id:'playlist-'+Date.now(),name,tracks:[],created_at:new Date().toISOString()};saveMusicPlaylists([playlist,...musicPlaylists]);setMusicPlaylistName('');setActiveMusicPlaylistId(playlist.id);setNotice('پلی‌لیست ساخته شد.')}
 function addTrackToPlaylist(track,playlistId){const id=String(track.id||track.url||track.title);saveMusicPlaylists(musicPlaylists.map(p=>p.id!==playlistId?p:{...p,tracks:p.tracks.some(t=>String(t.id||t.url||t.title)===id)?p.tracks:[{...track,id},...p.tracks]}));setMusicTrackMenuId(null);setNotice('آهنگ به پلی‌لیست اضافه شد.')}
 function removeMusicPlaylist(playlistId){const playlist=musicPlaylists.find(p=>p.id===playlistId);if(!playlist)return;if(!window.confirm('پلی‌لیست «'+playlist.name+'» حذف شود؟ آهنگ‌های اصلی حذف نمی‌شوند.'))return;saveMusicPlaylists(musicPlaylists.filter(p=>p.id!==playlistId));if(activeMusicPlaylistId===playlistId)setActiveMusicPlaylistId(null)}
 function createMusicAlbum(){const name=musicAlbumName.trim();if(!name){setNotice('برای آلبوم یک نام وارد کن.');return}if(musicAlbums.some(a=>a.name.toLowerCase()===name.toLowerCase())){setNotice('آلبومی با این نام از قبل وجود دارد.');return}const album={id:'album-'+Date.now(),name,tracks:[],created_at:new Date().toISOString()};saveMusicAlbums([album,...musicAlbums]);setMusicAlbumName('');setActiveMusicAlbumId(album.id);setNotice('آلبوم ساخته شد.')}
 function addTrackToAlbum(track,albumId){const id=String(track.id||track.url||track.title);const next=musicAlbums.map(a=>a.id!==albumId?a:{...a,tracks:a.tracks.some(t=>String(t.id||t.url||t.title)===id)?a.tracks:[{...track,id},...a.tracks]});saveMusicAlbums(next);setMusicTrackMenuId(null);setNotice('آهنگ به آلبوم اضافه شد.')}
 function removeMusicAlbum(albumId){const album=musicAlbums.find(a=>a.id===albumId);if(!album)return;if(!window.confirm('آلبوم «'+album.name+'» حذف شود؟ آهنگ‌های اصلی حذف نمی‌شوند.'))return;saveMusicAlbums(musicAlbums.filter(a=>a.id!==albumId));if(activeMusicAlbumId===albumId)setActiveMusicAlbumId(null)}
 function shareMusicTrack(track){const url=track.url||('https://www.youtube.com/watch?v='+track.id);if(navigator.share)navigator.share({title:track.title||'موزیک وایرو',url}).catch(()=>{});else if(navigator.clipboard?.writeText)navigator.clipboard.writeText(url).then(()=>setNotice('پیوند آهنگ کپی شد.')).catch(()=>window.open(url,'_blank','noopener,noreferrer'));else window.open(url,'_blank','noopener,noreferrer')}
 async function searchMusic(){
  const q=musicName.trim();if(!q){setNotice('نام آهنگ یا هنرمند را بنویس.');return;}
  setMusicLoading(true);setMusicSearched(true);setMusicSearchError('');setYoutubeResults([]);setYoutubeFallbackUrl('');setYoutubePlayingId('');setMusicUrl('');setMusicIsPlaying(false);
  const youtubeFallback='https://www.youtube.com/results?search_query='+encodeURIComponent(q+' music');
  try{
   if(!supabaseReady)throw new Error('اتصال Supabase در نسخهٔ وب تنظیم نشده است.');
   const {data,error}=await supabase.functions.invoke('youtube-music-search',{body:{query:q}});
   if(error)throw error;
   if(data?.setupRequired){
    setMusicSearchError('کلید YouTube هنوز از داخل تابع Supabase قابل‌دسترسی نیست. در بخش Edge Function Secrets، نام دقیق YOUTUBE_API_KEY را بررسی کن.');
    setYoutubeFallbackUrl(data?.fallbackUrl||youtubeFallback);
   }else if(data?.error){
    setMusicSearchError('جست‌وجوی YouTube خطا داد: '+String(data.error));
    setYoutubeFallbackUrl(data?.fallbackUrl||youtubeFallback);
   }else if(data?.results?.length){
    setYoutubeResults(data.results);setYoutubeFallbackUrl('');
   }else{
    setMusicSearchError('برای این عبارت نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کن.');
    setYoutubeFallbackUrl(data?.fallbackUrl||youtubeFallback);
   }
  }catch(err){
   setMusicSearchError('اتصال به سرویس جست‌وجوی موزیک ناموفق بود. '+(err?.message||'وضعیت اتصال Supabase را بررسی کن.'));
   setYoutubeResults([]);setYoutubeFallbackUrl(youtubeFallback);
  }finally{setMusicLoading(false)}
 }

 async function uploadProfileAsset(e,kind){const file=e.target.files?.[0];if(!file)return;const local=URL.createObjectURL(file);if(kind==='avatar')setProfileAvatar(local);else setProfileBanner(local);if(!supabaseReady||!session){setNotice('تصویر انتخاب شد؛ برای ذخیره بین دستگاه‌ها باید وارد حساب شوی.');return}try{const ext=(file.name.split('.').pop()||'jpg').replace(/[^a-zA-Z0-9]/g,'');const path=`${session.user.id}/${kind}-${Date.now()}.${ext}`;const {error}=await supabase.storage.from('avatars').upload(path,file,{upsert:true});if(error)throw error;const {data}=supabase.storage.from('avatars').getPublicUrl(path);const url=data.publicUrl;if(kind==='avatar')setProfileAvatar(url);else setProfileBanner(url);let metadata;if(kind==='avatar'){const next=[...profileAvatarHistory.filter(x=>x!==url),url].slice(-2);setProfileAvatarHistory(next);metadata={avatar_url:url,avatar_history:next}}else metadata={banner_url:url};const {error:profileError}=await supabase.from('profiles').update(kind==='avatar'?{avatar_url:url}:{banner_url:url}).eq('id',session.user.id);if(profileError)throw profileError;const {error:metaError}=await supabase.auth.updateUser({data:metadata});if(metaError)throw metaError;setNotice('تصویر پروفایل ذخیره شد.')}catch(err){setNotice('تصویر فعلاً فقط در همین دستگاه نمایش داده می‌شود؛ دسترسی ذخیره‌سازی آواتار باید فعال شود.')}}
 async function saveDownload(url,filename='download'){try{const response=await fetch(url);if(!response.ok)throw new Error('download failed');const blob=await response.blob();const reader=new FileReader();reader.onloadend=async()=>{try{const base64=String(reader.result).split(',')[1];await Filesystem.writeFile({path:'VYRO/Downloads/'+filename.replace(/[^a-zA-Z0-9._-]/g,'_'),data:base64,directory:Directory.Documents,recursive:true});setNotice('فایل در پوشهٔ VYRO/Downloads در فضای اسناد برنامه ذخیره شد.');}catch{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();URL.revokeObjectURL(a.href);setNotice('دانلود در دستگاه شروع شد.');}};reader.readAsDataURL(blob);}catch{window.open(url,'_blank','noopener,noreferrer');setNotice('این منبع دانلود مستقیم را نمی‌پذیرد؛ در مرورگر باز شد.');}}
 function markServiceChatRead(service){
  if(!['support','code'].includes(service)||!session?.user?.id)return;
  localStorage.setItem('vyro-service-read-'+session.user.id+'-'+service,String(Date.now()));
  setServiceChatState(v=>({...v,[service]:{...(v[service]||{}),unread:0}}));
 }
 async function recordSecurityLogin(nextSession,eventName='SIGNED_IN'){
  if(!nextSession?.user?.id||!supabaseReady)return;
  try{
   const payload=nextSession.access_token?.split('.')[1]||'';
   const normalized=payload.replace(/-/g,'+').replace(/_/g,'/');
   const claims=payload?JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,'='))):{};
   const sessionId=claims.session_id;
   if(!sessionId)return;
   const ua=typeof navigator!=='undefined'?navigator.userAgent:'';
   const platform=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)?'iOS':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'دستگاه ناشناس';
   const androidModel=ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
   const androidName=androidModel?.[1]?.replace(/Build\/.*/,'').trim()||'';
   const usableAndroidName=androidName&&!/^(K|wv|x86|arm|Android)$/i.test(androidName);
   const deviceModel=platform==='Android'?(usableAndroidName?androidName:'اندروید (مدل توسط مرورگر مخفی شده)'):(/iPhone/i.test(ua)?'iPhone':/iPad/i.test(ua)?'iPad':platform==='Windows'?'Windows PC':platform);
   const browser=/Edg\//i.test(ua)?'Microsoft Edge':/Firefox\//i.test(ua)?'Firefox':/Chrome\//i.test(ua)?'Chrome':/Safari\//i.test(ua)?'Safari':'مرورگر ناشناس';
   const provider=nextSession.user?.app_metadata?.provider||nextSession.user?.identities?.[0]?.provider||'email';
   const loginMethod=provider==='google'?'Google':provider==='email'?'ایمیل و رمز عبور':provider;
   const {data,error}=await supabase.functions.invoke('vyro-login-event',{body:{session_id:sessionId,login_method:loginMethod,platform,device_model:deviceModel,browser,entry_path:typeof window!=='undefined'?window.location.host+window.location.pathname:'Vyro',user_agent:ua,event:eventName}});
   if(error)throw error;
   if(data?.ok){
    setNotice('ورود جدید ثبت شد. جزئیات و هشدار امنیتی در گفت‌وگوی Vyro Support ارسال شد.');
    window.dispatchEvent(new Event('vyro-security-event'));
    const {data:events}=await supabase.from('security_login_events').select('id,session_id,login_method,platform,device_model,browser,entry_path,ip_address,created_at,support_conversation_id').eq('user_id',nextSession.user.id).order('created_at',{ascending:false}).limit(12);
    setSecurityLoginEvents(events||[]);
   }
  }catch(error){console.warn('Vyro security login event:',error?.message||error);setNotice('ورود انجام شد، اما ثبت هشدار امنیتی کامل نشد. بخش دستگاه‌ها را بررسی کن.')}
 }
 useEffect(()=>{
  if(!supabaseReady){setAuthChecked(true);return}
  supabase.auth.getSession().then(({data})=>{setSession(data.session);setAuthChecked(true)});
  const {data:listener}=supabase.auth.onAuthStateChange((event,next)=>{
   setSession(next);setAuthChecked(true);
   if(next&&['SIGNED_IN','SIGNED_UP'].includes(event))window.setTimeout(()=>recordSecurityLogin(next,event),0);
  });
  return()=>listener.subscription.unsubscribe();
 },[]);
 useEffect(()=>{
  if(!session?.user?.id||!supabaseReady){setSecurityLoginEvents([]);return}
  let active=true;
  supabase.from('security_login_events').select('id,session_id,login_method,platform,device_model,browser,entry_path,ip_address,created_at,support_conversation_id').eq('user_id',session.user.id).order('created_at',{ascending:false}).limit(12).then(({data})=>{if(active)setSecurityLoginEvents(data||[])});
  return()=>{active=false};
 },[session?.user?.id]);
 useEffect(()=>{
  if(!session?.user?.id||!supabaseReady){setServiceChatState({support:{unread:0,last:'پشتیبانی حساب و اعلان‌های امنیتی وایرو',time:''},code:{unread:0,last:'همراه برنامه‌نویسی و موتور کد زنده',time:''}});return}
  let active=true;
  const userId=session.user.id;
  const readKey=service=>'vyro-service-read-'+userId+'-'+service;
  const refresh=async()=>{
   const {data:threads,error}=await supabase.from('vyro_ai_conversations').select('id,service,updated_at,title').eq('user_id',userId).in('service',['support','code']).order('updated_at',{ascending:false}).limit(100);
   if(!active||error)return;
   const ids=(threads||[]).map(item=>item.id);
   const {data:messages,error:messageError}=ids.length?await supabase.from('vyro_ai_messages').select('conversation_id,role,content,created_at').eq('user_id',userId).in('conversation_id',ids).order('created_at',{ascending:false}).limit(300):{data:[],error:null};
   if(!active||messageError)return;
   const next={};
   for(const service of ['support','code']){
    const serviceIds=new Set((threads||[]).filter(item=>item.service===service).map(item=>item.id));
    const rows=(messages||[]).filter(item=>serviceIds.has(item.conversation_id));
    const latest=rows[0];
    let lastRead=Number(localStorage.getItem(readKey(service))||0);
    if(chatId==='vyro-service-'+service){lastRead=Date.now();localStorage.setItem(readKey(service),String(lastRead))}
    const unread=rows.filter(item=>item.role==='assistant'&&new Date(item.created_at).getTime()>lastRead).length;
    next[service]={
     unread,
     last:latest?(latest.role==='user'?'تو: ':'')+String(latest.content||'پیام جدید').slice(0,90):(service==='support'?'پشتیبانی حساب و اعلان‌های امنیتی وایرو':'همراه برنامه‌نویسی و موتور کد زنده'),
     time:latest?new Date(latest.created_at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'}):''
    };
   }
   setServiceChatState(next);
  };
  refresh();
  const channel=supabase.channel('vyro-service-chat-list-'+userId)
   .on('postgres_changes',{event:'*',schema:'public',table:'vyro_ai_messages',filter:'user_id=eq.'+userId},refresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'vyro_ai_conversations',filter:'user_id=eq.'+userId},refresh)
   .subscribe();
  const timer=window.setInterval(refresh,30000);
  window.addEventListener('vyro-security-event',refresh);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('vyro-security-event',refresh);supabase.removeChannel(channel)};
 },[session?.user?.id,chatId]);
 useEffect(()=>{
  if(!session?.user?.id||!supabaseReady){setDeviceSessionInfo(null);setDeviceSessions([]);return}
  let active=true;
  const userId=session.user.id;
  const ua=typeof navigator!=='undefined'?navigator.userAgent:'';
  const device=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)?'iPhone / iPad':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'دستگاه ناشناس';
  const browser=/Edg\//i.test(ua)?'Microsoft Edge':/Firefox\//i.test(ua)?'Firefox':/Chrome\//i.test(ua)?'Chrome':/Safari\//i.test(ua)?'Safari':'مرورگر ناشناس';
  let claims={};
  try{const payload=session.access_token?.split('.')[1];if(payload){const normalized=payload.replace(/-/g,'+').replace(/_/g,'/');claims=JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,'=')))}}catch{}
  const sessionId=claims.session_id;
  if(!sessionId){setDeviceSessionInfo(null);setDeviceSessions([]);return}
  const entryPath=typeof window!=='undefined'?(window.location.host+(window.location.pathname||'/')):'Vyro';
  const loadRows=async()=>{
   const {data,error}=await supabase.from('devices').select('id,session_id,device_name,platform,browser,entry_path,login_at,last_active,revoked_at').eq('user_id',userId).order('login_at',{ascending:false});
   if(active&&!error)setDeviceSessions(data||[]);
  };
  const heartbeat=async()=>{
   const {data:row,error}=await supabase.from('devices').select('id,session_id,device_name,platform,browser,entry_path,login_at,last_active,revoked_at').eq('user_id',userId).eq('session_id',sessionId).maybeSingle();
   if(!active)return;
   if(error){setDeviceSessionInfo(null);return}
   if(row?.revoked_at){
    await supabase.auth.signOut({scope:'local'});
    if(active)setNotice('این نشست از دستگاه دیگری پایان داده شده است.');
    return;
   }
   const now=new Date().toISOString();
   if(!row){
    const {error:insertError}=await supabase.from('devices').insert({user_id:userId,session_id:sessionId,device_name:device,platform:device,browser,entry_path:entryPath,last_active:now});
    if(insertError&&insertError.code!=='23505'){setNotice('ثبت نشست دستگاه انجام نشد؛ تنظیمات دسترسی پایگاه داده را بررسی کن.');return}
   }else{
    const {error:updateError}=await supabase.from('devices').update({device_name:device,platform:device,browser,entry_path:entryPath,last_active:now}).eq('id',row.id).eq('user_id',userId);
    if(updateError){setNotice('به‌روزرسانی وضعیت نشست انجام نشد.');return}
   }
   const {data:current}=await supabase.from('devices').select('id,session_id,device_name,platform,browser,entry_path,login_at,last_active,revoked_at').eq('user_id',userId).eq('session_id',sessionId).maybeSingle();
   if(!active)return;
   if(current?.revoked_at){await supabase.auth.signOut({scope:'local'});return}
   if(current)setDeviceSessionInfo({id:current.id,sessionId:current.session_id,device:current.device_name||device,browser:current.browser||browser,entryPath:current.entry_path||entryPath,loginAt:current.login_at||current.last_active});
   await loadRows();
  };
  heartbeat();
  const timer=window.setInterval(heartbeat,20000);
  return()=>{active=false;window.clearInterval(timer)};
 },[session?.user?.id,session?.access_token,supabaseReady]);
 useEffect(()=>{
  if(!session?.user?.id||!supabaseReady||!chatId){setChatMembers([]);setChatManageOpen(false);return}
  let active=true;
  const loadMembers=async()=>{
   const {data,error}=await supabase.from('conversation_members').select('user_id,joined_at,profiles(username,display_name,avatar_url)').eq('conversation_id',chatId).order('joined_at',{ascending:true});
   if(active&&!error)setChatMembers(data||[]);
  };
  loadMembers();
  const channel=supabase.channel('vyro-members-'+chatId).on('postgres_changes',{event:'*',schema:'public',table:'conversation_members',filter:'conversation_id=eq.'+chatId},loadMembers).subscribe();
  return()=>{active=false;supabase.removeChannel(channel)};
 },[session?.user?.id,chatId,supabaseReady]);
 // Retry text messages that were safely queued while the device was offline.
 useEffect(()=>{
  const userId=session?.user?.id;
  if(!userId||!supabaseReady)return;
  let active=true;
  let flushing=false;
  const flushOutbox=async()=>{
   if(!active||flushing||(typeof navigator!=='undefined'&&!navigator.onLine))return;
   flushing=true;
   try{
    let queue=readChatOutbox(userId);
    while(active&&queue.length){
     const item=queue[0];
     try{
      const data=await chatRepository.sendMessage({
       conversationId:item.conversationId,senderId:item.senderId,content:item.content,
       messageType:item.messageType||'text',clientMessageId:item.clientMessageId
      });
      if(!active)return;
      queue=queue.filter(row=>row.clientMessageId!==item.clientMessageId);
      writeChatOutbox(userId,queue);
      const time=new Date(data.created_at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'});
      setConversations(rows=>rows.map(row=>{
       if(row.id!==item.conversationId)return row;
       const withoutPending=(row.messages||[]).filter(message=>message.id!=='pending-'+item.clientMessageId);
       const alreadyExists=withoutPending.some(message=>message.id===data.id||message.client_message_id===item.clientMessageId);
       return {...row,last:item.displayText||item.content,time,messages:alreadyExists?withoutPending:[...withoutPending,{id:data.id,client_message_id:item.clientMessageId,sender_id:userId,from:'me',text:item.content,file_url:'',file_path:'',message_type:item.messageType||'text',time}]};
      }));
     }catch(error){
      if(active)console.warn('Queued chat message will retry:',error?.message||error);
      break;
     }
    }
   }catch(error){if(active)console.warn('Chat outbox could not be read:',error?.message||error)}
   finally{flushing=false}
  };
  window.addEventListener('online',flushOutbox);
  const timer=window.setInterval(flushOutbox,12000);
  flushOutbox();
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('online',flushOutbox)};
 },[session?.user?.id,supabaseReady]);
 // Keep chat synchronization alive independently from the selected app tab.
 // Incoming messages and conversation changes continue to refresh the inbox while
 // the user browses Explore, AI, Muzio, or Profile.
 useEffect(()=>{
  const userId=session?.user?.id;
  if(!userId||!supabaseReady)return;
  let active=true;
  let refreshTimer=null;
  let syncTimer=null;
  let inFlight=false;
  let refreshPending=false;
  let realtimeConnected=false;
  const loadChats=async()=>{
   if(!active)return;
   if(inFlight){refreshPending=true;return}
   inFlight=true;
   try{
    const currentName=(session.user?.user_metadata?.username||session.user?.email?.split('@')[0]||'').toLowerCase();
    const mapped=await chatRepository.listConversations(userId,currentName);
    if(!active)return;
    const queued=readChatOutbox(userId);
    setConversations(current=>{
     const currentById=new Map(current.map(row=>[row.id,row]));
     const merged=mapped.map(row=>{
      const existing=currentById.get(row.id);
      const baseMessages=mergeConversationMessages(existing?.messages||[],row.messages||[]);
      const pending=queued.filter(item=>item.conversationId===row.id).map(item=>({
       id:'pending-'+item.clientMessageId,client_message_id:item.clientMessageId,sender_id:item.senderId,from:'me',
       text:item.content,file_url:'',file_path:'',message_type:item.messageType||'text',created_at:item.createdAt,
       time:new Date(item.createdAt).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'}),delivery_status:'pending'
      }));
      const baseWithoutPending=baseMessages.filter(message=>!String(message.id).startsWith('pending-'));
      const messages=[...baseWithoutPending,...pending];
      const latestPending=pending[pending.length-1];
      return {...row,messages,last:latestPending?.text||row.last,time:latestPending?.time||row.time};
     });
     return [...merged,...current.filter(row=>String(row.id).startsWith('local-'))];
    });
   }catch(error){
    if(active)console.warn('Background chat synchronization failed:',error?.message||error);
   }finally{
    inFlight=false;
    if(active&&refreshPending){refreshPending=false;scheduleRefresh()}
   }
  };
  const scheduleRefresh=()=>{
   if(refreshTimer)window.clearTimeout(refreshTimer);
   refreshTimer=window.setTimeout(loadChats,350);
  };
  const refreshChatSettings=async()=>{
   const {data,error}=await supabase.from('conversation_user_settings').select('conversation_id,archived,pinned').eq('user_id',userId);
   if(!active||error)return;
   setArchivedChatIds((data||[]).filter(row=>row.archived).map(row=>row.conversation_id));
   setPinnedConversationIds((data||[]).filter(row=>row.pinned).map(row=>row.conversation_id));
  };
  const channel=supabase.channel('vyro-chat-live-'+userId)
   .on('postgres_changes',{event:'*',schema:'public',table:'messages'},scheduleRefresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'conversations'},scheduleRefresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'conversation_members'},scheduleRefresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'message_reads'},scheduleRefresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'conversation_user_settings',filter:'user_id=eq.'+userId},()=>{scheduleRefresh();refreshChatSettings()})
   .subscribe(status=>{
    if(!active)return;
    if(status==='SUBSCRIBED'){realtimeConnected=true;loadChats()}
    else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){realtimeConnected=false;console.warn('Vyro chat realtime status:',status)}
   });
  const refreshOnReturn=()=>{
   if(typeof document==='undefined'||document.visibilityState==='visible')loadChats();
  };
  window.addEventListener('focus',refreshOnReturn);
  window.addEventListener('online',refreshOnReturn);
  document.addEventListener('visibilitychange',refreshOnReturn);
  loadChats();
  // Poll only while realtime is disconnected; normal operation stays event-driven.
  syncTimer=window.setInterval(()=>{if(!realtimeConnected&&document.visibilityState==='visible')loadChats()},30000);
  return()=>{
   active=false;
   if(refreshTimer)window.clearTimeout(refreshTimer);
   if(syncTimer)window.clearInterval(syncTimer);
   window.removeEventListener('focus',refreshOnReturn);
   window.removeEventListener('online',refreshOnReturn);
   document.removeEventListener('visibilitychange',refreshOnReturn);
   supabase.removeChannel(channel);
  };
 },[session?.user?.id,supabaseReady]);
 useEffect(()=>{
  if(!supabaseReady)return;
  let active=true;
  const loadExplore=async()=>{
   const [postResult,storyResult]=await Promise.all([
    supabase.from('posts').select('id,content,media_url,media_type,created_at,user_id,profiles(username,display_name,avatar_url,banner_url,bio,role,is_verified)').order('created_at',{ascending:false}).limit(24),
    supabase.from('stories').select('id,user_id,text_content,media_url,expires_at,created_at,profiles(username,role,is_verified)').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(24)
   ]);
   if(!active)return;
   if(postResult.data)setPosts(postResult.data.map(p=>({id:p.id,username:p.profiles?.username||'vyro_user',role:p.profiles?.role||'user',is_verified:p.profiles?.is_verified===true,display_name:p.profiles?.display_name||'عضو وایرو',avatar_url:p.profiles?.avatar_url||'',banner_url:p.profiles?.banner_url||'',bio:p.profiles?.bio||'',user_id:p.user_id,time:new Date(p.created_at).toLocaleString('fa-IR'),content:p.content||'',media_url:p.media_url||'',media_type:p.media_type||'',likes:0})));
   const ownStoryIds=(storyResult.data||[]).filter(row=>session?.user?.id&&row.user_id===session.user.id).map(row=>row.id);
   let storyViewRows=[];
   if(ownStoryIds.length){
    const {data:viewRows,error:viewError}=await supabase.from('story_views').select('id,story_id,viewer_id,viewed_at').in('story_id',ownStoryIds).order('viewed_at',{ascending:false}).limit(500);
    if(!viewError)storyViewRows=viewRows||[];
   }
   const viewerIds=[...new Set(storyViewRows.map(row=>row.viewer_id).filter(Boolean))];
   const {data:viewerProfiles}=viewerIds.length?await supabase.from('profiles').select('id,username,display_name,avatar_url').in('id',viewerIds):{data:[]};
   const viewerById=new Map((viewerProfiles||[]).map(row=>[row.id,row]));
   const viewersByStory=new Map();
   storyViewRows.forEach(row=>{const profile=viewerById.get(row.viewer_id)||{};const list=viewersByStory.get(row.story_id)||[];list.push({id:row.viewer_id,username:profile.username||profile.display_name||'vyro_user',avatar_url:profile.avatar_url||'',viewed_at:row.viewed_at});viewersByStory.set(row.story_id,list)});
   if(storyResult.data)setStories(storyResult.data.map(row=>({id:row.id,user_id:row.user_id,username:row.profiles?.username||'vyro_user',role:row.profiles?.role||'user',is_verified:row.profiles?.is_verified===true,text:row.text_content||'',media_url:row.media_url||'',createdAt:new Date(row.created_at).getTime(),expiresAt:row.expires_at,online:true,viewers:viewersByStory.get(row.id)||[],views_count:(viewersByStory.get(row.id)||[]).length})));
   const [{data:r},{data:c}]=await Promise.all([
    supabase.from('post_reactions').select('id,post_id,user_id,reaction_type'),
    supabase.from('post_comments').select('id,post_id,user_id,content,created_at,profiles(username,role,is_verified)').order('created_at',{ascending:true}).limit(120)
   ]);
   if(active&&r)setPostReactions(r);
   if(active&&c)setPostComments(c);
  };
  if(tab==='explore')loadExplore();
  let live=supabase.channel('vyro-social-live-'+tab);
  if(tab==='explore'){
   live=live.on('postgres_changes',{event:'*',schema:'public',table:'posts'},loadExplore)
    .on('postgres_changes',{event:'*',schema:'public',table:'stories'},loadExplore)
    .on('postgres_changes',{event:'*',schema:'public',table:'story_views'},loadExplore)
    .on('postgres_changes',{event:'*',schema:'public',table:'post_reactions'},async()=>{const {data}=await supabase.from('post_reactions').select('id,post_id,user_id,reaction_type');if(active&&data)setPostReactions(data)})
    .on('postgres_changes',{event:'*',schema:'public',table:'post_comments'},async()=>{const {data}=await supabase.from('post_comments').select('id,post_id,user_id,content,created_at,profiles(username,role,is_verified)').order('created_at',{ascending:true}).limit(120);if(active&&data)setPostComments(data)});
  }
  live.subscribe();
  return()=>{active=false;supabase.removeChannel(live)};
 },[session?.user?.id,tab]);
 async function authenticate(e){
  e.preventDefault();setBusy(true);setNotice('');
  if(!supabaseReady){setNotice('اتصال آنلاین آماده نیست. مدیر پروژه باید Secrets مربوط به Supabase را در GitHub تنظیم کند.');setBusy(false);return}
  try{
   if(authMode==='signup'){
    if(!termsAccepted)throw new Error('برای ساخت حساب باید قوانین وایرو را بپذیری.');
    const normalizedReferralCode=referralCode.trim().toUpperCase();if(!normalizedReferralCode)throw new Error('وارد کردن کد دعوت برای ثبت‌نام الزامی است.');
    const username=email.trim().replace(/^@/,'').toLowerCase();
    if(!/^[a-z0-9_.]{3,24}$/.test(username))throw new Error('نام کاربری باید ۳ تا ۲۴ حرف انگلیسی، عدد، نقطه یا زیرخط باشد.');
    if(!window.turnstile||turnstileWidgetRef.current===null)throw new Error('سرویس بررسی امنیتی هنوز آماده نیست؛ چند لحظه دیگر دوباره تلاش کن.');
    const token=await new Promise((resolve,reject)=>{
     const timeout=window.setTimeout(()=>{turnstilePendingRef.current=null;reject(new Error('پاسخ بررسی امنیتی دریافت نشد؛ دوباره تلاش کن.'))},18000);
     turnstilePendingRef.current={resolve:value=>{window.clearTimeout(timeout);resolve(value)},reject:error=>{window.clearTimeout(timeout);reject(error)}};
     try{window.turnstile.execute(turnstileWidgetRef.current)}catch(error){window.clearTimeout(timeout);turnstilePendingRef.current=null;reject(error)}
    });
    const captchaResponse=await fetch('https://vyro-ai-engine.vyro-social.workers.dev/verify-turnstile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
    const captchaResult=await captchaResponse.json().catch(()=>({success:false}));
    if(!captchaResponse.ok||captchaResult.success!==true)throw new Error('بررسی امنیتی ناموفق بود؛ دوباره تلاش کن.');
    const signupEmail=username==='mohammad0900'?'hadi.geym1234@gmail.com':username==='najehyouz'?'najeh9808@gmail.com':`${username}@vyro.local`;const {data,error}=await supabase.auth.signUp({email:signupEmail,password,options:{data:{username,display_name:username,referral_code:normalizedReferralCode||null}}});
    setTurnstileToken('');setNotRobot(false);if(window.turnstile&&turnstileWidgetRef.current!==null)window.turnstile.reset(turnstileWidgetRef.current);
    if(error)throw error;
    setNotice(data.session?'ثبت‌نام انجام شد.':'حساب ساخته شد و آمادهٔ ورود است؛ حالا با نام کاربری و رمزت وارد شو.');
   }else{
    const loginId=email.trim().replace(/^@/,'').toLowerCase();
    const isEmail=loginId.includes('@');
    if(!isEmail&&!/^[a-z0-9_.]{3,24}$/.test(loginId))throw new Error('نام کاربری یا ایمیل را درست وارد کن.');
    const loginEmail=isEmail?loginId:loginId==='mohammad0900'?'hadi.geym1234@gmail.com':loginId==='najehyouz'?'najeh9808@gmail.com':`${loginId}@vyro.local`;
    const {error}=await supabase.auth.signInWithPassword({email:loginEmail,password});if(error)throw error;setNotice('ورود موفق بود.');
   }
  }catch(err){if(authMode==='signup'){setTurnstileToken('');setNotRobot(false);turnstilePendingRef.current?.reject(err);turnstilePendingRef.current=null;if(window.turnstile&&turnstileWidgetRef.current!==null)window.turnstile.reset(turnstileWidgetRef.current)}const message=String(err?.message||err?.error_description||err?.details||err?.hint||(typeof err==='string'?err:''));if(/failed to fetch|networkerror|fetch failed|load failed/i.test(message)){setNotice('اتصال به سرور ورود برقرار نشد. اینترنت یا VPN را عوض کن و دوباره تلاش کن؛ این خطا به‌تنهایی به معنی اشتباه بودن رمز نیست.');}else if(/کد معرف واردشده معتبر نیست|invalid referral code/i.test(message)){setNotice('کد دعوت واردشده معتبر نیست؛ کد معتبر یکی از کاربران وایرو را وارد کن.');}else if(/وارد کردن کد دعوت برای ثبت‌نام الزامی است|referral code is required/i.test(message)){setNotice('برای ثبت‌نام وارد کردن کد دعوت الزامی است.');}else if(/email not confirmed/i.test(message)){setNotice('حساب قبلی هنوز تأیید نشده بود. حالا تأیید حساب‌های وایرو اصلاح شده؛ صفحه را تازه کن و دوباره وارد شو.');}else if(/invalid login credentials/i.test(message)){setNotice('نام کاربری یا رمز عبور درست نیست. نام کاربری ادمین را دقیق وارد کن و رمز همان حساب را بررسی کن.');}else if(/user already registered/i.test(message)){setNotice('این نام کاربری قبلاً ثبت شده است؛ از بخش ورود استفاده کن.');}else{setNotice(message||'خطا در اتصال به حساب آنلاین؛ لطفاً دوباره تلاش کن.')}}
  setBusy(false);
 }
 async function logout(){try{if(supabaseReady){const {error}=await supabase.auth.signOut({scope:'local'});if(error)throw error;}setSession(null);setAuthMode('welcome');setTab('explore');setChatId(null);setNotice('از حساب خارج شدی.');}catch(err){setNotice('خروج انجام نشد: '+(err.message||'خطای اتصال'));}}
 async function endDeviceSession(row){
  if(!session?.user?.id||!row?.id||row.session_id===deviceSessionInfo?.sessionId)return;
  setBusy(true);
  try{
   const {data,error}=await supabase.from('devices').update({revoked_at:new Date().toISOString()}).eq('id',row.id).eq('user_id',session.user.id).is('revoked_at',null).select('id').maybeSingle();
   if(error)throw error;
   if(!data)throw new Error('این نشست قبلاً پایان یافته یا دیگر در دسترس نیست.');
   setDeviceSessions(rows=>rows.map(x=>x.id===row.id?{...x,revoked_at:new Date().toISOString()}:x));
   setNotice('درخواست پایان نشست ارسال شد.');
  }catch(err){setNotice('پایان نشست انجام نشد: '+(err.message||'خطای اتصال'));}
  finally{setBusy(false)}
 }
 async function signInWithGoogle(){
  if(!supabaseReady){setNotice('اتصال امن ورود در دسترس نیست.');return}
  setBusy(true);
  try{
   const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin+window.location.pathname}});
   if(error)throw error;
  }catch(error){setNotice('ورود با Google انجام نشد. مطمئن شو ارائه‌دهندهٔ Google در Supabase فعال و Client ID/Secret و نشانی بازگشت تنظیم شده‌اند. '+(error?.message||''));setBusy(false)}
 }
 async function deleteMyAccount(e){e.preventDefault();const username=deleteUsername.trim().replace(/^@/,'').toLowerCase();const expected=String(session?.user?.user_metadata?.username||'').toLowerCase();if(!username||username!==expected){setNotice('نام کاربری با حساب فعلی مطابقت ندارد.');return}if(!deletePassword||deletePassword!==deletePasswordAgain){setNotice('رمز عبور را در هر دو کادر یکسان وارد کن.');return}if(!supabaseReady||!session?.user?.email){setNotice('برای حذف امن حساب باید اتصال آنلاین برقرار باشد.');return}setBusy(true);try{const {error:reauthError}=await supabase.auth.signInWithPassword({email:session.user.email,password:deletePassword});if(reauthError)throw new Error('رمز عبور صحیح نیست.');const {error}=await supabase.functions.invoke('delete-account',{body:{username}});if(error)throw error;await supabase.auth.signOut();setSession(null);setAuthMode('welcome');setNotice('حساب کاربری حذف شد.')}catch(err){setNotice(err.message||'حذف حساب انجام نشد.')}finally{setBusy(false)}}
 async function optimizeImageFile(file){
  if(!file||!file.type?.startsWith('image/')||file.size<1000000)return file;
  return new Promise(resolve=>{
   const url=URL.createObjectURL(file);const img=new Image();
   const finish=value=>{URL.revokeObjectURL(url);resolve(value||file)};
   img.onload=()=>{try{const maxSide=1600;const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));if(scale===1&&file.size<2000000){finish(file);return}const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');if(!ctx){finish(file);return}ctx.drawImage(img,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>{if(!blob){finish(file);return}const base=(file.name||'vyro-image').replace(/\.[^.]+$/,'')||'vyro-image';finish(new File([blob],base+'.jpg',{type:'image/jpeg',lastModified:Date.now()}))},'image/jpeg',0.82)}catch{finish(file)}};
   img.onerror=()=>finish(file);img.src=url;
  });
 }
 async function publish(){
  const content=composer.trim();
  if(!content&&!mediaFile){setNotice('متن یا یک فایل برای انتشار انتخاب کن.');return}
  if(!session||!supabaseReady){setNotice('برای انتشار آنلاین پست یا فایل، ابتدا وارد حساب وایرو شو.');return}
  let mediaUrl=mediaPreview;
  if(mediaFile&&session&&supabaseReady){
   try{
    const uploadFile=await optimizeImageFile(mediaFile);
    const safeName=uploadFile.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const path=`${session.user.id}/${Date.now()}-${safeName}`;
    const {error:uploadError}=await supabase.storage.from('posts').upload(path,uploadFile,{upsert:false,contentType:uploadFile.type||undefined});
    if(uploadError)throw uploadError;
    mediaUrl=supabase.storage.from('posts').getPublicUrl(path).data.publicUrl;
   }catch(err){setNotice('بارگذاری فایل انجام نشد: '+(err.message||'دسترسی مخزن را بررسی کن.'));return}
  }
  let publishedPostId=null;
  if(session&&supabaseReady){
   const storedType=mediaFile?.type||'none';const {data:createdPost,error}=await supabase.from('posts').insert({user_id:session.user.id,content:content||' ',media_url:mediaUrl||null,media_type:storedType}).select('id,created_at').single();
   if(error){setNotice('پست ذخیره نشد: '+error.message);return}
   publishedPostId=createdPost?.id||null;
  }
  const item={id:publishedPostId||'local-'+Date.now(),user_id:session?.user?.id,username:session?.user?.user_metadata?.username||session?.user?.email?.split('@')[0]||'you',display_name:session?'شما':'پیش‌نمایش شما',avatar_url:session?.user?.user_metadata?.avatar_url||'',banner_url:session?.user?.user_metadata?.banner_url||'',time:'همین حالا',content,likes:0,media_url:mediaUrl,media_type:mediaFile?.type||'none'};
  setPosts([item,...posts]);setComposer('');setMediaFile(null);setMediaPreview('');setComposerOpen(false);
  setNotice(session&&supabaseReady?'پست منتشر شد.':'پست در پیش‌نمایش این دستگاه اضافه شد.');
 }
 function canManageExploreItem(item){return !!session?.user?.id&&(item?.user_id===session.user.id||isAdmin)}
 async function openStory(story){
  setStoryViewer(story);
  if(!session?.user?.id||!supabaseReady||!story?.id||story.user_id===session.user.id)return;
  const {error}=await supabase.from('story_views').upsert({story_id:story.id,viewer_id:session.user.id,viewed_at:new Date().toISOString()},{onConflict:'story_id,viewer_id'});
  if(error)console.warn('Vyro story view was not recorded:',error.message);
 }
 async function removeExploreMedia(url){
  if(!url||!supabaseReady)return true;
  try{
   const marker='/storage/v1/object/public/posts/';
   const index=String(url).indexOf(marker);
   if(index<0)return true;
   const path=decodeURIComponent(String(url).slice(index+marker.length).split('?')[0]);
   if(!path)return true;
   const {error}=await supabase.storage.from('posts').remove([path]);
   return !error;
  }catch{return false}
 }
 async function updateExplorePost(post,rawContent){
  if(!canManageExploreItem(post)){setNotice('فقط صاحب پست یا مدیریت وایرو می‌تواند آن را ویرایش کند.');return}
  const content=String(rawContent||'').trim();
  if(!content&&!post.media_url){setNotice('پست باید متن یا رسانه داشته باشد.');return}
  const {error}=await supabase.from('posts').update({content:content||' '}).eq('id',post.id);
  if(error){setNotice('ویرایش پست انجام نشد: '+error.message);return}
  setPosts(rows=>rows.map(row=>row.id===post.id?{...row,content}:row));
  setProfileViewerPosts(rows=>rows.map(row=>row.id===post.id?{...row,content}:row));
  setEditingPost(null);setEditPostDraft('');setNotice('پست ویرایش شد.');
 }
 async function deleteExplorePost(post){
  if(!canManageExploreItem(post)){setNotice('فقط صاحب پست یا مدیریت وایرو می‌تواند آن را حذف کند.');return}
  if(!window.confirm('این پست و رسانهٔ پیوست آن حذف شود؟'))return;
  const {error}=await supabase.from('posts').delete().eq('id',post.id);
  if(error){setNotice('حذف پست انجام نشد: '+error.message);return}
  const mediaClean=await removeExploreMedia(post.media_url);
  setPosts(rows=>rows.filter(row=>row.id!==post.id));
  setProfileViewerPosts(rows=>rows.filter(row=>row.id!==post.id));
  setPostReactions(rows=>rows.filter(row=>row.post_id!==post.id));
  setPostComments(rows=>rows.filter(row=>row.post_id!==post.id));
  setNotice(mediaClean?'پست حذف شد.':'پست حذف شد؛ پاک‌سازی فایل رسانه نیازمند بررسی است.');
 }
 async function updateExploreStory(story,rawText){
  if(!canManageExploreItem(story)){setNotice('فقط صاحب استوری یا مدیریت وایرو می‌تواند آن را ویرایش کند.');return}
  const text=String(rawText||'').trim();
  if(!text&&!story.media_url){setNotice('استوری باید متن یا رسانه داشته باشد.');return}
  const {error}=await supabase.from('stories').update({text_content:text||' '}).eq('id',story.id);
  if(error){setNotice('ویرایش استوری انجام نشد: '+error.message);return}
  const updated={...story,text};
  setStories(rows=>rows.map(row=>row.id===story.id?updated:row));
  setStoryViewer(updated);setEditingStory(null);setEditStoryDraft('');setNotice('استوری ویرایش شد.');
 }
 async function deleteExploreStory(story){
  if(!canManageExploreItem(story)){setNotice('فقط صاحب استوری یا مدیریت وایرو می‌تواند آن را حذف کند.');return}
  if(!window.confirm('این استوری و رسانهٔ پیوست آن حذف شود؟'))return;
  const {error}=await supabase.from('stories').delete().eq('id',story.id);
  if(error){setNotice('حذف استوری انجام نشد: '+error.message);return}
  const mediaClean=await removeExploreMedia(story.media_url);
  setStories(rows=>rows.filter(row=>row.id!==story.id));setStoryViewer(null);
  setNotice(mediaClean?'استوری حذف شد.':'استوری حذف شد؛ پاک‌سازی فایل رسانه نیازمند بررسی است.');
 }
 function chooseMedia(file){
  if(mediaPreview)URL.revokeObjectURL(mediaPreview);
  if(!file){setMediaFile(null);setMediaPreview('');return}
  setMediaFile(file);setMediaPreview(URL.createObjectURL(file));
 }
 async function insertChatMessage({content='',fileUrl=null,displayUrl=null,messageType='text',displayText=null,conversationId=chatId}){
  if(!session||!supabaseReady||!conversationId||String(conversationId).startsWith('local-')){setNotice('برای ارسال پیام واقعی، وارد حساب آنلاین شو و یک گفت‌وگوی آنلاین باز کن.');return false}
  const clientMessageId=createChatClientMessageId();
  const text=displayText||content||'فایل';
  const appendPending=()=>{
   const item={clientMessageId,conversationId,senderId:session.user.id,content:String(content||''),messageType,createdAt:new Date().toISOString(),displayText:text};
   try{
    const queue=readChatOutbox(session.user.id);
    writeChatOutbox(session.user.id,[...queue.filter(row=>row.clientMessageId!==clientMessageId),item]);
   }catch(storageError){setNotice(storageError.message||'پیام در صف محلی ذخیره نشد.');return false}
   const time=new Date(item.createdAt).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'});
   setConversations(rows=>rows.map(row=>row.id===conversationId?{...row,last:text,time,messages:[...(row.messages||[]),{id:'pending-'+clientMessageId,client_message_id:clientMessageId,sender_id:session.user.id,from:'me',text:content||'',file_url:'',file_path:'',message_type:messageType,created_at:item.createdAt,time,delivery_status:'pending'}]}:row));
   setNotice('پیام روی دستگاه ذخیره شد و به‌محض برگشت اتصال، خودکار ارسال می‌شود.');
   return true;
  };
  const offline=typeof navigator!=='undefined'&&!navigator.onLine;
  const earlierQueued=messageType==='text'&&!fileUrl&&readChatOutbox(session.user.id).length>0;
  if(messageType==='text'&&!fileUrl&&(offline||earlierQueued))return appendPending();
  setBusy(true);
  try{
   const data=await chatRepository.sendMessage({conversationId,senderId:session.user.id,content,fileUrl,messageType,clientMessageId});
   const time=new Date(data.created_at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'});
   playDefaultSound();
   setConversations(v=>v.map(c=>{
    if(c.id!==conversationId)return c;
    const existing=c.messages||[];
    const withoutPending=existing.filter(m=>m.id!=='pending-'+clientMessageId);
    const alreadyExists=withoutPending.some(m=>m.id===data.id||m.client_message_id===clientMessageId);
    return {...c,last:text,time,messages:alreadyExists?withoutPending:[...withoutPending,{id:data.id,client_message_id:clientMessageId,sender_id:session.user.id,from:'me',text:content||'',file_url:displayUrl||fileUrl||'',file_path:fileUrl||'',message_type:messageType,time}]};
   }));
   return true;
  }catch(error){
   if(messageType==='text'&&!fileUrl&&isChatNetworkError(error)){
    const queued=appendPending();
    return queued;
   }
   setNotice('پیام ارسال نشد: '+(error.message||'دسترسی گفتگو یا فایل را بررسی کن.'));
   return false;
  }finally{setBusy(false)}
 }
 function insertChatLineBreak(){const input=chatInputRef.current;if(!input){setChatDraft(v=>v+'\n');return}const start=input.selectionStart??chatDraft.length;const end=input.selectionEnd??start;const next=chatDraft.slice(0,start)+'\n'+chatDraft.slice(end);setChatDraft(next);if(chatId){try{localStorage.setItem('vyro-chat-draft-'+chatId,next)}catch{}}requestAnimationFrame(()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,140)+'px';input.focus();input.setSelectionRange(start+1,start+1)})}
 async function sendChat(e){
  e?.preventDefault();const value=chatDraft.trim();if(!value||!chatId||busy)return;
  if(editingMessage){
    const target=editingMessage;
    if(!session?.user?.id||target.sender_id!==session.user.id||!supabaseReady){setNotice('ویرایش فقط برای فرستنده و در حالت آنلاین مجاز است.');return}
    setBusy(true);
    try{
     const {error}=await supabase.from('messages').update({content:value}).eq('id',target.id);
     if(error)throw error;
     setConversations(v=>v.map(c=>c.id===chatId?{...c,messages:c.messages.map(m=>m.id===target.id?{...m,text:value}:m)}:c));
     setEditingMessage(null);setChatDraft('');setNotice('پیام ویرایش شد.');
    }catch(error){setNotice('ویرایش پیام انجام نشد: '+(error?.message||'اتصال یا مجوز پیام را بررسی کن.'))}
    finally{setBusy(false)}
    return;
   }
  const outgoing=replyTarget?`↪ پاسخ به «${String(replyTarget.text||'پیام').slice(0,100)}»\n${value}`:value;
  const ok=await insertChatMessage({content:outgoing,messageType:'text',displayText:value});if(ok){setChatDraft('');setReplyTarget(null);try{localStorage.removeItem('vyro-chat-draft-'+chatId)}catch{}}
 }
 async function toggleMessageSelection(messageId){setSelectedMessageIds(prev=>prev.includes(String(messageId))?prev.filter(id=>id!==String(messageId)):[...prev,String(messageId)]);setMessageMenuId(null);}
 function clearMessageSelection(){setSelectedMessageIds([]);setMessageMenuId(null);}
 async function saveSelectedMessages(){const all=[...(olderChatMessages[chatId]||[]),...(conversations.find(c=>c.id===chatId)?.messages||[])];const selected=all.filter(m=>selectedMessageIds.includes(String(m.id)));for(const message of selected)await handleMessageAction(message,'save');clearMessageSelection();setNotice(`${selected.length.toLocaleString('fa-IR')} پیام ذخیره شد.`);}
 function toggleConversationSelection(conversationId){setSelectedConversationIds(prev=>prev.includes(conversationId)?prev.filter(id=>id!==conversationId):[...prev,conversationId]);setChatRowMenuId(null);}
 async function archiveSelectedConversations(){const ids=[...selectedConversationIds];for(const id of ids)await toggleConversationArchive(id);setSelectedConversationIds([]);setChatEditMode(false);setNotice(`${ids.length.toLocaleString('fa-IR')} گفتگو بایگانی شد.`);}
 function clearConversationSelection(){setSelectedConversationIds([]);setChatEditMode(false);}
 async function toggleConversationArchive(conversationId){
  const isArchived=archivedChatIds.includes(conversationId);
  if(session&&supabaseReady&&!String(conversationId).startsWith('local-')){
   const isPinned=pinnedConversationIds.includes(conversationId);
   const result=(!isArchived||isPinned)
    ?await supabase.from('conversation_user_settings').upsert({user_id:session.user.id,conversation_id:conversationId,archived:!isArchived,pinned:isPinned,updated_at:new Date().toISOString()},{onConflict:'user_id,conversation_id'})
    :await supabase.from('conversation_user_settings').delete().eq('user_id',session.user.id).eq('conversation_id',conversationId);
   if(result.error){setNotice('تغییر بایگانی ذخیره نشد: '+result.error.message);return}
  }
  setArchivedChatIds(v=>isArchived?v.filter(id=>id!==conversationId):[...v,conversationId]);
  setChatRowMenuId(null);
  setNotice(isArchived?'گفت‌وگو از بایگانی خارج شد.':'گفت‌وگو بایگانی شد و در حساب تو همگام می‌شود.');
 }
 async function toggleConversationPin(conversationId){
  if(!session?.user?.id||!supabaseReady||String(conversationId).startsWith('local-'))return;
  const isPinned=pinnedConversationIds.includes(conversationId);
  const isArchived=archivedChatIds.includes(conversationId);
  const {error}=await supabase.from('conversation_user_settings').upsert({
   user_id:session.user.id,conversation_id:conversationId,archived:isArchived,pinned:!isPinned,updated_at:new Date().toISOString()
  },{onConflict:'user_id,conversation_id'});
  if(error){setNotice('سنجاق گفتگو ذخیره نشد: '+error.message);return}
  setPinnedConversationIds(rows=>isPinned?rows.filter(id=>id!==conversationId):[...rows,conversationId]);
  setChatRowMenuId(null);
  setNotice(isPinned?'سنجاق گفتگو برداشته شد.':'گفتگو به بالای فهرست سنجاق شد.');
 }
 async function sendGifFromUrl(gifUrlOverride){
  const raw=(gifUrlOverride||gifUrlDraft).trim();
  let parsed;
  try{parsed=new URL(raw)}catch{setNotice('لینک مستقیم GIF معتبر نیست.');return}
  const host=parsed.hostname.toLowerCase();
  const allowed=parsed.protocol==='https:'&&(host==='media.tenor.com'||host.endsWith('.giphy.com')&&(host.startsWith('media')||host.startsWith('i.')));
  if(!allowed){setNotice('لینک GIF باید از فایل‌های مستقیم GIPHY یا Tenor باشد.');return}
  const ok=await insertChatMessage({content:'GIF',fileUrl:parsed.href,displayUrl:parsed.href,messageType:'image',displayText:'GIF'});
  if(ok){setGifUrlDraft('');setStickerOpen(false);setNotice('GIF به گفت‌وگو ارسال شد.')}
 }
 async function refreshBlockedUsers(){
  if(!session||!supabaseReady){setBlockedUsers([]);return}
  const {data,error}=await supabase.from('blocked_users').select('id,blocked_user_id,created_at').eq('blocker_id',session.user.id).order('created_at',{ascending:false});
  if(error){setNotice('فهرست مسدودها بارگذاری نشد: '+error.message);return}
  const ids=(data||[]).map(x=>x.blocked_user_id);
  const profiles=ids.length?(await supabase.from('profiles').select('id,username,display_name,avatar_url,role,is_verified').in('id',ids)).data||[]:[];
  const byId=new Map(profiles.map(p=>[p.id,p]));
  setBlockedUsers((data||[]).map(x=>({...x,profile:byId.get(x.blocked_user_id)||null})));
 }
 useEffect(()=>{let active=true;(async()=>{if(!session||!supabaseReady){if(active)setBlockedUsers([]);return}const {data,error}=await supabase.from('blocked_users').select('id,blocked_user_id,created_at').eq('blocker_id',session.user.id).order('created_at',{ascending:false});if(error){if(active)setBlockedUsers([]);return}const ids=(data||[]).map(x=>x.blocked_user_id);const profiles=ids.length?(await supabase.from('profiles').select('id,username,display_name,avatar_url,role,is_verified').in('id',ids)).data||[]:[];const byId=new Map(profiles.map(p=>[p.id,p]));if(active)setBlockedUsers((data||[]).map(x=>({...x,profile:byId.get(x.blocked_user_id)||null})))})();return()=>{active=false}},[session]);
 async function blockUser(userId){
  if(!session||!supabaseReady||!userId||userId===session.user.id){setNotice('برای مسدودسازی باید حساب آنلاین داشته باشی.');return}
  const {error}=await supabase.from('blocked_users').upsert({blocker_id:session.user.id,blocked_user_id:userId},{onConflict:'blocker_id,blocked_user_id'});
  if(error){setNotice('مسدودسازی انجام نشد: '+error.message);return}
  await refreshBlockedUsers();setNotice('این حساب به فهرست مسدودها اضافه شد.');
 }
 async function unblockUser(userId){
  if(!session||!supabaseReady)return false;
  const {error}=await supabase.from('blocked_users').delete().eq('blocker_id',session.user.id).eq('blocked_user_id',userId);
  if(error){setNotice('رفع مسدودسازی انجام نشد: '+error.message);return false}
  await refreshBlockedUsers();setNotice('مسدودسازی این حساب برداشته شد.');return true;
 }

 async function sendSavedMessage(){
  const content=savedMessageDraft.trim();
  if(savedMessageLoading)return;
  if(!session?.user?.id||!supabaseReady){setNotice('برای استفاده از Saved Messages باید وارد حساب آنلاین شوی.');return;}
  if(!content)return;
  setSavedMessageLoading(true);
  try{
   const data=await chatRepository.saveSelfMessage({userId:session.user.id,content});
   setSavedMessageItems(v=>[data,...v]);setSavedMessageDraft('');
  }catch(error){setNotice('ارسال پیام به Saved Messages ناموفق بود: '+(error.message||'خطای نامشخص'))}
  finally{setSavedMessageLoading(false)}
 }
 async function sendSavedFile(file){
  if(!file||!session?.user?.id||!supabaseReady)return;
  if(file.size>25*1024*1024){setNotice('حجم فایل Saved Messages نباید بیشتر از ۲۵ مگابایت باشد.');return}
  setSavedMessageLoading(true);
  let uploadedPath='';
  try{
   const safeName=(file.name||'saved-file').replace(/[^a-zA-Z0-9._-]/g,'_');
   uploadedPath=`${session.user.id}/00000000-0000-0000-0000-000000000000/saved/${Date.now()}-${safeName}`;
   const {error:uploadError}=await supabase.storage.from('chat-files').upload(uploadedPath,file,{upsert:false,contentType:file.type||undefined});
   if(uploadError)throw uploadError;
   const type=file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':'file';
   const {data,error}=await supabase.from('saved_message_items').insert({user_id:session.user.id,content:file.name||type,file_url:uploadedPath,message_type:type,metadata:{origin:'self-chat',mime_type:file.type||''}}).select('id,content,file_url,message_type,source_conversation_id,source_message_id,source_title,metadata,created_at').single();
   if(error)throw error;
   const {data:signed}=await supabase.storage.from('chat-files').createSignedUrl(uploadedPath,3600);
   setSavedMessageItems(v=>[{...data,file_path:uploadedPath,file_url:signed?.signedUrl||''},...v]);
   setNotice('فایل در پیام‌های ذخیره‌شده نگهداری شد.');
  }catch(error){
   if(uploadedPath)await supabase.storage.from('chat-files').remove([uploadedPath]);
   setNotice('ذخیره فایل ناموفق بود: '+(error.message||'خطای نامشخص'));
  }finally{setSavedMessageLoading(false);if(savedFileInputRef.current)savedFileInputRef.current.value=''}
 }
 async function deleteSelectedSavedMessages(){
  if(!session?.user?.id||!selectedSavedMessageIds.length)return;
  const selected=savedMessageItems.filter(item=>selectedSavedMessageIds.includes(item.id));
  const {error}=await supabase.from('saved_message_items').delete().eq('user_id',session.user.id).in('id',selectedSavedMessageIds);
  if(error){setNotice('حذف پیام‌های انتخاب‌شده ناموفق بود: '+error.message);return}
  const paths=selected.filter(item=>item.metadata?.owned_file||item.metadata?.origin==='self-chat').map(item=>item.file_path||item.file_url).filter(path=>path&&!/^https?:\/\//i.test(path));
  if(paths.length)await supabase.storage.from('chat-files').remove(paths);
  setSavedMessageItems(v=>v.filter(item=>!selectedSavedMessageIds.includes(item.id)));
  setSelectedSavedMessageIds([]);setNotice('پیام‌های انتخاب‌شده حذف شدند.');
 }

 async function deleteSavedMessageItem(item){
  const {error}=await supabase.from('saved_message_items').delete().eq('id',item.id).eq('user_id',session.user.id);
  if(error){setNotice('حذف پیام ذخیره‌شده ناموفق بود: '+error.message);return}
  const path=item.file_path||item.file_url||'';
  if((item.metadata?.owned_file||item.metadata?.origin==='self-chat')&&path&&!/^https?:\/\//i.test(path))await supabase.storage.from('chat-files').remove([path]);
  setSavedMessageItems(v=>v.filter(x=>x.id!==item.id));
 }
 async function saveSavedMessageNote(){
  if(!session?.user?.id||!supabaseReady){setNotice('برای ذخیرهٔ یادداشت، ابتدا وارد حساب وایرو شو.');return}
  setSavedNoteLoading(true);
  try{
   if(savedNoteId){
    const {error}=await supabase.from('saved_message_notes').update({content:savedNoteDraft,updated_at:new Date().toISOString()}).eq('id',savedNoteId).eq('user_id',session.user.id);
    if(error)throw error;
   }else{
    const {data,error}=await supabase.from('saved_message_notes').insert({user_id:session.user.id,content:savedNoteDraft}).select('id').single();
    if(error)throw error;
    setSavedNoteId(data.id);
   }
   setNotice('یادداشت شخصی ذخیره شد.');
  }catch(error){setNotice('ذخیرهٔ یادداشت انجام نشد: '+(error?.message||'خطای نامشخص'))}
  finally{setSavedNoteLoading(false)}
 }
 async function handleMessageAction(message,action){
  if(action==='save'){
   if(!session?.user?.id||!supabaseReady){setNotice('برای ذخیرهٔ همگام‌شده وارد حساب وایرو شو.');return}
   const sourceId=String(message.id||'');
   const existing=savedMessageItems.find(x=>x.source_message_id===sourceId&&x.source_conversation_id===chatId);
   if(existing){await deleteSavedMessageItem(existing);setNotice('پیام از Saved Messages حذف شد.');return}
   const legacyExisting=savedChatMessages.find(x=>x.id===sourceId&&x.conversationId===chatId);
   if(legacyExisting){
    const {error}=await supabase.from('saved_messages').delete().eq('user_id',session.user.id).eq('message_id',sourceId);
    if(error){setNotice('برداشتن پیام از ذخیره‌شده‌ها انجام نشد: '+error.message);return}
    setSavedChatMessages(v=>v.filter(x=>!(x.id===sourceId&&x.conversationId===chatId)));
    setNotice('پیام از Saved Messages برداشته شد.');return;
   }
   const rawFile=message.file_path||message.file_url||'';
   let savedFilePath=rawFile||null;
   let ownsSavedFile=false;
   if(rawFile&&!/^https?:\/\//i.test(rawFile)){
    const {data:sourceBlob,error:downloadError}=await supabase.storage.from('chat-files').download(rawFile);
    if(downloadError||!sourceBlob){setNotice('فایل اصلی در دسترس نیست و در Saved Messages کپی نشد.');return}
    const safeName=rawFile.split('/').pop().replace(/[^a-zA-Z0-9._-]/g,'_');
    savedFilePath=session.user.id+'/00000000-0000-0000-0000-000000000000/saved/'+Date.now()+'-'+safeName;
    const {error:copyError}=await supabase.storage.from('chat-files').upload(savedFilePath,sourceBlob,{upsert:false,contentType:sourceBlob.type||undefined});
    if(copyError){setNotice('کپی فایل به Saved Messages انجام نشد: '+copyError.message);return}
    ownsSavedFile=true;
   }
   const {data,error}=await supabase.from('saved_message_items').insert({
    user_id:session.user.id,content:message.text||'',file_url:savedFilePath,
    message_type:message.message_type||'text',source_conversation_id:String(chatId||'').startsWith('local-')?null:chatId,
    source_message_id:sourceId.startsWith('local-')?null:(sourceId||null),source_title:conversations.find(c=>c.id===chatId)?.name||'گفت‌وگو',
    metadata:{sender:message.from||'unknown',saved_from:'chat',origin:ownsSavedFile?'saved-forward':'chat-reference',owned_file:ownsSavedFile,original_file_path:rawFile||null}
   }).select('id,content,file_url,message_type,source_conversation_id,source_message_id,source_title,metadata,created_at').single();
   if(error){if(ownsSavedFile&&savedFilePath)await supabase.storage.from('chat-files').remove([savedFilePath]);setNotice('ذخیرهٔ پیام انجام نشد: '+error.message);return}
   setSavedMessageItems(v=>[{...data,file_path:savedFilePath},...v]);setNotice('پیام و پیوست آن در Saved Messages کپی شد.');return
  }

  if(action==='reply'){setReplyTarget(message);setEditingMessage(null);chatInputRef.current?.focus();return}
  if(action==='edit'){const canManage=!!session?.user?.id&&message.sender_id===session.user.id;if(!canManage){setNotice('طبق مجوز فعلی پایگاه داده، فقط فرستنده می‌تواند پیام را ویرایش کند.');return}if(message.file_url||message.file_path){setReplaceAttachmentTarget(message);replaceAttachmentInputRef.current?.click();return}setEditingMessage(message);setReplyTarget(null);setChatDraft(message.text||'');chatInputRef.current?.focus();return}
  if(action==='delete'){const canManage=!!session?.user?.id&&message.sender_id===session.user.id;if(!canManage){setNotice('طبق مجوز فعلی پایگاه داده، فقط فرستنده می‌تواند پیام را حذف کند.');return}if(!session||!supabaseReady){setNotice('برای حذف پیام وارد حساب آنلاین شو.');return}const {error}=await supabase.from('messages').delete().eq('id',message.id);if(error){setNotice('حذف پیام انجام نشد: '+error.message);return}const oldPath=message.file_path||'';let cleanupFailed=false;if(oldPath&&!/^https?:\/\//i.test(oldPath)){const {error:storageError}=await supabase.storage.from('chat-files').remove([oldPath]);cleanupFailed=!!storageError}setConversations(v=>v.map(c=>c.id===chatId?{...c,messages:c.messages.filter(m=>m.id!==message.id)}:c));setNotice(cleanupFailed?'پیام حذف شد، اما پاک‌سازی فایل ذخیره‌شده نیاز به بررسی دارد.':'پیام و فایل پیوست آن حذف شد.');return}
  if(action==='pin'){if(!session||!supabaseReady){setNotice('برای همگام‌سازی سنجاق‌ها وارد حساب آنلاین شو.');return}const isPinned=(pinnedMessageIds[chatId]||[]).includes(message.id);const result=isPinned?await supabase.from('conversation_pins').delete().eq('conversation_id',chatId).eq('message_id',message.id):await supabase.from('conversation_pins').insert({conversation_id:chatId,message_id:message.id,pinned_by:session.user.id});if(result.error){setNotice('سنجاق پیام ذخیره نشد: '+result.error.message);return}setPinnedMessageIds(v=>({...v,[chatId]:isPinned?(v[chatId]||[]).filter(id=>id!==message.id):[...(v[chatId]||[]),message.id]}));setNotice(isPinned?'سنجاق برداشته شد.':'پیام سنجاق شد.');return}
  if(action==='forward'){setForwardingMessage(message);return}
  if(action==='copy'){try{await navigator.clipboard.writeText(message.text||message.file_url||'');setNotice('متن پیام کپی شد.')}catch{setNotice('کپی خودکار در این مرورگر در دسترس نیست.')}return}
  if(action==='react'){if(!session||!supabaseReady){setNotice('برای همگام‌سازی واکنش‌ها وارد حساب آنلاین شو.');return}const userId=session.user.id;const current=localMessageReactions[message.id]?.[userId];const result=current?await supabase.from('message_reactions').delete().eq('message_id',message.id).eq('user_id',userId):await supabase.from('message_reactions').upsert({message_id:message.id,user_id:userId,emoji:'❤️'},{onConflict:'message_id,user_id'});if(result.error){setNotice('واکنش ذخیره نشد: '+result.error.message);return}setLocalMessageReactions(v=>{const next={...v,[message.id]:{...(v[message.id]||{})}};if(current)delete next[message.id][userId];else next[message.id][userId]='❤️';return next});return}
 }
 async function loadOlderChatMessages(){
  if(!session||!supabaseReady||!chatId||historyLoading||chatHistoryHasMore[chatId]===false)return;
  const current=(conversations.find(c=>c.id===chatId)?.messages||[]);
  const older=olderChatMessages[chatId]||[];
  const before=(older[0]||current[0])?.created_at;
  if(!before){setChatHistoryHasMore(v=>({...v,[chatId]:false}));return}
  setHistoryLoading(true);
  const {data,error}=await supabase.from('messages').select('id,sender_id,content,file_url,message_type,created_at').eq('conversation_id',chatId).lt('created_at',before).order('created_at',{ascending:false}).limit(100);
  if(error){setNotice('بارگذاری پیام‌های قدیمی‌تر انجام نشد.');setHistoryLoading(false);return}
  const rows=[...(data||[])].reverse();
  const paths=[...new Set(rows.map(m=>m.file_url||'').filter(path=>path&&!/^https?:\/\//i.test(path)))];
  let signedFiles=new Map();
  if(paths.length){
   const {data:signedRows}=await supabase.storage.from('chat-files').createSignedUrls(paths,3600);
   signedFiles=new Map((signedRows||[]).map(item=>[item.path,item.signedUrl]).filter(item=>item[1]));
  }
  const mapped=rows.map(m=>{
   const rawUrl=m.file_url||'';
   const fileUrl=rawUrl&&!rawUrl.startsWith('http://')&&!rawUrl.startsWith('https://')?(signedFiles.get(rawUrl)||''):rawUrl;
   return {id:m.id,sender_id:m.sender_id,created_at:m.created_at,from:m.sender_id===session.user.id?'me':'them',text:m.content||'',file_url:fileUrl,file_path:rawUrl,message_type:m.message_type||'text',time:new Date(m.created_at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'})};
  });
  if(document.visibilityState==='visible'&&tab==='messages'){
   const unread=rows.filter(m=>m.sender_id!==session.user.id).map(m=>({message_id:m.id,user_id:session.user.id}));
   if(unread.length)await supabase.from('message_reads').upsert(unread,{onConflict:'message_id,user_id',ignoreDuplicates:true});
  }
  setOlderChatMessages(v=>({...v,[chatId]:[...mapped,...(v[chatId]||[])]}));
  setChatHistoryHasMore(v=>({...v,[chatId]:rows.length===100}));
  setHistoryLoading(false);
 }
 async function forwardMessageTo(conversationId){if(!forwardingMessage)return;const content=`↗ پیام فورواردشده:\n${forwardingMessage.text||forwardingMessage.file_url||'رسانه'}`;const ok=await insertChatMessage({content,messageType:'text',displayText:'پیام فورواردشده',conversationId});if(ok){setForwardingMessage(null);setNotice('پیام به گفت‌وگوی انتخاب‌شده فوروارد شد.')}}
 async function sendChatAttachment(file,messageType='file'){
  if(!file||!chatId)return;
  if(!session||!supabaseReady||String(chatId).startsWith('local-')){setNotice('برای ارسال فایل، ابتدا وارد حساب آنلاین شو و گفت‌وگوی آنلاین باز کن.');return}
  setBusy(true);
  let uploadedPath=null;
  try{
   const safeName=(file.name||('vyro-'+Date.now())).replace(/[^a-zA-Z0-9._-]/g,'_');
   const path=`${session.user.id}/${chatId}/${Date.now()}-${safeName}`;
   const {error:uploadError}=await supabase.storage.from('chat-files').upload(path,file,{upsert:false,contentType:file.type||undefined});
   if(uploadError)throw uploadError;
   uploadedPath=path;
   const {data:signed,error:signedError}=await supabase.storage.from('chat-files').createSignedUrl(path,3600);
   if(signedError)throw signedError;
   const ok=await insertChatMessage({content:file.name||messageType,fileUrl:path,displayUrl:signed.signedUrl,messageType,displayText:file.name||messageType});
   if(!ok){
    await supabase.storage.from('chat-files').remove([path]);
    uploadedPath=null;
    setNotice('فایل بارگذاری شد اما پیام ثبت نشد؛ فایل موقت پاک شد. دوباره تلاش کن.');
   }else uploadedPath=null;
  }catch(err){
   if(uploadedPath)await supabase.storage.from('chat-files').remove([uploadedPath]);
   setNotice('ارسال فایل انجام نشد: '+(err.message||'دسترسی مخزن را بررسی کن.'));
   setBusy(false)
  }
 }
 async function loadCustomStickerPacks(){
  if(!session?.user?.id||!supabaseReady)return;
  const fields='id,name,pack_type,created_at,is_public,share_code,description,owner_id';
  const [mineResult,publicResult]=await Promise.all([
   supabase.from('chat_sticker_packs').select(fields).eq('owner_id',session.user.id).order('created_at',{ascending:false}),
   supabase.from('chat_sticker_packs').select(fields).eq('is_public',true).order('created_at',{ascending:false}).limit(40)
  ]);
  if(mineResult.error){setNotice('دریافت بسته‌های شخصی انجام نشد: '+mineResult.error.message);return}
  if(publicResult.error){setNotice('دریافت بسته‌های عمومی انجام نشد: '+publicResult.error.message);return}
  const mine=mineResult.data||[];
  const community=(publicResult.data||[]).filter(p=>p.owner_id!==session.user.id);
  const all=[...mine,...community];
  const packIds=all.map(p=>p.id);
  let items=[];
  if(packIds.length){
   const {data,error}=await supabase.from('chat_sticker_pack_items').select('id,pack_id,item_type,emoji,file_path,created_at').in('pack_id',packIds).order('created_at',{ascending:true});
   if(error){setNotice('دریافت محتوای بسته‌ها انجام نشد: '+error.message);return}
   items=await Promise.all((data||[]).map(async it=>{let url='';if(it.file_path){const {data:signed}=await supabase.storage.from('chat-files').createSignedUrl(it.file_path,3600);url=signed?.signedUrl||''}return {...it,url}}));
  }
  const mapPack=p=>({...p,items:items.filter(it=>it.pack_id===p.id)});
  const mineMapped=mine.map(mapPack);
  const publicMapped=community.map(mapPack);
  setCustomStickerPacks(mineMapped);
  setPublicStickerPacks(publicMapped);
  setActiveCustomPackId(current=>mineMapped.some(p=>p.id===current)?current:(mineMapped[0]?.id||''));
 }
 async function setStickerPackPublic(pack,makePublic){
  if(!session?.user?.id||!pack||busy)return;
  setBusy(true);
  const {data,error}=await supabase.from('chat_sticker_packs').update({is_public:makePublic,updated_at:new Date().toISOString()}).eq('id',pack.id).eq('owner_id',session.user.id).select('id,is_public,share_code').single();
  setBusy(false);
  if(error){setNotice('تغییر وضعیت انتشار بسته انجام نشد: '+error.message);return}
  setCustomStickerPacks(v=>v.map(p=>p.id===pack.id?{...p,...data}:p));
  setNotice(makePublic?'بسته عمومی شد و در بخش کشف بسته‌ها نمایش داده می‌شود.':'اشتراک‌گذاری عمومی بسته غیرفعال شد.');
  if(makePublic)await loadCustomStickerPacks();
 }
 async function deleteCustomStickerPack(pack){
  if(!pack||!session?.user?.id||busy)return;
  if(!window.confirm('بستهٔ «'+pack.name+'» و همهٔ محتوای آن حذف شود؟'))return;
  setBusy(true);
  const {data:items,error:itemsError}=await supabase.from('chat_sticker_pack_items').select('file_path').eq('pack_id',pack.id).eq('owner_id',session.user.id);
  if(itemsError){setBusy(false);setNotice('دریافت فایل‌های بسته برای حذف انجام نشد.');return}
  const paths=(items||[]).map(x=>x.file_path).filter(Boolean);
  if(paths.length){const {error:removeError}=await supabase.storage.from('chat-files').remove(paths);if(removeError){setBusy(false);setNotice('حذف فایل‌های بسته انجام نشد: '+removeError.message);return}}
  const {error}=await supabase.from('chat_sticker_packs').delete().eq('id',pack.id).eq('owner_id',session.user.id);
  setBusy(false);
  if(error){setNotice('حذف بسته انجام نشد: '+error.message);return}
  setCustomStickerPacks(v=>v.filter(p=>p.id!==pack.id));
  setActiveCustomPackId(v=>v===pack.id?'':v);
  setNotice('بسته و محتوای آن حذف شد.');
 }
 async function removeCustomPackItem(pack,item){
  if(!pack||!item||busy)return;
  if(!window.confirm('این مورد از بسته حذف شود؟'))return;
  setBusy(true);
  if(item.file_path){const {error:removeError}=await supabase.storage.from('chat-files').remove([item.file_path]);if(removeError){setBusy(false);setNotice('حذف فایل انجام نشد: '+removeError.message);return}}
  const {error}=await supabase.from('chat_sticker_pack_items').delete().eq('id',item.id).eq('pack_id',pack.id).eq('owner_id',session.user.id);
  setBusy(false);
  if(error){setNotice('حذف مورد انجام نشد: '+error.message);return}
  setCustomStickerPacks(v=>v.map(p=>p.id===pack.id?{...p,items:(p.items||[]).filter(x=>x.id!==item.id)}:p));
 }
 async function copyStickerPackCode(pack){
  if(!pack?.share_code)return;
  try{await navigator.clipboard.writeText(pack.share_code);setNotice('کد بسته کپی شد؛ دیگران می‌توانند آن را در بخش کشف بسته‌ها جست‌وجو کنند.')}
  catch{setNotice('کد اشتراک بسته: '+pack.share_code)}
 }
 async function installPublicStickerPack(pack){
  if(!session?.user?.id||!pack||busy)return;
  if(customStickerPacks.some(p=>p.name===pack.name&&p.pack_type===pack.pack_type)){setNotice('بسته‌ای با همین نام و نوع در کتابخانه‌ات وجود دارد.');return}
  setBusy(true);
  let createdId=null;
  const uploadedPaths=[];
  try{
   const {data:created,error:createError}=await supabase.from('chat_sticker_packs').insert({
    owner_id:session.user.id,name:(pack.name+' (وایرو)').slice(0,48),pack_type:pack.pack_type,is_public:false,
    description:pack.description||''
   }).select('id').single();
   if(createError)throw createError;
   createdId=created.id;
   for(const item of (pack.items||[])){
    if(item.file_path){
     if(!item.url)throw new Error('یکی از فایل‌های بسته قابل دریافت نیست.');
     const response=await fetch(item.url);
     if(!response.ok)throw new Error('دریافت فایل استیکر از بسته عمومی ناموفق بود.');
     const blob=await response.blob();
     const ext=(item.file_path.split('.').pop()||'png').split('?')[0].replace(/[^a-z0-9]/gi,'').toLowerCase()||'png';
     const path=`${session.user.id}/${createdId}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;
     const {error:uploadError}=await supabase.storage.from('chat-files').upload(path,blob,{upsert:false,contentType:blob.type||'image/png'});
     if(uploadError)throw uploadError;
     uploadedPaths.push(path);
     const {error:itemError}=await supabase.from('chat_sticker_pack_items').insert({pack_id:createdId,owner_id:session.user.id,item_type:item.item_type,file_path:path});
     if(itemError)throw itemError;
    }else{
     const {error:itemError}=await supabase.from('chat_sticker_pack_items').insert({pack_id:createdId,owner_id:session.user.id,item_type:'emoji',emoji:item.emoji});
     if(itemError)throw itemError;
    }
   }
   setNotice('بسته به کتابخانه‌ات اضافه شد و حالا مستقل از سازندهٔ اصلی در دسترس توست.');
   await loadCustomStickerPacks();
   setStickerLibraryMode('mine');
  }catch(err){
   if(createdId)await supabase.from('chat_sticker_packs').delete().eq('id',createdId).eq('owner_id',session.user.id);
   if(uploadedPaths.length)await supabase.storage.from('chat-files').remove(uploadedPaths);
   setNotice('نصب بسته انجام نشد: '+(err.message||'خطای دریافت بسته'));
  }finally{setBusy(false)}
 }
 async function searchGifs(){
  const q=stickerSearch.trim();
  if(!q){setGifError('عبارت جست‌وجو را وارد کن.');return}
  const apiKey=import.meta.env.VITE_GIPHY_API_KEY;
  if(!apiKey){setGifResults([]);setGifError('برای فعال‌شدن جست‌وجوی مستقیم GIF باید کلید رایگان GIPHY در تنظیمات GitHub با نام VITE_GIPHY_API_KEY ثبت شود.');return}
  setGifLoading(true);setGifError('');
  try{
   const url=new URL('https://api.giphy.com/v1/gifs/search');
   url.searchParams.set('api_key',apiKey);url.searchParams.set('q',q.slice(0,50));
   url.searchParams.set('limit','24');url.searchParams.set('rating','pg-13');url.searchParams.set('lang',/[\\u0600-\\u06FF]/.test(q)?'fa':'en');
   const response=await fetch(url.toString());
   const payload=await response.json();
   if(!response.ok)throw new Error(payload?.meta?.msg||'سرویس GIF پاسخ معتبر نداد.');
   const results=(payload.data||[]).map(g=>({
    id:g.id,title:g.title||'GIF',
    preview:g.images?.fixed_width_small?.url||g.images?.preview_gif?.url||g.images?.original?.url,
    url:g.images?.original?.url||g.images?.downsized_large?.url
   })).filter(g=>g.preview&&g.url);
   setGifResults(results);
   if(!results.length)setGifError('برای این عبارت نتیجه‌ای پیدا نشد.');
  }catch(err){setGifResults([]);setGifError('جست‌وجوی GIF ناموفق بود: '+(err.message||'خطای شبکه'))}
  finally{setGifLoading(false)}
 }
 async function createCustomStickerPack(){
  const name=stickerPackNameDraft.trim();
  if(!session?.user?.id||!name||busy)return;
  setBusy(true);
  const {data,error}=await supabase.from('chat_sticker_packs').insert({owner_id:session.user.id,name,pack_type:stickerPackTypeDraft}).select('id,name,pack_type,created_at,is_public,share_code,description,owner_id').single();
  setBusy(false);
  if(error){setNotice('ساخت بسته انجام نشد: '+error.message);return}
  setCustomStickerPacks(v=>[{...data,items:[]},...v]);
  setActiveCustomPackId(data.id);setStickerPackNameDraft('');
  setNotice(stickerPackTypeDraft==='sticker'?'بستهٔ استیکر ساخته شد. حالا تصویر اضافه کن.':'بستهٔ ایموجی ساخته شد. حالا ایموجی اضافه کن.');
 }
 async function addEmojiToCustomPack(){
  const pack=customStickerPacks.find(p=>p.id===activeCustomPackId);
  const emoji=customEmojiDraft.trim();
  if(!pack||pack.pack_type!=='emoji'||!emoji||!session?.user?.id||busy)return;
  setBusy(true);
  const {data,error}=await supabase.from('chat_sticker_pack_items').insert({pack_id:pack.id,owner_id:session.user.id,item_type:'emoji',emoji}).select('id,pack_id,item_type,emoji,file_path,created_at').single();
  setBusy(false);
  if(error){setNotice('افزودن ایموجی انجام نشد: '+error.message);return}
  setCustomStickerPacks(v=>v.map(p=>p.id===pack.id?{...p,items:[...(p.items||[]),{...data,url:''}]}:p));
  setCustomEmojiDraft('');
 }
 async function addStickerImageToCustomPack(file){
  const pack=customStickerPacks.find(p=>p.id===activeCustomPackId);
  if(!file||!pack||!session?.user?.id||busy)return;
  if(!file.type.startsWith('image/')){setNotice('برای بستهٔ استیکر، یک تصویر انتخاب کن.');return}
  if(file.size>5*1024*1024){setNotice('حجم هر استیکر باید کمتر از ۵ مگابایت باشد.');return}
  setBusy(true);
  try{
   const ext=(file.name.split('.').pop()||'png').replace(/[^a-zA-Z0-9]/g,'').toLowerCase()||'png';
   const path=`${session.user.id}/${pack.id}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;
   const {error:uploadError}=await supabase.storage.from('chat-files').upload(path,file,{upsert:false,contentType:file.type});
   if(uploadError)throw uploadError;
   const {data,error}=await supabase.from('chat_sticker_pack_items').insert({pack_id:pack.id,owner_id:session.user.id,item_type:pack.pack_type==='emoji'?'emoji':'sticker',file_path:path}).select('id,pack_id,item_type,emoji,file_path,created_at').single();
   if(error)throw error;
   const {data:signed,error:signedError}=await supabase.storage.from('chat-files').createSignedUrl(path,3600);
   if(signedError)throw signedError;
   setCustomStickerPacks(v=>v.map(p=>p.id===pack.id?{...p,items:[...(p.items||[]),{...data,url:signed?.signedUrl||''}]}:p));
   setNotice(pack.pack_type==='emoji'?'ایموجی تصویری به بسته اضافه شد.':'استیکر به بسته اضافه شد.');
  }catch(err){setNotice('افزودن استیکر انجام نشد: '+(err.message||'خطای ذخیره‌سازی'))}
  finally{setBusy(false);if(stickerPackFileRef.current)stickerPackFileRef.current.value=''}
 }
 async function sendCustomPackItem(item){
  const pack=customStickerPacks.find(p=>p.id===item.pack_id);
  setStickerOpen(false);
  if(item.item_type==='emoji'&&item.emoji){setChatDraft(v=>v+item.emoji);chatInputRef.current?.focus();return}
  const url=item.url|| (item.file_path?(await supabase.storage.from('chat-files').createSignedUrl(item.file_path,3600)).data?.signedUrl:'');
  await insertChatMessage({content:item.file_path,fileUrl:item.file_path,displayUrl:url,messageType:'sticker',displayText:'استیکر از بستهٔ '+(pack?.name||'شخصی')});
 }
 async function sendSticker(emoji){
  setStickerOpen(false);
  await insertChatMessage({content:emoji,messageType:'sticker',displayText:'استیکر '+emoji});
 }
 async function toggleRecording(kind){
  if(recordingKind===kind){try{chatRecorderRef.current?.stop()}catch{}return}
  if(recordingKind){try{chatRecorderRef.current?.stop()}catch{}}
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setNotice('ضبط صدا/ویدیو در این مرورگر پشتیبانی نمی‌شود.');return}
  try{
   const stream=await navigator.mediaDevices.getUserMedia(kind==='video_note'?{audio:true,video:{facingMode:'user'}}:{audio:true});
   chatStreamRef.current=stream;
   const recorder=new MediaRecorder(stream);chatRecorderRef.current=recorder;const chunks=[];
   recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
   recorder.onerror=()=>{stream.getTracks().forEach(t=>t.stop());setRecordingKind(null);setNotice('ضبط انجام نشد. مجوز میکروفون/دوربین را بررسی کن.')};
   recorder.onstop=async()=>{
    stream.getTracks().forEach(t=>t.stop());chatStreamRef.current=null;chatRecorderRef.current=null;setRecordingKind(null);
    if(!chunks.length)return;
    const mime=chunks[0].type|| (kind==='video_note'?'video/webm':'audio/webm');
    const ext=mime.includes('mp4')?'mp4':mime.includes('ogg')?'ogg':'webm';
    const file=new File([new Blob(chunks,{type:mime})],`vyro-${kind}-${Date.now()}.${ext}`,{type:mime});
    await sendChatAttachment(file,kind);
   };
   recorder.start();setRecordingKind(kind);setNotice(kind==='video_note'?'ضبط ویدیویی شروع شد؛ برای پایان دوباره روی دکمه بزن.':'ضبط ویس شروع شد؛ برای پایان دوباره روی دکمه بزن.');
  }catch(err){setNotice('اجازهٔ میکروفون/دوربین داده نشد: '+(err.message||'تنظیمات مرورگر را بررسی کن.'));setRecordingKind(null)}
 }
 async function addChatMembers(){
  const activeConversation=conversations.find(c=>c.id===chatId);
  if(!session?.user?.id||!activeConversation||activeConversation.createdBy!==session.user.id){setNotice('فقط سازندهٔ گروه یا کانال می‌تواند عضو اضافه کند.');return}
  const names=[...new Set(chatMemberDraft.split(/[\s,;]+/).map(x=>x.trim().replace(/^@/,'').toLowerCase()).filter(Boolean))];
  if(!names.length){setNotice('نام کاربری اعضای جدید را وارد کن.');return}
  setBusy(true);
  try{
   const {data:targets,error}=await supabase.from('profiles').select('id,username,display_name,avatar_url').in('username',names);
   if(error)throw error;
   const found=new Set((targets||[]).map(x=>x.username.toLowerCase()));
   const missing=names.filter(x=>!found.has(x));
   if(missing.length)throw new Error('این نام‌های کاربری پیدا نشدند: '+missing.map(x=>'@'+x).join('، '));
   const existing=new Set(chatMembers.map(x=>x.user_id));
   const fresh=(targets||[]).filter(x=>!existing.has(x.id));
   if(!fresh.length){setNotice('همهٔ این کاربران از قبل عضو هستند.');return}
   const {error:insertError}=await supabase.from('conversation_members').insert(fresh.map(x=>({conversation_id:chatId,user_id:x.id})));
   if(insertError)throw insertError;
   setChatMembers(rows=>[...rows,...fresh.map(x=>({user_id:x.id,joined_at:new Date().toISOString(),profiles:x}))]);
   setChatMemberDraft('');
   setNotice('اعضای جدید به گفتگو اضافه شدند.');
  }catch(err){setNotice('افزودن عضو انجام نشد: '+(err.message||'خطای اتصال'))}
  finally{setBusy(false)}
 }
 async function transferChatOwnership(member){
  const activeConversation=conversations.find(c=>c.id===chatId);
  if(!session?.user?.id||activeConversation?.createdBy!==session.user.id||!member?.user_id||member.user_id===session.user.id)return;
  const memberName=member.profiles?.display_name||member.profiles?.username||'این عضو';
  if(!window.confirm('مالکیت این گروه/کانال به '+memberName+' منتقل شود؟ بعد از انتقال، او مدیر اصلی خواهد بود و تو عضو عادی می‌شوی.'))return;
  setBusy(true);
  try{
   const {error}=await supabase.rpc('vyro_transfer_conversation_ownership',{p_conversation_id:chatId,p_new_owner:member.user_id});
   if(error)throw error;
   setConversations(rows=>rows.map(c=>c.id===chatId?{...c,createdBy:member.user_id}:c));
   setNotice('مالکیت گفتگو با موفقیت منتقل شد.');
  }catch(err){setNotice('انتقال مالکیت انجام نشد: '+(err.message||'خطای اتصال'))}
  finally{setBusy(false)}
 }
 async function removeChatMember(member){
  const activeConversation=conversations.find(c=>c.id===chatId);
  if(!session?.user?.id||!member?.user_id)return;
  if(activeConversation?.createdBy!==session.user.id&&member.user_id!==session.user.id){setNotice('فقط سازنده می‌تواند عضو دیگری را حذف کند.');return}if(activeConversation?.createdBy===session.user.id&&member.user_id===session.user.id){setNotice('سازندهٔ گروه یا کانال نمی‌تواند بدون انتقال مالکیت از گفتگو خارج شود.');return}
  setBusy(true);
  try{
   const {error}=await supabase.from('conversation_members').delete().eq('conversation_id',chatId).eq('user_id',member.user_id);
   if(error)throw error;
   setChatMembers(rows=>rows.filter(x=>x.user_id!==member.user_id));
   if(member.user_id===session.user.id){setChatId(null);setChatManageOpen(false);setNotice('از گفتگو خارج شدی.')}
   else setNotice('عضو از گفتگو حذف شد.');
  }catch(err){setNotice('حذف عضو انجام نشد: '+(err.message||'خطای اتصال'))}
  finally{setBusy(false)}
 }
 async function createConversation(e){
  e.preventDefault();if(!session||!supabaseReady){setNotice('برای ساخت گفت‌وگوی واقعی، ابتدا وارد حساب آنلاین شو.');return}
  const name=(chatKind==='direct'?chatUsername.trim().replace(/^@/,'').toLowerCase():chatName.trim());if(!name){setNotice('نام کاربری یا نام گروه/کانال را وارد کن.');return}
  setBusy(true);try{let title=name,otherUserId=null,invitedUserIds=[];if(chatKind!=='direct'){const names=[...new Set(chatMemberUsernames.split(/[\s,;]+/).map(x=>x.trim().replace(/^@/,'').toLowerCase()).filter(Boolean))];if(chatKind==='group'&&!names.length){setNotice('برای ساخت گروه، حداقل یک عضو با نام کاربری وارد کن.');setBusy(false);return}if(names.length){const {data:targets,error:targetsError}=await supabase.from('profiles').select('id,username').in('username',names);if(targetsError)throw targetsError;const found=new Set((targets||[]).map(x=>x.username.toLowerCase()));const missing=names.filter(x=>!found.has(x));if(missing.length)throw new Error('این نام‌های کاربری پیدا نشدند: '+missing.map(x=>'@'+x).join('، '));invitedUserIds=(targets||[]).filter(x=>x.id!==session.user.id).map(x=>x.id);if(chatKind==='group'&&!invitedUserIds.length)throw new Error('برای گروه باید حداقل یک عضو دیگر انتخاب کنی.')}}if(chatKind==='direct'){const {data:target,error:targetError}=await supabase.from('profiles').select('id,username,post_message_access').eq('username',name).maybeSingle();if(targetError)throw targetError;if(!target){setNotice('این نام کاربری هنوز در وایرو ثبت نشده است.');setBusy(false);return}if(target.id===session.user.id){setNotice('نمی‌توانی با خودت گفت‌وگو بسازی.');setBusy(false);return}const access=target.post_message_access||'all';if(access==='none'){setNotice('این کاربر دریافت پیام از طریق پروفایل را بسته است.');setBusy(false);return}if(access==='following'){const {data:followEdge}=await supabase.from('profile_follows').select('follower_id').eq('follower_id',session.user.id).eq('following_id',target.id).maybeSingle();if(!followEdge){setNotice('برای پیام‌دادن باید این کاربر را دنبال کنی.');setBusy(false);return}}otherUserId=target.id;title=target.username;const meName=(session.user?.user_metadata?.username||session.user?.email?.split('@')[0]||'').toLowerCase();title=[target.username,meName].sort().join('|');const {data:existing}=await supabase.from('conversation_members').select('conversation_id').eq('user_id',session.user.id);const ids=(existing||[]).map(x=>x.conversation_id);if(ids.length){const {data:matches}=await supabase.from('conversations').select('id,title,type').in('id',ids).eq('type','private');const found=(matches||[]).find(v=>v.title===title);if(found){setChatId(found.id);setCreateChatOpen(false);setBusy(false);return}}}
   const requestedType=chatKind==='direct'?'private':chatKind==='channel'?'channel':'group';
   const requestedMembers=otherUserId?[otherUserId]:invitedUserIds;
   const {data:createdRows,error:createError}=await supabase.rpc('vyro_create_conversation',{p_type:requestedType,p_title:title,p_member_ids:requestedMembers});
   if(createError)throw createError;
   const created=Array.isArray(createdRows)?createdRows[0]:createdRows;
   if(!created?.id)throw new Error('گفتگو ساخته نشد؛ پاسخ سرور معتبر نبود.');
   const displayName=otherUserId?name:created.title;const item={id:created.id,type:created.type==='private'?'direct':created.type,createdBy:session.user.id,name:displayName,handle:otherUserId?'@'+displayName:'',avatar:displayName.slice(0,1).toUpperCase(),last:'گفت‌وگوی تازه',time:'',unread:0,messages:[]};setConversations(v=>[item,...v]);setChatId(created.id);setChatName('');setChatUsername('');setChatMemberUsernames('');setCreateChatOpen(false);setNotice('گفت‌وگوی آنلاین ساخته شد.');
  }catch(err){setNotice(err.message||'ساخت گفت‌وگو انجام نشد.')}finally{setBusy(false)}
 }
 async function openDirectMessage(user){
  if(!session||!supabaseReady){setNotice('برای شروع گفت‌وگوی واقعی، ابتدا وارد حساب آنلاین شو.');return}
  if(!user?.id||user.id===session.user.id){setNotice('نمی‌توانی با خودت گفت‌وگو بسازی.');return}
  setBusy(true);
  try{
   const {data:target,error:targetError}=await supabase.from('profiles').select('id,username,post_message_access').eq('id',user.id).maybeSingle();
   if(targetError)throw targetError;
   if(!target){setNotice('این کاربر دیگر در وایرو در دسترس نیست.');return}
   const access=target.post_message_access||'all';
   if(access==='none'){setNotice('این کاربر دریافت پیام از طریق پروفایل را بسته است.');return}
   if(access==='following'){
    const {data:edge,error}=await supabase.from('profile_follows').select('follower_id').eq('follower_id',session.user.id).eq('following_id',target.id).maybeSingle();
    if(error)throw error;
    if(!edge){setNotice('برای پیام‌دادن باید این کاربر را دنبال کنی.');return}
   }
   const meName=(session.user?.user_metadata?.username||session.user?.email?.split('@')[0]||'').toLowerCase();
   const title=[target.username,meName].sort().join('|');
   const {data:members,error:membersError}=await supabase.from('conversation_members').select('conversation_id').eq('user_id',session.user.id);
   if(membersError)throw membersError;
   const ids=[...new Set((members||[]).map(x=>x.conversation_id))];
   if(ids.length){
    const {data:privateRows,error:privateError}=await supabase.from('conversations').select('id').in('id',ids).eq('type','private');
    if(privateError)throw privateError;
    const privateIds=(privateRows||[]).map(x=>x.id);
    if(privateIds.length){
     const {data:participantRows,error:participantError}=await supabase.from('conversation_members').select('conversation_id,user_id').in('conversation_id',privateIds);
     if(participantError)throw participantError;
     const existing=(participantRows||[]).filter(x=>x.user_id===session.user.id||x.user_id===target.id);
     const byConversation=new Map();
     existing.forEach(x=>{const set=byConversation.get(x.conversation_id)||new Set();set.add(x.user_id);byConversation.set(x.conversation_id,set)});
     const existingId=[...byConversation.entries()].find(([,users])=>users.has(session.user.id)&&users.has(target.id))?.[0];
     if(existingId){
      setChatId(existingId);setTab('messages');setChatFolder('all');setChatSearch('');setNotice('گفت‌وگوی قبلی باز شد.');return;
     }
    }
   }
   const {data:createdRows,error:createError}=await supabase.rpc('vyro_create_conversation',{p_type:'private',p_title:title,p_member_ids:[target.id]});
   if(createError)throw createError;
   const created=Array.isArray(createdRows)?createdRows[0]:createdRows;
   if(!created?.id)throw new Error('گفتگوی خصوصی ساخته نشد؛ پاسخ سرور معتبر نبود.');
   const displayName=target.username||user.display_name||'کاربر';
   setConversations(v=>[{id:created.id,type:'direct',name:displayName,handle:'@'+displayName,avatar:displayName.slice(0,1).toUpperCase(),last:'گفت‌وگوی تازه',time:'',unread:0,messages:[]},...v.filter(x=>x.id!==created.id)]);
   setChatId(created.id);setTab('messages');setChatFolder('all');setChatSearch('');setNotice('گفت‌وگوی خصوصی شروع شد.');
  }catch(err){setNotice(err?.message||'شروع گفت‌وگو انجام نشد.')}
  finally{setBusy(false)}
 }
 const currentUsername=(session?.user?.user_metadata?.username|| (session?.user?.email==='hadi.geym1234@gmail.com'?'mohammad0900':session?.user?.email==='najeh9808@gmail.com'?'najehyouz':session?.user?.email?.split('@')[0])||'').toLowerCase();
 const isOwner=currentServerRole==='owner';
 const isAdmin=currentServerRole==='owner'||(currentServerRole==='admin'&&currentAdminPermissions.includes('users_view'));
 const canOpenManagement=currentServerRole==='owner'||currentServerRole==='admin';
 useEffect(()=>{if(!session?.user?.id||!supabaseReady){setServiceAgentAccess({});return}if(isOwner){setServiceAgentAccess({ai_support:true,live_kod:true,edit_sorc:true});return}let active=true;supabase.from('vyro_agent_operators').select('permissions').eq('user_id',session.user.id).maybeSingle().then(({data})=>{if(active)setServiceAgentAccess(data?.permissions||{})}).catch(()=>{if(active)setServiceAgentAccess({})});return()=>{active=false}},[session?.user?.id,isOwner]);
 const trendingTopics=(()=>{const counts=new Map();posts.forEach(post=>{const tags=String(post.content||'').match(/#[\p{L}\p{N}_]+/gu)||[];tags.forEach(tag=>counts.set(tag,(counts.get(tag)||0)+1))});return [...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3)})();
 useEffect(()=>{if(!session?.user?.id||!supabaseReady){setCurrentServerRole('');setCurrentIsVerified(false);setCurrentAdminPermissions([]);return}let active=true;const loadMyRole=async()=>{const {data,error}=await supabase.from('profiles').select('role,admin_permissions,username,is_verified').eq('id',session.user.id).maybeSingle();if(!active)return;if(error){setCurrentServerRole('user');setCurrentIsVerified(false);setCurrentAdminPermissions([]);setNotice('نقش حساب از پایگاه داده دریافت نشد: '+error.message);return}if(!data){setCurrentServerRole('user');setCurrentIsVerified(false);setCurrentAdminPermissions([]);setNotice('برای این حساب پروفایل وایرو پیدا نشد؛ اتصال حساب و پروفایل باید بررسی شود.');return}setCurrentServerRole(data.role||'user');setCurrentIsVerified(data.is_verified===true);setCurrentAdminPermissions(Array.isArray(data.admin_permissions)?data.admin_permissions:[]);if(data.role==='owner'||data.role==='admin'){const actualName=data.username||currentUsername;setAdminUsers(v=>{const row={id:session.user.id,name:data.username||session.user.user_metadata?.username||actualName,username:actualName,status:'active',role:data.role,permissions:data.admin_permissions||[]};return v.some(x=>x.id===session.user.id)?v.map(x=>x.id===session.user.id?{...x,...row}:x):[...v,row]})}};loadMyRole();return()=>{active=false}},[session,currentUsername]);
 useEffect(()=>{if(!isAdmin||!supabaseReady||!['users','home'].includes(adminView))return;let active=true;const loadUsers=async()=>{let q=supabase.from('profiles').select('id,username,display_name,role,created_at,avatar_url,account_status,admin_permissions,is_verified').order('created_at',{ascending:false}).limit(100);const term=adminSearch.trim().replace(/^@/,'');if(term)q=q.or('username.ilike.%'+term+'%,display_name.ilike.%'+term+'%');const {data,error}=await q;if(active){if(error)setNotice('فهرست کاربران بارگیری نشد؛ دسترسی مدیریتی جدول profiles را بررسی کن.');else setServerUsers(data||[])}};loadUsers();return()=>{active=false}},[isAdmin,adminView,adminSearch]);
 async function reactToPost(postId,reactionType){if(!session||!supabaseReady){setNotice('برای ثبت لایک یا دیسلایک وارد حساب آنلاین شو.');return}const old=postReactions.find(r=>r.post_id===postId&&r.user_id===session.user.id);try{if(old?.reaction_type===reactionType){const {error}=await supabase.from('post_reactions').delete().eq('id',old.id);if(error)throw error;setPostReactions(v=>v.filter(r=>r.id!==old.id));return}const {data,error}=await supabase.from('post_reactions').upsert({post_id:postId,user_id:session.user.id,reaction_type:reactionType},{onConflict:'post_id,user_id'}).select('id,post_id,user_id,reaction_type').single();if(error)throw error;setPostReactions(v=>[...v.filter(r=>!(r.post_id===postId&&r.user_id===session.user.id)),data])}catch{setNotice('ثبت واکنش انجام نشد؛ دسترسی جدول واکنش‌ها را بررسی کن.')}}
 async function addPostComment(postId){const content=(commentDrafts[postId]||'').trim();if(!content)return;if(!session||!supabaseReady){setNotice('برای ارسال نظر وارد حساب آنلاین شو.');return}const {data,error}=await supabase.from('post_comments').insert({post_id:postId,user_id:session.user.id,content}).select('id,post_id,user_id,content,created_at,profiles(username,role,is_verified)').single();if(error){setNotice('ارسال نظر انجام نشد.');return}setPostComments(v=>[...v,data]);setCommentDrafts(v=>({...v,[postId]:''}));}
 async function manageServerUser(user,action,permissions=null){
  if(action==='delete'&&!window.confirm('حذف کامل حساب @'+(user.username||'این کاربر')+'؟ همهٔ اطلاعات وابسته نیز حذف می‌شوند و این کار برگشت‌پذیر نیست.'))return;
  if(!isAdmin||!supabaseReady){setNotice('دسترسی مدیریت در دسترس نیست.');return}
  if(user.role==='owner'){setNotice('حساب مالک قابل تغییر نیست.');return}
  if(user.role==='admin'&&!isOwner){setNotice('فقط مالک می‌تواند ادمین را مدیریت کند.');return}
  const {error}=await supabase.rpc('vyro_admin_manage_user',{p_target_user:user.id,p_action:action,p_permissions:permissions});
  if(error){setNotice(error.message||'عملیات مدیریت انجام نشد.');return}
  const {data}=await supabase.from('profiles').select('id,username,display_name,role,created_at,avatar_url,account_status,admin_permissions,is_verified').order('created_at',{ascending:false}).limit(100);
  setServerUsers(data||[]);
  setSelectedAdminForPermissions(null);
  setNotice('تغییرات مدیریت در سرور ذخیره شد.');
 }
 async function addAdminByUsername(e){e.preventDefault();const username=newAdminUsername.trim().replace(/^@/,'').toLowerCase();if(!isOwner){setNotice('فقط مالک وایرو می‌تواند ادمین اضافه کند.');return}if(!/^[a-z0-9_.]{3,24}$/.test(username)){setNotice('نام کاربری معتبر نیست.');return}if(!supabaseReady){setNotice('اتصال پایگاه داده در دسترس نیست.');return}const {data:user,error}=await supabase.from('profiles').select('id,username,role').eq('username',username).maybeSingle();if(error||!user){setNotice('کاربر پیدا نشد؛ ابتدا نام کاربری دقیق را جست‌وجو کن.');return}const {error:actionError}=await supabase.rpc('vyro_admin_manage_user',{p_target_user:user.id,p_action:'promote_admin',p_permissions:['users_view','users_suspend']});if(actionError){setNotice(actionError.message||'ارتقای ادمین انجام نشد.');return}setNewAdminUsername('');setAdminView('users');setNotice('نقش ادمین در سرور ثبت شد.');}
 const title=({explore:'اکسپلور',messages:'چت',activity:'اعلان‌ها',profile:'پروفایل',settings:'تنظیمات',music:'موزیو',ai:'هوش مصنوعی',support:'مدیریت وایرو'})[tab]||'اکسپلور';
 if(!authChecked)return <div className="auth-first" dir="rtl"><div className="brand-mark big-mark">V</div><h1>VYRO<span>.</span></h1><p>در حال آماده‌سازی فضای تو…</p></div>;
 if(!session&&authMode!=='guest')return <div className="auth-first" dir="rtl">
  <div className="auth-glow"></div><div className="welcome-logo"><div className="brand-mark big-mark">V</div><span className="wordmark">VYRO<span>.</span></span></div>
  <div className="welcome-symbol"><div className="welcome-orbit"></div><Sparkles size={31}/></div>
  <span className="eyebrow">فضای تو، دنیای تو</span><h1>{authMode==='welcome'?'وایرو؛ ارتباط به سبک تو':authMode==='signup'?'حساب خودت را بساز.':'خوش برگشتی.'}</h1>
  <p className="welcome-desc">{authMode==='welcome'?'به وایرو خوش اومدی؛ جایی برای آدم‌ها، ایده‌ها و ارتباط‌های تازه.':authMode==='signup'?'برای ساخت حساب، نام کاربری، رمز عبور و کد دعوت معتبر لازم است.':'با حساب وایرو ادامه بده.'}</p>
  {authMode==='welcome'?<div className="welcome-actions"><button className="primary-btn" onClick={()=>setAuthMode('signup')}>ثبت‌نام رایگان <ArrowRight size={17}/></button><button className="secondary-btn" onClick={()=>setAuthMode('login')}>از قبل حساب دارم؛ ورود</button></div>:<form className="auth-form" onSubmit={authenticate}>
   <button type="button" className="auth-back" onClick={()=>setAuthMode('welcome')}><ChevronLeft size={17}/> بازگشت</button>
   {authMode==='signup'&&<><label>کد دعوت <small className="optional-field-note">وارد کردن کد دعوت معتبر الزامی است.</small><input required value={referralCode} onChange={e=>setReferralCode(e.target.value)} placeholder="کد دعوت یکی از کاربران وایرو" autoCapitalize="characters"/></label><div className="signup-checks"><div className="vyro-turnstile-hidden" aria-hidden="true"><div id="vyro-turnstile-widget"/></div><label className="check-row"><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)}/><span><b>قوانین و مقررات وایرو را خوانده‌ام و می‌پذیرم</b><small>{RULES_TEXT[0]}</small></span></label><button type="button" className="text-link" onClick={()=>setShowRules(true)}>خواندن کامل قوانین و مقررات</button></div></>}
   <label>نام کاربری<input type="text" value={email} onChange={e=>setEmail(e.target.value)} placeholder="مثلاً mohammad0900" autoCapitalize="none" autoComplete="username" minLength={3} maxLength={24} required/></label>
   {OTP_AUTH_UI_ENABLED&&<AuthContactMethod value={authContactMethod} onChange={setAuthContactMethod} contact={authContact} onContactChange={setAuthContact} code={authOtpCode} onCodeChange={setAuthOtpCode}/>}
   <label>رمز عبور<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="حداقل ۶ کاراکتر" autoComplete={authMode==='signup'?'new-password':'current-password'} minLength={6} required/></label>
   <button className="primary-btn submit-auth" disabled={busy}>{busy?'لطفاً صبر کن…':authMode==='signup'?'ساخت حساب':'ورود به وایرو'} <LogIn size={16}/></button>
   {authMode==='login'&&<><div className="auth-or-divider"><span>یا</span></div><button type="button" className="secondary-btn google-auth-button" disabled={busy} onClick={signInWithGoogle}><b aria-hidden="true">G</b> ورود با Google</button><small className="auth-help">برای حساب‌هایی که قبلاً با Google در وایرو ساخته یا متصل شده‌اند.</small></>}
   {!supabaseReady&&<small className="auth-help"></small>}
   {notice&&<div className="auth-notice">{notice}</div>}
   <button type="button" className="switch-auth" onClick={()=>{setAuthMode(authMode==='signup'?'login':'signup');setNotice('')}}>{authMode==='signup'?'حساب داری؟ وارد شو':'حساب نداری؟ ثبت‌نام کن'}</button>
  </form>}
 </div>;
 return <div className={'app-shell '+(settings.motion&&!settings.energySaver?'motion-on':'motion-off')+' theme-'+themeChoice} dir="rtl" style={{'--app-zoom':(Number(settings.fontScale)||100)/100,'--lime':themeChoice==='custom'?customAccent:(themePalettes[themeChoice]||themePalettes.gold).lime,'--bg':themeChoice==='custom'?customBg:(themePalettes[themeChoice]||themePalettes.gold).bg,'--panel':themeChoice==='custom'?customBg:(themePalettes[themeChoice]||themePalettes.gold).panel,'--line':themeChoice==='custom'?customAccent+'55':(themePalettes[themeChoice]||themePalettes.gold).line,'--font-family':settings.fontFamily==='simple'?'Arial,Tahoma,sans-serif':settings.fontFamily==='rounded'?'Trebuchet MS,Vazirmatn,sans-serif':'Vazirmatn,Tahoma,sans-serif','--chat-font-scale':(Number(settings.chatFontScale)||100)/100,'backgroundColor':themeChoice==='custom'?customBg:undefined}}>
  <aside className="sidebar"><a className="brand" href="#top" onClick={e=>{e.preventDefault();setTab('explore')}}><span className="brand-mark">V</span><span>VYRO<span className="brand-dot">.</span></span></a><div className="side-caption">فضای تو، دنیای تو</div>
   <nav><button className={tab==='explore'?'nav-item active':'nav-item'} onClick={()=>setTab('explore')}><Compass size={19}/> اکسپلور</button><button className={tab==='messages'?'nav-item active':'nav-item'} onClick={()=>setTab('messages')}><MessageCircle size={19}/> چت</button><button className={tab==='ai'?'nav-item active':'nav-item'} onClick={()=>setTab('ai')}><Bot size={19}/> هوش مصنوعی</button><button className={tab==='music'?'nav-item active':'nav-item'} onClick={()=>setTab('music')}><Headphones size={19}/> موزیو</button><button className={tab==='profile'?'nav-item active':'nav-item'} onClick={()=>setTab('profile')}><UserRound size={19}/> پروفایل</button>{canOpenManagement&&<button className={tab==='support'?'nav-item active':'nav-item'} onClick={()=>{setAdminView('home');setTab('support')}}><ShieldCheck size={19}/> مدیریت</button>}</nav>
   <div className="sidebar-bottom"><div className="online-dot"/> وایرو در حال رشد است</div>
  </aside>
  <main className="feed" id="top"><header className="topbar"><div><span className="eyebrow">یک جای تازه برای تو</span><h1>{chatId&&tab==='messages'?(serviceChatAccounts.find(c=>c.id===chatId)?.name||ownerAgentAccounts.find(c=>c.id===chatId)?.name||conversations.find(c=>c.id===chatId)?.name||title):title}</h1></div><div className={'topbar-actions '+(isOnline?'online':'offline')}><span className={'connection-status '+(!isOnline?'is-offline':backendOnline?'is-online':'is-checking')}><i/>{!isOnline?'آفلاین':!supabaseReady?'سرور تنظیم نشده':backendOnline?'آنلاین':'در حال اتصال'}</span><button className="icon-btn" aria-label="اعلان‌ها" onClick={()=>setTab('activity')}><Bell size={19}/>{conversations.some(c=>Number(c.unread)>0)&&<i/>}</button>{tab==='profile'&&<button className="icon-btn" aria-label="تنظیمات" onClick={()=>{setSettingsPage('home');setTab('settings')}}><Settings size={19}/></button>}</div></header>
   {!supabaseReady&&(session?.user?.email==='hadi.geym1234@gmail.com'||session?.user?.user_metadata?.username==='mohammad0900'||session?.user?.email==='najeh9808@gmail.com'||session?.user?.user_metadata?.username==='najehyouz')&&<div className="setup-banner"><ShieldCheck size={18}/><span><b>حالت پیش‌نمایش</b><small>برای حساب و ذخیره‌سازی آنلاین، Secrets اتصال Supabase باید در GitHub تنظیم شود.</small></span></div>}
   {notice&&settings.toast&&<div className="notice toast"><span>{notice}</span><button onClick={()=>setNotice('')} aria-label="بستن اعلان"><X size={17}/></button><div className="toast-progress"/></div>}
   {tab==='explore'&&<section className={'explore-page '+(exploreMode==='reels'?'reels-mode':'posts-mode')} aria-label="اکسپلور"><div className="explore-actions"><button className="story-add-card" onClick={()=>setStoryOpen(true)}><span className="story-plus"><Plus size={22}/></span><b>استوری جدید</b><small>لحظه‌ات را به اشتراک بگذار</small></button><button className="post-add-card" onClick={()=>setComposerOpen(true)}><span className="post-plus"><Plus size={22}/></span><b>پست جدید</b><small>متن، عکس یا ویدیو منتشر کن</small></button></div><div className="story-strip"><h2>استوری‌ها</h2><div className="story-list"><button className="story-avatar story-create" onClick={()=>setStoryOpen(true)}><span><Plus size={20}/></span><small>استوری تو</small></button>{stories.filter(s=>Date.now()-s.createdAt<86400000).map(s=><button className="story-avatar" key={s.id} onClick={()=>openStory(s)}><span>{s.media_url&&/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(s.media_url)?<img src={s.media_url} alt="" loading="lazy"/>:s.media_url&&/\.(mp4|webm|mov|m4v)(\?|$)/i.test(s.media_url)?<Video size={20}/>:s.text.slice(0,1)||'V'}</span><small>@{s.username} {verifiedBadge(s.username,'',s.role,s.is_verified)}</small></button>)}</div></div><div className="explore-feed-head"><div><span className="eyebrow">جامعهٔ وایرو</span><h2>{exploreMode==='reels'?'ویدئوهای کوتاه':'پست‌های تازه'}</h2></div><div className="explore-mode-tabs"><button type="button" className={exploreMode==='posts'?'selected':''} onClick={()=>setExploreMode('posts')}>پست‌ها</button><button type="button" className={exploreMode==='reels'?'selected':''} onClick={()=>setExploreMode('reels')}>Reels <Video size={14}/></button></div><button className="icon-btn" aria-label="بارگذاری دوباره" onClick={async()=>{if(!supabaseReady){setNotice('اتصال سرور هنوز آماده نیست.');return}const {data,error}=await supabase .from('posts').select('id,content,media_url,media_type,created_at,user_id,profiles(username,display_name,avatar_url,banner_url,bio,role,is_verified)').order('created_at',{ascending:false}).limit(24);if(error){setNotice('بارگذاری پست‌ها ناموفق بود.');return}setPosts((data||[]).map(p=>({id:p.id,username:p.profiles?.username||'vyro_user',role:p.profiles?.role||'user',is_verified:p.profiles?.is_verified===true,display_name:p.profiles?.display_name||'عضو وایرو',avatar_url:p.profiles?.avatar_url||'',banner_url:p.profiles?.banner_url||'',bio:p.profiles?.bio||'',user_id:p.user_id,time:new Date(p.created_at).toLocaleString('fa-IR'),content:p.content||'',media_url:p.media_url||'',media_type:p.media_type||'',likes:0})));setNotice('اکسپلور به‌روزرسانی شد.')}}><RotateCcw size={17}/></button></div>{(exploreMode==='reels'?posts.filter(p=>p.media_type?.startsWith('video/')):posts).length?(exploreMode==='reels'?posts.filter(p=>p.media_type?.startsWith('video/')):posts).map(p=><article className="feed-post" key={p.id}><div className="feed-post-head"><button className="avatar profile-open-avatar" onClick={()=>setProfileViewer({id:p.user_id,username:p.username,display_name:p.display_name,avatar_url:p.avatar_url,banner_url:p.banner_url,bio:p.bio,role:p.role,is_verified:p.is_verified})}>{p.avatar_url?<img src={p.avatar_url} alt=""/>:(p.username||'V')[0].toUpperCase()}</button><div><button className="profile-open-name" onClick={()=>setProfileViewer({id:p.user_id,username:p.username,display_name:p.display_name,avatar_url:p.avatar_url,banner_url:p.banner_url,bio:p.bio,role:p.role,is_verified:p.is_verified})}><b>@{p.username||'vyro_user'} {verifiedBadge(p.username,'',p.role,p.is_verified)}</b></button><small>{p.time||'تازه'}</small></div></div>{canManageExploreItem(p)&&<div className="feed-post-owner-actions"><button type="button" onClick={()=>{setEditingPost(p);setEditPostDraft(p.content||'')}}>ویرایش</button><button type="button" onClick={()=>deleteExplorePost(p)}>حذف</button></div>}{p.media_url&&(p.media_type?.startsWith('video/')?<video className="feed-post-media" src={p.media_url} controls playsInline preload="metadata" onClick={()=>setVideoViewer(p)}/>:p.media_type?.startsWith('audio/')?<audio className="feed-post-media" src={p.media_url} controls preload="none"/>:(p.media_type?.startsWith('image/')||!p.media_type||p.media_type==='none')?<img className="feed-post-media" src={p.media_url} alt="رسانهٔ پست" loading="lazy"/>:<a className="feed-file-link" href={p.media_url} target="_blank" rel="noreferrer"><Paperclip size={18}/> بازکردن فایل · {p.media_type?.split('/').pop()||'فایل'}</a>)}{p.content&&<p className="feed-post-content">{p.content}</p>}<div className="feed-post-actions"><button onClick={()=>reactToPost(p.id,'like')} aria-label="لایک"><ThumbsUp className="reaction-symbol" size={17} aria-hidden="true"/> {postReactions.filter(r=>r.post_id===p.id&&r.reaction_type==='like').length}</button><button onClick={()=>reactToPost(p.id,'dislike')} aria-label="دیس‌لایک"><ThumbsDown className="reaction-symbol" size={17} aria-hidden="true"/> {postReactions.filter(r=>r.post_id===p.id&&r.reaction_type==='dislike').length}</button><button onClick={()=>setExpandedComments(v=>({...v,[p.id]:!v[p.id]}))}><MessageCircle size={17}/> کامنت {postComments.filter(c=>c.post_id===p.id).length}</button><button onClick={async()=>{const shareText=(p.content||'پست وایرو')+'\n'+`vyro://explore/post/${p.id}`;try{if(navigator.share)await navigator.share({title:'پست وایرو',text:shareText});else if(navigator.clipboard){await navigator.clipboard.writeText(shareText);setNotice('متن پست برای اشتراک‌گذاری کپی شد.')}else setNotice(shareText)}catch(err){if(err?.name!=='AbortError')setNotice('اشتراک‌گذاری انجام نشد.')}}}><Share2 size={17}/> Share</button><button type="button" onClick={async()=>{const link=`vyro://explore/post/${p.id}`;try{await navigator.clipboard.writeText(link);setNotice('پیوند داخلی پست کپی شد.')}catch{setNotice(link)}}}><Copy size={17}/> لینک وایرو</button><button type="button" onClick={()=>{setAiDraft('لطفاً این پست را از نظر موضوع، کیفیت محتوا، لحن، مخاطب هدف و پیشنهادهای بهبود تحلیل کن.\nشناسه داخلی پست: '+p.id+'\nنویسنده: @'+(p.username||'vyro_user')+'\nنوع رسانه: '+(p.media_type||'بدون رسانه')+'\nمتن پست: '+(p.content||'متن ندارد'));setTab('ai');setNotice('محتوای پست برای تحلیل در Vyro AI آماده شد.')}}><Bot size={17}/> تحلیل با AI</button></div>{expandedComments[p.id]&&<div className="post-comments"><div className="post-comments-list">{postComments.filter(c=>c.post_id===p.id).map(c=><div className="post-comment" key={c.id}><b>@{c.profiles?.username||'عضو وایرو'} {verifiedBadge(c.profiles?.username,'',c.profiles?.role,c.profiles?.is_verified)}</b><span>{c.content}</span></div>)}</div><form onSubmit={e=>{e.preventDefault();addPostComment(p.id)}}><input value={commentDrafts[p.id]||''} onChange={e=>setCommentDrafts(v=>({...v,[p.id]:e.target.value}))} placeholder="نظر خودت را بنویس…" maxLength={2000}/><button type="submit" className="primary-btn">ارسال</button></form></div>}</article>):<div className="explore-empty"><Compass size={25}/><h3>هنوز پستی منتشر نشده</h3><p>اولین پست وایرو را تو منتشر کن.</p><button className="primary-btn" onClick={()=>setComposerOpen(true)}><Plus size={17}/> ساخت اولین پست</button></div>}</section>}
   {tab==='messages'&&<section className={'chat-layout card '+(chatId?'chat-open':'chat-list-only')+((chatId?.startsWith('vyro-service-')||chatId?.startsWith('vyro-owner-agent-'))?' service-chat-open':'')+(settings.chatMotion?'':' chat-motion-off')}>
    <div className="chat-list full-chat-list"><div className="chat-list-head">{selectedConversationIds.length>0?<><h2>{selectedConversationIds.length.toLocaleString("fa-IR")} گفتگو انتخاب شد</h2><button type="button" className="chat-selection-action" onClick={archiveSelectedConversations}>بایگانی انتخاب‌شده‌ها</button><button type="button" className="chat-selection-cancel" onClick={clearConversationSelection}>لغو</button></>:<><button type="button" className="chat-edit-toggle" onClick={()=>{if(chatEditMode){setSelectedConversationIds([]);setChatEditMode(false)}else setChatEditMode(true)}}>{chatEditMode?"لغو":"ویرایش"}</button><h2>گفت‌وگوها</h2><button className="icon-btn" aria-label="گفت‌وگوی جدید" onClick={()=>{setChatKind("direct");setCreateChatOpen(true)}}><Plus size={18}/></button></>}</div><label className="search-box"><Search size={16}/><input placeholder="جست‌وجوی گفتگو یا @نام‌کاربری" value={chatSearch} onChange={e=>setChatSearch(e.target.value)}/></label>{chatSearch.trim().startsWith('@')&&userSearchResults.length>0&&<div className="chat-user-search-results">{userSearchResults.map(u=><button key={u.id} className="chat-user-search-card" onClick={()=>openDirectMessage(u)}><span className="chat-avatar">{u.avatar_url?<img src={u.avatar_url} alt=""/>:(u.display_name||u.username||'V').slice(0,1).toUpperCase()}</span><span><b>{u.display_name||u.username} {verifiedBadge(u.username,'',u.role,u.is_verified)}</b><small>@{u.username}</small></span></button>)}</div>}<button type="button" className="saved-chat-entry" onClick={()=>setChatFolder('saved')}><span className="saved-self-avatar"><Bookmark size={18}/></span><span><b>پیام‌های ذخیره‌شده</b><small>فضای شخصی و فایل‌های نگه‌داری‌شده</small></span><ChevronLeft size={17}/></button><div className="chat-kind-shortcuts chat-folders">{[['all','همه',MessageCircle],['direct','خصوصی',UserRound],['group','گروه‌ها',Users],['channel','کانال‌ها',Radio],['unread','خوانده‌نشده',MessageCircle],['saved','ذخیره‌شده‌ها',Bookmark],['archived','بایگانی',RotateCcw]].map(([id,label,Icon])=><button type="button" key={id} className={chatFolder===id?'selected':''} aria-pressed={chatFolder===id} onClick={()=>setChatFolder(id)}><Icon size={16} strokeWidth={2}/><span>{label}</span></button>)}</div>{chatFolder==='saved'?<><div className="saved-self-chat"><div className="saved-self-head"><span className="saved-self-avatar"><Bookmark size={20}/></span><span><b>پیام‌های ذخیره‌شده</b><small>فضای شخصی تو؛ فقط خودت به این پیام‌ها دسترسی داری</small></span></div><div className="saved-self-toolbar"><input value={savedSearch} onChange={e=>setSavedSearch(e.target.value)} placeholder="جست‌وجو در پیام‌های ذخیره‌شده…"/><button type="button" className="secondary-btn" onClick={()=>setSelectedSavedMessageIds(selectedSavedMessageIds.length?[]:savedMessageItems.map(item=>item.id))}>{selectedSavedMessageIds.length?'لغو انتخاب':'انتخاب چندگانه'}</button>{selectedSavedMessageIds.length>0&&<button type="button" className="danger-btn" onClick={deleteSelectedSavedMessages}>حذف انتخاب‌شده‌ها ({selectedSavedMessageIds.length})</button>}</div><div className="saved-self-messages">{[...savedMessageItems,...savedChatMessages.filter(old=>!savedMessageItems.some(item=>item.source_message_id===old.id))].filter(item=>!savedSearch.trim()||String(item.content||item.text||'').toLocaleLowerCase().includes(savedSearch.trim().toLocaleLowerCase())||String(item.source_title||item.conversationName||'').toLocaleLowerCase().includes(savedSearch.trim().toLocaleLowerCase())).length?[...savedMessageItems,...savedChatMessages.filter(old=>!savedMessageItems.some(item=>item.source_message_id===old.id))].filter(item=>!savedSearch.trim()||String(item.content||item.text||'').toLocaleLowerCase().includes(savedSearch.trim().toLocaleLowerCase())||String(item.source_title||item.conversationName||'').toLocaleLowerCase().includes(savedSearch.trim().toLocaleLowerCase())).map(item=><article className={'saved-self-message '+(selectedSavedMessageIds.includes(item.id)?'selected':'')} key={item.id}><div className="saved-message-topline">{savedMessageItems.some(x=>x.id===item.id)&&<input aria-label="انتخاب پیام" type="checkbox" checked={selectedSavedMessageIds.includes(item.id)} onChange={e=>setSelectedSavedMessageIds(v=>e.target.checked?[...v,item.id]:v.filter(id=>id!==item.id))}/>}<small>{item.source_title||item.conversationName||'پیام شخصی'}</small><time>{new Date(item.created_at||item.savedAt||Date.now()).toLocaleString('fa-IR')}</time></div>{item.message_type==='image'&&item.file_url?<a href={item.file_url} target="_blank" rel="noreferrer"><img className="saved-message-media" src={item.file_url} alt={item.content||'تصویر ذخیره‌شده'}/></a>:item.message_type==='video'&&item.file_url?<video className="saved-message-media" src={item.file_url} controls/>:item.message_type==='audio'&&item.file_url?<audio className="saved-message-audio" src={item.file_url} controls/>:null}<p>{item.content||item.text||'پیام رسانه‌ای'}</p>{item.file_url&&item.message_type!=='image'&&item.message_type!=='video'&&item.message_type!=='audio'&&<a href={item.file_url} target="_blank" rel="noreferrer">دریافت فایل پیوست</a>}{(item.source_conversation_id||item.conversationId)&&<button type="button" className="saved-source-open" onClick={()=>{setChatFolder('all');setChatId(item.source_conversation_id||item.conversationId);setSelectedSavedMessageIds([])}}>رفتن به گفت‌وگوی اصلی</button>}{savedMessageItems.some(x=>x.id===item.id)&&<button type="button" className="saved-message-delete" onClick={()=>deleteSavedMessageItem(item)} aria-label="حذف پیام"><Trash2 size={14}/></button>}</article>):<div className="chat-special-empty">{savedSearch?'پیامی با این عبارت پیدا نشد.':'هنوز پیامی ذخیره نکرده‌ای. می‌توانی از هر گفت‌وگو پیام‌ها را ذخیره کنی یا اینجا برای خودت پیام بفرستی.'}</div>}</div><form className="saved-self-compose" onSubmit={e=>{e.preventDefault();sendSavedMessage()}}><textarea value={savedMessageDraft} onChange={e=>setSavedMessageDraft(e.target.value)} rows={2} maxLength={12000} placeholder="پیام یا یادداشت شخصی بنویس…"/><div className="saved-self-compose-actions"><input ref={savedFileInputRef} type="file" hidden accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.txt,.zip" onChange={e=>{const file=e.target.files?.[0];if(file)sendSavedFile(file)}}/><button type="button" className="secondary-btn" onClick={()=>savedFileInputRef.current?.click()} disabled={savedMessageLoading}><Paperclip size={16}/> پیوست فایل</button><button type="submit" className="primary-btn" disabled={savedMessageLoading||!savedMessageDraft.trim()}><Send size={16}/>{savedMessageLoading?'در حال ارسال…':'ارسال به Saved Messages'}</button></div></form><details className="saved-self-notes"><summary>یادداشت بلندمدت من</summary><textarea value={savedNoteDraft} onChange={e=>setSavedNoteDraft(e.target.value)} maxLength={10000} placeholder="یادداشت جداگانه‌ای که همیشه در Saved Messages بماند…"/><button type="button" className="secondary-btn" onClick={saveSavedMessageNote} disabled={savedNoteLoading}>{savedNoteLoading?'در حال ذخیره…':'ذخیرهٔ یادداشت'}</button></details></div></>:[...serviceChatAccounts.map(item=>({...item,...serviceChatState[item.service]})),...ownerAgentAccounts.filter(item=>isOwner||serviceAgentAccess[item.agentKey==='ai_support'?'support':item.agentKey]).map(item=>({...item,unread:0})),...conversations].filter(c=>{const archived=archivedChatIds.includes(c.id);if(chatFolder==='archived'?!archived:archived)return false;return chatFolder==='archived'||chatFolder==='all'||(chatFolder==='unread'?c.unread>0:c.type===chatFolder)}).filter(c=>(c.name+' '+c.handle+' '+c.last).toLowerCase().includes(chatSearch.toLowerCase())).sort((a,b)=>Number(pinnedConversationIds.includes(b.id))-Number(pinnedConversationIds.includes(a.id))).map(c=><div className={"conversation-wrap "+(chatEditMode?"chat-edit-mode ":"")+(selectedConversationIds.includes(c.id)?"conversation-selected":"")} key={c.id} onContextMenu={e=>{e.preventDefault();if(!c.isService)toggleConversationSelection(c.id)}} onTouchStart={e=>{if(c.isService||e.target.closest(".chat-row-more"))return;clearTimeout(conversationPressTimerRef.current);conversationPressTimerRef.current=setTimeout(()=>{longPressTriggeredRef.current=true;toggleConversationSelection(c.id)},620)}} onTouchEnd={()=>clearTimeout(conversationPressTimerRef.current)} onTouchMove={()=>clearTimeout(conversationPressTimerRef.current)}><button className="conversation" onClick={()=>{if(longPressTriggeredRef.current){longPressTriggeredRef.current=false;return}if(chatEditMode||selectedConversationIds.length){toggleConversationSelection(c.id);return}setChatId(c.id);setChatRowMenuId(null);if(c.isService)markServiceChatRead(c.service)}}><span className="conversation-select-mark">{selectedConversationIds.includes(c.id)?"✓":""}</span><span className="chat-avatar">{c.isService?(c.service==='support'?<ShieldCheck size={19}/>:<Bot size={19}/>):c.avatar}</span><span className="conversation-copy"><b>{c.name} {verifiedBadge(c.handle?.replace(/^@/,'')||c.name,'',c.role,c.is_verified)}</b><small>{c.last}</small></span><span className="conversation-meta"><small>{c.time}</small>{pinnedConversationIds.includes(c.id)&&<Pin size={13} className="conversation-pin-indicator"/>}{notificationChoices.unreadCount&&c.unread>0&&<i aria-label={'پیام‌های خوانده‌نشده: '+c.unread}>{c.unread>99?'99+':c.unread}</i>}</span></button>{!c.isService&&<button type="button" className="chat-row-more" aria-label="گزینه‌های گفتگو" onClick={()=>setChatRowMenuId(v=>v===c.id?null:c.id)}><MoreVertical size={16}/></button>}{!c.isService&&chatRowMenuId===c.id&&<div className="chat-row-menu"><button type="button" onClick={()=>toggleConversationPin(c.id)}>{pinnedConversationIds.includes(c.id)?'برداشتن سنجاق':'سنجاق بالای فهرست'}</button><button type="button" onClick={()=>toggleConversationArchive(c.id)}>{archivedChatIds.includes(c.id)?'خروج از بایگانی':'بایگانی گفتگو'}</button><button type="button" onClick={()=>{setChatId(c.id);setChatRowMenuId(null)}}>باز کردن گفتگو</button></div>}</div>)}</div>
    {(chatId?.startsWith('vyro-service-')||chatId?.startsWith('vyro-owner-agent-'))&&<div className="chat-window single-chat-window vyro-service-chat-window"><div className="chat-top"><button className="back-chat visible-back" onClick={()=>setChatId(null)} aria-label="بازگشت به همه گفتگوها"><ChevronLeft size={21}/></button><span className="chat-avatar">{chatId==='vyro-service-support'?<ShieldCheck size={19}/>:<Bot size={19}/>}</span><div><b>{chatId==='vyro-service-support'?'AI Support':(ownerAgentAccounts.find(c=>c.id===chatId)?.name||'VYRO Agent')}</b><small>{chatId==='vyro-service-support'?'راهنمایی و پشتیبانی کاربران':(ownerAgentAccounts.find(c=>c.id===chatId)?.last||'کانال خصوصی عامل هوشمند')}</small></div></div><div className="vyro-service-chat-content"><Suspense fallback={<div className="module-loading">در حال بارگذاری…</div>}>{chatId.startsWith('vyro-owner-agent-')?<VyroOwnerAgents key={chatId} session={session} agentKey={chatId.replace('vyro-owner-agent-','')} onNotice={setNotice}/>:<VyroIntelligence key={chatId} session={session} onNotice={setNotice} initialService="support" lockedService embedded/>}</Suspense></div></div>}
    <div className={'chat-window single-chat-window '+(!chatId?'chat-no-selection':'')} style={{display:(chatId?.startsWith('vyro-service-')||chatId?.startsWith('vyro-owner-agent-'))?'none':undefined}}><div className="chat-top"><button className="back-chat visible-back" onClick={()=>setChatId(null)} aria-label="بازگشت به همه گفتگوها"><ChevronLeft size={21}/></button><span className="chat-avatar">{conversations.find(c=>c.id===chatId)?.avatar||'V'}</span><div><b>{conversations.find(c=>c.id===chatId)?.name||'گفت‌وگو'} {verifiedBadge(conversations.find(c=>c.id===chatId)?.handle?.replace(/^@/,'')||conversations.find(c=>c.id===chatId)?.name,'',conversations.find(c=>c.id===chatId)?.role,conversations.find(c=>c.id===chatId)?.is_verified)}</b><small>{conversations.find(c=>c.id===chatId)?.type==='channel'?'کانال':conversations.find(c=>c.id===chatId)?.type==='group'?'گروه':'گفت‌وگوی خصوصی'}</small></div>{['group','channel'].includes(conversations.find(c=>c.id===chatId)?.type)&&<button className="chat-more" onClick={()=>setChatManageOpen(v=>!v)} aria-label="مدیریت اعضا" title="مدیریت اعضا"><Users size={18}/></button>}{conversations.find(c=>c.id===chatId)?.type==='direct'&&!String(chatId||'').startsWith('local-')&&<><button type="button" className="chat-more" onClick={()=>chatCalls.startCall(chatId,conversations.find(c=>c.id===chatId)?.name||'مخاطب','audio')} aria-label="تماس صوتی" title="تماس صوتی"><Phone size={18}/></button><button type="button" className="chat-more" onClick={()=>chatCalls.startCall(chatId,conversations.find(c=>c.id===chatId)?.name||'مخاطب','video')} aria-label="تماس تصویری" title="تماس تصویری"><Video size={18}/></button></>}<button className="chat-more" onClick={()=>setChatSearchOpen(v=>!v)} aria-label="جست‌وجو در پیام‌ها"><Search size={18}/></button></div>{chatManageOpen&&<div className="chat-members-panel"><div className="chat-members-heading"><b>اعضای گفتگو</b><small>{chatMembers.length.toLocaleString('fa-IR')} نفر</small></div>{chatMembers.map(member=><div className="chat-member-row" key={member.user_id}><span className="chat-member-avatar">{member.profiles?.avatar_url?<img src={member.profiles.avatar_url} alt="" loading="lazy"/>:(member.profiles?.display_name||member.profiles?.username||'V').slice(0,1).toUpperCase()}</span><span><b>{member.profiles?.display_name||member.profiles?.username||'عضو وایرو'}</b><small>@{member.profiles?.username||'member'} {member.user_id===session?.user?.id?' · شما':''} {member.user_id===conversations.find(c=>c.id===chatId)?.createdBy?' · مالک':''}</small></span>{conversations.find(c=>c.id===chatId)?.createdBy===session?.user?.id&&member.user_id!==session?.user?.id&&<button type="button" className="chat-member-transfer" disabled={busy} onClick={()=>transferChatOwnership(member)} title="انتقال مالکیت" aria-label="انتقال مالکیت"><Crown size={13}/></button>}{(member.user_id!==session?.user?.id&&conversations.find(c=>c.id===chatId)?.createdBy===session?.user?.id||member.user_id===session?.user?.id&&conversations.find(c=>c.id===chatId)?.createdBy!==session?.user?.id)&&<button type="button" className="chat-member-remove" disabled={busy} onClick={()=>removeChatMember(member)} aria-label={member.user_id===session?.user?.id?'خروج از گفتگو':'حذف عضو'}><X size={15}/></button>}</div>)}{conversations.find(c=>c.id===chatId)?.createdBy===session?.user?.id&&<form className="chat-member-add" onSubmit={e=>{e.preventDefault();addChatMembers()}}><input value={chatMemberDraft} onChange={e=>setChatMemberDraft(e.target.value)} placeholder="@username برای افزودن عضو"/><button type="submit" disabled={busy||!chatMemberDraft.trim()}><Plus size={16}/> افزودن</button></form>}</div>}{chatSearchOpen&&<div className="chat-message-search"><Search size={16}/><input value={chatMessageSearch} onChange={e=>setChatMessageSearch(e.target.value)} placeholder="جست‌وجو در پیام‌های این گفتگو…"/><button type="button" onClick={()=>{setChatSearchOpen(false);setChatMessageSearch('')}}><X size={16}/></button></div>}{(pinnedMessageIds[chatId]||[]).length>0&&<div className="chat-pinned-strip"><span>📌 پیام سنجاق‌شده</span>{(conversations.find(c=>c.id===chatId)?.messages||[]).filter(m=>(pinnedMessageIds[chatId]||[]).includes(m.id)).slice(0,1).map(m=><button key={m.id} onClick={()=>setChatMessageSearch(m.text||'')}>{(m.text||'رسانه').slice(0,90)}</button>)}</div>}<div className="chat-body" onClick={e=>{if(!e.target.closest('.message-row'))setMessageMenuId(null)}}>{session&&supabaseReady&&!String(chatId).startsWith('local-')&&chatHistoryHasMore[chatId]!==false&&<button type="button" className="chat-load-older" onClick={loadOlderChatMessages} disabled={historyLoading}>{historyLoading?'در حال بارگذاری…':'بارگذاری پیام‌های قدیمی‌تر'}</button>}<div className="chat-day">امروز</div>{chatSearchLoading&&<div className="chat-search-status">در حال جست‌وجو در تاریخچهٔ گفتگو…</div>}{chatSearchResults!==null&&!chatSearchLoading&&chatSearchResults.length===0&&<div className="chat-search-status">پیامی با این عبارت پیدا نشد.</div>}{selectedMessageIds.length>0&&<div className="message-selection-toolbar"><b>{selectedMessageIds.length.toLocaleString("fa-IR")} پیام انتخاب شد</b><button type="button" onClick={saveSelectedMessages}>ذخیره</button><button type="button" onClick={()=>{const all=[...(olderChatMessages[chatId]||[]),...(conversations.find(c=>c.id===chatId)?.messages||[])];const text=all.filter(m=>selectedMessageIds.includes(String(m.id))).map(m=>m.text||"").filter(Boolean).join("\n");if(text)navigator.clipboard?.writeText(text).then(()=>setNotice("متن پیام‌ها کپی شد.")).catch(()=>setNotice(text));clearMessageSelection()}}>کپی متن</button><button type="button" onClick={clearMessageSelection}>لغو</button></div>}{(chatSearchResults!==null?chatSearchResults:[...(olderChatMessages[chatId]||[]),...(conversations.find(c=>c.id===chatId)?.messages||[])].filter(m=>(m.text||'').toLowerCase().includes(chatMessageSearch.toLowerCase()))).map((m,i)=><div key={m.id||i} className={'message-row '+m.from+(selectedMessageIds.includes(String(m.id))?' message-selected':'')} onClick={e=>{if(longPressTriggeredRef.current){longPressTriggeredRef.current=false;return}if(e.target.closest('.message-action-popover,a,button,video,audio,input,textarea'))return;if(selectedMessageIds.length){toggleMessageSelection(m.id);return}setMessageMenuId(m.id)}} onContextMenu={e=>{e.preventDefault();toggleMessageSelection(m.id)}} onTouchStart={e=>{if(e.target.closest('a,button,video,audio,input,textarea'))return;clearTimeout(messagePressTimerRef.current);messagePressTimerRef.current=setTimeout(()=>{longPressTriggeredRef.current=true;toggleMessageSelection(m.id)},620)}} onTouchEnd={()=>clearTimeout(messagePressTimerRef.current)} onTouchMove={()=>clearTimeout(messagePressTimerRef.current)}><div className={'message-bubble '+m.from+' '+(m.message_type==='sticker'?'sticker-message':'')}>{m.from==='them'&&<div className="message-sender"><span className="message-sender-avatar">{m.sender_avatar?<img src={m.sender_avatar} alt="" loading="lazy"/>:(m.sender_username||'V').slice(0,1).toUpperCase()}</span><b>{m.sender_username?'@'+m.sender_username:'کاربر'}</b></div>}{m.message_type==='sticker'?(m.file_url?<img className="chat-custom-sticker-message" src={m.file_url} alt="استیکر" loading="lazy"/>:<div className="chat-sticker">{m.text}</div>):m.file_url&&(m.message_type==='image'||m.message_type==='video'||m.message_type==='video_note'||m.message_type==='voice'||m.message_type==='audio')?(m.message_type==='image'?<img className="chat-attachment-image" src={m.file_url} alt="تصویر ارسال‌شده" loading="lazy"/>:(m.message_type==='video'||m.message_type==='video_note')?<video className="chat-attachment-video" src={m.file_url} controls playsInline preload="metadata"/>:<audio className="chat-attachment-audio" src={m.file_url} controls preload="none"/>):m.file_url?<a className="chat-file-link" href={m.file_url} target="_blank" rel="noreferrer"><Paperclip size={16}/>{m.text||'بازکردن فایل'}</a>:<p>{m.text}</p>}<small className="message-time">{m.time}{m.delivery_status==='pending'?' · در صف ارسال':m.from==='me'?(readMessageIds.includes(m.id)?' ✓✓':' ✓'):''}</small></div>{messageMenuId===m.id&&<div className="message-action-popover" onClick={e=>e.stopPropagation()}><button type="button" onClick={()=>{handleMessageAction(m,'reply');setMessageMenuId(null)}}><span>↩</span> پاسخ</button><button type="button" onClick={()=>{handleMessageAction(m,'forward');setMessageMenuId(null)}}><span>↗</span> فوروارد</button><button type="button" onClick={()=>{handleMessageAction(m,'pin');setMessageMenuId(null)}}><span>⌖</span> سنجاق</button><button type="button" onClick={()=>{handleMessageAction(m,'react');setMessageMenuId(null)}}><span><Heart size={15}/></span> واکنش</button><button type="button" onClick={()=>{handleMessageAction(m,'copy');setMessageMenuId(null)}}><span><Copy size={15}/></span> کپی</button><button type="button" onClick={()=>{handleMessageAction(m,'save');setMessageMenuId(null)}}><span>★</span> {(savedMessageItems.some(x=>x.source_message_id===String(m.id)&&x.source_conversation_id===chatId)||savedChatMessages.some(x=>x.id===String(m.id)&&x.conversationId===chatId))?'حذف از پیام‌های ذخیره‌شده':'ذخیره در پیام‌های ذخیره‌شده'}</button>{m.from==='them'&&m.sender_id&&<button type="button" onClick={()=>{blockUser(m.sender_id);setMessageMenuId(null)}}><span>⊘</span> مسدود کردن کاربر</button>}{m.sender_id===session?.user?.id&&<><button type="button" onClick={()=>{handleMessageAction(m,'edit');setMessageMenuId(null)}}><span><Pencil size={15}/></span> {m.file_url||m.file_path?'جایگزینی فایل':'ویرایش'}</button><button type="button" onClick={()=>{handleMessageAction(m,'delete');setMessageMenuId(null)}}><span><Trash2 size={15}/></span> حذف</button></>}</div>}</div>)}}</div>{replyTarget&&<div className="chat-reply-preview"><span><b>پاسخ به پیام</b><small>{(replyTarget.text||'رسانه').slice(0,100)}</small></span><button type="button" onClick={()=>setReplyTarget(null)}><X size={16}/></button></div>}{editingMessage&&<div className="chat-reply-preview"><span><b>ویرایش پیام</b><small>متن را تغییر بده و ارسال کن.</small></span><button type="button" onClick={()=>{setEditingMessage(null);setChatDraft('')}}><X size={16}/></button></div>}<form className="chat-compose" onSubmit={sendChat}><textarea ref={chatInputRef} rows={1} value={chatDraft} onChange={e=>{setChatDraft(e.target.value);e.currentTarget.style.height='auto';e.currentTarget.style.height=Math.min(e.currentTarget.scrollHeight,140)+'px';if(chatId){try{localStorage.setItem('vyro-chat-draft-'+chatId,e.target.value)}catch{}}}} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChat(e)}}} placeholder={editingMessage?'ویرایش پیام...':'پیامت رو بنویس...'} aria-label="متن پیام"/> <button type="button" aria-label="درج خط جدید" title="درج خط جدید" onClick={insertChatLineBreak}><CornerDownLeft size={18}/></button><input ref={chatFileInputRef} type="file" hidden accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.txt,.zip" onChange={e=>{const file=e.target.files?.[0];if(file){const type=file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':'file';sendChatAttachment(file,type)}e.target.value=''}}/><input ref={replaceAttachmentInputRef} type="file" hidden accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.txt,.zip" onChange={async e=>{const file=e.target.files?.[0];const target=replaceAttachmentTarget;e.target.value='';if(!file||!target||!session||!supabaseReady)return;setBusy(true);try{const safeName=(file.name||('vyro-'+Date.now())).replace(/[^a-zA-Z0-9._-]/g,'_');const path=`${target.sender_id||session.user.id}/${chatId}/${Date.now()}-${safeName}`;const {error:uploadError}=await supabase.storage.from('chat-files').upload(path,file,{upsert:false,contentType:file.type||undefined});if(uploadError)throw uploadError;const {data:signed,error:signedError}=await supabase.storage.from('chat-files').createSignedUrl(path,3600);if(signedError)throw signedError;const type=file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':'file';const {error:updateError}=await supabase.from('messages').update({file_url:path,content:file.name||type,message_type:type}).eq('id',target.id);if(updateError)throw updateError;const oldPath=target.file_path||'';if(oldPath&&!/^https?:\/\//i.test(oldPath))await supabase.storage.from('chat-files').remove([oldPath]);setConversations(v=>v.map(c=>c.id===chatId?{...c,messages:c.messages.map(m=>m.id===target.id?{...m,text:file.name||type,file_url:signed.signedUrl,file_path:path,message_type:type}:m)}:c));setNotice('فایل پیام جایگزین شد.')}catch(err){setNotice('جایگزینی فایل انجام نشد: '+(err.message||'مجوز فایل را بررسی کن.'))}finally{setBusy(false);setReplaceAttachmentTarget(null)}}}/><button type="button" aria-label="ارسال فایل" title="ارسال فایل" onClick={()=>chatFileInputRef.current?.click()}><Paperclip size={18}/></button><button type="button" aria-label="استیکر" title="استیکر" onClick={()=>{setStickerOpen(v=>!v);loadCustomStickerPacks()}}><Smile size={18}/></button><button type="button" aria-label="ضبط ویس" title={recordingKind==='voice'?'پایان ضبط ویس':'ضبط ویس'} className={recordingKind==='voice'?'recording-active':''} onClick={()=>toggleRecording('voice')}><Mic size={18}/></button><button type="button" aria-label="ضبط ویس ویدیویی" title={recordingKind==='video_note'?'پایان ضبط ویدیو':'ضبط ویس ویدیویی'} className={recordingKind==='video_note'?'recording-active':''} onClick={()=>toggleRecording('video_note')}><Video size={18}/></button><button className="send-chat" type="submit" aria-label="ارسال پیام" disabled={busy||!chatDraft.trim()}><Send size={17}/></button></form>{stickerOpen&&<div className="chat-sticker-picker" aria-label="پنل ایموجی، استیکر و GIF"><div className="chat-picker-mode-tabs"><button type="button" className={stickerMode==='emoji'?'active':''} onClick={()=>setStickerMode('emoji')}>ایموجی</button><button type="button" className={stickerMode==='sticker'?'active':''} onClick={()=>setStickerMode('sticker')}>استیکر</button><button type="button" className={stickerMode==='gif'?'active':''} onClick={()=>setStickerMode('gif')}>GIF</button></div><div className="chat-emoji-search"><Search size={16}/><input value={stickerSearch} onChange={e=>setStickerSearch(e.target.value)} placeholder="جست‌وجوی ایموجی…" aria-label="جست‌وجوی ایموجی"/>{stickerSearch&&<button type="button" onClick={()=>setStickerSearch('')} aria-label="پاک کردن جست‌وجو"><X size={14}/></button>}</div>{stickerMode==='emoji'&&<><div className="chat-emoji-tabs">{[['recent','🕘'],['faces','😊'],['hands','👋'],['hearts','❤️'],['animals','🐻'],['nature','🌿'],['food','🍎'],['activity','⚽'],['travel','🚗'],['objects','💡'],['symbols','🔣'],['flags','🏳️'],['animated','✨']].map(([key,label])=><button type="button" key={key} aria-label={{recent:'اخیر',faces:'صورت‌ها',hands:'افراد',hearts:'قلب‌ها',animals:'حیوانات',nature:'طبیعت',food:'خوراکی',activity:'فعالیت',travel:'سفر',objects:'اشیا',symbols:'نمادها',flags:'پرچم‌ها',animated:'ایموجی متحرک'}[key]} title={{recent:'اخیر',faces:'صورت‌ها',hands:'افراد',hearts:'قلب‌ها',animals:'حیوانات',nature:'طبیعت',food:'خوراکی',activity:'فعالیت',travel:'سفر',objects:'اشیا',symbols:'نمادها',flags:'پرچم‌ها',animated:'ایموجی متحرک'}[key]} className={stickerCategory===key?'active':''} onClick={()=>setStickerCategory(key)}>{label}</button>)}</div>
 <div className="chat-emoji-grid">{({recent:recentEmojis,animated:Object.keys(animatedEmojiFiles),faces:['😀','😃','😄','😁','😆','😅','😂','🤣','🥹','😊','😇','🙂','🙃','😉','😍','🥰','😘','😋','😎','🤓','🥳','😭','😢','😡','🤔','🫡','🤗','🤝','👏','👍','👎','🙏','😴','🤯','😱','🤩','😏','😬','🤫','🤭','🫠'],hands:['👋','🤚','🖐️','✋','🖖','👌','🤌','🤏','✌️','🤞','🫰','🤟','🤘','🤙','👈','👉','👆','👇','☝️','🫵','🫶','👏','🙌','👐','🤲','🙏','💪','🦾','✍️','🤝','👍','👎'],hearts:['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','❤️‍🔥','❤️‍🩹'],animals:['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🙈','🙉','🙊','🐔','🐧','🐦','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🦋','🐌','🐢','🐍','🦎','🐙','🦀','🐬','🐳','🦈','🐘','🦒','🦓','🦜','🦚','🦩'],nature:['🌞','🌝','🌛','🌜','🌈','☁️','🌧️','⛈️','❄️','🔥','💧','🌊','🌸','🌹','🌻','🌼','🍀','🌿','🌱','🌵','🌴','🌲','🍁','🍂','🌍','🌙','⭐','✨','⚡','☀️','🌺','🌷','🌳','🌾','🍄','🌎','🌏'],food:['🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🥑','🥦','🥕','🌽','🍕','🍔','🍟','🌭','🍿','🍩','🍪','🎂','🍫','☕','🧋','🍞','🥐','🧀','🍳','🥞','🍜','🍣','🍦','🍰','🍉'],activity:['⚽','🏀','🏈','⚾','🎾','🏐','🏓','🏸','🥊','🥋','🎯','🎮','🎲','🎸','🎹','🎤','🎧','🎬','🎨','🏆','🥇','🚴','🏄','🏊','🕺','💃','🎉','🎊','🏋️','🛹','🎻','🎼','🪇','🎳'],travel:['🚗','🚕','🚌','🚎','🏎️','🚓','🚑','🚒','🚚','🚲','🛵','🏍️','✈️','🛫','🛬','🚀','🛸','🚁','🚂','🚆','🚇','🚢','⛵','🛶','⛽','🗺️','🗽','🗼','🏰','🏖️','🏝️','🏕️','🏠','🏙️'],objects:['📱','💻','⌨️','🖥️','🖨️','📷','📸','📹','🎥','📺','📻','🎙️','🎚️','🎛️','📞','☎️','🔋','🔌','💡','🔦','🕯️','🧯','🧲','💰','💎','🔧','🔨','⚙️','🧰','📦','✉️','📩','📚','📝','✏️','🖊️'],symbols:['✅','❌','❗','❓','‼️','💯','🔔','🔕','🔒','🔓','🔑','💡','📌','📍','🎵','🎶','🔊','🔇','⬆️','⬇️','➡️','⬅️','♻️','⚠️','🚫','💤','🆗','🆕','🆒','🔝','➕','➖','➗','✖️','♾️','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤'],flags:['🏳️','🏴','🏁','🚩','🏳️‍🌈','🏳️‍⚧️','🇩🇪','🇮🇷','🇺🇸','🇬🇧','🇫🇷','🇮🇹','🇪🇸','🇹🇷','🇦🇪','🇸🇦','🇯🇵','🇰🇷','🇨🇳','🇮🇳','🇨🇦','🇦🇺','🇧🇷','🇺🇦','🇵🇸']})[stickerCategory].filter(emoji=>!stickerSearch.trim()||emoji.includes(stickerSearch.trim())).map((emoji,index)=><button type="button" key={emoji+index} title={emoji} onClick={()=>{setChatDraft(v=>v+emoji);setRecentEmojis(prev=>{const next=[emoji,...prev.filter(e=>e!==emoji)].slice(0,40);try{localStorage.setItem('vyro-recent-emojis',JSON.stringify(next))}catch{}return next});chatInputRef.current?.focus()}}>{stickerCategory==='animated'?<img src={'https://saeedtahmtan.github.io/telemoji/webp/animated/'+animatedEmojiFiles[emoji]+'.webp'} alt={emoji} loading="lazy" onError={e=>{e.currentTarget.style.display='none'}}/>:emoji}</button>)}</div>
 <div className="chat-emoji-footer">ایموجی را انتخاب کن تا به متن پیام اضافه شود.</div></>}{stickerMode==='sticker'&&<><div className="chat-sticker-pack-head"><span><b>بسته‌های استیکر و ایموجی</b><small>بساز، منتشر کن یا بسته‌های دیگران را به کتابخانه‌ات اضافه کن</small></span><button type="button" onClick={loadCustomStickerPacks}>↻ بروزرسانی</button></div><div className="custom-pack-library-tabs"><button type="button" className={stickerLibraryMode==='mine'?'active':''} onClick={()=>setStickerLibraryMode('mine')}>بسته‌های من ({customStickerPacks.length})</button><button type="button" className={stickerLibraryMode==='discover'?'active':''} onClick={()=>{setStickerLibraryMode('discover');loadCustomStickerPacks()}}>کشف بسته‌ها ({publicStickerPacks.length})</button></div>{stickerLibraryMode==='mine'?<><div className="custom-pack-create"><input value={stickerPackNameDraft} onChange={e=>setStickerPackNameDraft(e.target.value)} placeholder="نام بستهٔ جدید"/><select value={stickerPackTypeDraft} onChange={e=>setStickerPackTypeDraft(e.target.value)}><option value="sticker">پک استیکر</option><option value="emoji">پک ایموجی</option></select><button type="button" disabled={!stickerPackNameDraft.trim()||busy} onClick={createCustomStickerPack}><Plus size={14}/> ساخت بسته</button></div>{customStickerPacks.length>0&&<><div className="custom-pack-tabs">{customStickerPacks.map(pack=><button type="button" key={pack.id} className={activeCustomPackId===pack.id?'active':''} onClick={()=>setActiveCustomPackId(pack.id)}>{pack.pack_type==='emoji'?'😊':'✨'} {pack.name} <small>{pack.items?.length||0}</small></button>)}</div>{(()=>{const pack=customStickerPacks.find(p=>p.id===activeCustomPackId);return pack?<div className="custom-pack-content"><div className="custom-pack-toolbar"><span>{pack.pack_type==='sticker'?'استیکرهای این بسته':'ایموجی‌های این بسته'}</span><div className="custom-pack-toolbar-actions"><button type="button" disabled={busy} onClick={()=>stickerPackFileRef.current?.click()}><ImagePlus size={14}/> {pack.pack_type==='sticker'?'افزودن تصویر':'افزودن ایموجی تصویری'}</button><input ref={stickerPackFileRef} type="file" accept="image/*" hidden onChange={e=>addStickerImageToCustomPack(e.target.files?.[0])}/></div></div>{pack.pack_type==='emoji'&&<div className="custom-emoji-add"><input value={customEmojiDraft} onChange={e=>setCustomEmojiDraft(e.target.value)} placeholder="ایموجی را وارد کن؛ مثل 🥹"/><button type="button" disabled={!customEmojiDraft.trim()||busy} onClick={addEmojiToCustomPack}><Plus size={14}/> افزودن</button></div>}<div className="chat-sticker-grid custom-pack-grid">{(pack.items||[]).map(item=><button type="button" key={item.id} onClick={()=>sendCustomPackItem(item)} title="ارسال یا استفاده">{item.url?<img src={item.url} alt="محتوای بسته"/>:item.emoji||'✨'}</button>)}</div><div className="custom-pack-publish-row"><span>{pack.is_public?'این بسته برای همه قابل کشف است':'این بسته فقط در حساب تو دیده می‌شود'}</span><button type="button" disabled={busy||(!pack.items?.length&&!pack.is_public)} onClick={()=>setStickerPackPublic(pack,!pack.is_public)}>{pack.is_public?'خصوصی کردن':'انتشار عمومی'}</button>{pack.is_public&&<button type="button" onClick={()=>copyStickerPackCode(pack)}><Copy size={13}/> کپی کد</button>}<button type="button" className="custom-pack-delete" disabled={busy} onClick={()=>deleteCustomStickerPack(pack)}><Trash2 size={13}/> حذف بسته</button></div></div>:null})()}</>}{!customStickerPacks.length&&<p className="chat-picker-hint">هنوز بسته‌ای نساختی؛ از فرم بالا اولین بسته‌ات را بساز.</p>}</>:<><input className="public-pack-search" value={publicPackSearch} onChange={e=>setPublicPackSearch(e.target.value)} placeholder="جست‌وجوی نام یا کد بسته…"/><div className="public-pack-list">{publicStickerPacks.filter(p=>!publicPackSearch.trim()||(p.name+' '+(p.share_code||'')).toLowerCase().includes(publicPackSearch.trim().toLowerCase())).map(pack=><div className="public-pack-card" key={pack.id}><div className="public-pack-card-head"><b>{pack.pack_type==='emoji'?'😊':'✨'} {pack.name}</b><small>{pack.items?.length||0} مورد · کد {pack.share_code}</small></div><div className="public-pack-preview">{(pack.items||[]).slice(0,5).map(item=><span key={item.id}>{item.url?<img src={item.url} alt="پیش‌نمایش"/>:item.emoji||'✨'}</span>)}</div><button type="button" disabled={busy||!pack.items?.length} onClick={()=>installPublicStickerPack(pack)}><Download size={14}/> افزودن به بسته‌های من</button></div>)}{!publicStickerPacks.length&&<p className="chat-picker-hint">هنوز بستهٔ عمومی‌ای منتشر نشده است.</p>}{publicStickerPacks.length>0&&!publicStickerPacks.some(p=>(p.name+' '+(p.share_code||'')).toLowerCase().includes(publicPackSearch.trim().toLowerCase()))&&<p className="chat-picker-hint">بسته‌ای با این نام یا کد پیدا نشد.</p>}</div></>}</>}{stickerMode==='gif'&&<div className="chat-gif-panel"><div><b>جست‌وجوی GIF داخل وایرو</b><small>عبارت را جست‌وجو کن و با لمس تصویر، مستقیم در گفتگو بفرست.</small></div><div className="chat-gif-search-row"><input value={stickerSearch} onChange={e=>setStickerSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')searchGifs()}} placeholder="مثلاً خنده، شادی، cat…" /><button type="button" disabled={gifLoading||!stickerSearch.trim()} onClick={searchGifs}>{gifLoading?'در حال جست‌وجو…':'جست‌وجو'}</button></div>{gifError&&<p className="chat-gif-error">{gifError}</p>}{gifResults.length>0&&<div className="chat-gif-results">{gifResults.map(g=><button type="button" key={g.id} disabled={busy} onClick={()=>sendGifFromUrl(g.url)} title={g.title}><img src={g.preview} alt={g.title} loading="lazy"/></button>)}</div>}<div className="chat-gif-attribution"><span>Powered by</span> <b>GIPHY</b></div><div className="chat-gif-manual"><small>یا لینک مستقیم GIF را وارد کن:</small><input className="chat-gif-url-input" value={gifUrlDraft} onChange={e=>setGifUrlDraft(e.target.value)} placeholder="لینک مستقیم GIF" dir="ltr"/><button type="button" disabled={!gifUrlDraft.trim()||busy} onClick={()=>sendGifFromUrl()}>ارسال لینک GIF</button></div><a className="chat-gif-external" href={'https://giphy.com/search/'+encodeURIComponent(stickerSearch||'funny')} target="_blank" rel="noreferrer">باز کردن جست‌وجوی GIPHY ↗</a></div>}</div>}<div className="chat-disclaimer">{recordingKind?'در حال ضبط… برای پایان، همان دکمه را دوباره بزن.':'پیش‌نویس روی همین دستگاه ذخیره می‌شود؛ ✓ یعنی ارسال ثبت شده، نه الزاماً خوانده‌شدن.'}</div>{forwardingMessage&&<div className="chat-forward-overlay"><div className="chat-forward-panel"><h3>فوروارد به گفت‌وگو</h3><p>{(forwardingMessage.text||'رسانه').slice(0,100)}</p>{conversations.filter(c=>c.id!==chatId).map(c=><button type="button" key={c.id} onClick={()=>forwardMessageTo(c.id)}><span className="chat-avatar">{c.avatar}</span><span>{c.name}</span><Send size={15}/></button>)}<button type="button" className="secondary-btn" onClick={()=>setForwardingMessage(null)}>انصراف</button></div></div>}</div>}
   </section>}
   {tab==='activity'&&<section className="simple-panel card"><span className="feature-icon"><Bell size={24}/></span><h2>اعلان‌های تو</h2><p>اعلان‌های پیام‌ها، فعالیت‌ها و حساب در این بخش جمع می‌شوند.</p>{conversations.some(c=>c.unread>0)?conversations.filter(c=>c.unread>0).map(c=><button className="notification-row" key={c.id} onClick={()=>{setTab('messages');setChatId(c.id)}}><MessageCircle size={18}/><span><b>پیام جدید از {c.name}</b><small>{c.last}</small></span></button>):<div className="empty-state">فعلاً اعلان تازه‌ای نداری ✨</div>}</section>}
   {tab==='music'&&<section className="music-hub card"><div className="music-brand-row"><span className="feature-icon"><Headphones size={24}/></span><div><h2>موزیو</h2><small>موسیقی برای همه؛ کتابخانه و علاقه‌مندی‌های مخصوص حساب تو</small></div></div><div className="music-search"><Search size={18}/><input value={musicName} onChange={e=>setMusicName(e.target.value)} placeholder="جست‌وجوی آهنگ، هنرمند یا آلبوم…"/><button onClick={searchMusic} disabled={musicLoading}>{musicLoading?'در حال جست‌وجو…':'جست‌وجو'}</button></div><div className="music-tabs"><button className={musicSection==='discover'?'selected':''} onClick={()=>setMusicSection('discover')}>کشف آهنگ</button><button className={musicSection==='library'?'selected':''} onClick={()=>setMusicSection('library')}>کتابخانهٔ من</button></div>{musicSection==='library'?<><div className="playlist-card"><div className="playlist-art">♫</div><div><b>کتابخانهٔ شخصی من</b><p>علاقه‌مندی‌ها فقط برای همین حساب نگهداری می‌شوند.</p></div></div><div className="music-favorites-list"><h3>آهنگ‌های پسندیده‌شده</h3>{musicFavorites.length?musicFavorites.map((t,i)=><div className="music-track" key={t.id||t.url||i}><button className="track-art" onClick={()=>playMusicTrack(t,musicFavorites)}>{t.image?<img src={t.image} alt=""/>:'♫'}</button><button className="track-info" onClick={()=>playMusicTrack(t,musicFavorites)}><b>{t.title}</b><small>{t.artist||'موسیقی وایرو'}</small></button><button className="track-icon" onClick={()=>toggleMusicFavorite(t)} aria-label="حذف از علاقه‌مندی‌ها"><Heart size={16} fill="currentColor"/></button><div className="music-track-more-wrap"><button className="track-icon" type="button" aria-label="گزینه‌های آهنگ" onClick={()=>setMusicTrackMenuId(musicTrackMenuId===String(t.id||t.url)?null:String(t.id||t.url))}><MoreVertical size={16}/></button>{musicTrackMenuId===String(t.id||t.url)&&<div className="music-track-menu"><button onClick={()=>shareMusicTrack(t)}><Share2 size={14}/> اشتراک‌گذاری</button>{musicAlbums.map(a=><button key={a.id} onClick={()=>addTrackToAlbum(t,a.id)}>افزودن به {a.name}</button>)}{musicPlaylists.map(p=><button key={p.id} onClick={()=>addTrackToPlaylist(t,p.id)}>افزودن به پلی‌لیست {p.name}</button>)}</div>}</div></div>):<p className="music-empty-note">هنوز آهنگی به علاقه‌مندی‌ها اضافه نکردی.</p>}</div><div className="music-albums"><div className="music-album-create"><h3>آلبوم‌های من</h3><div><input value={musicAlbumName} onChange={e=>setMusicAlbumName(e.target.value)} maxLength={48} placeholder="نام آلبوم جدید…"/><button type="button" onClick={createMusicAlbum}><Plus size={16}/> ساخت آلبوم</button></div></div>{musicAlbums.length?<div className="music-album-grid">{musicAlbums.map(a=><button type="button" key={a.id} className={"music-album-card "+(activeMusicAlbumId===a.id?"selected":"")} onClick={()=>setActiveMusicAlbumId(activeMusicAlbumId===a.id?null:a.id)}><span className="playlist-art">♫</span><b>{a.name}</b><small>{a.tracks.length.toLocaleString("fa-IR")} آهنگ</small></button>)}</div>:<p className="music-empty-note">هنوز آلبومی نساختی.</p>}{activeMusicAlbumId&&musicAlbums.filter(a=>a.id===activeMusicAlbumId).map(a=><div className="music-album-detail" key={a.id}><div className="music-album-detail-head"><h3>{a.name}</h3><button type="button" className="track-icon" onClick={()=>removeMusicAlbum(a.id)} aria-label="حذف آلبوم"><Trash2 size={16}/></button></div>{a.tracks.length?a.tracks.map((t,i)=><div className="music-track" key={t.id||t.url||i}><button className="track-art" onClick={()=>playMusicTrack(t,a.tracks)}>{t.image?<img src={t.image} alt=""/>:"♫"}</button><button className="track-info" onClick={()=>playMusicTrack(t,a.tracks)}><b>{t.title}</b><small>{t.artist||"موسیقی وایرو"}</small></button><button className="track-icon" onClick={()=>shareMusicTrack(t)} aria-label="اشتراک‌گذاری"><Share2 size={16}/></button><button className="track-icon" onClick={()=>saveMusicAlbums(musicAlbums.map(x=>x.id===a.id?{...x,tracks:x.tracks.filter(y=>String(y.id||y.url||y.title)!==String(t.id||t.url||t.title))}:x))} aria-label="حذف آهنگ از آلبوم"><X size={16}/></button><div className="music-track-more-wrap"><button className="track-icon" type="button" aria-label="گزینه‌های آهنگ" onClick={()=>setMusicTrackMenuId(musicTrackMenuId===String(t.id||t.url)?null:String(t.id||t.url))}><MoreVertical size={16}/></button>{musicTrackMenuId===String(t.id||t.url)&&<div className="music-track-menu"><button onClick={()=>shareMusicTrack(t)}><Share2 size={14}/> اشتراک‌گذاری</button><button onClick={()=>toggleMusicFavorite(t)}><Heart size={14}/> علاقه‌مندی</button>{musicPlaylists.map(p=><button key={p.id} onClick={()=>addTrackToPlaylist(t,p.id)}>افزودن به {p.name}</button>)}</div>}</div></div>):<p className="music-empty-note">این آلبوم هنوز آهنگی ندارد؛ از بخش کشف آهنگ به آن اضافه کن.</p>}</div>)}</div><div className="music-playlists"><div className="music-album-create"><h3>پلی‌لیست‌های من</h3><div><input value={musicPlaylistName} onChange={e=>setMusicPlaylistName(e.target.value)} maxLength={48} placeholder="نام پلی‌لیست جدید…"/><button type="button" onClick={createMusicPlaylist}><Plus size={16}/> ساخت پلی‌لیست</button></div></div>{musicPlaylists.length?<div className="music-playlist-list">{musicPlaylists.map(p=><div className="music-playlist-row" key={p.id}><button type="button" className={activeMusicPlaylistId===p.id?'selected':''} onClick={()=>setActiveMusicPlaylistId(activeMusicPlaylistId===p.id?null:p.id)}><b>{p.name}</b><small>{p.tracks.length.toLocaleString('fa-IR')} آهنگ</small></button><button type="button" className="track-icon" onClick={()=>removeMusicPlaylist(p.id)} aria-label="حذف پلی‌لیست"><Trash2 size={15}/></button></div>)}</div>:<p className="music-empty-note">هنوز پلی‌لیستی نساختی.</p>}{activeMusicPlaylistId&&musicPlaylists.filter(p=>p.id===activeMusicPlaylistId).map(p=><div className="music-album-detail" key={p.id}><div className="music-album-detail-head"><h3>{p.name}</h3><button type="button" className="round-play" onClick={()=>p.tracks.length?playMusicTrack(p.tracks[0],p.tracks):setNotice('این پلی‌لیست هنوز آهنگی ندارد.')} aria-label="پخش پلی‌لیست">▶</button></div>{p.tracks.map((t,i)=><div className="music-track" key={t.id||t.url||i}><button className="track-art" onClick={()=>playMusicTrack(t,p.tracks)}>{t.image?<img src={t.image} alt=""/>:'♫'}</button><button className="track-info" onClick={()=>playMusicTrack(t,p.tracks)}><b>{t.title}</b><small>{t.artist||'موسیقی وایرو'}</small></button><button className="track-icon" onClick={()=>saveMusicPlaylists(musicPlaylists.map(x=>x.id===p.id?{...x,tracks:x.tracks.filter(y=>String(y.id||y.url||y.title)!==String(t.id||t.url||t.title))}:x))} aria-label="حذف آهنگ از پلی‌لیست"><X size={15}/></button></div>)}</div>)}</div><label className="music-file-picker">پخش فایل از گوشی<input type="file" accept="audio/*" onChange={e=>{const f=e.target.files?.[0];if(f){const track={id:'local-'+Date.now(),title:f.name,artist:'فایل دستگاه',url:URL.createObjectURL(f),source:'local'};playMusicTrack(track,[track])}}}/></label></>:<>{musicSearched&&musicSearchError&&<div className="empty-state music-search-error" role="status">{musicSearchError}</div>}{musicSearched&&youtubeResults.length===0&&!youtubeFallbackUrl&&!musicLoading&&!musicSearchError?<div className="empty-state">نتیجه‌ای پیدا نشد؛ عبارت دیگری را امتحان کن.</div>:null}</>}{(youtubeResults.length>0||youtubeFallbackUrl)&&<div className="youtube-music-results"><div className="youtube-results-heading"><span><b>کشف هوشمند در YouTube</b><small>نتایج جست‌وجوی موسیقی</small>{musicSearchError&&<small>{musicSearchError}</small>}</span>{youtubeFallbackUrl&&<button onClick={()=>window.open(youtubeFallbackUrl,'_blank','noopener,noreferrer')}>جست‌وجو در YouTube ↗</button>}</div>{youtubeResults.map((t,i)=><div className="music-track youtube-track" key={t.id||i}><button className="track-art" onClick={()=>playMusicTrack({...t,artist:t.channelTitle||'YouTube',source:'youtube',url:t.url||('https://www.youtube.com/watch?v='+t.id)},youtubeResults.map(x=>({...x,artist:x.channelTitle||'YouTube',source:'youtube',url:x.url||('https://www.youtube.com/watch?v='+x.id)})))}>{t.thumbnail?<img src={t.thumbnail} alt=""/>:'♫'}</button><button className="track-info" onClick={()=>playMusicTrack({...t,artist:t.channelTitle||'YouTube',source:'youtube',url:t.url||('https://www.youtube.com/watch?v='+t.id)},youtubeResults.map(x=>({...x,artist:x.channelTitle||'YouTube',source:'youtube',url:x.url||('https://www.youtube.com/watch?v='+x.id)})))}><b>{t.title}</b><small>{t.channelTitle||'YouTube'} · پخش در وایرو</small></button><button className="round-play" aria-label="پخش از YouTube" onClick={()=>playMusicTrack({...t,artist:t.channelTitle||'YouTube',source:'youtube',url:t.url||('https://www.youtube.com/watch?v='+t.id)},youtubeResults.map(x=>({...x,artist:x.channelTitle||'YouTube',source:'youtube',url:x.url||('https://www.youtube.com/watch?v='+x.id)})))}>▶</button><button className="track-icon" aria-label="بازکردن YouTube" onClick={()=>window.open(t.url,'_blank','noopener,noreferrer')}>↗</button><button className="track-icon" aria-label="افزودن به علاقه‌مندی‌ها" onClick={()=>toggleMusicFavorite({id:t.id,title:t.title,artist:t.channelTitle||'YouTube',url:t.url||('https://www.youtube.com/watch?v='+t.id),image:t.thumbnail||'',source:'youtube'})}><Heart size={16} fill={musicFavorites.some(f=>String(f.id||f.url)===String(t.id))?'currentColor':'none'}/></button><div className="music-track-more-wrap"><button className="track-icon" aria-label="گزینه‌های آهنگ" onClick={()=>setMusicTrackMenuId(musicTrackMenuId===String(t.id)?null:String(t.id))}><MoreVertical size={16}/></button>{musicTrackMenuId===String(t.id)&&<div className="music-track-menu"><button onClick={()=>shareMusicTrack({id:t.id,title:t.title,url:t.url})}><Share2 size={14}/> اشتراک‌گذاری</button><button onClick={()=>toggleMusicFavorite({id:t.id,title:t.title,artist:t.channelTitle||"YouTube",url:t.url||("https://www.youtube.com/watch?v="+t.id),image:t.thumbnail||"",source:"youtube"})}><Heart size={14}/> افزودن به علاقه‌مندی‌ها</button>{musicAlbums.length?<div className="music-add-album"><small>افزودن به آلبوم</small>{musicAlbums.map(a=><button key={a.id} onClick={()=>addTrackToAlbum({id:t.id,title:t.title,artist:t.channelTitle||"YouTube",url:t.url||("https://www.youtube.com/watch?v="+t.id),image:t.thumbnail||"",source:"youtube"},a.id)}>{a.name}</button>)}</div>:<small>برای افزودن، ابتدا یک آلبوم بساز.</small>}{musicPlaylists.length>0&&<div className="music-add-album"><small>افزودن به پلی‌لیست</small>{musicPlaylists.map(p=><button key={p.id} onClick={()=>addTrackToPlaylist({id:t.id,title:t.title,artist:t.channelTitle||"YouTube",url:t.url||("https://www.youtube.com/watch?v="+t.id),image:t.thumbnail||"",source:"youtube"},p.id)}>{p.name}</button>)}</div>}</div>}</div></div>)}</div>}</section>}
   {tab==='ai'&&<Suspense fallback={<div className="module-loading">در حال بارگذاری…</div>}><VyroIntelligence session={session} onNotice={setNotice} initialPrompt={aiDraft} onInitialPromptConsumed={()=>setAiDraft('')}/></Suspense>}
   {showRules&&<div className="rules-overlay" role="dialog" aria-modal="true"><div className="rules-modal"><button className="rules-close" onClick={()=>setShowRules(false)} aria-label="بستن"><X size={20}/></button><span className="eyebrow">قوانین جامعه</span><h2>قوانین و مقررات وایرو</h2><ol>{RULES_TEXT.map((rule,i)=><li key={i}>{rule}</li>)}</ol><button className="primary-btn" onClick={()=>setShowRules(false)}>متوجه شدم</button></div></div>}{tab==='settings'&&<section className="settings-panel card"><button className="settings-back" onClick={()=>settingsPage==='home'?setTab('profile'):setSettingsPage('home')}><ChevronLeft size={18}/> {settingsPage==='home'?'بازگشت به پروفایل':'همهٔ تنظیمات'}</button>{settingsPage==='home'?<>
<div className="settings-profile-summary"><span className="settings-profile-avatar">{(session.user?.user_metadata?.display_name||session.user?.user_metadata?.username||'V').slice(0,1).toUpperCase()}</span><span className="settings-profile-copy"><b>{session.user?.user_metadata?.display_name||session.user?.user_metadata?.username||'کاربر وایرو'}</b><small>@{session.user?.user_metadata?.username||session.user?.email?.split('@')[0]||'vyro_user'}</small><small>{session.user?.email||''}</small></span><ChevronLeft size={18}/></div>
<span className="eyebrow">VYRO / SETTINGS</span><h2>تنظیمات</h2>
<div className="settings-search-box"><Search size={17}/><input value={settingsSearch} onChange={e=>setSettingsSearch(e.target.value)} placeholder="جست‌وجو در تنظیمات"/></div>
<div className="settings-group" hidden={!!settingsSearch.trim()&&!('حساب کاربری دعوت دوستان'.includes(settingsSearch.trim()))}><h3>حساب کاربری</h3>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('حساب کاربری اطلاعات نام کاربری بیوگرافی'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('account')}><span className="settings-menu-icon"><UserRound size={18}/></span><span><b>حساب کاربری</b><small>اطلاعات، نام کاربری و بیوگرافی</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('دعوت دوستان کد دعوت'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('referrals')}><span className="settings-menu-icon"><Users size={18}/></span><span><b>دعوت دوستان</b><small>کد دعوت و دوستان دعوت‌شده</small></span><ChevronLeft size={17}/></button>
</div>
<div className="settings-group" hidden={!!settingsSearch.trim()&&!('تنظیمات برنامه گفت‌وگو اعلان پوشه ذخیره‌سازی انرژی زبان پیشرفته'.includes(settingsSearch.trim()))}><h3>تنظیمات برنامه</h3>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('تنظیمات گفت‌وگو ظاهر پس‌زمینه اندازه متن'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('chat')}><span className="settings-menu-icon"><MessageCircle size={18}/></span><span><b>تنظیمات گفت‌وگو</b><small>ظاهر، پس‌زمینه و اندازهٔ متن</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('اعلان‌ها صداها پیام'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('notifications')}><span className="settings-menu-icon"><Bell size={18}/></span><span><b>اعلان‌ها و صداها</b><small>اعلان پیام‌ها و صداها</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('پوشه‌های گفتگو دسته‌بندی'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('folders')}><span className="settings-menu-icon"><Users size={18}/></span><span><b>پوشه‌های گفتگو</b><small>دسته‌بندی گفتگوها</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('داده‌ها ذخیره‌سازی اینترنت حافظه'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('storage')}><span className="settings-menu-icon"><Paperclip size={18}/></span><span><b>داده‌ها و ذخیره‌سازی</b><small>مصرف اینترنت و حافظه</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('ذخیره انرژی انیمیشن پخش خودکار'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('energy')}><span className="settings-menu-icon"><Sparkles size={18}/></span><span><b>ذخیرهٔ انرژی</b><small>انیمیشن و پخش خودکار</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('زبان نمایش'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('language')}><span className="settings-menu-icon"><Compass size={18}/></span><span><b>زبان</b><small>زبان نمایش وایرو</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('پیشرفته رسانه گفتگو'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('advanced')}><span className="settings-menu-icon"><Settings size={18}/></span><span><b>پیشرفته</b><small>رفتار رسانه و گفتگو</small></span><ChevronLeft size={17}/></button>
</div>
<div className="settings-group" hidden={!!settingsSearch.trim()&&!('حریم خصوصی امنیت دستگاه نشست'.includes(settingsSearch.trim()))}><h3>حریم خصوصی و امنیت</h3>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('حریم خصوصی امنیت دسترسی مسدودسازی'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('privacy')}><span className="settings-menu-icon"><LockKeyhole size={18}/></span><span><b>حریم خصوصی و امنیت</b><small>کنترل دسترسی و مسدودسازی</small></span><ChevronLeft size={17}/></button>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('دستگاه‌ها نشست ورود'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('devices')}><span className="settings-menu-icon"><ShieldCheck size={18}/></span><span><b>دستگاه‌ها</b><small>نشست‌های فعال و هشدارهای ورود</small></span><ChevronLeft size={17}/></button>
</div>
<div className="settings-group" hidden={!!settingsSearch.trim()&&!('راهنما پشتیبانی'.includes(settingsSearch.trim()))}><h3>راهنما و پشتیبانی</h3>
<button className="settings-menu-item" hidden={!!settingsSearch.trim()&&!('پشتیبانی وایرو راهنما مدیریت'.toLocaleLowerCase().includes(settingsSearch.trim().toLocaleLowerCase()))} onClick={()=>setSettingsPage('support')}><span className="settings-menu-icon"><Headphones size={18}/></span><span><b>پشتیبانی وایرو</b><small>راهنمایی و ارتباط با مدیریت</small></span><ChevronLeft size={17}/></button>
</div>
<div className="settings-account-actions"><div><b>حساب کاربری</b><p>@{session.user?.user_metadata?.username||session.user.email?.split('@')[0]}</p></div><button className="secondary-btn logout-btn" onClick={logout}><LogOut size={15}/> خروج از حساب</button></div>
</>:null}
{settingsPage==='account'&&<><h2>حساب کاربری</h2><div className="settings-detail"><b>نام کاربری</b><p>@{session.user?.user_metadata?.username||'vyro_user'}</p><small>نام کاربری شناسهٔ عمومی تو در وایرو است.</small></div><div className="settings-detail"><b>ایمیل حساب</b><p>{session.user?.email||'ثبت نشده'}</p><small>ایمیل برای ورود و بازیابی حساب استفاده می‌شود.</small></div><div className="settings-detail"><b>بیوگرافی</b><input value={profileBio} maxLength={160} onChange={e=>setProfileBio(e.target.value)} placeholder="چند کلمه دربارهٔ خودت بنویس…"/><button className="secondary-btn" onClick={async()=>{const {error}=await supabase.auth.updateUser({data:{bio:profileBio}});const {error:profileError}=await supabase.from('profiles').update({bio:profileBio}).eq('id',session.user.id);setNotice(error||profileError?'ذخیرهٔ بیوگرافی ناموفق بود.':'بیوگرافی ذخیره شد.')}}>ذخیرهٔ بیوگرافی</button></div></>}
{settingsPage==='folders'&&<><h2>پوشه‌های گفتگو</h2><p>برای دسترسی سریع، گفتگوها را بر اساس نوع و وضعیت دسته‌بندی کن.</p><div className="settings-detail"><b>پوشه‌های آماده</b><div className="folder-shortcuts"><button onClick={()=>{setTab('messages');setChatFolder('all')}}>همهٔ گفتگوها</button><button onClick={()=>{setTab('messages');setChatFolder('direct')}}>خصوصی</button><button onClick={()=>{setTab('messages');setChatFolder('group')}}>گروه‌ها</button><button onClick={()=>{setTab('messages');setChatFolder('channel')}}>کانال‌ها</button><button onClick={()=>{setTab('messages');setChatFolder('unread')}}>خوانده‌نشده</button><button onClick={()=>{setTab('messages');setChatFolder('archived')}}>بایگانی‌شده</button></div></div><div className="settings-detail"><b>مدیریت پوشه‌ها</b><p>ساخت پوشهٔ سفارشی و انتخاب گفتگوهای دلخواه از صفحهٔ چت انجام می‌شود.</p><button className="primary-btn" onClick={()=>{setTab('messages');setChatId(null);setNotice('از نوار پوشه‌های بالای فهرست چت، پوشهٔ موردنظرت را انتخاب کن.')}}>رفتن به گفتگوها</button></div></>}
{settingsPage==='energy'&&<><h2>ذخیرهٔ انرژی</h2><p>با کاهش جلوه‌های متحرک و پخش خودکار، مصرف باتری و داده کمتر می‌شود.</p><div className="setting-row"><div><b>حالت ذخیرهٔ انرژی</b><p>غیرفعال‌کردن جلوه‌های غیرضروری</p></div><button className={'toggle '+(settings.energySaver?'on':'')} onClick={()=>setSettings(v=>({...v,energySaver:!v.energySaver}))}>{settings.energySaver?'فعال':'غیرفعال'}</button></div><div className="setting-row"><div><b>فعال‌سازی خودکار زیر ۲۰٪</b><p>هنگام کم‌شدن شارژ باتری</p></div><button className={'toggle '+(settings.energyAuto?'on':'')} onClick={()=>setSettings(v=>({...v,energyAuto:!v.energyAuto}))}>{settings.energyAuto?'فعال':'غیرفعال'}</button></div>{[['animatedStickers','استیکرهای متحرک'],['animatedEmoji','ایموجی‌های متحرک'],['chatEffects','جلوه‌ها در گفتگوها'],['autoplayVideo','پخش خودکار ویدیوها'],['autoplayGif','پخش خودکار GIFها'],['particles','ذرات و جلوه‌های پس‌زمینه']].map(([id,label])=><div className="setting-row" key={id}><div><b>{label}</b><p>کنترل اجرای خودکار این قابلیت</p></div><button className={'toggle '+(settings[id]?'on':'')} onClick={()=>setSettings(v=>({...v,[id]:!v[id]}))}>{settings[id]?'فعال':'خاموش'}</button></div>)}</>}
{settingsPage==='referrals'&&<><h2>دعوت دوستان</h2><div className="referral-card"><span>کد معرف اختصاصی تو</span><strong>{myInviteCode||'در حال بارگذاری…'}</strong><button className="secondary-btn" onClick={async()=>{if(!myInviteCode){setNotice('کد معرف هنوز بارگذاری نشده است.');return}try{await navigator.clipboard.writeText(myInviteCode);setNotice('کد معرف کپی شد.')}catch{setNotice('کپی خودکار در این مرورگر در دسترس نیست؛ کد را دستی کپی کن.')}}}><Copy size={16}/> کپی کد</button><div className="referral-count"><strong>{inviteCount.toLocaleString('fa-IR')}</strong><span>کاربر دعوت‌شده</span></div></div></>}
{settingsPage==='notifications'&&<><h2>اعلان‌ها</h2><p>برای هر نوع گفتگو صدای جدا انتخاب کن. تنظیمات فعلاً روی همین دستگاه اعمال می‌شود.</p>{[['private','پیام‌های خصوصی'],['groups','گروه‌ها'],['channels','کانال‌ها']].map(([id,label])=><div className="settings-detail" key={id}><b>{label}</b><label>وضعیت اعلان<select value={notificationChoices[id].mode} onChange={e=>setNotificationChoices(v=>({...v,[id]:{...v[id],mode:e.target.value}}))}><option>صدا دار</option><option>بی‌صدا</option><option>خاموش</option></select></label><label>صدای اعلان<select value={notificationChoices[id].sound} onChange={e=>setNotificationChoices(v=>({...v,[id]:{...v[id],sound:e.target.value}}))}><option>پیش‌فرض</option><option>آرام</option><option>زنگ کوتاه</option><option>بدون صدا</option></select></label></div>)}<div className="setting-row"><div><b>صدای درون برنامه</b><p>قطع همهٔ صداهای رابط</p></div><button className={'toggle '+(notificationChoices.inAppSound?'on':'')} onClick={()=>setNotificationChoices(v=>({...v,inAppSound:!v.inAppSound}))}>{notificationChoices.inAppSound?'فعال':'خاموش'}</button></div>{[['badgeMuted','شمارش گفتگوهای بی‌صدا'],['unreadCount','شمارش پیام‌های خوانده‌نشده'],['inAppNotifications','اعلان‌های درون‌برنامه'],['inAppVibration','لرزش درون‌برنامه'],['inAppPreview','پیش‌نمایش درون‌برنامه'],['inChatSounds','صداهای درون گفتگو'],['popupNotifications','اعلان‌های پاپ‌آپ'],['pinnedNotifications','اعلان پیام‌های سنجاق‌شده']].map(([id,label])=><div className="setting-row" key={id}><div><b>{label}</b></div><button className={'toggle '+(notificationChoices[id]?'on':'')} onClick={()=>setNotificationChoices(v=>({...v,[id]:!v[id]}))}>{notificationChoices[id]?'فعال':'خاموش'}</button></div>)}<button className="secondary-btn" onClick={()=>setNotificationChoices({private:{mode:'صدا دار',sound:'پیش‌فرض'},groups:{mode:'صدا دار',sound:'پیش‌فرض'},channels:{mode:'صدا دار',sound:'پیش‌فرض'},inAppSound:true,badgeMuted:true,unreadCount:true,inAppNotifications:true,inAppVibration:true,inAppPreview:true,inChatSounds:true,popupNotifications:false,pinnedNotifications:true})}>بازنشانی تنظیمات اعلان</button></>}
{settingsPage==='privacy'&&<><h2>حریم خصوصی و امنیت</h2><div className="settings-detail"><b>قفل برنامه</b><p>قفل برنامه در این نسخه هنوز به PIN امن و قفل سیستمی وصل نشده است.</p><button className="secondary-btn" onClick={()=>setNotice('قفل امن برنامه نیازمند پیاده‌سازی و آزمون امنیتی جداگانه است.')}>تنظیم قفل برنامه</button></div><div className="settings-detail"><b>قفل گفت‌وگو</b><p>قفل جداگانهٔ هر چت هنوز فعال نیست.</p><button className="secondary-btn" onClick={()=>setNotice('قفل چت در نسخهٔ بعدی با احراز هویت دستگاه پیاده‌سازی می‌شود.')}>مدیریت قفل گفتگو</button></div><div className="settings-detail"><b>چه کسانی می‌توانند از طریق پست‌ها به من پیام بدهند؟</b><p>این انتخاب فعلاً در تنظیمات همین دستگاه ذخیره می‌شود.</p><select value={privacyChoices.postMessages||'همه'} onChange={async e=>{const value=e.target.value;setPrivacyChoices(p=>({...p,postMessages:value}));if(session&&supabaseReady){const mapped=value==='افرادی که دنبال می‌کنم'?'following':value==='هیچکس'?'none':'all';const {error}=await supabase.from('profiles').update({post_message_access:mapped}).eq('id',session.user.id);if(error)setNotice('ذخیرهٔ حریم خصوصی ناموفق بود؛ دوباره تلاش کن.')}}}><option>همه</option><option>افرادی که دنبال می‌کنم</option><option>هیچکس</option></select></div>{[['profilePhoto','عکس‌های پروفایل'],['forwardedMessages','پیام‌های فورواردشده'],['groups','گروه‌ها و کانال‌ها'],['phoneNumber','شماره تلفن'],['birthday','تاریخ تولد']].map(([id,label])=><div className="settings-detail" key={id}><b>{label}</b><select value={privacyChoices[id]||'همه'} onChange={e=>setPrivacyChoices(v=>({...v,[id]:e.target.value}))}><option>همه</option><option>مخاطبین</option><option>هیچکس</option></select></div>)}<button type="button" className="blocked-count-row" onClick={()=>{refreshBlockedUsers();setSettingsPage("blocked")}}><span><b>کاربران مسدودشده</b><small>نمایش و مدیریت حساب‌های مسدودشده</small></span><strong>{blockedUsers.length.toLocaleString("fa-IR")}</strong><ChevronLeft size={17}/></button>{[['lastSeen','آخرین بازدید'],['calls','تماس آنلاین']].map(([id,label])=><div className="settings-detail" key={id}><b>{label} <span className="privacy-value">— {privacyChoices[id]}</span></b><button className="settings-menu-item" onClick={()=>setSettingsPage(id==='lastSeen'?'lastSeen':'calls')}><span><small>چه کسانی بتوانند {label} تو را ببینند</small></span><ChevronLeft size={18}/></button></div>)}<div className="settings-detail delete-account-entry"><b>حذف حساب کاربری</b><p>این گزینه در انتهای بخش حریم خصوصی قرار دارد و حذف حساب برگشت‌پذیر نیست.</p><button className="danger-btn" onClick={()=>{setDeleteUsername('');setDeletePassword('');setDeletePasswordAgain('');setSettingsPage('deleteAccount')}}>حذف حساب کاربری</button></div></>}
 {settingsPage==='blocked'&&<><h2>کاربران مسدودشده</h2><p>حساب‌های این فهرست در فهرست مسدودسازی تو نگهداری می‌شوند.</p>{blockedUsers.length?blockedUsers.map(item=><div className="blocked-user-row" key={item.id}><span className="chat-avatar">{item.profile?.avatar_url?<img src={item.profile.avatar_url} alt=""/>:(item.profile?.display_name||item.profile?.username||"V").slice(0,1).toUpperCase()}</span><span><b>{item.profile?.display_name||item.profile?.username||"حساب کاربری"}</b><small>@{item.profile?.username||"نامشخص"}</small></span><button type="button" className="secondary-btn" onClick={()=>unblockUser(item.blocked_user_id)}>رفع مسدودی</button><button type="button" className="secondary-btn" onClick={async()=>{const ok=await unblockUser(item.blocked_user_id);if(ok&&item.profile)openDirectMessage(item.profile)}}>رفع مسدودی و پیام</button></div>):<div className="empty-state">هنوز هیچ حسابی را مسدود نکرده‌ای.</div>}</>}
 {settingsPage==='deleteAccount'&&<div className="modal-backdrop danger-confirm-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSettingsPage('privacy')}}><section className="danger-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-account-title"><button type="button" className="close-modal" aria-label="بستن پنجره" onClick={()=>setSettingsPage('privacy')}><X size={18}/></button><div className="danger-confirm-icon"><Trash2 size={25}/></div><span className="eyebrow">اقدام غیرقابل بازگشت</span><h2 id="delete-account-title">حذف دائمی حساب وایرو؟</h2><p>با حذف حساب، دسترسی تو قطع می‌شود و این عملیات قابل بازگردانی نیست. برای ادامه، اطلاعات حساب را دوباره وارد کن و تأیید نهایی را علامت بزن.</p><form className="danger-confirm-form" onSubmit={deleteMyAccount}><label>نام کاربری<input value={deleteUsername} onChange={e=>setDeleteUsername(e.target.value)} autoCapitalize="none" placeholder="نام کاربری حساب" required/></label><label>رمز عبور<input type="password" value={deletePassword} onChange={e=>setDeletePassword(e.target.value)} autoComplete="current-password" required/></label><label>تکرار رمز عبور<input type="password" value={deletePasswordAgain} onChange={e=>setDeletePasswordAgain(e.target.value)} autoComplete="new-password" required/></label><label className="danger-final-consent"><input type="checkbox" required/><span>متوجه هستم که حذف حساب دائمی است و می‌خواهم ادامه بدهم.</span></label><div className="danger-confirm-actions"><button type="button" className="secondary-btn" onClick={()=>setSettingsPage('privacy')}>لغو</button><button className="danger-btn" type="submit" disabled={busy}>{busy?'در حال حذف…':'حذف دائمی حساب'}</button></div></form></section></div>}
{(settingsPage==='lastSeen'||settingsPage==='calls')&&<><h2>{settingsPage==='lastSeen'?'آخرین بازدید':'تماس آنلاین'}</h2><p>یکی از این سه حالت را انتخاب کن.</p>{['همه','استثنا','هیچکس'].map(v=><label className="choice-row" key={v}><input type="radio" name={settingsPage} checked={privacyChoices[settingsPage==='lastSeen'?'lastSeen':'calls']===v} onChange={()=>setPrivacyChoices(p=>({...p,[settingsPage==='lastSeen'?'lastSeen':'calls']:v}))}/><span><b>{v}</b><small>{v==='همه'?'همهٔ کاربران می‌توانند ببینند':v==='استثنا'?'فقط افراد انتخاب‌شده مجازند':'هیچ‌کس نمی‌تواند ببیند'}</small></span></label>)}{privacyChoices[settingsPage==='lastSeen'?'lastSeen':'calls']==='استثنا'&&<div className="settings-detail"><b>انتخاب افراد مجاز</b>{conversations.filter(c=>c.type==='direct').map(c=><label className="choice-row" key={c.id}><input type="checkbox" checked={privacyChoices.exceptions.includes(c.id)} onChange={e=>setPrivacyChoices(p=>({...p,exceptions:e.target.checked?[...p.exceptions,c.id]:p.exceptions.filter(x=>x!==c.id)}))}/><span>{c.name} <small>{c.handle}</small></span></label>)}<small>فقط مخاطبان انتخاب‌شده مجاز خواهند بود. اعمال واقعی آنلاین پس از پیاده‌سازی قوانین حریم خصوصی سرور انجام می‌شود.</small></div>}</>}
{settingsPage==='storage'&&<><h2>داده‌ها و ذخیره‌سازی</h2><p>مدیریت مصرف داده، دانلود خودکار رسانه‌ها و حافظهٔ محلی برنامه.</p><div className="storage-total"><b>۰ مگابایت</b><span>دادهٔ محلی قابل محاسبه در این نسخه</span></div>{storageItems.map((x,i)=><div className="setting-row" key={x.name}><div><b>{x.name}</b><p>{x.size}</p></div><button className="secondary-btn" onClick={()=>setNotice('پاک‌سازی '+x.name+' در این نسخه دادهٔ سروری را حذف نمی‌کند.')}>پاک‌سازی</button></div>)}{[['autoDownloadMobile','دانلود خودکار با اینترنت همراه'],['autoDownloadWifi','دانلود خودکار با وای‌فای'],['autoDownloadRoaming','دانلود خودکار هنگام رومینگ'],['saveGalleryPrivate','ذخیره در گالری · گفتگوهای خصوصی'],['saveGalleryGroups','ذخیره در گالری · گروه‌ها'],['streaming','پخش جریانی ویدیو و موسیقی'],['lowDataCalls','مصرف دادهٔ کمتر برای تماس‌ها']].map(([id,label])=><div className="setting-row" key={id}><div><b>{label}</b><p>{id.startsWith('autoDownload')?'مدیریت دریافت خودکار رسانه‌ها':id.startsWith('saveGallery')?'ذخیرهٔ رسانه در گالری دستگاه':'تنظیم عملکرد رسانه و تماس'}</p></div><button className={'toggle '+(settings[id]?'on':'')} onClick={()=>setSettings(v=>({...v,[id]:!v[id]}))}>{settings[id]?'فعال':'غیرفعال'}</button></div>)}<button className="secondary-btn" onClick={()=>setNotice('پاک‌سازی کامل فقط کش محلی قابل انجام است؛ فایل‌های سرور حذف نمی‌شوند.')}>پاک کردن همهٔ کش‌ها</button></>}
{settingsPage==='appearance'&&<><h2>ظاهر و انیمیشن</h2><div className="settings-detail"><div className="setting-row"><div><b>انیمیشن‌های رابط برنامه</b><p>حرکت‌های تزئینی و انتقال‌های غیرضروری در بخش‌های مختلف وایرو</p></div><button type="button" className={'toggle '+(settings.motion?'on':'')} aria-pressed={!!settings.motion} onClick={()=>setSettings(v=>({...v,motion:!v.motion}))}>{settings.motion?'فعال':'خاموش'}</button></div><small className="settings-hint">این انتخاب برای حساب/دستگاه ذخیره می‌شود و پس از بازکردن دوبارهٔ برنامه حفظ خواهد شد.</small></div></>}
{settingsPage==='chat'&&<><div className="chat-settings-telegram"><header className="chat-settings-title"><span className="eyebrow">شخصی‌سازی تجربهٔ پیام‌رسان</span><h2>تنظیمات گفت‌وگو</h2><p>ظاهر، پس‌زمینه و نحوهٔ نمایش پیام‌ها را مدیریت کن.</p></header><div className="settings-detail"><div className="setting-row"><div><b>انیمیشن‌های گفت‌وگو</b><p>حرکت پیام‌ها، پنل‌ها و انتقال‌های داخل چت</p></div><button type="button" className={'toggle '+(settings.chatMotion?'on':'')} aria-pressed={!!settings.chatMotion} onClick={()=>setSettings(v=>({...v,chatMotion:!v.chatMotion}))}>{settings.chatMotion?'فعال':'خاموش'}</button></div></div><b>ترکیب رنگی</b><div className="theme-options">{[['gold','طلایی'],['ocean','آبی اقیانوسی'],['violet','بنفش'],['mono','سیاه‌وسفید'],['rose','صورتی'],['forest','کهربایی']].map(([id,label])=><button key={id} className={themeChoice===id?'selected':''} onClick={()=>{setThemeChoice(id);setNotice('تم '+label+' اعمال شد.')}}>{label}</button>)}</div><div className="settings-detail"><b>شخصی‌سازی رنگ‌ها</b><label>رنگ پس‌زمینه<input type="color" value={customBg} onChange={e=>{setCustomBg(e.target.value);setThemeChoice('custom')}}/></label><label>رنگ اصلی<input type="color" value={customAccent} onChange={e=>{setCustomAccent(e.target.value);setThemeChoice('custom')}}/></label><button className="secondary-btn" onClick={()=>{setThemeChoice('custom');setNotice('رنگ‌بندی سفارشی در رابط اعمال شد.')}}>اعمال رنگ‌ها</button><button className="primary-btn" onClick={()=>setChatPreviewOpen(true)}>پیش‌نمایش شخصی‌سازی <Sparkles size={16}/></button>{chatPreviewOpen&&<div className="chat-theme-preview" style={{'--preview-bg':customBg,'--preview-accent':customAccent}}><div className="preview-top"><span className="chat-avatar">V</span><div><b>گفت‌وگوی نمونه</b><small>آنلاین</small></div><button onClick={()=>setChatPreviewOpen(false)}><X size={16}/></button></div><div className="preview-bubble theirs">سلام! این ترکیب رنگی چطوره؟</div><div className="preview-bubble mine">خیلی خوبه ✨</div><div className="preview-compose">پیامت رو بنویس… <Send size={15}/></div></div>}</div><div className="settings-detail"><b>پس‌زمینهٔ گفتگو</b><label>انتخاب تصویر پس‌زمینه<input type="file" accept="image/*" onChange={()=>setNotice('انتخاب تصویر ثبت شد؛ ذخیره و اعمال سراسری پس‌زمینه نیازمند تکمیل است.')}/></label></div><div className="settings-detail"><b>اندازهٔ متن گفتگو</b><label className="font-scale-control"><span>کوچک</span><input type="range" min="75" max="140" step="5" value={settings.chatFontScale||100} onChange={e=>setSettings(v=>({...v,chatFontScale:Number(e.target.value)}))}/><span>بزرگ</span><output>{settings.chatFontScale||100}٪</output></label><p>این درصد اندازهٔ نوشته‌های داخل گفت‌وگو را تغییر می‌دهد.</p></div><div className="settings-detail"><b>فونت برنامه</b><select value={settings.fontFamily||'default'} onChange={e=>setSettings(v=>({...v,fontFamily:e.target.value}))}><option value="default">فونت وایرو (پیش‌فرض)</option><option value="simple">ساده و خوانا</option><option value="rounded">گرد</option></select><p>فونت انتخاب‌شده در رابط برنامه اعمال می‌شود.</p></div></div></>}
{settingsPage==='advanced'&&<><h2>سایر تنظیمات</h2><div className="settings-detail"><b>عمومی</b>{[['nightAuto','حالت شب خودکار'],['inAppBrowser','مرورگر درون‌برنامه'],['externalLinksInApp','بازکردن پیوندهای خارجی در برنامه'],['showRecentShare','نمایش گفتگوهای اخیر در منوی اشتراک اندروید'],['sendWithEnter','ارسال پیام با Enter']].map(([id,label])=><div className="setting-row" key={id}><b>{label}</b><button className={'toggle '+(settings[id]?'on':'')} onClick={()=>setSettings(v=>({...v,[id]:!v[id]}))}>{settings[id]?'فعال':'خاموش'}</button></div>)}</div><div className="settings-detail"><b>رسانه و صدا</b>{[['tapNextMedia','ضربه برای نمایش رسانهٔ بعدی'],['raiseToListen','بالا بردن تلفن برای گوش‌دادن'],['raiseToSpeak','بالا بردن تلفن برای ضبط پیام صوتی'],['pauseMusicRecord','مکث موسیقی هنگام ضبط ویدیو'],['pauseMusicMedia','مکث موسیقی هنگام پخش رسانه'],['internalVoiceMic','میکروفن پیام‌های صوتی داخلی']].map(([id,label])=><div className="setting-row" key={id}><b>{label}</b><button className={'toggle '+(settings[id]?'on':'')} onClick={()=>setSettings(v=>({...v,[id]:!v[id]}))}>{settings[id]?'فعال':'خاموش'}</button></div>)}</div><div className="settings-detail"><b>نمایش گفتگوها</b><label>گوشه‌های گفتگو<select value={settings.chatCornerStyle||'rounded'} onChange={e=>setSettings(v=>({...v,chatCornerStyle:e.target.value}))}><option value="rounded">گرد</option><option value="soft">نیمه‌گرد</option><option value="square">مربعی</option></select></label><label>چیدمان فهرست گفتگوها<select value={settings.chatListStyle||'two-line'} onChange={e=>setSettings(v=>({...v,chatListStyle:e.target.value}))}><option value="two-line">دوخطی</option><option value="three-line">سه‌خطی</option></select></label><label>آیکون برنامه<select value={settings.appIconStyle||'default'} onChange={e=>setSettings(v=>({...v,appIconStyle:e.target.value}))}><option value="default">پیش‌فرض وایرو</option><option value="classic">کلاسیک</option><option value="ocean">اقیانوس</option></select></label><div className="setting-row"><b>حرکت کشیدن برای تغییر پوشه</b><button className={'toggle '+(settings.swipeFolders?'on':'')} onClick={()=>setSettings(v=>({...v,swipeFolders:!v.swipeFolders}))}>{settings.swipeFolders?'فعال':'خاموش'}</button></div></div></>}
{settingsPage==='devices'&&<><h2>دستگاه‌ها و امنیت ورود</h2><p className="settings-hint">نشست‌های فعال و آخرین ورودهای ثبت‌شده در حساب تو.</p>{securityLoginEvents.length>0&&<div className="security-login-history"><b>ورودهای اخیر</b>{securityLoginEvents.slice(0,6).map(event=><div className="security-login-row" key={event.id}><span><b>{event.device_model||event.platform}</b><small>{event.login_method} · {event.browser} · {new Date(event.created_at).toLocaleString('fa-IR')}</small><small>IP: {event.ip_address||'در دسترس نیست'} · {event.entry_path||'Vyro'}</small></span></div>)}</div>}<p className="settings-hint">نشست‌های حساب؛ جزئیات هر دستگاه با لمس ردیف باز می‌شود.</p>{deviceSessions.length?<div className="device-session-list compact-device-session-list">{deviceSessions.map(row=>{const current=!!deviceSessionInfo&&row.session_id===deviceSessionInfo.sessionId;const active=!!row.last_active&&Date.now()-new Date(row.last_active).getTime()<120000&&!row.revoked_at;return <div className="device-session-entry" key={row.id}><details className="device-session-card compact-device-session"><summary><span className="device-session-main"><b>{row.device_name||row.platform||'دستگاه ناشناس'}</b>{current&&<small className="current-session-tag">این دستگاه</small>}</span><span className={'device-session-status '+(row.revoked_at?'session-ended':active?'session-online':'session-offline')}>{row.revoked_at?'پایان‌یافته':active?'آنلاین':'آفلاین'}</span><span className="device-session-time">{new Date(row.login_at||row.created_at||row.last_active).toLocaleDateString('fa-IR')}</span></summary><div className="device-session-extra"><span>مرورگر: {row.browser||'نامشخص'}</span><span>مسیر ورود: {row.entry_path||'نامشخص'}</span><span>زمان ورود: {new Date(row.login_at||row.created_at||row.last_active).toLocaleString('fa-IR')}</span><span>آخرین فعالیت: {row.last_active?new Date(row.last_active).toLocaleString('fa-IR'):'نامشخص'}</span></div></details><div className="device-session-inline-action">{current?<button type="button" className="danger-btn compact-session-end" disabled={busy} onClick={logout}><X size={13}/> پایان نشست این دستگاه</button>:<button type="button" className="danger-btn compact-session-end" disabled={busy||!!row.revoked_at} onClick={()=>endDeviceSession(row)}><X size={13}/> پایان دادن به نشست</button>}</div></div>})}</div>:<div className="settings-detail compact-session-empty"><p>{deviceSessionInfo?'هنوز نشست دیگری برای این حساب ثبت نشده است.':'در حال دریافت اطلاعات نشست‌ها…'}</p></div>}<p className="compact-session-note">پایان نشست روی دستگاه دیگر در اولین بررسی بعدی اعمال می‌شود.</p></>}
{settingsPage==='language'&&<><h2>زبان</h2><p>زبان پیش‌فرض وایرو فارسی است. انتخاب زبان در این نسخه ذخیره می‌شود؛ ترجمهٔ کامل همهٔ صفحه‌ها هنوز تکمیل نشده است.</p><div className="settings-detail"><label>زبان برنامه<select value={appLanguage} onChange={e=>setAppLanguage(e.target.value)}>{['فارسی','English','العربية','Türkçe','Русский','Français','Deutsch','Español','اردو','中文','日本語','हिन्दी'].map(x=><option key={x}>{x}</option>)}</select></label></div></>}
{settingsPage==='support'&&<><h2>پشتیبانی</h2><div className="support-choice"><button onClick={()=>{setTab('messages');setChatId('vyro-service-support')}}>۱. چت‌بات پشتیبانی <small>گفت‌وگوی زنده با Vyro Support</small></button><button onClick={()=>setSettingsPage('anonymousSupport')}>۲. پیام ناشناس با ادمین <small>پیام‌ها در صندوق مدیریت بدون نمایش نام کاربری یا شناسهٔ حساب فرستنده ثبت می‌شوند</small></button><button onClick={async()=>{if(!session||!supabaseReady){setNotice('برای پیام‌دادن به ادمین ابتدا وارد حساب آنلاین شو.');return}const {data:admin,error}=await supabase.from('profiles').select('id,username,display_name,avatar_url,role,is_verified').eq('username','mohammad0900').maybeSingle();if(error||!admin){setNotice('حساب ادمین @mohammad0900 در پایگاه داده پیدا نشد.');return}setTab('messages');await openDirectMessage(admin)}}>۳. پیام مستقیم با ادمین <small>ساخت یا بازکردن گفت‌وگوی واقعی با @mohammad0900</small></button></div></>}
{settingsPage==='supportBot'&&<><h2>چت‌بات پشتیبانی وایرو</h2><p className="support-bot-intro">دستیار پشتیبانی آنلاین با تاریخچهٔ ذخیره‌شده در حساب وایرو؛ هشدارهای ورود و نشست‌های امنیتی نیز در همین بخش قابل پیگیری‌اند.</p><Suspense fallback={<div className="module-loading">در حال بارگذاری دستیار پشتیبانی…</div>}><VyroIntelligence key={'settings-support-'+session?.user?.id} session={session} onNotice={setNotice} initialService="support" lockedService embedded/></Suspense></>}
 {settingsPage==='anonymousSupport'&&<><h2>مکالمهٔ ناشناس با ادمین</h2><AnonymousSupport session={session} onNotice={setNotice}/></>}</section>}
   {tab==='profile'&&<section className="profile-page card"><div className="profile-top-actions"><span></span></div><div className="profile-cover" style={profileBanner?{backgroundImage:`url(${profileBanner})`,backgroundSize:"cover",backgroundPosition:"center"}:{}}><label className="banner-edit" title="انتخاب بنر"><ImagePlus size={16}/><input type="file" accept="image/*" onChange={e=>uploadProfileAsset(e,"banner")}/></label></div><div className="profile-main"><button type="button" className="avatar large profile-avatar-control" onClick={()=>setProfileExpanded(true)} aria-label="بزرگ‌نمایی عکس پروفایل">{profileAvatar?<img src={profileAvatar} alt="عکس پروفایل"/>:(session.user?.user_metadata?.username||"V")[0]?.toUpperCase()||"V"}</button><label className="avatar-upload-overlay" title="تغییر عکس پروفایل"><Plus size={14}/><input type="file" accept="image/*" onChange={e=>uploadProfileAsset(e,"avatar")}/></label><div className="profile-identity"><h2>@{session.user?.user_metadata?.username||(session.user?.email==='hadi.geym1234@gmail.com'?'mohammad0900':session.user?.email==='najeh9808@gmail.com'?'najehyouz':'vyro_user')} {verifiedBadge(session.user?.user_metadata?.username,session.user?.email,currentServerRole,currentIsVerified)}</h2><p>@{session.user?.user_metadata?.username||(session.user?.email==='hadi.geym1234@gmail.com'?'mohammad0900':session.user?.email==='najeh9808@gmail.com'?'najehyouz':session.user.email?.split('@')[0])}</p>{editingBio?<form onSubmit={async e=>{e.preventDefault();setEditingBio(false);const {error}=await supabase.auth.updateUser({data:{bio:profileBio}});const {error:profileError}=await supabase.from('profiles').update({bio:profileBio}).eq('id',session.user.id);if(error||profileError)setNotice('ذخیره بیو انجام نشد.')}}><input value={profileBio} onChange={e=>setProfileBio(e.target.value)} maxLength={160}/><button className="text-link" type="submit">ذخیره</button></form>:<small>{profileBio||'بیوی خودت را بنویس…'} <button type="button" className="bio-edit" aria-label="ویرایش بیو" onClick={()=>setEditingBio(true)}>✎</button></small>}</div></div><div className="profile-action-row"><label className="profile-action-btn"><ImagePlus size={18}/><span>تنظیم عکس</span><input type="file" accept="image/*" onChange={e=>uploadProfileAsset(e,'avatar')}/></label><button className="profile-action-btn" onClick={()=>{setSettingsPage('account');setTab('settings')}}><Pencil size={18}/><span>ویرایش اطلاعات</span></button><button className="profile-action-btn" onClick={()=>{setSettingsPage('home');setTab('settings')}}><Settings size={18}/><span>تنظیمات</span></button></div><div className="profile-stats"><div><b>{posts.filter(p=>p.user_id===session.user.id).length}</b><span>پست</span></div><div><b>{profileFollowerCount.toLocaleString("fa-IR")}</b><span>دنبال‌کننده</span></div><div><b>{profileFollowingCount.toLocaleString("fa-IR")}</b><span>دنبال‌شونده</span></div></div>{posts.filter(p=>p.user_id===session.user.id).length>0?<div className="profile-shortcuts profile-tabs"><button className={profileSection==='music'?'selected':''} onClick={()=>setProfileSection('music')}>موزیو</button><button className={profileSection==='vyriou'?'selected':''} onClick={()=>setProfileSection('vyriou')}>ویریو</button><button className={profileSection==='variou'?'selected':''} onClick={()=>setProfileSection('variou')}>واریو</button><button className={profileSection==='review'?'selected':''} onClick={()=>setProfileSection('review')}>ریویو</button></div>:<div className="empty-state">هنوز پستی منتشر نشده.</div>}{profileSection==='variou'&&posts.filter(p=>p.user_id===session.user.id).length>0&&<div className="profile-posts"><h3>واریو · نوشته‌ها</h3>{posts.filter(p=>p.user_id===session.user.id).length?posts.filter(p=>p.user_id===session.user.id).map(p=><article key={p.id} className="profile-post"><p>{p.content}</p>{p.media_url&&<a href={p.media_url} target="_blank" rel="noreferrer">نمایش رسانه</a>}</article>):<div className="empty-state">هنوز پستی منتشر نشده.</div>}</div>}{profileSection==='vyriou'&&posts.filter(p=>p.user_id===session.user.id).length>0&&<div className="profile-posts profile-media-grid"><h3>ویریو · عکس‌ها و ویدیوها</h3>{posts.filter(p=>p.user_id===session.user.id&&p.media_url).map(p=><article key={p.id} className="profile-post profile-media-post">{p.media_type?.startsWith('video/')?<video controls playsInline preload="metadata" src={p.media_url}/>:p.media_type?.startsWith('audio/')?<audio controls preload="none" src={p.media_url}/>:<img loading="lazy" src={p.media_url} alt="رسانه"/>}{p.content&&<p>{p.content}</p>}</article>)}{!posts.some(p=>p.user_id===session.user.id&&p.media_url)&&<div className="empty-state">هنوز عکس یا ویدیویی منتشر نکردی.</div>}</div>}{profileSection==='music'&&posts.filter(p=>p.user_id===session.user.id).length>0&&<div className="profile-posts"><h3>موسیقی‌های من</h3><button className="secondary-btn" onClick={()=>setTab('music')}>رفتن به موزیو و انتخاب موسیقی</button></div>}{profileSection==='review'&&posts.filter(p=>p.user_id===session.user.id).length>0&&<div className="profile-posts"><h3>ریویو · بازنشرها</h3><div className="empty-state">هنوز بازنشری انجام ندادی.</div></div>}<div className="profile-legal-note">VYRO © 2026 / ساخته‌شده برای ارتباط واقعی <button type="button" className="footer-terms-link" onClick={()=>setShowRules(true)}>قوانین و مقررات</button></div></section>}
   {tab==='support'&&canOpenManagement&&<section className="admin-panel card"><div className="admin-head"><button className="settings-back admin-back" onClick={()=>{setTab("profile");setChatId(null)}}><ChevronLeft size={18}/> بازگشت</button><div><span className="feature-icon"><ShieldCheck size={24}/></span><h2>مدیریت وایرو</h2><p>پنل مدیریت کاربران و محتوای وایرو.</p></div><div className="admin-head-actions"><button className="admin-users-button" onClick={()=>setAdminView(adminView==='users'?'home':'users')} aria-label="فهرست کاربران"><UserRound size={20}/></button><button className="admin-users-button" onClick={()=>setAdminView(adminView==='support'?'home':'support')} aria-label="پیام‌های ناشناس" title="پیام‌های ناشناس"><MessageCircle size={19}/></button></div></div>{adminView==='support'?<AnonymousSupport session={session} isAdmin onNotice={setNotice}/>:adminView==='users'?<><div className="admin-search"><Search size={17}/><input value={adminSearch} onChange={e=>setAdminSearch(e.target.value)} placeholder="جست‌وجوی نام کاربری یا نام نمایشی…"/></div><div className="admin-user-count">{serverUsers.length} کاربر در این نتیجه</div>{selectedAdminForPermissions&&<div className="admin-permissions-panel"><h3>دسترسی‌های @{selectedAdminForPermissions.username}</h3>{[['users_view','مشاهده و جست‌وجوی کاربران'],['users_suspend','تعلیق کاربران عادی'],['users_delete','حذف کاربران عادی']].map(([id,label])=><label className="choice-row" key={id}><input type="checkbox" checked={adminPermissionDraft.includes(id)} onChange={e=>setAdminPermissionDraft(v=>e.target.checked?[...v,id]:v.filter(x=>x!==id))}/><span>{label}</span></label>)}<button className="primary-btn" onClick={()=>manageServerUser(selectedAdminForPermissions,'set_permissions',adminPermissionDraft)}>ذخیرهٔ دسترسی‌ها</button></div>}<div className="admin-list">{serverUsers.map(u=><div className="admin-user-row" key={u.id}><span className="admin-avatar">{(u.display_name||u.username||'V').slice(0,1).toUpperCase()}</span><div className="admin-user-info"><b>{u.display_name||u.username||'عضو وایرو'} {verifiedBadge(u.username,'',u.role,u.is_verified)}</b><small>@{u.username||'بدون نام کاربری'} {verifiedBadge(u.username,'',u.role,u.is_verified)} · {u.role||'user'} · {u.account_status||'active'}</small><small>{u.created_at?new Date(u.created_at).toLocaleDateString('fa-IR'):''}</small></div>{u.role!=='owner'&&(u.role!=='admin'||isOwner)&&<div className="admin-server-actions">{isOwner&&u.role!=='owner'&&<button className="secondary-btn" onClick={()=>manageServerUser(u,u.is_verified?'unverify':'verify')}>{u.is_verified?'برداشتن تیک تأیید':'تأیید حساب'}</button>}{u.role==='admin'&&isOwner&&<button className="secondary-btn" onClick={()=>{setSelectedAdminForPermissions(u);setAdminPermissionDraft(Array.isArray(u.admin_permissions)?u.admin_permissions:['users_view','users_suspend'])}}>دسترسی‌ها</button>}{isOwner&&u.role==='user'&&<button className="secondary-btn" onClick={()=>manageServerUser(u,'promote_admin')}>ارتقای ادمین</button>}{u.role==='admin'&&isOwner&&<button className="secondary-btn" onClick={()=>manageServerUser(u,'demote_admin')}>برداشتن ادمینی</button>}{(isOwner||currentAdminPermissions.includes('users_suspend'))&&(u.account_status==='active'?<button className="secondary-btn" onClick={()=>manageServerUser(u,'suspend')}>تعلیق</button>:<button className="secondary-btn" onClick={()=>manageServerUser(u,'restore')}>رفع تعلیق</button>)}{(isOwner||currentAdminPermissions.includes('users_delete'))&&<button className="danger-btn" onClick={()=>manageServerUser(u,'delete')}>حذف</button>}</div>}</div>)}</div><button className="secondary-btn" onClick={()=>setAdminView('home')}>بازگشت به مدیریت</button></>:adminView==='home'?<>{isOwner&&<form className="admin-add-form" onSubmit={addAdminByUsername}><label>افزودن ادمین با نام کاربری</label><div><input value={newAdminUsername} onChange={e=>setNewAdminUsername(e.target.value)} placeholder="مثلاً username" maxLength={24}/><button className="primary-btn" type="submit">افزودن ادمین</button></div><small>نقش ادمین و دسترسی‌ها در پایگاه دادهٔ وایرو ذخیره می‌شوند.</small></form>}<div className="admin-server-overview"><h3>نمای کلی کاربران</h3>{isAdmin?<p>{serverUsers.length.toLocaleString('fa-IR')} نتیجه از پایگاه داده بارگذاری شده است.</p>:<p>پنل مدیریت برای این ادمین فعال است؛ برای مشاهده و مدیریت کاربران باید مالک دسترسی «مشاهده و جست‌وجوی کاربران» را فعال کند.</p>}<div className="admin-list">{serverUsers.slice(0,5).map(u=><div className="admin-user-row" key={u.id}><span className="admin-avatar">{(u.display_name||u.username||'V').slice(0,1).toUpperCase()}</span><div className="admin-user-info"><b>{u.display_name||u.username||'عضو وایرو'}</b><small>@{u.username||'بدون نام کاربری'} · {u.role||'user'} · {u.account_status||'active'}</small></div></div>)}</div><button className="primary-btn" type="button" onClick={()=>setAdminView('users')}>مشاهده و مدیریت فهرست کاربران</button></div></>:<><div className="admin-subtabs"><button onClick={()=>setAdminView('users')}>فهرست کاربران</button><button onClick={()=>setAdminView('home')}>صفحهٔ مدیریت</button></div><div className="empty-state">برای دیدن وضعیت حساب‌ها، فهرست زندهٔ کاربران را باز کن.</div></>}</section>}
   <footer><span>VYRO © 2026</span><span>ساخته‌شده برای ارتباط واقعی</span></footer>
  </main>
  <aside className="right-panel"><div className="right-head"><span className="eyebrow">حساب کاربری</span><span className={'connection-status '+(!isOnline?'is-offline':backendOnline?'is-online':'is-checking')}><i/>{!isOnline?'آفلاین':!supabaseReady?'سرور تنظیم نشده':backendOnline?'آنلاین':'در حال اتصال'}</span></div><div className="mini-profile"><div className="mini-avatar">V</div><div><b>@{session.user?.user_metadata?.username||session.user.email?.split('@')[0]||'عضو وایرو'}</b><span>حساب آنلاین</span></div></div><div className="join-card"><Sparkles size={20}/><h3>داستان تو از اینجا شروع می‌شه</h3><p>چیزهای تازه را کشف کن و با جامعه وایرو همراه شو.</p><button onClick={()=>{setTab('explore');document.getElementById('composer')?.focus()}}>ساخت پست <Plus size={16}/></button></div><div className="trend-card"><h3>ترندهای وایرو <span>↗</span></h3>{trendingTopics.length?trendingTopics.map(([tag,count])=><div key={tag}><small>در پست‌های تازه</small><b>{tag}</b><span>{count.toLocaleString('fa-IR')} پست</span></div>):<div className="trend-empty"><small>ترندهای واقعی</small><b>هنوز هشتگی ثبت نشده</b><span>با انتشار پست دارای هشتگ، این بخش به‌روزرسانی می‌شود.</span></div>}</div><div className="safety-note"><ShieldCheck size={17}/><span>فضایی برای ارتباط محترمانه و امن.</span></div></aside>
  {createChatOpen&&<div className="modal-backdrop" onClick={()=>setCreateChatOpen(false)}><form className="story-modal create-chat-modal" onSubmit={createConversation} onClick={e=>e.stopPropagation()}><div className="composer-modal-head"><div><h2>گفت‌وگوی جدید</h2></div><button type="button" className="close-modal" onClick={()=>setCreateChatOpen(false)} aria-label="بستن"><X size={18}/></button></div><div className="chat-create-types"><button type="button" className={chatKind==='direct'?'selected':''} onClick={()=>setChatKind('direct')}><MessageCircle size={18}/> گفت‌وگوی خصوصی</button><button type="button" className={chatKind==='group'?'selected':''} onClick={()=>setChatKind('group')}><Users size={18}/> گروه جدید</button><button type="button" className={chatKind==='channel'?'selected':''} onClick={()=>setChatKind('channel')}><Radio size={18}/> کانال جدید</button></div>{chatKind==='direct'?<label>نام کاربری<input value={chatUsername} onChange={e=>setChatUsername(e.target.value)} placeholder="نام کاربری مخاطب" required/></label>:<><label>{chatKind==='channel'?'نام کانال':'نام گروه'}<input value={chatName} onChange={e=>setChatName(e.target.value)} placeholder={chatKind==='channel'?'مثلاً اخبار وایرو':'نام گروه'} required/></label><label>اعضای اولیه (نام‌های کاربری با ویرگول جدا شوند)<input value={chatMemberUsernames} onChange={e=>setChatMemberUsernames(e.target.value)} placeholder="@username1, @username2" required={chatKind==='group'}/></label></>}<button className="primary-btn publish-btn" type="submit" disabled={busy}><Plus size={17}/> {busy?'در حال ساخت…':'ایجاد گفتگو'}</button></form></div>}
  {storyOpen&&<div className="modal-backdrop" onClick={()=>setStoryOpen(false)}><form className="story-modal" onSubmit={async e=>{e.preventDefault();const text=storyDraft.trim();if(!text&&!storyMediaFile){setNotice('متن یا فایل استوری را انتخاب کن.');return}if(!session||!supabaseReady){setNotice('برای انتشار آنلاین استوری یا فایل، ابتدا وارد حساب وایرو شو.');return}const username=session.user?.user_metadata?.username||session.user?.email?.split('@')[0]||'you';let storyMediaUrl=null;if(storyMediaFile){try{const uploadFile=await optimizeImageFile(storyMediaFile);const safeName=uploadFile.name.replace(/[^a-zA-Z0-9._-]/g,'_');const path=`${session.user.id}/story-${Date.now()}-${safeName}`;const {error:uploadError}=await supabase.storage.from('posts').upload(path,uploadFile,{upsert:false,contentType:uploadFile.type||undefined});if(uploadError)throw uploadError;storyMediaUrl=supabase.storage.from('posts').getPublicUrl(path).data.publicUrl}catch(err){setNotice('بارگذاری فایل استوری انجام نشد: '+(err.message||'دسترسی مخزن را بررسی کن.'));return}}const {data:row,error}=await supabase.from('stories').insert({user_id:session.user.id,text_content:text||' ',media_url:storyMediaUrl,expires_at:new Date(Date.now()+86400000).toISOString()}).select('id,created_at,expires_at,media_url').single();if(error){setNotice('استوری منتشر نشد: '+error.message);return}setStories(v=>[{id:row.id,user_id:session.user.id,username,text,media_url:row.media_url||'',createdAt:new Date(row.created_at).getTime(),expiresAt:row.expires_at,online:true,views_count:0,viewers:[]},...v].slice(0,50));setNotice('استوری آنلاین منتشر شد.');setStoryMediaFile(null);setStoryDraft('');setStoryOpen(false);}} onClick={e=>e.stopPropagation()}><div className="composer-modal-head"><div><span className="eyebrow">لحظه‌ای از تو</span><h2>استوری جدید</h2></div><button type="button" className="close-modal" onClick={()=>setStoryOpen(false)}><X size={18}/></button></div><textarea value={storyDraft} onChange={e=>setStoryDraft(e.target.value)} maxLength={500} rows={4} placeholder="متن استوری یا توضیح فایل…"/><label className="attach-media story-media-picker"><ImagePlus size={18}/> افزودن عکس یا ویدیو<input type="file" accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.txt,.zip" onChange={e=>setStoryMediaFile(e.target.files?.[0]||null)}/></label>{storyMediaFile&&<small>فایل انتخاب‌شده: {storyMediaFile.name}</small>}<small>{storyDraft.length}/500 · استوری بعد از ۲۴ ساعت منقضی می‌شود.</small><button className="primary-btn publish-btn" type="submit"><Plus size={17}/> انتشار استوری</button></form></div>}
  {storyViewer&&<div className="video-viewer story-viewer" role="dialog" aria-modal="true" onClick={()=>setStoryViewer(null)}><button className="video-close" onClick={()=>setStoryViewer(null)} aria-label="بستن استوری"><X size={23}/></button><div className="video-viewer-content story-viewer-content" onClick={e=>e.stopPropagation()}>{storyViewer.media_url&&(/\.(mp4|webm|mov|m4v)(\?|$)/i.test(storyViewer.media_url)?<video src={storyViewer.media_url} controls autoPlay playsInline/>:/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(storyViewer.media_url)?<img src={storyViewer.media_url} alt="رسانهٔ استوری"/>:<a className="feed-file-link" href={storyViewer.media_url} target="_blank" rel="noreferrer"><Paperclip size={18}/> بازکردن فایل استوری</a>)}<div className="video-caption"><b>@{storyViewer.username}</b>{storyViewer.text&&<p>{storyViewer.text}</p>}<small>استوری · تا ۲۴ ساعت</small>{canManageExploreItem(storyViewer)&&<div className="story-viewer-stats"><span>بازدیدها: {(storyViewer.views_count||0).toLocaleString('fa-IR')}</span>{(storyViewer.viewers||[]).length>0&&<div className="story-viewer-list">{storyViewer.viewers.slice(0,20).map(viewer=><span key={viewer.id} title={'@'+viewer.username}>{viewer.avatar_url?<img src={viewer.avatar_url} alt=""/>:<i>{(viewer.username||'V').slice(0,1).toUpperCase()}</i>}<small>@{viewer.username}</small></span>)}</div>}</div>}{canManageExploreItem(storyViewer)&&<div className="story-owner-actions"><button type="button" onClick={()=>{setEditingStory(storyViewer);setEditStoryDraft(storyViewer.text||'')}}>ویرایش</button><button type="button" onClick={()=>deleteExploreStory(storyViewer)}>حذف</button></div>}</div></div></div>}
  {editingPost&&<div className="modal-backdrop" onClick={()=>setEditingPost(null)}><form className="story-modal explore-edit-modal" onSubmit={e=>{e.preventDefault();updateExplorePost(editingPost,editPostDraft)}} onClick={e=>e.stopPropagation()}><div className="composer-modal-head"><h2>ویرایش پست</h2><button type="button" className="close-modal" onClick={()=>setEditingPost(null)}><X size={18}/></button></div><textarea value={editPostDraft} onChange={e=>setEditPostDraft(e.target.value)} maxLength={4000} rows={5} placeholder="متن پست…"/><button className="primary-btn publish-btn" type="submit">ذخیره تغییرات</button></form></div>}
  {editingStory&&<div className="modal-backdrop" onClick={()=>setEditingStory(null)}><form className="story-modal explore-edit-modal" onSubmit={e=>{e.preventDefault();updateExploreStory(editingStory,editStoryDraft)}} onClick={e=>e.stopPropagation()}><div className="composer-modal-head"><h2>ویرایش استوری</h2><button type="button" className="close-modal" onClick={()=>setEditingStory(null)}><X size={18}/></button></div><textarea value={editStoryDraft} onChange={e=>setEditStoryDraft(e.target.value)} maxLength={500} rows={4} placeholder="متن استوری…"/><button className="primary-btn publish-btn" type="submit">ذخیره تغییرات</button></form></div>}
   {composerOpen&&<div className="modal-backdrop composer-backdrop" onClick={()=>{setComposerOpen(false);setMediaFile(null);setMediaPreview('')}}><form className="composer-modal" onSubmit={e=>{e.preventDefault();publish()}} onClick={e=>e.stopPropagation()}><div className="composer-modal-head"><div><span className="eyebrow">انتشار تازه</span><h2>پست جدید</h2></div><button type="button" className="close-modal" onClick={()=>{setComposerOpen(false);setMediaFile(null);setMediaPreview('')}} aria-label="بستن"><X size={18}/></button></div><div className="composer-modal-user"><span className="avatar">{(session.user?.user_metadata?.username||'V')[0].toUpperCase()}</span><b>@{session.user?.user_metadata?.username||session.user.email?.split('@')[0]||'you'}</b></div><textarea className="post-caption" value={composer} onChange={e=>setComposer(e.target.value)} placeholder={mediaFile?'برای فایل خودت توضیح یا کپشن بنویس…':'متن پستت رو اینجا بنویس…'} rows={5}/>{mediaPreview&&<div className="media-preview">{mediaFile?.type?.startsWith('video/')?<video src={mediaPreview} controls playsInline/>:mediaFile?.type?.startsWith('audio/')?<audio src={mediaPreview} controls/>:mediaFile?.type?.startsWith('image/')?<img src={mediaPreview} alt="پیش‌نمایش فایل"/>:<div className="file-preview"><Paperclip size={24}/><span>{mediaFile?.name||'فایل پیوست'}</span></div>}<button type="button" className="remove-media" onClick={()=>chooseMedia(null)}><X size={15}/> حذف فایل</button></div>}<div className="composer-modal-bottom"><label className="attach-media"><ImagePlus size={18}/> افزودن عکس یا ویدیو<input type="file" accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.txt,.zip" onChange={e=>chooseMedia(e.target.files?.[0]||null)}/></label><span className="subtle">{mediaFile?mediaFile.name:'متن تنها یا فایل همراه متن'}</span></div><button className="primary-btn publish-btn" type="submit" disabled={!composer.trim()&&!mediaFile}><Send size={17}/> انتشار پست</button></form></div>}
  {profileViewer&&<div className="public-profile-overlay" onClick={()=>setProfileViewer(null)} onTouchStart={e=>setProfileTouchY(e.touches[0].clientY)} onTouchEnd={e=>{if(e.changedTouches[0].clientY-profileTouchY>65)setProfileExpanded(true)}}><button className="video-close" onClick={()=>setProfileViewer(null)}><X size={23}/></button><div className="public-profile-card" onClick={e=>e.stopPropagation()}>{profileViewer.banner_url&&<div className="public-profile-cover" style={{backgroundImage:`url(${profileViewer.banner_url})`}}/>}<div className={'public-profile-avatar '+(profileExpanded?'expanded':'')}>{profileViewer.avatar_url?<img src={profileViewer.avatar_url} alt="عکس پروفایل"/>:(profileViewer.display_name||profileViewer.username||'V').slice(0,1).toUpperCase()}</div><h2>@{profileViewer.username||'vyro_user'} {verifiedBadge(profileViewer.username,'',profileViewer.role,profileViewer.is_verified)}</h2><p className="public-profile-display-name">{profileViewer.display_name||'عضو وایرو'}</p><p>{profileViewer.bio|| (profileExpanded?'عکس پروفایل بزرگ‌شده':'پروفایل کاربر وایرو')}</p><div className="public-profile-stats"><span><b>{profileViewerPosts.length}</b><small>پست</small></span><span><b>{followedUsers.includes(profileViewer.id)?'✓':'—'}</b><small>وضعیت دنبال‌کردن</small></span></div><div className="public-profile-actions"><button className="secondary-btn" disabled={!!session&&profileViewer.id===session.user.id} onClick={async()=>{if(!session||!supabaseReady||!profileViewer.id){setNotice('برای دنبال‌کردن کاربر وارد حساب آنلاین شو.');return}const isFollowing=followedUsers.includes(profileViewer.id);if(isFollowing){const {error}=await supabase.from('profile_follows').delete().eq('follower_id',session.user.id).eq('following_id',profileViewer.id);if(error){setNotice('لغو دنبال‌کردن ناموفق بود؛ دوباره تلاش کن.');return}setFollowedUsers(v=>v.filter(id=>id!==profileViewer.id));setNotifiedUsers(v=>v.filter(id=>id!==profileViewer.id));setProfileFollowingCount(v=>Math.max(0,v-1));setNotice('دنبال‌کردن لغو شد.');return}const {error}=await supabase.from('profile_follows').upsert({follower_id:session.user.id,following_id:profileViewer.id},{onConflict:'follower_id,following_id'});if(error){setNotice('دنبال‌کردن ناموفق بود؛ پایگاه داده را به‌روزرسانی کن.');return}setFollowedUsers(v=>[...new Set([...v,profileViewer.id])]);setProfileFollowingCount(v=>v+1);setNotice('کاربر را دنبال می‌کنی.')}}><Users size={15}/>{profileViewer.id===session?.user?.id?'پروفایل خودت':followedUsers.includes(profileViewer.id)?'دنبال می‌کنی · لغو':'دنبال‌کردن'}</button><button className="secondary-btn" onClick={async()=>{if(!session||!supabaseReady||!profileViewer.id){setNotice('برای تنظیم اعلان‌ها وارد حساب آنلاین شو.');return}const enabled=!notifiedUsers.includes(profileViewer.id);if(enabled&&!followedUsers.includes(profileViewer.id)){setNotice('برای فعال‌کردن اعلان‌ها، اول این کاربر را دنبال کن.');return}const {error}=await supabase.from('profile_follows').upsert({follower_id:session.user.id,following_id:profileViewer.id,notifications_enabled:enabled},{onConflict:'follower_id,following_id'});if(error){setNotice('ذخیرهٔ تنظیم صدای کاربر انجام نشد.');return}setFollowedUsers(v=>enabled?[...new Set([...v,profileViewer.id])]:v);setNotifiedUsers(v=>enabled?[...new Set([...v,profileViewer.id])]:v.filter(id=>id!==profileViewer.id));if(enabled)playDefaultSound();setNotice(enabled?'اعلان‌های این کاربر با صدا فعال شد.':'اعلان‌های این کاربر بی‌صدا شد.')}}><Bell size={15}/>{notifiedUsers.includes(profileViewer.id)?'بی‌صدا کردن':'صدا دار'}</button><button className="primary-btn" onClick={()=>{if(!profileViewer.username){setNotice('نام کاربری این پروفایل در دسترس نیست.');return}setChatUsername(profileViewer.username);setChatKind('direct');setProfileViewer(null);setTab('messages');setCreateChatOpen(true);}}><MessageCircle size={15}/> پیام دادن</button></div><div className="public-profile-posts"><h3>پست‌ها و رسانه‌ها</h3>{profileViewerPosts.map(p=><article className="public-profile-post" key={p.id}>{p.content&&<p>{p.content}</p>}{p.media_url&&(p.media_type?.startsWith('video/')?<video controls preload="metadata" src={p.media_url}/>:p.media_type?.startsWith('audio/')?<audio controls preload="none" src={p.media_url}/>:(p.media_type?.startsWith('image/')||!p.media_type||p.media_type==='none')?<img src={p.media_url} alt="پست کاربر" loading="lazy"/>:<a className="feed-file-link" href={p.media_url} target="_blank" rel="noreferrer"><Paperclip size={18}/> بازکردن فایل</a>)}</article>)}</div></div></div>}

  {showRules&&<div className="rules-overlay" role="dialog" aria-modal="true" onClick={()=>setShowRules(false)}><div className="rules-modal" onClick={e=>e.stopPropagation()}><button className="rules-close" onClick={()=>setShowRules(false)} aria-label="بستن"><X size={20}/></button><span className="eyebrow">قوانین جامعه</span><h2>قوانین و مقررات وایرو</h2><ol>{RULES_TEXT.map((rule,i)=><li key={i}>{rule}</li>)}</ol><button className="primary-btn" onClick={()=>{setTermsAccepted(true);setShowRules(false)}}>خواندم و می‌پذیرم</button></div></div>}
  {videoViewer&&<div className="video-viewer" onClick={()=>setVideoViewer(null)}><button className="video-close" onClick={()=>setVideoViewer(null)}><X size={23}/></button><div className="video-viewer-content" onClick={e=>e.stopPropagation()}>{videoViewer.media_type?.startsWith('video/')?<video src={videoViewer.media_url} controls autoPlay playsInline/>:<img src={videoViewer.media_url} alt="رسانهٔ پست"/>}<div className="video-caption"><b>@{videoViewer.username}</b>{videoViewer.content&&<p>{videoViewer.content}</p>}<span><Heart size={17}/> {videoViewer.likes||0}</span></div></div></div>}
  <ChatCallOverlay call={chatCalls.call} error={chatCalls.error} onClearError={chatCalls.clearError} onAccept={chatCalls.acceptCall} onDecline={chatCalls.declineCall} onHangup={chatCalls.hangup} onToggleMute={chatCalls.toggleMute} onToggleCamera={chatCalls.toggleCamera}/>
  <audio ref={musicAudioRef} src={musicUrl||undefined} preload="auto" onEnded={()=>musicQueue.length>1?playMusicQueue(1):setMusicIsPlaying(false)} style={{display:'none'}} />{youtubePlayingId&&<iframe className="muzio-persistent-youtube" title="پخش موسیقی در پس‌زمینه" src={'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(youtubePlayingId)+'?autoplay='+(musicIsPlaying?'1':'0')+'&rel=0'} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />}
  {(musicUrl||youtubePlayingId)&&<div className="muzio-mini-player" onClick={()=>setMusicPlayerOpen(true)}><div className="muzio-mini-cover">{musicCover?<img src={musicCover} alt="جلد آهنگ"/>:<span>♫</span>}</div><div className="muzio-mini-info"><b>{musicName||'موزیک وایرو'}</b><small>{musicArtist|| (youtubePlayingId?'YouTube':'Vyro Music')}</small><div className="muzio-progress"><i/></div></div><div className="muzio-mini-controls"><button onClick={e=>{e.stopPropagation();playMusicQueue(-1)}} aria-label="آهنگ قبلی"><ChevronLeft size={16}/></button><button onClick={e=>{e.stopPropagation();setMusicIsPlaying(v=>!v)}} aria-label="پخش یا مکث">{musicIsPlaying?'Ⅱ':'▶'}</button><button onClick={e=>{e.stopPropagation();playMusicQueue(1)}} aria-label="آهنگ بعدی"><ArrowRight size={16}/></button></div><button className="muzio-stop" onClick={e=>{e.stopPropagation();setMusicUrl('');setYoutubePlayingId('');setMusicIsPlaying(false);setMusicPlayerOpen(false)}} aria-label="بستن"><X size={16}/></button></div>}
  {musicPlayerOpen&&<div className="muzio-fullscreen" role="dialog" aria-modal="true"><button className="muzio-player-back" onClick={()=>setMusicPlayerOpen(false)}><ChevronLeft size={22}/> بازگشت به موزیو</button><div className={'muzio-vinyl '+(musicIsPlaying?'spinning':'')}><div className="muzio-vinyl-center"><span>VYRO</span><small>♫</small></div></div><div className="muzio-full-title"><span>در حال پخش در موزیو</span><h2>{musicName||'آهنگ انتخاب‌شده'}</h2><p>{musicArtist|| (youtubePlayingId?'YouTube':'Vyro Music')}</p></div><div className="muzio-full-progress"><i/></div><div className="muzio-time-row"><span>00:00</span><span>—:—</span></div><div className="muzio-full-controls"><button onClick={()=>playMusicQueue(-1)} aria-label="آهنگ قبلی"><ChevronLeft size={27}/></button><button className="muzio-main-play" onClick={()=>setMusicIsPlaying(v=>!v)}>{musicIsPlaying?'Ⅱ':'▶'}</button><button onClick={()=>playMusicQueue(1)} aria-label="آهنگ بعدی"><ArrowRight size={27}/></button></div><div className="muzio-full-actions"><button onClick={()=>{setMusicPlayerOpen(false);setTab('music');setMusicSection('library')}}><Headphones size={18}/> کتابخانه</button><button onClick={()=>{const url=musicUrl||('https://www.youtube.com/watch?v='+youtubePlayingId);if(navigator.share)navigator.share({title:musicName||'موزیک وایرو',url}).catch(()=>{});else setNotice(url)}}><Share2 size={18}/> اشتراک</button></div></div>}
  <nav className="mobile-nav"><button className={tab==='explore'?'mobile-active':''} onClick={()=>setTab('explore')}><Compass size={20}/><small>اکسپلور</small></button><button className={tab==='messages'?'mobile-active':''} onClick={()=>setTab('messages')}><MessageCircle size={20}/><small>چت</small></button><button className={tab==='ai'?'mobile-active':''} onClick={()=>setTab('ai')}><Bot size={20}/><small>هوش مصنوعی</small></button><button className={tab==='music'?'mobile-active':''} onClick={()=>setTab('music')}><Headphones size={20}/><small>موزیو</small></button>{canOpenManagement&&<button className={tab==='support'?'mobile-active':''} onClick={()=>{setAdminView('home');setTab('support')}}><ShieldCheck size={20}/><small>مدیریت</small></button>}<button className={tab==='profile'?'mobile-active':''} onClick={()=>setTab('profile')}><UserRound size={20}/><small>پروفایل</small></button></nav>
 </div>;
}
