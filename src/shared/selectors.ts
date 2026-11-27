// Every Discord selector lives here. Discord renames class hashes often (sidebar_a4d4d9 -> sidebar_x1y2z3),
// so we match on the class prefix, ids and aria/data attributes. When something breaks after a
// Discord update, this is the file to fix.

/** cls('sidebar') -> [class*="sidebar_"] */
export const cls = (name: string) => `[class*="${name}_"]`;

/** each('a, b', ':hover') -> 'a:hover, b:hover' */
export const each = (list: string, suffix: string) => list.split(/,\s*/).map((s) => `${s}${suffix}`).join(', ');

export const S = {
  appMount: '#app-mount',
  themeRoots: 'html, .theme-dark, .theme-light, .theme-darker, .theme-midnight, [class*="theme-"]',

  // layout as of Nov 2026 (visual refresh):
  // base_ > bar_ + content_ > sidebar_ (nav.guilds_ + sidebarList_ + section.panels_) + page_
  panelGlass: [
    `${cls('sidebar')} > nav${cls('guilds')}`,
    `${cls('sidebar')} > ${cls('sidebarList')}`,
    `${cls('sidebar')} > section${cls('panels')}`,
    `${cls('base')} > ${cls('content')} > ${cls('page')}`,
  ].join(', '),
  discordTopBar: `${cls('base')} > ${cls('bar')}`,

  guildsNav: `nav[aria-label], ${cls('guilds')}`,
  sidebar: `${cls('sidebar')}, ${cls('sidebarList')}`,
  panels: `section${cls('panels')}`,
  chat: `${cls('chat')}, main${cls('chatContent')}`,
  chatContent: `main${cls('chatContent')}, ${cls('chatContent')}`,
  membersList: `${cls('membersWrap')}, aside${cls('members')}, ${cls('members')}`,
  titleBar: `section${cls('title')}, ${cls('title')}[role="banner"]`,
  discordTitleBar: `${cls('titleBar')}, ${cls('bar')}${cls('base')}`,
  base: cls('base'),
  page: cls('page'),
  container: cls('container'),
  content: cls('content'),

  // Discord puts an inline transform on blobContainer_ (drag & drop), so hover is caught there
  // and the inner wrapper_ is the one we scale
  guildIconHost: `nav${cls('guilds')} ${cls('blobContainer')}, nav${cls('guilds')} ${cls('listItemWrapper')}`,
  guildIconInner: `> ${cls('wrapper')}`,
  channelLink: 'a[data-list-item-id^="channels___"], a[data-list-item-id^="private-channels"]',
  popoutDialog: `${cls('layer')} > [role="dialog"]`,
  tooltipEl: 'div[class^="tooltip_"]',
  homeButton: '[data-list-item-id="guildsnav___home"]',
  // scoped to the nav on purpose: "messageListItem_" contains "listItem_" too
  guildItem: `nav${cls('guilds')} div${cls('listItem')}`,
  channelRow: `${cls('sidebarList')} li`,
  channelItem: `[data-list-item-id^="channels___"], ${cls('channel')} ${cls('link')}`,
  dmItem: `[data-list-item-id^="private-channels"]`,
  menu: '[role="menu"]',
  popout: `${cls('popout')}, [role="dialog"]${cls('container')}`,
  tooltip: `${cls('tooltip')}`,
  modal: `[role="dialog"]${cls('root')}, ${cls('modal')}`,
  layerContainer: cls('layerContainer'),
  scroller: cls('scroller'),

  // message ids are stable: chat-messages-<channel>-<message>, message-content-<message>
  messageList: '[data-list-id="chat-messages"]',
  messageItem: 'li[id^="chat-messages-"]',
  messageItemById: (channelId: string, messageId: string) => `li[id="chat-messages-${channelId}-${messageId}"]`,
  messageContentById: (messageId: string) => `[id="message-content-${messageId}"]`,
  messageAccessories: (messageId: string) => `[id="message-accessories-${messageId}"]`,
  messageEditedMark: `${cls('edited')}`,
  messageContents: cls('contents'),
  chatInput: `[role="textbox"][data-slate-editor="true"]`,
  chatInputBox: `form ${cls('channelTextArea')}`,
  chatForm: `main${cls('chatContent')} > form`,
  channelList: `${cls('sidebarList')} nav`,
} as const;

export const MESSAGE_LI_PREFIX = 'chat-messages-';
