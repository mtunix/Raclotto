# Raclotto

A raclette lottery: people at one table join a session, roll pans of random ingredients from the
session's catalog, eat and rate them, and earn XP, levels and achievements. Each term below is
the word the code uses; "Code" names the entity, DTO or module where it differs, "UI" the English
app wording where that differs.

## Sessions and people

**Session**:
One raclette evening: its name, its ingredient catalog, its pans, ratings and events.
Code: `RaclottoSession` (table `session`), `SessionDto`.
_Avoid_: raclotto, evening, game

**Session key**:
The session's unique, generated identifier; the API addresses a session by it (`session_key`),
and so does the recap's URL. The app's other session URLs use the numeric id.

**Creator**:
The user who created a session. They manage it, and with the admins alone delete it and choose its co-hosts. A session
without a creator is managed by admins and the co-hosts they choose.
Code: `created_by_user_id`, `Permissions.delete_session` / `appoint_co_hosts`, `SessionDto.may_delete`.
_Avoid_: owner, host

**Co-host**:
A member the creator or an admin lets manage the session too, until they are dismissed or step down. Never a seated guest,
who has no phone.
Code: `user_sessions.co_host`, `Sessions.appoint_co_host` / `dismiss_co_host`, `CoHostsCard`. UI: "manages it too",
"verwaltet mit".
_Avoid_: "Mitgastgeber", moderator

**Managing a session**:
Renaming, closing and reactivating it, linking it into a party and taking it out, configuring its events, rolling rounds,
seating guests and stating their diet anew, running its bingo, pairing its displays and removing its pans' photos. Its
creator, its co-hosts and admins may.
Code: `Permissions.manage_session`, `SessionDto.may_manage`.

**Active / closed**:
A session is active until it is closed; a closed session is inactive and can be reactivated.
Until then it takes no new guests, rolls, ratings, pan changes, ingredient changes or preparation
types (409 `session_closed`); renaming, reactivating and deleting it, its event configs and
dismissing its events stay open.
Code: `active`, `closeSession`, `reactivateSession`, `refuse_if_closed`. Closing reports `SessionClosed`.
UI: "End Session", "Evening Over", "(Inactive)"; reactivating is offered as "Join & Reactivate"
to whoever may manage the session, everyone else sees only its recap.
_Avoid_: ended, archived, deleted (deleting is separate and removes the session with everything in it)

**Party**:
Two or more sessions in different places, linked so they can be followed together. Each keeps its
own catalog, join link, events and recap, but shares the shared events (below); a session belongs to
at most one party, closed ones stay in it. Linking takes managing both sessions, unlinking managing the one
taken out; a party left with fewer than two sessions (unlinked or deleted) is dissolved.
Code: `Party`, `PartyDto`, `Parties` (`link`, `unlink`), `Permissions.link_sessions`,
`linkSessions` / `unlinkSession`. UI: on the dashboard its sessions are its places
(`Place`, `PlaceDto`); the party view tags each pan and event with its place.
_Avoid_: group, event (that is the announcement below)

**Cheer**:
One of four fixed greetings that a member of an active session sends to another active session of its party, at most one
per sending session every 15 seconds. That table hears it by an event, which names the sender and their session.
Code: `Cheers`, `Greeting`, `CheerLimit`, `Permissions.cheer`, `sendCheer`, `CheersCard`, `CheerNotice`.
UI: "Ruf rüber" / "Call over".
_Avoid_: message, chat

**Participant**:
A user who belongs to a session. A user becomes a member the first time they roll a pan there;
choosing a session in the app does not by itself make them one.
Code: the `user_sessions` table (`User.sessions`); `Participant` in the recap.
_Avoid_: player, guest

**Admin**:
A user who may change every session and rename every pan, and the global settings: global event configs
and default preparation types.
Code: `User.is_admin`; the first admin comes from `RACLOTTO_ADMIN_PASSWORD`.

**Invite**:
A single-use link that lets whoever has it register an account; an email is optional. It expires
(7 days by default) and its creator can revoke it until it is used. Any signed-in user but a guest
can issue one.
Code: `InviteToken`, `InviteDto`, `Accounts.invite` / `register` / `revoke`. UI: "Invite link".

**Join link**:
A session's link, shown as a QR code, that lets anyone join it as a guest while it is active. Only
the session's members and admins see it.
Code: `RaclottoSession.join_code`, `SessionDto.join_code` (null for anyone else),
`Permissions.may_share_join_link`, `Accounts.join_as_guest`, `/join/:code`. UI: "Invite to the table".
_Avoid_: invite (that is for an account)

**Guest**:
A user who joined through a join link with only a name: no password, so they can't sign in again
until they keep the account by setting one (claiming it). Only a join whose answer got lost is asked for again.
Code: `User.password` null, `MeDto.is_guest`, `Accounts.claim`. UI: "Keep account".

**Seated guest**:
A guest without a phone, added by whoever manages the session with a name and everything they eat and tolerate.
They get their pans from rounds; nobody ever gets a token for them, so nobody can roll, rate or claim as them.
Whoever manages one of their sessions may state their diet anew, saying that it is the same person, and so seat them
again elsewhere. They are deleted with the last session they are in.
Code: `User.seated`, `Accounts.seat`, `SeatGuestBody`, `Permissions.may_change_guest`, `SeatGuestForm`. UI: "Someone without a phone".

**Display**:
A screen at the table, such as a TV, that shows a session's dashboard without anybody signed in. It is no user: it is
in no session and no standings, and reads nothing but that dashboard, for its session or the party. Whoever manages
the session pairs it and can unpair it.
Code: `Display`, `Displays` (`open`, `pair`, `unpair`), `Permissions.manage_displays`, `@require_auth_or_display`,
`/tv`.
UI: "Screens", "Pair", "Unpair screen".
_Avoid_: device, TV (it can be anything with a browser), guest

**Pairing code**:
Six characters a display shows until it is paired, for five minutes; then it shows another. Whoever manages a session
types it in the session's settings, and the display shows that session.
Code: `Display.code`, `PairingCodeDto`, `pairDisplay`. UI: "Code on the screen".
_Avoid_: join code (that lets a person into the session), PIN

## Ingredients

**Ingredient**:
One thing that can go into a pan. It belongs to exactly one session's catalog.
Code: `Ingredient`, `IngredientDto`; `IngredientForUserDto` adds whether the user's diet allows it
(`applicable`) and whether only a check is missing (`awaits_check`). UI: "Not applicable for your diet",
"Not checked for allergens".

**Catalog**:
All ingredients of one session. It can be exported, imported (every item added as new) and
reimported (listed ones updated, new ones created, unlisted ones made unavailable). Neither checks
an ingredient or takes an allergen away from one.
Code: `IngredientCatalog`, `IngredientExportDto`. Changes report `IngredientAdded` or `CatalogChanged`.

**Starter list**:
The usual things on a raclette table, built into the app, to tick when filling a catalog. A starter is a
suggestion: once added it is an ordinary, unchecked ingredient. It names the allergens such a thing contains or
often contains; that it leaves one out says nothing.
Code: `STARTERS` (`starterList.ts`), its names under `starter.*` in the translations. UI: "Suggestions".
_Avoid_: preset, template, default ingredients

**Available**:
Whether rolls may draw an ingredient. Deleting an ingredient makes it unavailable; it stays in the
catalog and in its pans. Refilling makes it available again, checked or not as it was.
Code: `available`, `deleteIngredient`, `refillIngredient`. UI: "Unavailable", "Mark unavailable",
"Make available again".

**Drawable**:
An ingredient a roll may draw: available and named. For a user, also one their diet allows
and they haven't left out. The counts a roll view shows, the ingredient of the hour and the "eat
every …" achievements use the same pool.
Code: `Drawable` (`of_type`, `counts`).

**Ingredient type**:
Fill or sauce; every ingredient is one of the two, and a roll draws each type separately.
Code: `IngredientType.FILL` / `IngredientType.SAUCE`.

**Fill**:
An ingredient of type fill. UI: "Ingredients" next to "Sauces"; the rules say "fillings".
_Avoid_: filling, topping

**Sauce**:
An ingredient of type sauce.

**Category**:
Which diet an ingredient suits: exactly one of meat, vegetarian, vegan or fish. On an ingredient
the four are mutually exclusive; see Diet for how they read on a user.
Code: the `meat`, `vegetarian`, `vegan`, `fish` flags; `category_problem`.

**Allergen**:
A substance an ingredient contains: histamine, fructose, lactose, gluten, nuts (peanuts too), egg or
shellfish (crustaceans and molluscs). Any number may apply. One that isn't set says nothing until
the ingredient is checked.
Code: the substance flags (`SUBSTANCES` in `diet.py`). UI: "Allergens", "Contains".
_Avoid_: intolerance (that is the user's side, see Diet)

**Checked**:
Someone said of every allergen whether the ingredient contains it or may contain it; anyone signed in may. Whoever
adds an ingredient in the form does, and so does whoever changes one of its allergens there, or goes through the
review. Another name given in the form keeps a check and makes none. What comes from the starter list, a list of names
or a file is unchecked. A check names the version of the label it is based on (`label_version`) and fails if that has
changed. Another name or allergen from elsewhere takes it back, a refill doesn't. It says what somebody entered, not
that the ingredient suits anyone. Only whoever avoids an allergen hears of checks, and whoever rolls a round for them.
Code: `allergens_checked`, `settle_check`, `settle_import`, `changesOf` (`ingredientDraft.ts`), `useAllergenReview`,
`useAvoidsAllergen`. UI: "Not checked for allergens", "Check for allergens".
_Avoid_: safe, free of, verified

**Trait**:
What an ingredient counts as for achievements: cheese, potato, egg, chili, butter, dough or vegetable, any
number of them. Somebody has to say so; one that isn't given may just not have been said yet, and nothing is
guessed from the name. A trait is for play and never says that an ingredient contains no allergen. The trait
egg (the ingredient is an egg) and the allergen egg (it contains some, as mayonnaise does) are two things: the
trait enters the allergen, the allergen never the trait.
Code: `IngredientTrait`, `Ingredient.traits`, `counts_as`, `settle_check`; `model/traits.ts`, `TraitPicker`.
UI: "Counts for achievements as", the trait egg as "Whole egg".
_Avoid_: tag, allergen, property

**Tag**:
The UI's name for the category and allergen labels shown on an ingredient (`tags.*` in the
translations). Not a separate concept in the code.

**Spicy**:
An ingredient's heat, 0 to 3. A pan counts as spicy for XP when an ingredient has 2 or more.

**Sweet**:
A flag on an ingredient; together with spicy it raises a pan's XP.

**Wildcard**:
A flag on an ingredient that raises the XP of any pan it is in.

## Diet

**Diet**:
What a user eats, and the one rule for which ingredients that allows. Unlike an ingredient's
category, a user's diet is a hierarchy: meat ⇒ vegetarian ⇒ vegan; fish is independent. An
empty diet counts as vegetarian. On a user the allergen flags mean "tolerates".
An ingredient fits when none of its category or allergen flags is one the diet lacks and, for
whoever avoids an allergen, when it is checked.
Code: `Diet` (`allows`, `ingredient_filter`, `tolerates`, `awaits_check`), the same flags on `User`. UI: "All OK to Snack".

**Left out**:
A single ingredient a user doesn't like and so never draws, in the one session it belongs to. Taste, not allergy: it
only ever takes an ingredient away, and what is about allergens never looks at it. A hand-picked pan may still have
it. Only the user themself is ever told.
Code: `LeftOut`, `LeftOutIngredient`, `Diet.left_out`, `IngredientForUserDto.left_out`. UI: "Not for me".
_Avoid_: excluded, disliked, intolerance (see Diet)

## Pans and rolls

**Pan**:
One plate of ingredients a user rolled (or picked) in a session, with its name, author,
optional preparation type and cheese level, and its ratings.
Code: `Pan`, `PanDto`. Without a name given, it gets a random "<Adjective> Raclotto Pan"
(German: "<Adjektiv> Raclotto-Pfanne") in its author's language (`pan_names.py`).
_Avoid_: dish, plate, result

**Pan photo**:
A photo of the real pan, added by its author; at most one per pan. Kept without its metadata and served at a
public address like a profile picture, which it is not. Its author or whoever manages the session may
remove it, also once the session is closed.
Code: `PanPhotos`, `Pan.photo_key`, `PanDto.photo`. UI: "Photo of the pan".
_Avoid_: pan picture, image

**Author**:
The user a pan belongs to: the one it was rolled for, by themselves or in a round. It is theirs to rename (an admin may too) and
theirs alone to delete; its ratings go with it, the XP it earned stays.
Code: `Pan.user_id`, `PanDto.author`, `Pans`, `PanDeleted`. UI: "Consumed by".

**Roll**:
Making a pan: choosing its ingredients, optionally rolling preparation type and cheese, joining
the session, awarding XP, firing events and judging achievements, all at once.
Code: `PanRoll.roll`, `RollOptions`, `RollOutcome` / `RollOutcomeDto`. UI: "Generate", "Shuffle".
_Avoid_: generate (only the route and the button say it)

**Round**:
One roll for each member that whoever manages the session has ticked, in an order drawn by lot, all pans or
none. Each pan is its eater's: by their diet, with their XP. Whoever has nothing to draw is skipped, and
only the one who rolled learns who and whether checking ingredients would help. The table hears of it by an event
that no config switches off and that isn't one of `EventType`. The browser names each
round with an id, so asking again for the same people after a lost answer rolls nothing.
Code: `Rounds`, `rollRound`, `RoundDto`, `Skipped`, event type `round`; `useTableRound`, `useServedPan`.
_Avoid_: turn, group roll

**Classic roll**:
A roll with a fixed number of fills and sauces (3 and 2 by default), drawn at random from those
available and allowed by the roller's diet, each capped at what there is. Every random draw makes
what the roller had in their last two pans of the session less likely.
Code: `num_fill` / `num_sauce`, `rollPan`, `POST /pans/generate`. UI: "Classic".

**Bandit roll**:
A roll with a number of columns; the split into fills and sauces is random too: at least one of
each when both exist and there are two or more columns, and never more sauces than fills while there are enough.
Code: `total_columns`, `split_columns`, `rollBanditPan`. UI: "Bandit", "Pull the Lever!".

**Hand-picked pan**:
A pan made from chosen ingredients of the session, each of them drawable (available and named);
the category of a diet doesn't apply, its allergens do, and one that isn't drawable or not
tolerated (or unchecked, for whoever avoids an allergen) refuses the whole pan. The app uses it to
clone a pan from the history. Rolling is the game and hand-picking a convenience, so it earns no
XP; achievements still count it like a rolled pan.
Code: `ingredient_ids`, `Pan.hand_picked`, `createPan`. UI: "I want this too" ("Will ich auch"), "Clone Pan".

**Preparation type**:
How a pan is cooked. Default types belong to no session and are an admin's to change; a session
can add its own. A roll can pick one at random, which raises the pan's XP.
Code: `PreparationType` (`session_id` null for defaults), `PrepTypeDto`, `rolled_preparation_type`.

**Cheese level**:
How much cheese goes on a pan, 0 to 9, set only when the roll rolls it; rolling it raises the XP.
Code: `cheese_level`, `rolled_cheese`. UI: "Roll Cheese", "Cheese Level".

## Bingo

**Bingo game**:
A game beside the rolls, at most one a session, started by whoever manages it, who picks its size: five, six or seven
cells a side. Everybody has a card, and every rolled pan marks its ingredients on all of them. The first full line wins,
and the game goes on for the others. A new game replaces the old one, a closed session keeps its last, and its recap
names who won it.
Code: `Bingo`, `BingoGame`, `BingoSize`, `startBingo`, `getBingo`, `BingoDto`; `useHeldBingo`, `useBingo`. UI: "Bingo".
_Avoid_: round (that is a roll for the table)

**Bingo card**:
One player's labels, dealt at the start, with the first roll or on request: 24 on a card of five by five, 36 of six by six,
48 of seven by seven. The odd sizes have a free centre. It wins with its first
full line from edge to edge: across, down or diagonally. All cards that get there with the same pan win together.
Code: `BingoCard`, `BingoCardDto`, `takeBingoCard`, `listBingoCards`.

**Label**:
An ingredient name on bingo cards, frozen when the game starts: one that a member's diet allows and a roll could draw then,
also if they left it out. One no roll can draw any more is shown as run out.
Code: `StoredLabel`, `Cell.ran_out`.

**Mark**:
What a rolled pan leaves on a label, on every card dealt before it. It belongs to the game and stays, whatever becomes of the pan.
Code: `BingoGame.marked`, `BingoCellDto.marked`. UI: "stamped".

**Turn**:
A rolled pan of the bingo game, counted from its start.
Code: `BingoGame.turn`, `BingoCard.dealt_turn`, `won_turn`. UI: "pan".

## Ratings and progress

**Rating**:
One user's stars for one pan: 0 to 5 in half steps (the app offers whole stars right after a roll,
half stars in the history; clicking the given stars again clears them to 0). A user
has at most one rating per pan, which only they can change or withdraw. A pan's rating is the
average of its stars.
Code: `Rating`, `RatingDto`, `PanRatings`; a change of stars reports `PanRated`.
_Avoid_: score, review

**XP**:
Experience points a pan earns its author when rolled: 10 plus 5 to 13 per ingredient (more per
ingredient the fuller the pan), times the highest combination bonus (wildcard with spicy ×1.7,
wildcard ×1.5, spicy with sweet ×1.25), times ×1.1 for a rolled preparation type and ×1.2 for
rolled cheese. A golden pan earns double. A hand-picked pan earns none.
Code: `User.experience_points`, `Levels.xp_for`. UI: "Experience Points".
_Avoid_: points (those are achievement points)

**Level**:
A named rank reached at a required amount of XP; there are 20. New users start at the lowest.
Higher levels unlock options of the card frame, and each level-up offers a new generated profile picture, where the server can generate one.
A pan keeps the level its roll took its author to; for pans rolled before that was recorded it is unknown.
Code: `Level`, `LevelDto` (`name` is a translation key, `label_en` / `label_de`), `Levels`; `Pan.reached_level`.
_Avoid_: rank

**Card frame**:
How a user's pan cards are framed: a ring in their colour and style, an accent strip (their colour or
a texture) and an effect (glow, shimmer, aurora). Each option is free, unlocked by a level or by an
achievement that can't be lost, or seasonal: anyone's, shown only in its season.
Code: `CardFrames`, `FrameOptionDto`, `User.border_style` / `border_texture` / `border_effect`. UI: "Pfannenrahmen".
_Avoid_: border, decoration

**Highlight**:
What makes a pan stand out on its card: top rated (4.5 stars or more from at least two ratings), the
ingredient of the hour, the golden pan, or a pan swap, twin pan or sauce roulette it took part in.
Code: `PanHighlights`, `PanDto.highlights`.

**Celebration**:
A pan just rolled, or the title of a round before its pans, shown large on the dashboard of its session or party for a few seconds, with its
level-up and the events its roll caused. Several wait for each other in the order they were rolled.
Only on a wide screen or in fullscreen, and only for pans rolled while the dashboard is open. Like everything else there, it
waits until the phones have played the roll.
Code: `celebrations`, `usePanCelebration`, `PanCelebration`, `useHeldBack`.

**New Year**:
The countdown to midnight and the greeting after it, over the pages of an active session: the last ten seconds, and the last
fifteen minutes on the big screen, which is the dashboard in fullscreen or on a wide screen unless it shows all time. Midnight
is the one of the device's time zone, by the server's clock. Hidden once, it stays away on that device until the next one.
Code: `newYearAt`, `NewYear`.

**Reward**:
What a roll earned its roller: XP before and after, the previous, current and next level, and
whether they leveled up.
Code: `Reward`, `RewardDto`, part of `RollOutcome`.

**Achievement**:
A titled goal worth a number of points; some are hidden until unlocked. A user holds it or not,
and may have progress (0 to 1) towards it, shown below 1 until they hold it. An unfinished one has no rule yet, and a
retired one (null `key`) is no longer seeded: neither can be earned, so only a user who holds it sees it.
Code: `Achievement` (`key`, `value` = points, `hidden`), `AchievementKey`,
`AchievementStatusDto`, `UserAchievementProgress`, `UNFINISHED`. The leaderboard sums points. The UI shows its title
and description from the translations, by key; the stored `title` only names the row.

**Fact**:
Something that happened in a session, reported to achievements and events: a pan rolled, a pan
rated, a pan deleted, a bingo won, an ingredient added, the catalog changed, the session opened, closed or deleted.
Code: `PanRolled`, `PanRated`, `PanDeleted`, `BingoWon`, `IngredientAdded`, `CatalogChanged`, `SessionOpened`,
`SessionClosed`, `SessionDeleted`
(`facts.py`).
_Avoid_: event (that is the session event below), trigger

**Evaluator**:
The rule behind one achievement or one event type. An achievement evaluator declares which facts
it reacts to, whom it judges (the actor, the pan's author, every participant, or the author of the
session's last pan) and whether the achievement is revocable.
Code: `AchievementEvaluator`, `EventEvaluator`, keyed by achievement key or `event_type`.

**Revocable**:
An achievement its holder loses again when the evaluator no longer finds it earned
("King of the Grill", "King of the Sauce"), for example after deleting a pan.

**Event**:
An announcement to a session's table that fires on a fact; each user can dismiss it for themselves.
Most only announce something; a golden pan and a cheese strike last (`LASTING_EVENT_TYPES`), until someone
rolls the pan or the time is up, or until the type is switched off.
A trade, a strike, a round, a bingo, a cheer and twin pans end by the clock (`ends_at`), the last four once they are no news any more.
What it says beside its message depends on its type; one the app no longer knows is told as `unknown`.
Code: `Event`, `EventDto`, `EventType`, `Events`, `event_data.py`, `eventKinds.tsx`.
_Avoid_: notification

**Label warning**:
An event only one person sees: somebody added an allergen they avoid to an ingredient of a pan they got in the last
three hours, or were told to take in a trade. For somebody without a phone it goes to the session's creator
and co-hosts, or to the admins if it has none of them. No config
switches it off, and it stays until it is dismissed. Taking the allergen off again doesn't take it back.
Code: `LabelWarnings`, `Event.only_for_user_id`, event type `allergen_added`, `allergenWarnings`.
_Avoid_: allergen notice (that tells an old account of allergens the app has learned)

**Event of chance**:
A golden pan, cheese strike or sauce roulette: only a rolled pan can turn one up, from the
session's fifth pan on. Each stays in its place of a party.
Code: `ChanceEvaluator`.

**Surprise**:
Any event of a type an evaluator fires, unlike what another module announces (a round, a bingo, a label warning). After one the
table has a pause of 8 minutes; then the next comes with one of the following rolls, likelier the longer it has been
quiet, and the lot says of which type. Two don't wait for it: a session's first ingredient of the hour and a twin pan.
Code: `Events.record`, `PAUSE`, `EventEvaluator.waits`, `weight`.

**Golden pan**:
An event of chance: the next pan rolled by anyone but its finder earns double XP. It waits for that roll,
also over closing the session; hand-picked pans leave it alone. The pan that got it is called golden too.
Code: `golden_pan`, `GoldenPan`, `Pan.golden`.

**Cheese strike**:
An event of chance, only where cheese was rolled in the last 30 minutes: for 15 minutes a roll that asks for cheese
gets none, nor its bonus. Ingredients that are
cheese are drawn as ever. The pan remembers that a strike kept its cheese off, so whoever got it is told, in a round too.
Code: `cheese_strike`, `CheeseStrike`, `Pan.cheese_on_strike`, `useCheeseStrike`.

**Sauce roulette**:
An event of chance and a trade: the roller and, by lot, somebody whose newest pan is less than 10 minutes old
swap only their sauces.
Code: `sauce_roulette`, `SauceRouletteEvaluator`.

**Trade**:
What a pan swap and a sauce roulette announce: two people hand each other food. Each must be allowed everything
in the other's pan, also when only sauces change hands, for whoever avoids an allergen from a package whose label
hasn't changed since the pan was rolled. A pan is traded only once, by either event, and not at all if it is from
before its author last deleted a pan in the session: that one may still be on their plate. Phones announce it for 10 minutes, and only while all of this still holds and
both pans are their authors' newest; what one of them leaves out only afterwards doesn't end it. Nobody is told why a trade didn't happen or is over. The stored pans stay as
rolled.
Code: `trade_between`, `standing`, `ends_at`, `useCurrentEvents`, `Diet.allows_from`.

**Pan swap**:
An event and a trade: two different users rolled pans within 10 minutes of each other and swap them. Only
within one session, never between places.
Code: `pan_swap`, `PanSwapEvaluator`.

**Shared event**:
An event type a party shares across its places: one roll announces it in every active place that
has it enabled. The ingredient of the hour and the twin pan.
Code: `SHARED_EVENT_TYPES`, `SharedEventType`, `Triggered.session`.

**Twin pan**:
A shared event: two places of a party rolled pans with the same fills, matched by name, within
15 minutes of each other; the sauces may differ, hand-picked pans don't count. Both feeds announce it.
Code: `twin_pan`, `TwinPanEvaluator`.

**Ingredient of the hour**:
An event and what it picks: one available fill of the session, chosen by its first roll and again once
its cooldown is over and the lot falls on it. In a party it is shared: one name drawable in every active place, each place announcing
its own ingredient of that name; with no fill common to all, the rolling session picks its own. A rolled (not hand-picked) pan with it earns bonus XP; users who opt in get it in every
rolled pan their diet allows, in place of a drawn fill.
Code: `ingredient_of_the_hour`, `IngredientOfTheHour`, `IngredientOfTheHourEvaluator`,
`Pan.ingredient_of_the_hour`, `User.add_ingredient_of_the_hour`. UI: "Always put it in my pan".

**Cooldown**:
The least time a session waits before an event type can fire again: the evaluator's own (15 minutes to an hour,
by type) unless the effective config sets a frequency.

**Frequency**:
A config's cooldown in minutes. Code: `frequency_minutes`. UI: "Shortest pause".

**Event config**:
Whether an event type is enabled, and its frequency. The global config (an admin's) applies unless
the session has its own (set by whoever manages it), which overrides it. For a shared event type, a party's
config (whoever manages every session in it) overrides both in each of its sessions.
Code: `EventConfig` (`session_id` and `party_id` null for global), `EventConfigDto`,
`savePartyEventConfig`. UI: "Global Default", "Party events", "Set for the whole party".

**Recap**:
What a session came to: pan and rating counts, the best and worst rated pan, the boldest pan
(most XP), the favorite ingredient, and each participant's pans, XP and stars. Shown when a session
is closed, and to anyone opening a closed session they cannot reactivate. Its best, boldest and
worst pans can be saved or shared as an image, with their photos.
Code: `SessionRecaps().of`, `Recap`, `SessionRecapDto`.

**Personal recap**:
What a session came to for one person, shown to them alone, as it tells what they eat: their pans, XP and place, their
first, largest and favorite pan (by their own stars), the ingredients they got most often and the two that kept each
other company, their golden pans and those with rolled cheese. It is there once they have a pan in the session, open or closed, as
a story of paper cards or as text. Its image names and shows ingredients only if they switch that on.
Code: `PersonalRecaps().of`, `PersonalRecap`, `PersonalRecapDto`, `getMyRecap`; `chaptersOf`, `Story`. UI: "Your evening".
_Avoid_: wrapped, poster

## Profile pictures

**Profile picture**:
The picture a user shows: the newest entry of their picture history.
Kept without its metadata. Responses carry its address (`/api/pictures/<key>`), never the picture itself.
Code: `User.picture_key`, `picture_url`, `ProfilePictureDto`.

**Picture history**:
Every picture a user has had, uploaded or generated, each with the level it belongs to.
Code: `ProfilePictureHistory`, `getProfilePictureHistory`. UI: "Profile Picture History".

**Generated picture**:
A picture drawn by the image model, either for a level (from the generation candidate) or from a
free prompt, and added to the history. Without an image model (no `GOOGLE_GENAI_API_KEY`) the
server can't generate any: it says so (`getImageGeneration`) and answers generation with a 503.
Code: `ProfilePictures.generate_for_level` / `generate_from_prompt`, `ImageGenerator`.

**Generation candidate**:
The picture of a user's history that the next level picture is drawn from; their first picture
until they choose another.
Code: `ProfilePictureHistory.is_candidate`, `setCandidatePicture`. UI: "Generation Candidate".
