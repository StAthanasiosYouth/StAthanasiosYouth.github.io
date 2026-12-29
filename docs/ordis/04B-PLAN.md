# Ordis 04B: the AI ("مخ أورديس") — plan for the owner's approval

Status: step 2 BUILT, switched off (2026-12-11). Worker: worker/src/ordis/ (brains.js, public.js, admin.js), migration 0048; admin: apps-script/AdminOrdis.html («أورديس»); site: assets/ordis/chat.js. Waiting for the owner's free keys (Gemini first), then step 3.

## What the owner asked for

1. Ordis becomes a smart AI with his own character, not bound to the fixed lines.
2. You can talk to him and he answers like a person: about the site, the meeting, activities, or just jokes.
3. His comments outside the chat (pages, buttons, music…) become smarter and change too.
4. He knows the person's **first name** from their account, and their **birthday**, so on that day he says
   «أورديس والخدمة فاكرينك… كل سنة وإنت طيب».
5. He never knows or asks for the phone number or anything else.
6. **Free forever. No paid plan, ever (final).**

## The brain

- **Cloudflare Workers AI**, called from our existing Worker (no new server, no new account).
- Free daily allowance (about 10,000 "neurons" a day; exact numbers to be measured in step 3).
- **Hard counter of our own** in the database: the Worker stops calling the AI before the free allowance
  ends. So even if the Cloudflare account were ever on a paid plan, Ordis can never cost anything.
- Two brains, tried and chosen by the owner in step 3:
  - **smart** (e.g. gpt-oss-120b or Llama 3.3 70B): first choice, about 120–130 messages a day free;
  - **light** (a smaller model): used automatically when the smart one's share of the day is spent.
- When the day's allowance is spent: «دماغي سخنت النهارده 😅 تعالالي بكرة». Everything else in Ordis keeps working.

## What he knows

- **Who he is**: his personality from ORDIS-BIBLE.md (playful, Egyptian, kind, blames Mena Zakaria 😄).
- **The site**: built automatically from the site's own content each time it changes: next meeting
  (date, topic, speaker), activities and trips, competitions, service pages, sections and where things are,
  the service leader's and technical support's names. He links to the right page.
- **The person (only if signed in)**: first name and whether today is their birthday. The phone number,
  e-mail, full name and birth date itself are never sent to the AI. The birthday check is done by our
  Worker, not by the AI.
- **Where the person is now**: the page they are on, so he can answer about it.

## His rules (fixed, cannot be talked out of)

- Faith is taken seriously: no jokes on sacred things, no religious rulings or doctrine of his own; a faith
  question gets «اسأل أبونا أو أمين الخدمة» with the leader's name.
- Never asks for or keeps personal data (phone, address, passwords…); if someone writes them he says not to.
- Never invents dates, prices or rules: if it is not in the site's content he says he doesn't know and
  points to the service leader.
- Short answers (a bubble, not an essay), Egyptian Arabic, emoji in moderation.
- Calm on our-church, Holy Week and daily-bread, as today.
- Rude or harmful messages: a polite refusal, no lecture.

## What the person sees

- Tap Ordis → he still plays (as today); a small **«كلّمني»** chip appears beside him; tapping it opens a
  small chat box near him. He answers in his bubble and the box (his face changes with the answer).
- First time only: one line «اللي بتكتبه بيروح لمخ أورديس علشان يرد، ومش بنحفظ المحادثة.» with «تمام».
- **Chatting freely (owner 2026-12-11: 10 a day is far too few, people must be able to chat with him):**
  no small fixed limit; a fair share instead: the day's capacity is shared by the people who actually chat,
  with a high safety ceiling per person (about 60–100 messages) so one person cannot empty it for everyone.
  How the capacity becomes large while staying free:
  - **cheap messages**: only the piece of site knowledge the question needs is sent (not all of it), only the
    last few turns of the conversation, short replies (a bubble). This makes one message several times cheaper.
  - **the right brain for the job**: everyday chatting and jokes go to a fast light brain; questions about the
    site, booking, faith-rules cases go to the smart one.
  - **a second free brain as reserve**: Groq's free tier (no card, our own key) is used when Cloudflare's day is
    spent; only providers that do not train on our users' messages are allowed (checked before use).
  - Expected (measured in step 3): thousands of messages a day in total, so for 60 people roughly 50+ each.
- Conversations are **not saved** anywhere; only a counter of how many messages were used.

## Smarter comments outside the chat

- Calling the AI for every comment would spend the free allowance in minutes, so:
- **Every morning** (the Worker's existing daily timer) the smart brain writes a fresh set of lines for the day:
  the season, the day's saint/occasion, the coming meeting and activities, new things on the site, in his character.
  One request a day; everyone sees the new lines all day, mixed with the current ones.
- The rules from Stage 04A stay (play ≠ hymn, calm corners, dance on music only).
- **Name**: signed-in people are greeted by first name now and then («أهلًا يا مينا!»).
- **Birthday**: on the day, once, a special greeting with sparkles: «أورديس والخدمة فاكرينك يا {name}… كل سنة وإنت طيب 🎂».
  This part needs no AI and works even when the day's allowance is spent.

## Things that change elsewhere (Definition of Done)

- The home tour's Ordis step says «وعمره ما بيقرا اللي بتكتبه»: it becomes true only outside the chat; the
  step is rewritten to introduce «كلّمني».
- Section guides that mention Ordis, the privacy page (a short paragraph about the chat and Cloudflare AI),
  docs/ordis/ORDIS.md.
- No admin change planned; if one is added (e.g. a switch), its tutorial films are updated too.

## Owner 2026-12-11: smart, no practical limit, free, no storage

- **No model is ever downloaded or stored by us.** Every brain runs on its provider's servers; we only send the
  question over the internet and get the answer. Our R2 / server space is not touched (0 GB).
- No provider gives unlimited free use, so Ordis uses a **chain of free providers**, the smart model first in each,
  moving to the next when one's day is spent: Gemini (free tier, 18+ accounts) → Groq (free tier) → Cerebras (free tier) → Cloudflare Workers AI →
  a light model → «تعالالي بكرة». Same personality and rules whichever answers.
- Smart open models offered free by these providers: gpt-oss-120b, Llama 3.3 70B, Qwen 3 (exact list and daily
  limits checked in step 3).
- Owner 2026-12-11: providers that may use messages to improve their models are **acceptable**, so
  **Google Gemini's free tier is in** (strongest Egyptian Arabic of the free options). The privacy page says
  plainly that chat messages go to these AI providers and may be used to improve their services.
- Gemini's API terms do not allow apps used by people under 18 (to be re-checked in step 3). The youth accounts
  are 18–30 and the Worker knows the age, so Gemini answers only signed-in people aged 18+; visitors and
  anyone younger get the other providers. (Owner 2026-12-11: nobody under 18 uses the site; the 18+ check stays
  only as a safety net on accounts.)
- **Never set up billing in Google AI Studio**: a project without billing stays on the free tier and cannot be
  charged; Google itself rejects requests past the day's limit. Rate limits are per project and reset at midnight
  Pacific time. The exact free models and daily numbers are read from AI Studio's rate-limit page in step 3.
- Each provider needs only a free account and a key (no card); the owner creates the accounts, Claude never does.

## Owner additions 2026-12-11 (approved: «نفذ»)

1. **Ordis corner in the admin (most important)**: one page to see how things are: the AI switch (on/off),
   which brain answers now, today's messages per brain and how much of each free day is left, how many people
   chatted, errors and the last time each brain failed, and the brain order. Numbers only: no conversation text.
2. **The conversation continues**: within one open chat he remembers the last few turns («طب سعرها كام؟» after a
   trip question means that trip). Kept only in the visitor's own tab; nothing stored on the server.
3. **Natural use of the name**: now and then (greeting, a warm moment), never in every reply.

## Capacity check (step 3)

The numbers above are estimates from public prices; step 3 measures the real cost of one message on each brain
and writes the real daily capacity here before anything opens.

## Steps (each ends with a check, nothing opens without the owner)

1. **Owner approves this plan.**
2. **Build, switched off** (`ORDIS_AI=0`): the Worker route, the counter, the site's knowledge, the chat box,
   name + birthday. Visible only to the owner with a secret link.
   Done when: the owner can chat with Ordis on the live site and nobody else sees the chip.
3. **Try the brains**: the same 30 real questions (meeting, booking, points, jokes, faith, rude, personal data)
   to each brain; the owner picks the one whose Egyptian and humour he likes. Measure the real cost per message.
   Done when: the owner picked a brain and the daily numbers are written here.
4. **Owner test**: he uses it for a few days; every answer he doesn't like is fixed in the rules or the knowledge.
   Done when: the owner says it's good.
5. **Guides, tour, privacy** updated; then **open for everyone** on the owner's word (`ORDIS_AI=1`).
   Done when: live for all, quota watched for the first week.

## Expectations, honestly

- He will be smart, funny and know the site well. In Egyptian dialect a free model is good but not
  ChatGPT-level; step 3 is there to pick the best one.
- On a very busy day the smart brain may switch to the light one or rest until tomorrow.
- He knows only what the site says; if something is not on the site he will not know it.

## 2026-12-11 — owner's round: more access, memory, look

- **What he knows about the person (signed in):** points in the active season, coming bookings (event, date, status, amount left), the latest 3 competition results, store orders. Read fresh for each message (worker/src/ordis/mine.js), never stored. Never the phone, e-mail, full name, birth date or address.
- **Today's «خبزنا اليومي»:** the verse, its reference, a part of the meditation and the day's question, the same pick the person sees (their account's seed, else the tab's `bread.seed`). Only when BREAD_MODULE=1.
- **Cards in the chat:** the brain writes ⟦card:bread|points|booking|meeting⟧; the server turns them into card data; the tab draws them with a button. The meeting card on the home page scrolls to the meeting card there instead of leaving.
- **Times:** the meeting's time is said the Egyptian way («8 بالليل»); the knowledge is read from the published site at most 5 minutes old, so a changed time is known within 5 minutes of publishing.
- **Memory:** the talk is kept on the device (localStorage `ordis-chat-v2`) after closing; after 7 hours in a row closed (or away from the site) it is erased. Each message sends the last 20 turns plus a short line of the person's earlier lines. 🗑 in the header wipes it (two taps).
- **Look:** opens out of Ordis and shrinks back into him; messages slide in; typing dots; a send-arrow flight; rotating notices (he can be wrong, no personal data, 7 hours, faith questions to the servants); «تم برمجة الذكاء الاصطناعي ده بواسطة مينا زكريا».
- Still before opening for everyone: tour step «جولة في الصفحة» Ordis text, the section guides, the privacy page.

## 2026-12-29 — the talks

The «nothing stored on the server» lines above are the first design. Since this date the talks are kept for a limited
time, with a notice in the chat and in the privacy page: see ORDIS.md, «The talks are kept for safety».
