// The current release the What's New screen announces. Everyone whose
// account has not acknowledged this exact string is shown the screen once,
// on their next visit, and gated there until they do.
//
// To announce the next update: bump this id and rewrite WHATS_NEW below.
// Everyone sees the new screen once; nobody sees an old one twice.
export const CURRENT_UPDATE = "2026-07-social";

export type WhatsNewItem = {
  tag: string;
  title: string;
  body: string;
};

export const WHATS_NEW: {
  version: string;
  date: string;
  headline: string;
  items: WhatsNewItem[];
} = {
  version: CURRENT_UPDATE,
  date: "July 2026",
  headline: "Three new ways to use Watchtrack",
  items: [
    {
      tag: "Chat",
      title: "Message your friends, timestamp and all",
      body: "Open any friend's page and there's a private chat. Send a note, or attach a film or series and point at the exact moment — \"the scene at S2 E5 12:34\". Unread messages light up the Friends tab.",
    },
    {
      tag: "Watch dates",
      title: "Remember roughly when you saw it",
      body: "Anything you finish now carries a watch date. It defaults to \"recently\", and you can backdate a title to a rough year whenever you like. No precise dates required.",
    },
    {
      tag: "Rewatches",
      title: "Count the ones worth seeing again",
      body: "Every completed title has a rewatch counter. Each rewatch adds its full runtime to your hours again, so a film you've seen three times finally counts for all three.",
    },
  ],
};
