// The What's New changelog. One entry per user-facing release, oldest first,
// newest last. Add a release by appending to RELEASES — never reorder or
// rewrite an existing id, since accounts remember which id they last saw.
//
// On their next visit, a user is shown every release newer than the one they
// last acknowledged, stacked newest first: miss two, see two; miss only the
// latest, see only that. New signups are marked at the latest id, so a
// first-timer starts caught up.

export type WhatsNewItem = {
  tag: string;
  title: string;
  body: string;
};

export type Release = {
  id: string;
  date: string;
  headline: string;
  items: WhatsNewItem[];
};

export const RELEASES: Release[] = [
  {
    id: "2026-07-social",
    date: "July 2026",
    headline: "Three new ways to use Watchtrack",
    items: [
      {
        tag: "Chat",
        title: "Message your friends, timestamp and all",
        body: "Open any friend's page and there's a private chat. Send a note, or attach a film or series and point at the exact moment. Unread messages light up the Friends tab.",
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
  },
  {
    id: "2026-07-pickers",
    date: "July 2026",
    headline: "A nicer way to point at a moment",
    items: [
      {
        tag: "Season & episode",
        title: "Pick the episode, don't type it",
        body: "Attaching a series to a chat now gives you season and episode dropdowns built from that exact show, instead of a box to type \"S2 E5\" into by hand.",
      },
      {
        tag: "Time rotor",
        title: "Set the time like an alarm",
        body: "The timestamp is set on a wheel that snaps under a lit band, the way you set an alarm on a phone. It works the same with a flick of the thumb on mobile.",
      },
    ],
  },
  {
    id: "2026-07-terms",
    date: "July 2026",
    headline: "A word about chat and the rules",
    items: [
      {
        tag: "Terms",
        title: "You own your messages, and so does everyone else",
        body: "There is now a plain terms page, linked in the footer. The short version: you are responsible for what you type, the developer does not monitor private chats and is not liable for what users send each other, and messages may be blunt. Be decent, keep it legal.",
      },
    ],
  },
  {
    id: "2026-07-smart-deck",
    date: "July 2026",
    headline: "The swipe deck actually learns now",
    items: [
      {
        tag: "Recommendations",
        title: "A real model behind the cards",
        body: "The deck now trains a little model on how you swipe, in both directions: what you keep and how you rate it, and what you pass. It picks up not just genres but the eras and the kind of titles you go for, and it keeps up as your taste shifts. The more you swipe, the sharper it gets.",
      },
    ],
  },
  {
    id: "2026-12-refresh",
    date: "December 2026",
    headline: "A cleaner Watchtrack",
    items: [
      {
        tag: "New look",
        title: "Cleaner and calmer",
        body: "Softer shapes, clearer type, less clutter. Everything you track is easier to read at a glance, and your top genre still sets the colors.",
      },
      {
        tag: "Home",
        title: "What you're watching comes first",
        body: "Home now opens on your hours, then what you're in the middle of, your picks, your watchlist and what's coming soon. The stats moved to the bottom.",
      },
      {
        tag: "Getting around",
        title: "Easier to find your way",
        body: "Search has its own tab, phones get a bar along the bottom, and your profile and sign out live behind your initials in the corner.",
      },
      {
        tag: "Picks",
        title: "Swipe, or just tap",
        body: "The deck has buttons now: pass, seen it, or add to your watchlist. On a computer the arrow keys work too. To log a lot at once, open the menu behind your initials and choose Quick-add titles.",
      },
    ],
  },
  {
    id: "2026-12-glass",
    date: "December 2026",
    headline: "Liquid glass, an app icon, and much smarter picks",
    items: [
      {
        tag: "Picks",
        title: "A recommender that gets your taste",
        body: "The For You deck is rebuilt from the ground up. It now learns the specific directors, actors and kinds of stories you go for, not just genres. If you like more than one kind of thing, you'll get some of each. Every card says why it's there, like \"Because you like Denis Villeneuve\". Every few cards it also slips in something a little different, so it keeps finding new things you might love.",
      },
      {
        tag: "Liquid glass",
        title: "See-through bars that catch the light",
        body: "The top bar, the tab bar, menus and pop-ups are now clear glass. Posters stay visible underneath, and the glass catches the light as you scroll. On phones the tab bar floats, and a glass bubble flows to whichever tab you tap.",
      },
      {
        tag: "More room",
        title: "The top bar gets out of the way",
        body: "Scroll down and the top bar slides away to give you the whole screen. Scroll up a little and it's back.",
      },
      {
        tag: "On your phone",
        title: "Put Watchtrack on your home screen",
        body: "In Safari, tap Share, then Add to Home Screen. Watchtrack then opens full screen like an app, with the new W icon and glass behind the clock and battery.",
      },
    ],
  },
  {
    id: "2026-12-verdicts",
    date: "December 2026",
    headline: "Ratings are now verdicts",
    items: [
      {
        tag: "Ratings",
        title: "Must watch, Maybe watch, Don't watch",
        body: "Instead of a score out of 10, tell us what you'd tell a friend. Your existing ratings have been converted: 7 and up became Must watch, 4 and below became Don't watch, and everything in between is a Maybe. Change any of them from the title's sheet.",
      },
    ],
  },
];

// The latest release id. The app gate shows the What's New screen to anyone
// whose account has not acknowledged this.
export const CURRENT_UPDATE = RELEASES[RELEASES.length - 1].id;

// The releases a user has not seen, newest first. `seen` is the last id they
// acknowledged; null, undefined, or an unknown id means they have seen none,
// so they get the whole history once.
export function unseenReleases(seen: string | null | undefined): Release[] {
  const idx = seen ? RELEASES.findIndex((r) => r.id === seen) : -1;
  return RELEASES.slice(idx + 1).reverse();
}
