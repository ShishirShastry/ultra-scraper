/**
 * The words that emails and messages are made from, by kind of business. {name}, {place} and {site} are filled in.
 * Nothing here claims a visit, a result or a client, because that would not be true.
 */
export interface Words { subjects: string[]; openers: string[]; site: string[]; social: string[]; better: string[] }

export const WORDS: [kinds: RegExp, words: Words][] = [
  [/bakery|dessert|cafe|coffee|ice_cream|tea_/, {
    subjects: ['{name} deserves to be found before the first coffee', 'The 8 am search {name} should win', 'Someone near {place} wants cake right now'],
    openers: ['At 8 in the morning, a phone in {place} is being asked one question: who is open, and is the coffee good?', 'People choose a cafe with their eyes long before their first sip.', 'Every birthday in {place} starts with a slightly panicked search for a cake.'],
    site: ['One page would do it: today’s counter, your hours, and a button that opens the way to your door.', 'Picture a page that smells of fresh bread: six photos, a short menu, and “order for tomorrow”.'],
    social: ['Your counter changes daily, which makes it a ready-made Instagram page: one photo each morning, before the first tray is empty.', 'One short clip a day of something coming out of the oven would do more than any poster.'],
    better: ['A “save me one” button for the bake that always runs out would give regulars a reason to visit your page every morning.'],
  }],
  [/restaurant|bar$|pub|gastropub|eatery|food|diner|brewery/, {
    subjects: ['Where is {place} eating tonight?', 'Table for four, {name}?', 'The group chat has not picked {name} yet'],
    openers: ['Right now, a group chat in {place} is on its 43rd message about where to eat tonight.', 'Hungry people are not patient people. They pick the first menu that opens.', 'Friday, 7:40 pm. Four friends, one phone, and nobody can decide.'],
    site: ['A menu that opens in a second, with a button to call and one for directions, ends that debate in your favour.', 'One honest page would be enough: the menu, three photos that make people hungry, and “book a table”.'],
    social: ['Your kitchen makes the best kind of content there is, several times an hour. It only needs a phone and a place to go.', 'One dish, one short clip, twice a week. That is the whole plan, and it travels well in group chats.'],
    better: ['A “tonight” page with today’s specials and one booking button would turn lookers into a table for four.'],
  }],
  [/gym|fitness|yoga|sport|martial|pilates|swim/, {
    subjects: ['The Monday people are coming, {name}', 'Someone in {place} just said “from Monday”', '{name} versus the snooze button'],
    openers: ['Every Sunday night, someone in {place} promises to start on Monday, and then looks for a gym.', 'The hardest rep is the first visit. Most people do that one on their phone.', 'Nobody asks a gym “how heavy are your plates?”. They ask “will I feel out of place?”'],
    site: ['A page with your timings, prices and a “try one class” button catches them before the snooze button does.', 'Three things would do it: a one-minute look around, the timetable, and a trial booking.'],
    social: ['Real members, real progress, thirty seconds at a time. People join the room they can already picture themselves in.', 'A weekly clip with one good tip from your trainers would show newcomers they are welcome.'],
    better: ['A trial class people can book at 11 pm, when the motivation strikes, would catch visitors who now mean to call and never do.'],
  }],
  [/dent|orthodon/, {
    subjects: ['Toothache does not wait for office hours, {name}', 'The 2 am toothache in {place}', 'A calmer way to find {name}'],
    openers: ['Toothache has terrible timing. It is usually 2 am, and the only thing awake is a phone.', 'Most people don’t look for a dentist. They look for one who won’t make them nervous.', 'Somewhere in {place}, a parent is searching for a dentist who is good with children.'],
    site: ['A calm page with your face, your hours and a “request a visit” button answers the question people are too nervous to ask by phone.', 'One reassuring page could do it: who you are, what a first visit is like, and how to book it.'],
    social: ['Short answers to the questions people are shy to ask would make you a familiar face before the first visit.'],
    better: ['Letting people ask for a visit online, at the hour the tooth starts, would save your front desk a morning of calls.'],
  }],
  [/doctor|clinic|care|medical|physio|hospital|health|optom|eyewear|vet/, {
    subjects: ['The question {place} types before it calls', 'Before they call {name}, they search', 'Is {name} open now?'],
    openers: ['Before anyone calls a clinic, they type three words: “open now near”.', 'When someone is unwell, the clearest answer wins, not the loudest one.', 'A worried parent in {place} reads fast and decides faster.'],
    site: ['A plain page with your doctors, hours and a way to ask for a visit would answer all of it in ten seconds.'],
    social: ['One short, useful health tip a week builds the kind of trust that no advertisement can buy.'],
    better: ['Online requests with a reminder message would mean fewer calls for you and fewer missed visits.'],
  }],
  [/salon|barber|beauty|spa|nail|hair|tattoo/, {
    subjects: ['Someone in {place} is showing a barber a blurry screenshot', 'The haircut starts on the phone, {name}', '{name}, before and after'],
    openers: ['Every great haircut now starts with a screenshot. It could be one of yours.', 'People in {place} pick a salon the way they pick a photo filter: by looking.', 'A wedding, an interview, a bad week. There is always a reason to book on a Tuesday night.'],
    site: ['A small gallery, clear prices and a booking button would let people say yes at midnight.'],
    social: ['You make a before-and-after several times a day. Posted once a day, that is the strongest page in the street.'],
    better: ['Letting regulars rebook the same chair, same time, in two taps would fill the quiet afternoons.'],
  }],
  [/hotel|hostel|resort|guest|lodg|homestay|bed_and/, {
    subjects: ['The guest who nearly booked {name}', 'A room with a view, and a button', 'Someone is planning a trip to {place}'],
    openers: ['Somewhere, someone has eleven tabs open and is planning a trip to {place}.', 'Travellers compare for an hour and book in a minute. That minute matters.'],
    site: ['Your own page, with real photos and a direct way to ask for a room, means a guest can come to you without a booking site in between.'],
    social: ['The view at 6 am, the breakfast, the street outside: guests book the feeling first and the room second.'],
    better: ['One clear “book with us directly” reason on the first screen would give guests something the booking sites can’t.'],
  }],
  [/school|college|tutor|coach|education|academy|preschool|montessori/, {
    subjects: ['What parents in {place} ask first', 'A first visit to {name}, from the sofa', 'The parent with 14 questions'],
    openers: ['Choosing a school is the most careful search a parent ever makes, and it happens after bedtime.', 'A parent in {place} has fourteen questions tonight and nobody to ask until morning.'],
    site: ['A page that answers the first five questions, with a “visit us” button, would let parents arrive already half decided.'],
    social: ['Small moments from the school day, shared with care and permission, tell parents more than a brochure.'],
    better: ['A short tour on the first screen and a way to pick a visiting day would turn late-night readers into visitors.'],
  }],
  [/real_estate|property|interior|architect|construct|builder|contractor/, {
    subjects: ['Someone just measured a sofa in {place}', 'The first viewing happens on a phone, {name}', '{name} and the Sunday scroll'],
    openers: ['The first viewing no longer happens at the door. It happens on a sofa, on a Sunday, with one thumb.', 'People in {place} fall for a place in about four photos.'],
    site: ['A clean page with your work, your areas and one “talk to us” button would make that Sunday scroll stop at you.'],
    social: ['One walk-through a week, filmed on a phone and well cut, would keep you in mind until the day they are ready.'],
    better: ['Sorting enquiries by budget and area the moment they arrive would mean the serious ones hear from you first.'],
  }],
  [/law|attorney|legal|account|financ|insur|consult|tax/, {
    subjects: ['The question people are afraid to ask {name}', 'Plain words win in {place}', 'Before the first meeting with {name}'],
    openers: ['People put off this kind of call for weeks, mostly because they don’t know what to ask.', 'The professional who explains it in plain words is usually the one who gets the call.'],
    site: ['A page that says in plain words what you do, for whom, and what a first talk is like would make that call much easier.'],
    social: ['One common question a week, answered in plain words, is a quiet and lasting way to be known for what you know.'],
    better: ['Three plain questions before the first meeting would save you both half an hour.'],
  }],
  [/repair|automotive|auto_|car_|mechanic|plumb|electric|clean|laundry|mover|courier/, {
    subjects: ['A strange noise in {place}', 'It broke at the worst moment. Is {name} near?', 'Something just went “clunk” near {place}'],
    openers: ['Nobody plans to need you. Something goes clunk, and ten seconds later there is a search.', 'When something breaks, people don’t compare. They call the first one who looks honest.'],
    site: ['One page with your number in big letters, the area you cover and typical prices would make you that first call.'],
    social: ['A quick before-and-after from the day’s work shows honesty better than any slogan.'],
    better: ['A “send a photo of the problem” button would let you quote faster and skip the guesswork.'],
  }],
  [/store|shop|market|boutique|jewel|pharmac|florist|furniture|electronics|grocery|gift/, {
    subjects: ['“Do they have it?” is a question {name} can answer', 'The shop window that never closes', 'Someone near {place} is looking for exactly that'],
    openers: ['The most common question about any shop is also the simplest: do they have it?', 'Your shop window closes at night. The searching doesn’t.'],
    site: ['A simple page with what you stock, your hours and a “message us” button would answer it at any hour.'],
    social: ['New arrivals, one photo each, the moment they are unpacked. Regulars love knowing first.'],
    better: ['A “keep it aside for me” button would turn an online look into a visit the same day.'],
  }],
]
export const ANY: Words = {
  subjects: ['An idea with {name} written on it', 'Ten seconds that decide it for {name}', 'What {place} sees when it looks for {name}'],
  openers: ['Most people meet a business on a phone first, and they decide in about ten seconds.', 'Good work spreads by word of mouth. Then people look it up.'],
  site: ['One clear page, with what you do, where you are and how to reach you, would make those ten seconds count.'],
  social: ['A few honest photos of your work, posted regularly, would let new people see what your regulars already know.'],
  better: ['One stronger first screen, with a single clear next step, would turn more visitors into enquiries.'],
}
export const wordsFor = (type: string, term: string): Words =>
  (WORDS.find(([k]) => k.test(type)) ?? WORDS.find(([k]) => k.test(term.toLowerCase().replace(/ /g, '_').replace(/s$/, ''))))?.[1] ?? ANY
