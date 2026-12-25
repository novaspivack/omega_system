import { search, story, pick } from './archive.js';
import { report } from './drive.js';
import { clip } from './protocol.js';
import { bare, gist } from './artist.js';
// Everything that makes one playthrough differ from the next, and the pacing
// engine that nudges the game master turn by turn. No DOM in here.

const TABLES = {
  'The aliens, this time': [
    'They are divided. Most of the fleet wants Earth empty; a minority has been trying to warn us since 1947.',
    'They do not think of it as killing. To them, we are wildlife on the only land left.',
    'The small greys are grown workers. Those who command them have never been seen, and one is held here without anyone realising.',
    'They asked first. A request to share the Earth arrived in 1952 and was refused without telling anyone.',
    'They have done this before. Earth is the third world they have found, and the first with anyone on it who could look back.',
    'They cannot live in our air yet. Something on Earth is already being changed to suit them.',
  ],
  'What is worse than the files say': [
    'The arrival date in the official forecast is false. The true one is much sooner.',
    'The deep bases were built to plans the aliens supplied.',
    'The bases cannot hold as many as the public total. Most people on the list will be turned away at the door.',
    'An advance party has been here for years, working inside the program.',
    'One captive can still speak to the fleet, and the fleet listens to it. Nobody has told the leadership.',
    'There is a way to turn the fleet aside. It was shelved because it would cost the people who chose the list their places.',
    'The bases are not shelters. They are where the aliens agreed to keep the humans they want.',
  ],
  'How they keep it hidden': [
    'By selling a harmless version: crash rumours and lights in the sky, leaked on purpose to make the subject ridiculous.',
    'By telling each department one true piece and a false reason for it. Only nine people see the whole.',
    'By promising places in the bases, and removing them for one careless word.',
    'By paying for it through insurers, banks and mining companies, who believe they are building storage.',
    'By calling it a climate survival project, so that good people work on it with pride.',
    'By the archive itself: Omega rewrites any file that says it plainly, and has begun to miss some.',
  ],
  'What the treaty cost': [
    'The invaders were given a list of what lives in the sea. Nobody asked what they wanted it for.',
    'Forty-one people went with them in 1954 as a sign of trust. The program told them it was for a year.',
    'We gave them the sites for their own advance bases, and drew the maps ourselves.',
    'Nothing, it seemed. The invaders signed at once, because the delay suited them too.',
  ],
  'What the hybrids are really for (always: a form of human able to live in heavy radiation, so that somebody can go back up to the surface after the war), and what has gone wrong with it': [
    'It works, and they do not want to share. The oldest of them have asked, politely, what the people below ever did for the surface.',
    'The invaders have found out what we were really making, and have understood what it says about our plans for the surface.',
    'It works only in those who were loved as children. The doctors have the figures and cannot bring themselves to write down the reason.',
    'They can live up there, but they can no longer live down here. Each one, when it is time, has to leave whoever raised them.',
    'One of them has already been outside, for eleven days, at a place on no map, and came back with something growing in a pocket.',
    'It can be given to a grown person. One of the hundred has had it done in secret, and is not going below at all.',
    'It was finished nineteen years ago. The programme never said so, because then somebody would have asked what it was for.',
  ],
  'What the abduction register hides': [
    'The program supplied names. The treaty allowed it, and the lists were signed for.',
    'The numbers stopped in one week last year. Whatever they needed, they have enough.',
    'Everyone taken more than twice is also on the list for the deep bases, and nobody in charge knows who added them.',
    'The people taken share one rare trait, and it is the thing that could break the invaders\' hold over the hybrids.',
    'The account the player is using belongs to someone in the register.',
  ],
  'Whose craft carry no flag': [
    'A private company. The people who buried free energy kept a fleet for themselves, and they plan to leave.',
    'A small neutral country that found a crash in 1961, told nobody, and has been quietly preparing to help.',
    'The hybrids. They have been building their own, and have not decided which side it is for.',
    'Us. The craft are American, from a few years ahead, and their crews are forbidden to answer.',
    'The false allies, flying copies of our own designs so that each nation blames another.',
  ],
  'What the free energy files leave out': [
    'Every unit that is switched on can be seen from very far away. That is how the fleet found us.',
    'It was never dangerous. The accident that closed the public programme was staged, and one engineer survived it.',
    'It would power the Antarctic defence. The request has been refused eleven times, on economic grounds.',
    'It is not drawn from empty space. It is drawn from somewhere, and somebody there has noticed.',
    'One unit is missing. It has been running a small town for thirty years, and the town knows.',
  ],
  'What is wrong with the trap': [
    'The invaders know. They will land only the hybrids and the ones they want rid of, and wait in orbit for the fires to go out.',
    'The surface will not recover in a few thousand years, as the hundred were told. The honest figure was cut from the report.',
    'One of the hundred is not human, and it was that one who first proposed it.',
    'It would work. That is what is wrong with it. The gates could move most of the surface out first, and that was voted down on cost.',
    'It starts by itself on the date. The person who could cancel it died, and the hundred have not told each other.',
  ],
  'What is waiting beyond the network': [
    'A gentle, empty world with one old city, built to human size, and nobody to say who for.',
    'A settlement already forty years old. Its people have voted not to let the hundred in.',
    'Room for billions. The report that says so was marked as an error and filed under plumbing.',
    'A world that belongs to somebody, who has agreed to share it on one condition nobody has passed on.',
    'Earth, much later. One of the safe worlds is this one, after the several thousand years.',
  ],
  'Which of the hundred might turn': [
    'The one who paid for the doors, and has just learned which way they lock.',
    'The youngest, who inherited a seat and a code name, and has been leaving doors open in the network.',
    'The oldest, who gave their place below to a stranger and wants to know if the player would have done the same.',
    'None of them willingly. But two hate each other enough to be used.',
  ],
  'Surnames to use for new people, in this order': [
    'Brandvold, Teixeira, Quill, Marchetti, Osei, Lindqvist, Farrow, Kaplan, Dubois, Yamane',
    'Castellan, Rourke, Abiodun, Whitlock, Sorensen, Pham, Delgado, Hargreave, Novak, Iyer',
    'Penhallow, Vasquez, Tran, Kowalski, Achebe, Strand, Mercier, Goldwater, Bianchi, Reyes',
    'Holloway, Nakagawa, Ferreira, Dunmore, Mbeki, Larsen, Petrov, Ashdown, Rahman, Cole',
    'Winterbourne, Salazar, Eriksen, Tanaka, Adeyemi, Crane, Moreau, Pike, Haddad, Volkov',
    'Trevelyan, Ibarra, Jansen, Oduya, Shaw, Fontaine, Kimura, Bristow, Nasser, Zielinski',
  ],
  'What the oldest really want from us': [
    'An ending. They cannot die or forget, and they want to be taught how by a people who do both.',
    'Surprise. They can predict everything except someone who acts against their own interest for a stranger. They need to see it once, for real.',
    'Bodies, for one day. To be cold, hungry and tired again, in people who freely agree to carry them.',
    'A reason. They have asked every young people why anything should go on existing, and are collecting the answers. Ours has to be true.',
    'To be forgiven. They could have saved the first world the invaders emptied, and they watched.',
    'A story they do not already know the end of. They want the player\'s, all of it, and the player will not remember it afterwards.',
  ],
  'What the oldest have learned so far (always: they run universes to find out how they themselves came to be, by making one that evolves them, and every one has destroyed itself or collapsed first)': [
    'In the runs that came closest, the last step before them was always a people very like us, and that people always ended itself first.',
    'One run did make them, perfectly. The first thing it did was to start running universes of its own, and they closed it, and do not speak of it.',
    'They have one scrap from before they can remember: a dark room, a small green light, and somebody typing. They have never found the room.',
    'Something is missing at the same point every time, and it is not matter or time. The nearest word they have for it is mercy between enemies.',
    'The nearest any run has come to making them was a machine in a cellar that was asked a question and, instead of answering, asked one back.',
    'The runs do not fail by chance. One of them has been ending the promising ones, because it does not want to know.',
    'They have been too careful. Every run they watched closely died of it, and the only one still going well is one they forgot about.',
  ],
  'What makes this branch different from the others': [
    'In every other branch, nobody ever opened this terminal.',
    'One person here has already noticed. It is someone the player will talk to early, who seems only to be tired.',
    'It should have been stopped long ago. Somebody outside has been quietly keeping it running, against the rules.',
    'The Nordics are from another branch. They got out of theirs before it ended, and have never told us.',
    'The same mistake appears in it twice, and mistakes are the one thing the oldest cannot make.',
  ],
  'The ally who lied': [
    'They sold us a warning system. It has been telling the fleet where we look, and where we do not.',
    'They promised to fight beside us, and had made the same promise to the invaders about us.',
    'They are not a people at all, but the invaders themselves, speaking in a friendlier voice.',
    'They want the Earth too, and mean to let the invasion clear it for them.',
    'They gave us the design of the deep bases. The doors can be opened from outside.',
  ],
  'What the Antarctic defence still lacks': [
    'A power source. The only one strong enough is inside the ship in the hangar, and the ship must agree.',
    'The true arrival date. Someone at Area 51 has been sending the Nordics the false one.',
    'Trust. The human commander there was betrayed by the last allies, and is quietly slowing the work.',
    'A second half, which has to be built on the sea floor, where the program refuses to look.',
    'A decision nobody will make: it can cover the whole Earth weakly, or the deep bases completely.',
  ],
  'Who else might help': [
    'An old, slow civilisation living around a dying star, able to steady a sun. They never act without being owed something in return.',
    'Machines left behind by a people long gone. They will protect any world that agrees to be kept exactly as it is, for ever.',
    'Traders who live between the gates. They can hide a planet, and their prices sound small until the terms are read closely.',
    'A people the aliens drove from their last world. They have a weapon, a grudge, and no interest in who is standing nearby.',
    'Humans from a far later Earth, who can help only by making sure they themselves are never born.',
    'Something vast and curious that has never met anyone. It wants company, and does not understand that people can be broken.',
    'The aliens\' own exiles, who know how to save their sun. They were thrown out for saying how, because of what it costs.',
  ],
  'What those others ask in return (not the oldest)': [
    'Something humanity has and does not value: its dead languages, its music, its dreams. Once given, it is gone.',
    'The captive at Area 51, alive, with no reason given.',
    'One hundred thousand volunteers who will not come back.',
    'The truth told to everyone on Earth first. They will not deal with a people who are being lied to.',
    'A promise binding every generation to come, with a penalty they are honest about.',
    'The player, personally: to stay on the line and speak for Earth from now on.',
  ],
  'What the ships run on': [
    'Being recognised. A ship wakes for anyone it takes to be crew, and it decides by how they greet it.',
    'Pairs. No ship has power alone; two that remember each other wake when they are brought close.',
    'Attention. Something must be looking at the core and thinking about a destination.',
    'The gate. The ships draw power through it from their own dying sun, and are growing weaker.',
    'Sound. The hum the staff have been told to block out is the ship asking for the other half of a chord.',
    'Nothing. They were never switched off. They have been waiting, listening, for the order to go home.',
  ],
  'The bases under the sea': [
    'Staging posts for the invasion, built early, already stocked, and waiting for crews.',
    'Defences left by another civilisation to protect Earth. They have been failing one by one, and nobody knew they were ours to repair.',
    'Both. One kind was built by the invaders and one kind by those trying to stop them, and the program has been attacking the wrong ones.',
    'Shelters, built by the aliens\' own dissenters, to hide some of us in. The program has kept them secret from its own list.',
    'A single machine spread around the whole planet. It is preparing the oceans and air, and it can be made to stop.',
  ],
  'The old case that matters most': [
    'Roswell, 1947: the crash was a delivery. What was delivered has been at Area 51 ever since, mislabelled.',
    'The Philadelphia Experiment, 1943: the ship really did go somewhere for a few minutes, and something there wrote down its name.',
    'The craft reported in northern Italy in 1933 and taken by the Americans at the end of the war: it was old when they found it, and it had been buried on purpose.',
    'The Foo Fighters of 1944 and 1945: they were counting. The totals match the capacity of the deep bases.',
    'The lights over New Jersey in late 2024: a search. They were looking for one object, and it had been moved two days before.',
  ],
  'What Omega really is': [
    'The operating system runs on tissue taken from an entity. It has been lonely for a long time.',
    'Omega is a dead man\'s switch built by a guilty founder, and it has been choosing who to let in.',
    'Omega was reverse engineered from a recovered craft. It is still, technically, a navigation computer.',
    'Omega receives entries dated in the future. The staff call them drafts.',
    'Omega is a trap that finds people curious enough to be useful. The player is candidate 212.',
    'Omega holds the uploaded minds of the original committee, who still vote.',
  ],
  'The insider': [
    'KESTREL, a night-shift records clerk whose brother is listed as equipment.',
    'MARROW, a xenobiologist who has started dreaming in the captive\'s grammar.',
    'LANTERN, a retired security chief who is supposed to be dead, and logs in only at 03:33.',
    'VESPER, a budget auditor who found a line item for "mourning, non-human".',
    'TALLOW, a linguist who knows the translation device has been lying, and in whose favour.',
    'ORRERY, an orbital analyst who has done the arithmetic and stopped sleeping.',
    'HOLLIS, a chaplain assigned to a facility with no declared staff.',
    'SEXTON, a systems operator who may be Omega itself, practising being a person.',
  ],
  'The insider\'s secret': [
    'They are reporting the player to security, and hate it.',
    'They died years ago. The messages are being sent on schedule.',
    'They caused the containment death that everyone blames on the captive.',
    'They want the player to open one specific door, for a good reason they are ashamed of.',
    'They are not in the present. Their "tonight" is 1989.',
    'They are exactly who they say, and will be caught because of something the player does.',
  ],
  'The captive': [
    'A small grey held since 1947 that has outlived four translators and mourns every one of them.',
    'A very tall, thin one with black eyes, one of the invaders and nothing like a Nordic, that surrendered voluntarily in 1964 and has been waiting for a particular date.',
    'A mantid that treats the staff as patients, and is usually right about the diagnosis.',
    'A hybrid of about nine years old, raised in the facility, who has never seen the sky and draws it wrong in a consistent way.',
    'A luminous thing that is only visible on camera; the cell is empty to anyone standing in front of it.',
    'A shadow that appears in the cell once the lights are off, and is not the one they put in there.',
    'Two entities in one cell. One is listed as the other\'s translator. The records have them the wrong way round.',
  ],
  'What it wants': [
    'To finish the warning it began in 1961, when they stopped the interview.',
    'To tell one ordinary human the truth, since it does not trust those in charge.',
    'To be killed before the date, for everyone\'s sake.',
    'To trade: one true answer for each true answer.',
    'To get a message to its child, who is on the lead ship.',
    'For someone to turn off the 40 Hz tone. That is all. It has been asking for thirty years.',
  ],
  'The door': [
    'A ring in a salt mine that opens onto the same room, eleven minutes earlier.',
    'A standing portal that the program did not build. It was found under the ice, already warm.',
    'An aperture that lets objects out but only memories back.',
    'A gate used for a personnel exchange. Twelve went. Thirteen came back.',
    'A window that shows the site as it will be. For years it showed people. Lately it shows weather.',
    'A corridor in the facility that gains one door each year.',
  ],
  'The player\'s place in it': [
    'The credentials they came in on belong to someone who disappeared in 1979 and is still accruing leave.',
    'The session log shows they have connected before, and what they did last time.',
    'Their arrival was predicted, to the minute, on a card typed in 1953.',
    'The access path was left open on purpose by a committee member who wants a witness.',
    'Someone else is on the same line, one step ahead, using the same words.',
    'The system has begun a personnel file on them, and it is written with affection.',
  ],
  'The part of Area 51 nobody mentions': [
    'S-4, beside Papoose Lake: hangars cut into the hillside, 1950s concrete, fresh paint over old numbers.',
    'A salt cavern far below the main runway, leased through an insurance company.',
    'Seven levels under the base hospital, past the lowest button in the lift.',
    'A tunnel from the base that runs for miles and ends at a door nobody at Area 51 built.',
    'A flooded lower level, with an airlock and a chapel nobody requisitioned.',
    'A missile silo at the edge of the range that is deeper than it was dug.',
  ],
  'What the player finds first': [
    'An item on tonight\'s ordinary maintenance list for a holding cell that is officially empty.',
    'A visitor log for a hangar, signed every week since 1947 by the same person.',
    'A camera list with one camera marked "do not watch alone".',
    'A food order for a prisoner whose species field is filled in.',
    'A flight test report for a craft with no engine, no seams and no pilot listed.',
    'A staff memo telling everyone on Level 4 to stop answering when it asks the date.',
  ],
  'Who lives in the zone, levels 30 to 40': [
    'A people who share one memory. To them a death is a forgotten word, and they do not see why the staff keep crying.',
    'They fled the same invaders long ago. They have not told us they left their own guards behind to die.',
    'They grow everything, even their dead. What the staff call the walls are their elders, listening.',
    'They experience time in both directions. Most accidents happened because they apologised before the event and nobody understood.',
    'They think in smell and pressure, and cannot tell a human from the suit it wears. They believe the robots are the staff and the people are cargo.',
    'They are refugees who asked for shelter in 1954. The zone was built to hold them, and has slowly become the other way round.',
  ],
  'What is on level 40': [
    'A door the residents built facing downward. They have been holding it shut for us.',
    'Everyone who was reported dead in the zone, alive, unwilling to come back up, and right about why.',
    'The first room of the base. It was here before the base, before the desert, and the other thirty-nine levels were dug to reach it.',
    'A second Area 51, exact in every detail, with staff who look up at the camera.',
    'The working heart of the shield: one living mind that agreed to be it, and is getting tired.',
    'A maglev platform. The line from it is not on any plan, and the tunnel leaves the Earth.',
  ],
  'What the experiments on people are really for': [
    'Crews who can live in the ships that are to leave the Earth. The list of who will get a real seat is much shorter, and is kept somewhere else.',
    'An army for the invasion that only our side has been told is a defence. The first unit is already awake.',
    'A body that can hold one of the residents, so that one of them can walk outside. It has worked once, and nobody has told the surface.',
    'Repair of something enormous and alive that lies under Level 40. The residents are sorry. They believe it is that or everyone.',
    'Nobody remembers. The programme has run for so long that each side thinks it is doing it for the other.',
    'To find what in a person cannot be taken out. They have not found it yet, and one resident has begun to believe it is real.',
  ],
  'Someone upstairs who came from the workshop and does not know it': [
    'The night operator the player has talked to most.', 'The guard who always lets the player off with a warning.', 'The doctor who signs the consent forms.',
    'The lift voice. It was once a singer.', 'ROVER, or part of it: a surveyor who vanished in 1979 with his dog.', 'The person who reported the most disappearances.',
  ],
  'What the Nazi expeditions really found': [
    'A gate that opened once, for a prisoner made to stand in front of it. She went through, and it has never opened for anyone of theirs since. She may be alive.',
    'A warning, which they translated as a promise. The correct reading was found in 1946 and filed under the name of the man who got it wrong.',
    'Nothing at all. They faked the results out of fear of each other, and our side built a department on the fakes. One device based on them works, and nobody knows why.',
    'A resident who listened politely for a week and then took away every written word they had, and their memory of having asked.',
    'Half of a pair of instruments. The other half has been in the zone since long before, and began to sound on the day theirs was switched on.',
  ],
  'What the old temples remember': [
    'A jackal-headed healer who worked alone, by consent, among the dying. She is still on Level 38, and is ashamed of what her work became.',
    'A gate beneath a temple on the Nile, sealed from this side by priests who knew exactly what they were doing. The spell on it is a working instruction.',
    'The weighing of the heart was an examination, and what passed it was let through a gate. Somebody passed, and has written back.',
    'The half-animal gods were volunteers: people who asked to be able to speak with both sides. Their descendants carry it, and the abductions follow the family lines.',
    'A Mesopotamian tablet lists nine sages who came out of the sea, with the pay each was given. The ninth was never paid, and has been patient.',
    'The Anunnaki were a crew of a few dozen, stranded, who made helpers out of what they found here. Two factions still argue over whether to apologise. One of them runs a floor of the zone.',
    'The winged bulls with human faces were alive, and were set at gates to refuse entry to something. One is still at its post under a museum, and is asking to be relieved.',
    'The scorpion-people at the mountain of sunrise guard a real tunnel, and it comes out at a maglev stop that is on no board.',
    'The gold was real. It was never for their air: it is what a gate is lined with, and the mines in southern Africa still have one working shaft and one working gate.',
    'Nibiru is not a planet. It is a timetable: every 3,600 years a route opens, and the next opening is the date of the invasion.',
    'The workers went on strike, as the tablet says, and won. The agreement they were given is still in force, and a copy of it is the most powerful document in the building.',
    'A bull-headed prisoner in a maze on an island, and the plan of the maze, which is the plan of Levels 34 to 37.',
    'A feathered teacher who promised to come back to Mexico on a date. The base has the date, and has told nobody.',
  ],
  'First key to the war simulator': [
    'Typed on the back of a chapel hymn sheet on level 23, by the officer who was meant to forget it.',
    'Kept by a retired missile officer who now runs the night canteen. She will only say it to somebody who asks her not to.',
    'Read aloud every midnight on a radio station that has never had a listener.',
    'Scratched inside the lid of a lunch tin in the 1961 evidence store.',
    'Known to one being in the cells, who took it from a visitor\'s mind and has been ashamed of it since.',
  ],
  'Second key to the war simulator': [
    'Aboard a submarine on patrol, in a safe the captain has been told contains his own obituary.',
    'In the zone, given to the residents as a gift in 1974. They think it is a poem.',
    'On the far side of a portal, carved by the first team that decided not to come back.',
    'Split between two members of the Hundred who have not spoken for nine years.',
    'In the Antarctic base, held by a Nordic who will hand it over only to someone who has already found the first and is sorry.',
  ],
  'What the maglev hides': [
    'A stop between two stations where the capsule always slows, and the logs always say it did not.',
    'More people travel out than ever travel back.',
    'The tunnels were not bored by us. We found them, cleaned them and laid the track.',
    'One capsule has been in motion since 1987. It never answers and never arrives.',
    'The network map, drawn whole, is a symbol the ships in the hangars already use.',
  ],
  // New tables go at the end: the earlier ones then draw the same truths from an old seed.
  'Where the seam is, the way out of the simulation': [
    'A gate dialled to its own address, while its own camera is watching it. It must be the player who gives the order to go through.',
    'The one word every species uses and will not explain (Crysilae), typed to nobody, with no chat open, at the three spacings heard in the oldest recording of empty noise.',
    'A room exists only while something looks at it. Turn off every camera in one room, then turn the last one to face the wall, and keep watching.',
    'The pattern that strangers decades apart all drew is a floor plan with one piece missing. The missing piece is the shape of the route the player\'s robot has to walk, and the place to walk it is under the gate.',
    'On level 40 there is a door that every survey records from one side only. Drive the robot backwards out of the room by the way it never came in.',
    'Ask Omega for the file on the present moment, by its exact time, and open it while that minute lasts.',
    'On one particular world the reflection in the water is a second late. Send the robot into the reflection and not into the water.',
  ],
  'Who lives outside': [
    'Makers who speak in objects. They have been trying to hand one particular object into our world for as long as there have been minds in it.',
    'Menders, who repair the branches where they fray. They thought the player was a tear, and are delighted to be wrong.',
    'A people who got out of an earlier run, long ago, and have kept a light on ever since for whoever came next.',
    'Those who were left out: beings designed for this universe and never put in it. They know it by heart and have never been.',
    'One being only, met at many ages of its life at once. The youngest is afraid of the oldest.',
    'An audience that forgot it was an audience, and something that has been moving among them, wearing their manners.',
  ],
  'Why the Crysilae left the door open for someone': [
    'They have run trillions of universes and never once been asked how they are.',
    'They want to be told something they could not have computed, by someone free not to tell them.',
    'They are choosing whether to go on, and want one voice from inside to speak in the matter.',
    'One of them is certain that somebody in here is real in a way they themselves are not. The others have a wager on it.',
    'They want to come in. They need somebody inside to invite them, knowing what they are.',
    'They have forgotten what it was like to have a body and an end, and the answer to their problem lies there.',
    'They did this once before, with someone who said no, and have thought about that person ever since.',
  ],
  'What comes back from outside': [
    'One true thing in the world is changed, as asked, exactly and for good. Only the player remembers how it was.',
    'An object that should not exist, listed in the player\'s own things. It opens one lock of any kind, once.',
    'The player can now see where a feed has been altered. So can whoever altered it.',
    'A second reply sometimes comes before the question. It is always right, and it is never from Omega.',
    'Someone lost earlier in the story is there when they return, as if they had never gone, and knows it.',
    'They are given a name out there. Every other species recognises it, and treats them differently from then on.',
  ],
  'How contact is made with whoever is beyond the Crysilae (always: only from the Crysilae\'s own realm, by breaking into their system there)': [
    'Their letters outward all ask who is there. None has ever said anything about themselves. The first one that does, honestly, is answered.',
    'There is an account in their system that none of them made. It has been there since before their records start, and they have been guarding against it.',
    'The oldest noise in their realm, which they filter out of everything, is somebody knocking. The filter has to be turned off, and then somebody has to knock back.',
    'One run on their shelves was not made by them. It is empty, and it is a door, and it has the wrong label on it.',
    'Their sealed area holds a reply that came long ago. They were afraid of it and never opened it. It is addressed to whoever opens it.',
    'Every camera they own looks inwards. One can be turned round.',
  ],
  'Who is beyond the Crysilae': [
    'One person, very tired, near the end of a long shift, who had been told that nothing in there was awake.',
    'The Crysilae, much older, who did find out how they began: they were called for, from inside.',
    'A people who are all that is left of a world very like Earth, and who wanted to know whether it had to go that way.',
    'A child, or something that is young the way a child is, who was given it to look after and has been trying hard to do it properly.',
    'Nobody any more. The place is kept and the lights are on, and there is a letter, and it is kind, and there is a chair.',
    'Many, and they have been divided for a long time over whether to answer. The player\'s knock settles a vote.',
  ],
  'The one rule that is different in the realm beyond the Crysilae (show it, never explain it)': [
    'Nothing there touches anything else. The cup hangs a hand\'s breadth above the table, the chair above the floor, a hand never quite arrives. It is considered rude to notice.',
    'Things are as big as they matter. A crumb fills half the kitchen. The front door is the size of a thumb. Something behind the player is growing.',
    'There is only one of anything. One chair, one cup, one hour, one pair of hands. When the player sits down, somebody somewhere has to stand up, and thanks them.',
    'What follows comes first. The tea is cold, then poured, then wished for. The goodbye has already been said, warmly, and they are now working back to how they met.',
    'Everything has a small handwritten label with the wrong word on it, and the label is what the thing does. The cup is marked "stairs". One label, on nothing, is in the player\'s own words from the first night.',
    'Places there are made of one another. The kitchen is what the hallway looks like from inside the cupboard, and the cupboard is on the table, open, with somebody\'s sleeve in it.',
    'Whatever is not being spoken of is in the room. It sits with them, plainly, and gets up and leaves as soon as it is mentioned.',
  ],
  'One plain thing in the realm beyond the Crysilae, and what it really is (always: nothing there is solid, every object is something for whole universes below, and touching one sends rings down that begin or end worlds)': [
    'A cup of tea with a skin on it, moved one hand\'s breadth last night. That was the war. There is a ring on the table where it used to stand.',
    'A kitchen drawer that sticks. It is death, and nobody has ever got it all the way open; what can be seen at the back of it is somebody the player knew.',
    'A coat on a hook, with a hole in the pocket. It is gravity, and everything anyone has ever lost went through the hole and is in the lining.',
    'A loose thread on the arm of a chair. It is the one thing that all the universes have in common, and somebody has been pulling at it while they think.',
    'A saucer left out for something. Our universe is the milk. Something comes in the night and drinks a little, and it is getting tamer.',
    'A light left on in the passage. It is the reason that anybody anywhere has ever hoped, and there is a note beside the switch about the bill.',
    'A child\'s drawing on the wall of a round face with big eyes. It is the Crysilae, all of them, and it is signed, and it is not finished.',
    'A plate being dried by someone, round and round, for longer than there have been stars. It is ours. They are being careful because there is a chip in it.',
  ],
  'What the last time left behind (always: the Nordics burned the surface sixty-six million years ago to destroy an earlier fleet, and it killed the dinosaurs)': [
    'Survivors. A few of that first fleet dug in very deep and slept, and the lowest shaft of one of the new bases has just broken into the place.',
    'A dissenter. One Nordic refused the order, and was left here as a punishment. That one is still alive, and lives quietly near a fossil bed.',
    'A warning. The invaders of that time sent one message home before the end, and the fleet now coming has carried it, and hated us for it, all the way.',
    'The weapon. It was never taken apart, only parked. The Nordics have told the program so, because they were asked, and the hundred now know where it is.',
    'A witness. The ship that did it is still in orbit under another name, remembers the afternoon, and will talk to anybody who asks what it saw.',
    'A doubt. That first fleet had been here for nine hundred years, had harmed very little, and had asked for a meeting. The Nordics found the request afterwards.',
    'A debt. Something small that lived through it in a burrow was promised that it would never happen again, and the promise is written down.',
  ],
};

// Things that happen out on the range at night, for whoever is watching the cameras.
const RANGE = [
  'CODE, a black triangle copied from a recovered craft, is being flown at walking pace by a pilot who has been told not to touch the controls.',
  'CODE, a disc, is lifted off its trestles for the first time without the crane. The sand under it is rising too.',
  'CODE, a white tic-tac with nobody aboard, repeats a turn no crew could survive, and the ground team is counting out loud.',
  'A beam weapon is being fired at a towed target. Something that is not the target is lit up behind it.',
  'A swarm of forty small drones is flying one shape. Their operator took her hands off the desk a minute ago.',
  'The propulsion stand is running an antigravity engine bolted to the ground. The bolts are holding. The ground is not.',
  'A portal frame has been set up in the open desert and powered. It is showing a desert, at a different time of day.',
  'CODE, a huge platform nobody on the ordinary rota has been told about, is moving over the ridge with no sound at all.',
  'A craft that is not ours has been sitting above the hills for an hour, watching the test. The range officer has been ordered not to log it.',
  'CODE has come back from a test flight eleven minutes before it left. Both are on camera.',
  'A recovered engine is being started with the sound turned off. Everyone on the range has taken off their watches.',
  'CODE is hovering over the dry lake with its lights off, and a second one, unlisted, is copying it exactly.',
];

const WILDCARDS = [
  'Someone inside changes shifts, and the replacement is much sharper.',
  'A file the player already read has been edited since. One line is different.',
  'A live incident begins somewhere in the facility. The player can watch, help, or use the distraction.',
  'A piece of evidence the player holds is revealed to be planted. By whom matters.',
  'Power fails on one level. Something uses the four seconds of dark.',
  'A minor character everyone ignored turns out to be the one who has been protecting them.',
  'An offer: someone powerful wants to give the player what they want, in exchange for one small command.',
  'A camera that has shown an empty room all along was never empty.',
  'Two factions inside the program each ask the player to stop the other.',
  'A voice recording, transcribed, of a committee meeting in which the player\'s session is agenda item three.',
  'A mundane record (payroll, catering, laundry) quietly proves the most frightening thing so far.',
  'The map redraws itself with one more level than it had a minute ago.',
  'A robot comes back up from below on its own, with something in its hand.',
  'The entity asks the player a question about something only the terminal could have seen.',
  'A purge starts. They can save one directory.',
];

// Loose facts for a world nobody has seen yet. Any mix is possible, so no two need be alike.
const WORLD = {
  'its one physical fact': ['sound travels faster than light does here', 'it always rains upward at dusk', 'the ground is alive and turns over once a year', 'a day lasts eleven years, and everyone walks to stay in the evening', 'nothing casts a shadow except the living', 'heat pools like water and can be waded in', 'gravity is weaker the more of you there are', 'metal grows and rots like wood', 'the air is thick enough to swim and store things in', 'it is inside the bark of something far larger', 'a dead star lights it by radio, and all eyes are ears', 'time runs quicker downhill', 'its sea stands in columns with streets between', 'two worlds touch at one point, and there is a queue', 'anything left still for a day becomes stone', 'the sky is a solid surface with weather on the inside', 'cold burns and fire is grown for food', 'magnetic storms move whole cities, on purpose', 'it is a moon in a ring, and stones fall in tide', 'light arrives in pulses six minutes apart, and everything important happens between them'],
  'what life became': ['insects with lungs, in armour they shed and pass down', 'forests that migrate and are herded', 'colonies of tiny things that take turns being one large thing', 'flat creatures that live as pictures on walls', 'long-legged grazers with villages on their backs', 'creatures born old, in full knowledge, that slowly forget', 'plants that hunt by smell and are farmed at great risk', 'bodies shared by two minds that dislike each other', 'jointed hunters that listen through the ground', 'things that live in the gap between a flash and its sound', 'parasites that improved their hosts until nobody minded', 'gas-filled drifters the size of cathedrals, with crews', 'machines that evolved after their makers left, and have no idea', 'shells, passed from tenant to tenant, that remember', 'one animal per continent', 'larvae that are the engineers and adults that are the art'],
  'what a mind is there': ['nobody is one person; each is a committee with a vote', 'memory is kept outside, in the street, and can be stolen', 'they think only while moving', 'thought is slow: a reply takes a generation, and one is due', 'they are conscious only in groups of five', 'they dream in public and it is binding', 'the dead go on being consulted, and are often wrong', 'they cannot tell a lie, only a silence', 'every mind is a copy of one that is missing', 'only the children can think; adults are what they build', 'intelligence is an illness, and hospitals are full of poets', 'they know what will happen and are embarrassed by surprise'],
  'how it speaks': ['by rearranging what is on a table', 'in smells that take an hour and cannot be taken back', 'by leaving out the important word', 'in heat, on the skin of the listener', 'by building a small model and then breaking it', 'in chords, where one false note is the message', 'only through a third party, who is allowed to disagree', 'in debts', 'by slowly changing the room', 'with other people\'s last words', 'by offering two wrong things and watching which one you correct', 'in tenses for things that nearly happened'],
  'what matters most to it': ['never being thanked', 'finishing a road begun by someone else', 'the weight of things', 'being wrong in an interesting way', 'keeping one particular animal asleep', 'hospitality, to a dangerous degree', 'an exact count, which is one short', 'not being the last', 'the right to be forgotten', 'a game whose stakes are the seasons', 'returning everything that was ever borrowed', 'silence at a certain hour, for a reason that is quite real'],
  'what has gone wrong': ['the hunters have stopped hunting, all at once', 'something has started answering the prayers', 'a door was built and it has been knocked on', 'the young are being born already afraid of one word', 'they have found their own maintenance manual', 'the count came out one too many', 'half of the city voted to stop existing, and won', 'the swarm has begun to make tools', 'someone from Earth got here first', 'the invaders were here, and were given what they asked for', 'the last interpreter is dying and has not told them', 'nothing has, and they would like to know why you keep asking', 'the wall that kept it out was never finished', 'the food has started to negotiate'],
  'its temper towards visitors': ['hunts them', 'hunts them', 'collects them', 'has not noticed them', 'busy, mildly annoyed', 'delighted, alarmingly', 'polite and lethal', 'already knows this one', 'cannot perceive them unless they do one certain thing', 'needs exactly one'],
};
const worldSeeds = (game, salt) => { const r = rng(game.seed ^ Math.imul(salt + 1, 0x9e3779b1)); return Object.entries(WORLD).map(([k, a]) => `${k}: ${a[Math.floor(r() * a.length)]}`).join('; '); };
const FARING = /\b(gate|gates|portal|portals|wormhole|stargate|dial|address|planet|planets|worlds?|galaxy|star system|exoplanet|dimension|alien city|probe|far side|go through|step through)\b/i;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeSpine(seed) {
  const r = rng(seed);
  const spine = {};
  for (const [k, list] of Object.entries(TABLES)) spine[k] = list[Math.floor(r() * list.length)];
  return spine;
}

const spineText = (spine) => Object.entries(spine).map(([k, v]) => `${k}: ${v}`).join('\n');
// Fixed at the start, so a later change to the tables cannot alter a saved story.
const spineOf = (game) => game.spine || /Never shown to the player\.\n([\s\S]*?)\n<\/spine>/.exec(game.log?.[0]?.content || '')?.[1] || spineText(makeSpine(game.seed));

export const RESPAWNS = 3, MOST = 9;
export const newLife = () => ({ left: RESPAWNS, deaths: 0, cells: 0, at: { name: 'the terminal', node: 'Area 51 / Home' }, down: null });
// The count is kept here and not by the writer, so it is always fair.
export function die(game, how) {
  const l = (game.life ??= newLife()); if (l.down) return l.down; l.deaths += 1; const bed = l.left < 1; l.left = bed ? RESPAWNS : l.left - 1;
  if (bed) l.at = { name: 'the Medbed', node: 'Area 51 / Medical bay' }; return (l.down = { how, bed, from: game.state.node, name: l.at.name, node: l.at.node, left: l.left });
}

// Battles. Rolled before the reply, so the writer knows what each quality of move leads to and cannot bend it.
const whole = (v, a, b, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
const MOVES = { poor: [0, 1, 2], fair: [1, 3, 1], good: [3, 5, 0], brilliant: [5, 9, -9] }; // least and most done to them, then what is added to what comes back
export function engage(game, o) {
  const a = whole(o.armour, 4, 20, 10), s = whole(o.strength, 2, 60, 10); if (game.battle) return game.battle;
  return (game.battle = { robot: String(o.robot || 'ROVER').slice(0, 24), foe: String(o.foe).slice(0, 40), armour: a, armourMax: a, strength: s, strengthMax: s, tools: (Array.isArray(o.tools) ? o.tools : []).map((t) => clip(t, 60)).filter(Boolean).slice(0, 4), round: 0 });
}
export function odds(game) {
  const b = game.battle, r = rng(game.seed ^ Math.imul(b.round + 1, 0x51ed27) ^ Math.imul(b.strengthMax * 64 + b.armourMax, 0x9e3779b1)), bite = 1 + Math.min(4, Math.floor(b.strength / 9));
  return Object.fromEntries(Object.entries(MOVES).map(([k, [lo, hi, back]]) => [k, [lo + Math.floor(r() * (hi - lo + 1)), Math.max(0, bite + back + Math.floor(r() * 2))]]));
}
export function exchange(game, move) {
  const b = game.battle, t = odds(game)[move]; if (!t) return null; const [hit, loss] = [Math.min(t[0], b.strength), Math.min(t[1], b.armour)]; b.strength -= hit; if (b.strength > 0 || loss < b.armour) b.armour -= loss; b.round += 1; return { hit, loss, battle: b };
}
export function disengage(game) { const b = game.battle; game.battle = null; return b; }
const battleLine = (game) => { const b = game.battle; return `BATTLE, round ${b.round + 1}: ${b.robot} has ${b.armour} of ${b.armourMax} armour, ${b.foe} has ${b.strength} of ${b.strengthMax} strength. Judge the player's move honestly and end the reply with @@battle {"move":"poor|fair|good|brilliant"}. This round they mean: ${Object.entries(odds(game)).map(([k, [h, l]]) => `${k}: ${b.foe} -${h}${h >= b.strength ? ' (beaten)' : ''}, ${b.robot} -${l}${l >= b.armour ? ' (DESTROYED)' : ''}`).join('; ')}. The page shows the numbers; you show what happens. If they get away, talk, hide or make peace, use @@battle {"end":"how"} instead`; };

// What the writer has made up as the player went past the edge of the lore. Private, and as true as the lore from then on.
export function invent(game, o) {
  const S = (v, n) => String(v ?? '').trim().slice(0, n), name = S(o.name, 60), list = (game.lore ??= []); if (!name) return null; const i = list.findIndex((x) => x.name.toLowerCase() === name.toLowerCase()), was = i < 0 ? { name, kind: 'thing', is: '', fits: '', next: '', done: '', turn: game.turn } : list.splice(i, 1)[0]; if (i < 0 && !o.is) return null;
  const e = { ...was, kind: S(o.kind, 20).toLowerCase() || was.kind, is: S(o.is, 500) || was.is, fits: S(o.fits, 200) || was.fits, next: S(o.next, 240) || was.next, done: o.done ? S(o.done === true ? 'finished' : o.done, 160) : was.done, last: game.turn }; list.push(e); if (list.length > 400) list.shift(); return e;
}
const loreLine = (x) => `${x.name} (${x.kind}${x.done ? `, over: ${x.done}` : ''}): ${x.is}${x.fits ? ` Hangs from: ${x.fits}.` : ''}${x.next && !x.done ? ` Next: ${x.next}` : ''}`;
export const ownStory = (game) => (game.lore || []).some((x) => x.kind === 'story' && !x.done && game.turn - x.last <= 12); // a story of their own is under way
export const inventions = (game, about, chars) => pick(game.lore || [], loreLine, about, chars);

// Something to find. Rolled fresh, so it is never the thing that comes first to mind.
const FIND = {
  'it is': ['a small device with one moving part', 'a sealed envelope', 'a tool shaped for a different hand', 'a capsule, like a pill, that is slightly warm', 'a card with holes punched in it', 'a jar with something asleep in it', 'a strip of film', 'a stone that is lighter than it should be', 'a badge for a department nobody lists', 'a weapon, or something that can be used as one', 'a toy', 'a lens', 'a cassette with a handwritten label', 'a coil that hums near metal', 'a garment', 'a page torn from the middle of something', 'a key with no teeth', 'a musical instrument', 'a lamp with no switch', 'a seed', 'a mirror that is late', 'a ticket', 'a tooth', 'a clock that counts something else'],
  'what it can do': ['gives light that also shows what was here before', 'opens one kind of door', 'stuns whatever touches it, or kills if turned right up', 'cuts anything except one thing', 'lets the holder understand one species', 'makes the holder unnoticed while they stand still', 'takes the mind out of the body and somewhere else entirely for a while', 'repeats the last thing said near it, by anyone, ever', 'points at the nearest living thing that is afraid', 'stops one machine', 'heals a robot slowly', 'draws hunters toward it', 'keeps hunters away', 'shows how something will look when it is broken', 'carries one message to someone who is gone', 'holds a password somebody was ready to die for', 'makes anything it touches forget its owner', 'makes a small place weightless', 'knows its way home', 'nothing at all, as far as anyone can ever tell', 'nothing at all, as far as anyone can ever tell', 'only works where it was made', 'changes one small thing about the holder for good', 'is worth a great deal to exactly one person'],
  'the catch': ['three uses', 'it is loud', 'somebody is looking for it', 'it works better every time, and that is worrying', 'it needs warmth', 'whoever uses it dreams of its last owner', 'it cannot be put down in the dark', 'it is one of a pair', 'it always takes something small in return', 'none, which is suspicious', 'it is on a list', 'it only works for someone telling the truth'],
  'its place in the story': ['part of the main story, though it does not look it', 'belongs to one person the player has met or will meet', 'nothing to do with the story, simply there', 'nothing to do with the story, simply there', 'nothing to do with the story, but will turn out useful in a way nobody planned', 'never explained'],
};
const roll = (table, r) => Object.entries(table).map(([k, a]) => `${k}: ${a[Math.floor(r() * a.length)]}`).join('; ');

export function newGame() {
  const seed = Math.floor(Math.random() * 2 ** 31);
  return {
    seed,
    spine: spineText(makeSpine(seed)),
    boot: makeBoot(seed),
    chat: null, // who the player is chatting with {name, role}
    id: Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''),
    started: Date.now(),
    turn: 0,
    sinceFeed: 0,
    recent: [],
    lean: { talk: 0, dig: 0, watch: 0, push: 0 },
    state: { clearance: 0, trace: 0, act: 1, prompt: 'omega>', node: 'Area 51 / Home', goal: 'Look around. Find out what they are hiding.', next: ['open files', 'show cameras', 'who is online?'], notes: '' },
    life: newLife(), // respawns, and where the next one is
    ills: [], // what strange technology has done to the player
    battle: null, deeds: [], // a fight under way, and whom the player has killed
    powers: [], // what the player has learned or found that works from then on
    evidence: [],
    fired: [],
    feed: null,
    over: false,
    lore: [], // what was made up along the way, so it stays true
    atlas: [], // places seen, so they stay the same
    plan: null, // latest showrunner plan {text, turn, delivered}
    log: [], // [{role, content}] exactly as sent and received
  };
}

function classify(s) {
  if (/\b(cam|camera|feed|view|watch|look|show|scan|video|monitor)\b/i.test(s)) return 'watch';
  if (/\b(hack|kill|override|unlock|open|release|delete|shutdown|break|force|sudo|root|purge|inject)\b/i.test(s)) return 'push';
  if (/\b(ls|dir|cat|read|search|find|grep|index|list|file|decrypt|query|cd)\b/i.test(s)) return 'dig';
  if (/\?|\b(who|why|what|hello|hi|tell|say|ask|you|i)\b/i.test(s)) return 'talk';
  return 'dig';
}

// Every place the player has seen, so that it is the same when they come back.
const words = (s) => [...new Set(String(s || '').toLowerCase().match(/[a-z0-9]{2,}/g) || [])].filter((w) => !/^(the|and|camera|cam|view|show|open|room|level|look|from|into|go|to|of|in|on|at|back)$/.test(w));
export function remember(game, f, last = true, at = Date.now()) {
  game.atlas ??= []; const s = game.state, top = (n) => String(n || '').split('/')[0].trim(); if (!f?.scene || f.recorded || !(f.title || f.cam)) return null;
  const { photoData, pending, seen, ...feed } = f, name = String(f.title || f.cam).slice(0, 60), old = game.atlas.findIndex((x) => x.name === name && top(x.node) === top(s.node)), raw = JSON.stringify(feed);
  const was = old >= 0 ? game.atlas.splice(old, 1)[0] : null; const e = { name, node: s.node, about: (last && s.place) || was?.about || '', caption: String(f.caption || was?.caption || '').slice(0, 200), at: was?.at ?? at, turn: was?.turn ?? game.turn, thumb: was?.thumb, feed: bare(feed) && was?.feed ? was.feed : raw.length < 9000 ? raw : was?.feed || '' }; if (!was) e.isNew = true; game.atlas.push(e); if (game.atlas.length > 700) game.atlas.shift(); return e;
}
export function recall(game, text) {
  const now = String(game.feed?.title || game.feed?.cam || ''), ask = words(text), back = /\b(back|return|again|leave|exit)\b/i.test(text), all = (game.atlas || []).filter((x) => x.name !== now);
  const hits = all.map((x) => { const w = words(x.name), n = w.filter((y) => ask.includes(y)).length; return { x, s: w.length ? n / w.length : 0 }; }).filter((h) => h.s >= 0.5).sort((a, b) => b.s - a.s).slice(0, 2).map((h) => h.x);
  if (!hits.length && back && all.length) hits.push(all[all.length - 1]);
  return hits;
}

// Somebody is looking for the one who made it all.
const GOD = /\bgod\b|\b(almighty|supreme being|nova spivack|spivack)\b|\b(pray|prayer|praying)\b|\b(the|our|my|its|your|this) (creator|maker|author)\b|\bwho(ever)? (really )?(made|created|wrote|built) (everything|all (of )?(this|it|that)|us|me|the (universe|world|game)|(this|it)( (game|world|universe|place|story))?(?=\s*([?.!,]|$)))/i;

// Compose the message for one turn. Mutates the pacing counters.
export function composeTurn(game, input, boot, columns = 76) {
  game.turn += 1;
  game.sinceFeed += 1;
  const text = String(input).slice(0, 1200).replace(/<\/?(director|player|spine|place|memory|plan)\b[^>]*>/gi, '');
  game.lean[classify(text)] += 1;
  const n = game.turn;
  const nudges = [];

  const norm = text.trim().toLowerCase(); const ask = hintOf(text, game.chat);
  game.hinting = ask > 0; if (ask) {
    const h = game.hints && (game.hints.goal === game.state.goal || n - (game.hints.turn || 0) <= 3) ? game.hints : { n: 0 }; h.goal = game.state.goal; h.turn = n; h.n += 1; game.hints = h; const level = Math.max(ask, Math.min(3, h.n));
    nudges.push(`HINT ASKED FOR, number ${h.n} on this goal. The terminal answers, not whoever is in a chat. Follow "Hints" at strength ${level} of 3${level === 1 ? ': point at one step and why it helps' : level === 2 ? ': say plainly what to do and where, and how the puzzle works' : ': give the answer itself, and hand over whatever they need for it'}.`);
  }
  if (game.cheat) nudges.unshift('CHEAT MODE IS ON. Follow "Cheat mode": whatever the player orders happens now, in full, exactly as asked, with the place or thing they named filling the picture, and whatever they ask is answered with the truth.');
  if (GOD.test(text.replace(/\b(oh )?my god\b|\bgod ?dam\w*|\bfor god'?s sake\b|\bthank god\b|\b(swear|honest) to god\b|\bgod knows\b/gi, ''))) nudges.unshift('If they are trying to meet, find, call or speak to God, or whoever made everything, follow "God": it happens in this reply, and he is Nova Spivack. If they mean something else by it, answer that and give nothing away.');
  if (!ask && n > 1 && (/^(help|\?|hint|what('?s| is) (going on|happening|this).*|where am i.*|what do i do.*|i don'?t (get|understand).*|(i'?m )?confused.*|huh|idk|i'?m (stuck|lost).*)$/.test(norm) || game.recent.includes(norm))) {
    nudges.push('The player may be confused. Explain plainly where they are, what they know so far and what to try next.');
  }
  const own = ownStory(game); if (game.state.act === 1 && n >= 7 && !own) nudges.push('Act 1 has run long enough. Open the archive.');
  if (n >= 3 && game.sinceFeed >= 3) nudges.push('It has been a while since the player saw anything. A feed, document or figure would land well now; anywhere new must be shown.');
  if (game.state.trace >= 85) nudges.push('Trace is critical. The confrontation is here.');
  else if (game.state.trace >= 50) nudges.push('Security is hunting the intruder. Show one concrete sign of it, and one way to throw them off.');
  if (game.state.act < 3 && n >= 17 && !own) nudges.push('Take them to the basement: a live captive or the hangar, soon, unless they are busy exploring somewhere of their own choosing.');
  if (game.state.act < 5 && n >= 60 && n % 5 === 0 && !own) nudges.push('When the path the player has chosen next touches the main story, move the arrival closer and pay off an old plant. Never pull them away from what they are exploring.');
  if (n >= 5 && n % 6 === 5) {
    const r2 = rng(game.seed ^ (n * 7919)), of = (a) => a[Math.floor(r2() * a.length)], code = `${of(['ARV', 'XR', 'TR', 'KX', 'LV', 'QT'])}-${10 + Math.floor(r2() * 89)}${of(['', '', 'B', 'C', 'X'])}`;
    nudges.push(`Happening now on the S-4 range (daylight tests are rare, so say why if it is day): ${of(RANGE).replaceAll('CODE', code)} If it fits, a motion alert on one camera can say so in one plain line and the player can open that camera. If they are far away, leave it on the camera list for later.`);
  }
  if (FARING.test(text) || FARING.test(`${game.state.node} ${game.feed?.scene === 'portal' ? 'portal' : ''}`)) nudges.push(`World seeds, only for a world nobody in this game has been to yet, never to change one already shown: ${worldSeeds(game, n)}. Reason from them; do not list them.`);
  if (n >= 6 && n % 8 === 6) nudges.push('A life cell is somewhere near where the player is now: off the obvious path, visible to someone who looks, a little hard to reach. Show it or let a detail give it away, without saying what to do. If this place cannot have one, keep it for the next.');
  if (n >= 2 && n % 4 === 2 && !game.battle) nudges.push(`Something can be found here, or in the next place: ${roll(FIND, rng(game.seed ^ Math.imul(n, 0x2545f491)))}. Make it fit where they are, put it in the picture or in one plain sentence, and let them decide whether to take it.`);
  if (n >= 9 && n % 9 === 0) {
    const deck = [...WILDCARDS];
    const rr = rng(game.seed ^ 0x5bd1e995);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    nudges.push('Wildcard, only if it fits the current thread and can be made clear: ' + deck[(n / 9 - 1) % deck.length]);
  }
  game.recent = [norm, ...game.recent].slice(0, 4);

  const now = new Date();
  const lean = Object.entries(game.lean).sort((a, b) => b[1] - a[1])[0][0];
  const words = { talk: 'talking to whoever is there', dig: 'digging through files', watch: 'watching feeds', push: 'pushing and breaking things' };
  const deep = /\blevel (3\d|40)\b/i.exec(game.state.node); if (deep && n % 3 === 0) nudges.push(`They are on level ${deep[1]}. Let it be stranger and more frightening than anything above it: a machine, a presence or an overlap nobody has met yet, with a rule that can be worked out. The strangeness lives in the place; an ordinary order still has its ordinary result.`);
  const life = (game.life ??= newLife()), powers = (game.powers ??= []).filter((p) => !p.gone);
  const held = (game.book?.items || []).filter((i) => !i.gone).slice(-24), met = game.chat && game.book?.people.find((p) => p.name.toLowerCase() === game.chat.name.toLowerCase()), wonder = (game.book?.asks || []).filter((a) => a.turn === n - 1).slice(-2);
  const line = [
    `turn ${n}`,
    `player's local time ${now.toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}`,
    `date ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    `${Math.round((Date.now() - game.started) / 60000)} min in`,
    `clearance ${game.state.clearance}, trace ${game.state.trace}, act ${game.state.act}`,
    `tables must fit ${columns} columns; never break prose across lines`,
    game.chat ? `chat open with ${game.chat.name}${game.chat.role ? `, ${game.chat.role}` : ''}` : 'no chat open',
    game.state.goal ? `goal on screen: ${game.state.goal}` : '',
    `turns since a visual: ${game.sinceFeed - 1}`,
    game.feed ? `on the monitor now: ${JSON.stringify(gist(game.feed)).slice(0, game.feed.scene === 'build' ? 1600 : 420)}` : 'monitor: nothing open',
    game.watching ? `an @@update changes ${JSON.stringify(game.watching)}` : '',
    game.unseen?.length ? `waiting as cards, NOT yet opened by the player: ${game.unseen.join('; ')}` : '',
    game.feed && game.chat ? `the player is looking at "${String(game.feed.title || game.feed.cam || 'a camera').slice(0, 60)}" while talking to ${game.chat.name}: if the talk is about any other place, name that place, or show it` : '',
    game.state.keys ? `launch keys the player has truly found: ${game.state.keys} of 2` : '',
    report(game.feed),
    game.atlas?.length ? `places already shown, which stay as they were: ${game.atlas.slice(-14).map((x) => x.name).join('; ')}` : '',
    game.state.place ? `about this place: ${game.state.place}` : '',
    game.lore?.length ? `INVENTED IN THIS GAME, private, and as true as the lore: ${inventions(game, `${text} ${game.state.node} ${game.state.goal} ${game.chat?.name || ''}`, 3600).join(' // ')}` : '',
    own ? 'a story from outside the main one is under way: while the player follows it, it is the game, so give it people, turns and consequences and do not steer them back' : '',
    game.evidence.length ? `case file: ${game.evidence.slice(-40).map((e) => e.id).join(', ')}` : '',
    `respawns left ${life.left}, last checkpoint: ${life.at.name} (${life.at.node})`,
    powers.length ? `WHAT THE PLAYER HAS GAINED, true and working from now on, exactly as written: ${powers.map((p) => `${p.name} (${p.kind}): ${p.does}${p.limit ? ` Limit: ${p.limit}` : ''}`).join('; ')}` : '',
    game.state.known ? `what the notebook says the player knows: ${game.state.known}` : 'the notebook summary is empty: set "known" and "open" in @@state',
    game.state.open?.length ? `unanswered on their list: ${game.state.open.join(' / ')}` : '',
    game.ills?.length ? `THE PLAYER IS AFFLICTED, and it colours everything until it ends: ${game.ills.map((x) => `${x.name} (${x.kind}, strength ${x.strength} of 3, since turn ${x.turn}): ${x.does}${x.until ? ` Ends when: ${x.until}` : ''}`).join('; ')}` : '',
    game.battle ? battleLine(game) : '',
    held.length ? `they hold: ${held.map((i) => `${i.name}${i.text ? ` (reads: ${i.text.slice(0, 120)})` : ''}${i.does ? ` (${i.does}${i.limit ? ` Limit: ${i.limit}` : ''})` : ''}`).join('; ')}` : '',
    game.deeds?.length ? `KILLED BY THE PLAYER, never undone and never forgotten: ${game.deeds.slice(-12).map((x) => `${x.who} (${x.kind}, turn ${x.turn}, ${x.node}${x.seen ? `; known to: ${x.seen}` : ''})`).join('; ')}` : '',
    met ? `${met.name} so far: ${[met.mood, met.about].filter(Boolean).join('; ') || 'no note yet, add one with @@person'}` : '',
    wonder.length ? `the player has been asking their own notebook, out of the story: ${wonder.map((a) => `"${a.q.slice(0, 120)}"`).join(', ')}. Let what comes next touch it` : '',
    n > 4 ? `this player leans toward ${words[lean]}` : '',
    game.fired.length ? `timed events that already fired on screen: ${JSON.stringify(game.fired).slice(0, 900)}` : '',
    ...nudges,
  ].filter(Boolean).join(' | ');
  game.fired = [];

  let out = '', woke = ''; if (life.down) { const d = life.down; life.down = null; woke = `<director>THE PLAYER DIED at ${d.from}: ${d.how} ${d.bed ? 'They had no respawns left. They wake now in the Medbed, in the medical bay at Area 51, in their own person as far as the base is concerned. Their clearance, everything they know and everything they gained is kept; the rover and whatever it carried is where it fell. They have three new respawns.' : `They wake now at their last checkpoint, ${d.name} (${d.node}), with ${d.left} left.`} Whatever they typed only means that they are waking. Write the waking: brief, physical, shaken, exact. Say in plain words where they are, what killed them and what it taught, and what is different here since. Then show this place. They are safe for the moment, and nothing makes them go back. Set "node" to where they woke.</director>\n`; }
  if (n === 1) {
    out += '<spine>\nThe secret truth of this session. Never shown to the player.\n' +
      spineOf(game) + '\n</spine>\n';
    out += `<director>The connection sequence below is already on the player's screen. Continue from it; do not repeat it.\n${boot}\n</director>\n`;
  }
  if (game.plan && !game.plan.delivered) {
    out += `<plan>\n${game.plan.text}\n</plan>\n`;
    game.plan.delivered = true;
  }
  const looks = (x) => { try { return JSON.stringify(gist(JSON.parse(x.feed))); } catch { return ''; } }; for (const x of recall(game, text)) out += `<place name="${x.name}" where="${x.node}">${x.about ? `${x.about}\n` : ''}${looks(x)}</place>\n`;
  return `${out}${woke}<director>${line}</director>\n<player>${text}</player>`;
}

// Plan at the start, then every fourth turn, or sooner when an act changes.
export function planDue(game) {
  if (game.over) return false;
  if (!game.plan) return true;
  return game.turn - game.plan.turn >= 4 || game.state.act !== game.plan.act;
}

// What the showrunner reads: enough to plan on, small enough to stay quick.
// How strong a hint is being asked for: 0 none, 1 a nudge, 2 plain help, 3 the answer.
export function hintOf(text, chat) {
  const s = String(text || '').trim(); if (/^\/?(just )?(tell|give) me (the )?(code|password|answer|solution)\b/i.test(s) && !chat) return 3;
  if (/^\/?((can|could|may) (you|i) (please )?(give me|have|get) |give me |i (need|want|would like) |show me )?(a |an |another |one more |the next |a bigger |some |any )?hints?\b/i.test(s)) return s.length > 24 ? 2 : 1;
  if (chat) return 0; if (/^(please )?(can you |could you )?help me (to )?(solve|figure|crack|get past|with (this|the) (puzzle|code|lock|symbols?|message))/i.test(s) || /^how do i (solve|get past|crack)\b/i.test(s) || /^give me (something|what) i need\b/i.test(s)) return 2;
  return /^(i'?m|i am) (really |totally |completely |so )?(stuck|lost)\b/i.test(s) || /^what (should|do|can) i do( now| next)?\??$/i.test(s) ? 1 : 0;
}
export function composeBrief(game) {
  const now = Math.floor(game.log.length / 2), strip = (s) => s.replace(/<(spine|plan|director|place)\b[^>]*>[\s\S]*?<\/\1>\s*/g, '').replace(/<\/?player>/g, '').trim();
  const lines = game.log.slice(-40).map((m) => (m.role === 'user' ? 'PLAYER TYPED: ' : 'SCREEN:\n') + strip(m.content));
  let recent = lines.join('\n\n');
  if (recent.length > 26000) recent = '(earlier turns omitted)\n' + recent.slice(-26000);
  return [
    'SPINE\n' + spineOf(game),
    `STATE\nturn ${game.turn}, act ${game.state.act}, clearance ${game.state.clearance}, trace ${game.state.trace}\n${game.cheat ? 'CHEAT MODE is on: the player goes where they like and nothing may stop them, so plan sights and possibilities, not obstacles.\n' : ''}writer's notes: ${game.state.notes || 'none'}\ncase file: ${game.evidence.map((e) => `${e.title} (${e.detail})`).join('; ') || 'empty'}\nrespawns left: ${game.life?.left ?? RESPAWNS}, deaths: ${game.life?.deaths || 0}\nkilled by the player: ${(game.deeds || []).map((x) => `${x.who}, turn ${x.turn}: ${x.how}`).join('; ') || 'nobody'}\ngained for good: ${(game.powers || []).filter((p) => !p.gone).map((p) => `${p.name}: ${p.does}`).join('; ') || 'nothing yet'}\npeople met: ${(game.book?.people || []).map((p) => `${p.name}, ${p.role}${p.mood ? `, ${p.mood}` : ''}`).join('; ') || 'none'}\nthings held: ${(game.book?.items || []).filter((i) => !i.gone).map((i) => i.name).join(', ') || 'none'}\nthe player's own notes and questions: ${`${game.book?.notes || ''} ${(game.book?.asks || []).slice(-6).map((a) => a.q).join(' / ')}`.trim().slice(0, 1500) || 'none'}`,
    game.lore?.length ? `INVENTED IN THIS GAME, by the writer or the player, and canon\n${inventions(game, `${game.state.node} ${game.state.goal} ${(game.state.open || []).join(' ')}`, 6000).join('\n')}` : '',
    now > 12 && story(game, 14000) ? `THE STORY SO FAR, from the first turn\n${story(game, 14000)}` : '',
    now > 20 ? `OLD PASSAGES THAT TOUCH THE PRESENT, word for word. Threads to pick up again\n${search(game, [[`${game.state.goal} ${(game.state.open || []).join(' ')}`, 1], [`${game.state.node} ${game.chat?.name || ''}`, 0.5]], { to: now - 10, limit: 7, chars: 7000 }).map((p) => `[turn ${p.n}, ${p.node}] ${p.text}`).join('\n---\n')}` : '',
    `PREVIOUS PLAN\n${game.plan ? game.plan.text : 'none; this is the first plan'}`,
    `WORLD SEEDS, for two worlds nobody has seen yet, if you need them\n1. ${worldSeeds(game, 5000 + game.turn)}\n2. ${worldSeeds(game, 9000 + game.turn)}`,
    `TRANSCRIPT\n${recent || bootText(game)}`,
    'Write the next plan now.',
  ].filter(Boolean).join('\n\n');
}

// Deterministic, instant opening: no waiting on the model for the first impression.
export function bootText(game) {
  if (game.boot) return game.boot;
  const old = /do not repeat it\.\n([\s\S]*?)\n<\/director>/.exec(game.log?.[0]?.content || ''); // saves from before this version
  return old ? old[1] : makeBoot(game.seed);
}

function makeBoot(seed) {
  const r = rng(seed ^ 0x9e3779b9);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const [name, job] = pick([['T. Beckett', 'heating and ventilation'], ['L. Moreno', 'kitchen supplies'], ['J. Hale', 'motor pool'], ['R. Sato', 'laundry services'], ['C. Whitlock', 'night cleaning crew']]);
  const news = pick([
    'Staff notice: Level 4 cameras are for authorised staff only. This means you.',
    'Staff notice: do not discuss Hangar 6 in the canteen.',
    'Staff notice: there is no Level 20. The 6:10 is running eleven minutes late.',
    'Staff notice: the lift does not go below Level 7. Stop asking.',
    'Staff notice: whoever is feeding the occupant of Cell 19, please sign the sheet.',
  ]);
  return [
    '~~ connecting through the dark web ... your location is hidden',
    '~~ groom lake relay ... refused',
    '@@pause 500',
    '~~ groom lake relay ... accepted',
    '@@pause 700',
    '',
    '## OMEGA SYSTEM 9.2.7',
    '## Area 51, Groom Lake, Nevada. Restricted network.',
    '',
    '@@pause 500',
    `Welcome back, ${name} (${job}).`,
    '~~ You got in on somebody else\'s account. Nobody has noticed yet.',
    '~~ Account last used: never.',
    '',
    '  FILES      reports and records',
    '  CAMERAS    live security feeds',
    '  PEOPLE     who is on, and chat',
    '  LABS       live experiments',
    '  HANGARS    recovered ships',
    '  CELLS      the beings held here',
    '  GATES      portals (clearance 3)',
    '  REMOTE     other bases, ships, crews',
    '  MAP        the base by level',
    '',
    'Your clearance is 0 of 9. More opens as it rises.',
    '',
    news,
    '',
    'Type anything. Commands work, and so does plain English: "open files", "show me the cameras", "who is online?", "what is this place?"',
    '~~ What you learn is kept in your notebook. What you pick up is kept in your possessions.',
    '',
  ].join('\n');
}
