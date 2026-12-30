// The emojis that people use most, each with words to find it by. Whatever is not here can still be pasted or typed.
const GROUPS: [string, string][] = [
  ['Faces', `
😀 grin happy smile|😃 happy smile open|😄 happy laugh smile|😁 beam grin teeth|😆 laugh squint|😅 sweat relief laugh nervous|🤣 rofl rolling floor laugh|😂 joy tears laugh lol
🙂 slight smile|🙃 upside down silly|😉 wink|😊 blush smile warm|😇 angel halo innocent|🥰 love hearts adore|😍 heart eyes love|🤩 star eyes wow excited|😘 kiss blow|😗 kiss|😚 kiss closed eyes|😋 yum tasty tongue
😛 tongue|😜 wink tongue crazy|🤪 zany crazy goofy|😝 tongue squint|🤑 money rich dollar|🤗 hug|🤭 giggle oops hand|🤫 quiet shh secret|🤔 think hmm|🫡 salute yes sir|🤐 zipper secret mouth|🤨 raised eyebrow doubt|😐 neutral meh|😑 expressionless
😶 no mouth silent|🫥 dotted invisible|😏 smirk|😒 unamused|🙄 roll eyes|😬 grimace awkward|🤥 lie pinocchio|😌 relieved calm|😔 sad pensive|😪 sleepy|🤤 drool|😴 sleep zzz tired|😷 mask sick|🤒 fever sick ill|🤕 hurt bandage|🤢 nausea green sick|🤮 vomit sick
🤧 sneeze cold|🥵 hot heat|🥶 cold freeze|🥴 dizzy drunk|😵 dizzy dead|🤯 mind blown explode|🤠 cowboy|🥳 party celebrate birthday|🥸 disguise|😎 cool sunglasses|🤓 nerd geek|🧐 monocle inspect|😕 confused|😟 worried|🙁 frown sad|😮 wow surprised open mouth|😲 astonished shock
😳 flushed embarrassed|🥺 please pleading puppy|🥹 touched tears hold|😨 fear scared|😰 anxious sweat|😥 sad relieved|😢 cry sad tear|😭 sob cry loud|😱 scream fear|😖 confounded|😣 persevere|😞 disappointed|😓 sweat hard work|😩 weary tired|😫 tired|🥱 yawn bored|😤 triumph steam angry|😡 angry rage red
😠 angry mad|🤬 swear curse angry|😈 devil evil smile|👿 devil angry|💀 skull dead|☠️ skull bones danger|💩 poop|🤡 clown|👻 ghost boo halloween|👽 alien|👾 space monster game|🤖 robot bot ai|🎃 pumpkin halloween|😺 cat smile|😹 cat joy laugh|😻 cat love|🙈 monkey see no evil|🙉 monkey hear no evil|🙊 monkey speak no evil`],
  ['Hands and people', `
👋 wave hello bye hi|🤚 raised back hand|🖐️ hand five|✋ stop high five hand|🖖 vulcan spock|👌 ok perfect|🤌 pinched italian|🤏 pinch small little|✌️ peace victory|🤞 fingers crossed luck|🫰 finger heart money|🤟 love you|🤘 rock horns metal|🤙 call me shaka gm|👈 left point|👉 right point|👆 up point|👇 down point|☝️ up one point
👍 thumbs up like yes good|👎 thumbs down no bad|✊ fist raised|👊 punch fist bump|🤛 fist left|🤜 fist right|👏 clap applause bravo|🙌 hooray raise hands praise|🫶 heart hands love|👐 open hands|🤲 palms together|🤝 handshake deal agree|🙏 please thanks pray|✍️ write|💅 nail polish|🤳 selfie|💪 strong muscle flex
🧠 brain smart|👀 eyes look see|👁️ eye|👅 tongue|👄 mouth lips|👶 baby|🧑 person|👨 man|👩 woman|🧔 beard|👴 old man|👵 old woman|🙅 no gesture|🙆 ok gesture|🤷 shrug dunno|🤦 facepalm|🙋 raise hand question|🙇 bow sorry|🏃 run|🚶 walk|💃 dance woman|🕺 dance man|🧘 meditate yoga|🧙 wizard magic|🧑‍💻 coder developer computer|👨‍👩‍👧 family|👥 people users`],
  ['Hearts and signs', `
❤️ heart love red|🧡 heart orange bitcoin|💛 heart yellow|💚 heart green|💙 heart blue|💜 heart purple nostr|🖤 heart black|🤍 heart white|🤎 heart brown|💔 broken heart|❤️‍🔥 heart fire|💕 hearts two|💞 hearts revolving|💓 heart beating|💖 heart sparkle|💘 heart arrow cupid|💝 heart gift|💯 hundred perfect|💢 anger|💥 boom explosion
💫 dizzy star|💦 sweat drops water|💨 dash wind fast|💣 bomb|💬 speech comment|💭 thought|💤 sleep zzz|✅ check done yes|☑️ check box|✔️ check|❌ cross no wrong|❎ cross box|❓ question|❗ exclamation important|‼️ exclamation double|⚠️ warning caution|🚫 forbidden no|⛔ stop no entry|🔞 adult eighteen|♻️ recycle|🆗 ok|🆕 new|🆓 free
🔴 red circle|🟠 orange circle|🟡 yellow circle|🟢 green circle|🔵 blue circle|🟣 purple circle|⚫ black circle|⚪ white circle|➡️ arrow right|⬅️ arrow left|⬆️ arrow up|⬇️ arrow down|🔁 repeat|➕ plus|➖ minus|♾️ infinity|🏁 finish flag|🚩 red flag|🏴‍☠️ pirate flag|🏳️ white flag`],
  ['Bitcoin and work', `
⚡ zap lightning bolt fast|₿ bitcoin sign btc|🪙 coin money|💰 money bag|💵 dollar cash money|💶 euro cash|💸 money fly spend|💳 card credit|🧾 receipt invoice|💎 diamond gem hodl|📈 chart up pump|📉 chart down dump|📊 chart bar|🚀 rocket moon launch|🌕 moon full|🌙 moon night|🔑 key|🗝️ key old|🔐 lock key secure|🔒 lock closed|🔓 lock open
🛡️ shield protect|⛏️ pick mining|⛓️ chain block|🧱 brick block|🏦 bank|🏧 atm|📱 phone mobile|💻 laptop computer|🖥️ desktop computer|⌨️ keyboard|🖨️ printer|📷 camera photo|🎥 movie camera|📺 tv|🔋 battery|🔌 plug power|💡 idea light bulb|🔦 torch|🔧 wrench fix tool|🔨 hammer build|🛠️ tools build|⚙️ gear settings|🧪 test lab
🔬 microscope|🔭 telescope|📡 satellite antenna relay|📌 pin|📍 pin place location|📎 paperclip|✂️ scissors|📝 note write memo|📄 page document|📚 books|📖 book read|📰 news paper|📅 calendar date|⏰ alarm clock|⏳ hourglass wait|🕐 clock time|✉️ mail envelope|📧 email|📦 package box|🔗 link|🔍 search look|📣 megaphone announce|🔔 bell notification|🔕 bell off quiet|🎯 target goal|🏆 trophy win|🥇 medal gold first|🎖️ medal`],
  ['Animals and nature', `
🐶 dog|🐱 cat|🐭 mouse|🐹 hamster|🐰 rabbit bunny|🦊 fox|🐻 bear|🐼 panda|🐨 koala|🐯 tiger|🦁 lion|🐮 cow|🐂 bull ox|🐷 pig|🐸 frog pepe|🐵 monkey|🐔 chicken|🐧 penguin|🐦 bird|🦅 eagle|🦉 owl|🦆 duck|🐺 wolf|🐴 horse|🦄 unicorn|🐝 bee honey|🦋 butterfly|🐌 snail slow|🐞 ladybug|🐜 ant|🕷️ spider|🐢 turtle slow
🐍 snake|🦖 dinosaur|🐙 octopus|🦀 crab|🐟 fish|🐬 dolphin|🐳 whale|🦈 shark|🐘 elephant|🦒 giraffe|🦘 kangaroo|🦙 llama|🦥 sloth lazy|🦔 hedgehog|🐾 paws|🌵 cactus|🎄 christmas tree|🌲 tree pine|🌳 tree|🌴 palm|🌱 seedling grow|🌿 herb|🍀 luck clover|🍁 maple autumn|🍂 leaves autumn|🍄 mushroom|💐 flowers bouquet|🌷 tulip|🌹 rose|🌻 sunflower|🌸 blossom cherry
🌞 sun face|☀️ sun sunny|🌤️ sun cloud|☁️ cloud|🌧️ rain|⛈️ storm thunder|❄️ snow cold|☃️ snowman|🌈 rainbow|🔥 fire hot lit|💧 drop water|🌊 wave sea ocean|🌍 earth europe africa world|🌎 earth america world|🌏 earth asia world|⭐ star|🌟 star glow|✨ sparkles new shiny|☄️ comet|🪐 planet|🌋 volcano|⛰️ mountain`],
  ['Food and drink', `
🍏 apple green|🍎 apple red|🍐 pear|🍊 orange tangerine orangepill|🍋 lemon|🍌 banana|🍉 watermelon|🍇 grapes|🍓 strawberry|🫐 blueberries|🍒 cherries|🍑 peach|🥭 mango|🍍 pineapple|🥥 coconut|🥝 kiwi|🍅 tomato|🥑 avocado|🥕 carrot|🌽 corn|🌶️ pepper hot|🥔 potato|🧄 garlic|🥐 croissant|🍞 bread|🧀 cheese|🥚 egg|🍳 egg cook breakfast|🥞 pancakes|🥓 bacon|🥩 steak meat beef|🍖 meat bone
🍗 chicken leg|🍔 burger|🍟 fries|🍕 pizza|🌭 hot dog|🥪 sandwich|🌮 taco|🌯 burrito|🥗 salad|🍝 spaghetti pasta|🍜 noodles soup|🍣 sushi|🍚 rice|🥟 dumpling empanada|🍦 ice cream|🍩 donut|🍪 cookie|🎂 cake birthday|🍰 cake slice|🧁 cupcake|🍫 chocolate|🍿 popcorn movie|🍯 honey badger|🥛 milk|☕ coffee gm|🫖 teapot|🍵 tea|🧉 mate|🍺 beer|🍻 beers cheers|🥂 champagne cheers|🍷 wine|🥃 whisky|🍸 cocktail|🍾 champagne bottle celebrate|🧃 juice`],
  ['Fun and travel', `
🎉 party tada congratulations|🎊 confetti party|🎈 balloon|🎁 gift present|🎅 santa christmas|🎆 fireworks new year|🎵 music note|🎶 music notes|🎤 microphone sing|🎧 headphones music|🎸 guitar|🎹 piano|🥁 drum|🎨 art paint|🎬 movie film|🎮 game controller|🎲 dice|♟️ chess|🧩 puzzle|⚽ football soccer|🏀 basketball|🏈 american football|⚾ baseball|🎾 tennis|🏐 volleyball|🏓 ping pong|🥊 boxing
🏋️ gym weights|🚴 bike cycling|🏊 swim|🏄 surf|⛷️ ski|🎣 fishing|🚗 car|🚕 taxi|🚌 bus|🚲 bicycle|🏍️ motorbike|🚆 train|✈️ plane fly travel|🚁 helicopter|🛸 ufo|⛵ boat sail|🚢 ship|⚓ anchor|🏠 house home|🏡 house garden|🏢 office building|🏰 castle|🗽 liberty|🗿 moai stone|🏝️ island|🏖️ beach|🏕️ camping|🌃 night city|🌅 sunrise gm morning|🌇 sunset|🌉 bridge
🇦🇷 argentina flag|🇦🇹 austria flag|🇧🇷 brazil flag|🇨🇭 switzerland flag|🇩🇪 germany flag|🇪🇸 spain flag|🇪🇺 europe flag|🇫🇷 france flag|🇬🇧 britain uk flag|🇮🇹 italy flag|🇲🇽 mexico flag|🇵🇹 portugal flag|🇷🇴 romania flag|🇸🇻 el salvador flag|🇺🇸 usa america flag`],
];

export interface Emoji { sign: string; words: string }
export interface EmojiGroup { name: string; emojis: Emoji[] }

export const EMOJIS: EmojiGroup[] = GROUPS.map(([name, text]) => ({
  name,
  emojis: text.trim().split(/[|\n]/).map(line => ({ sign: line.slice(0, line.indexOf(' ')), words: line.slice(line.indexOf(' ') + 1) })),
}));

const ALL = EMOJIS.flatMap(group => group.emojis);

// Every word that is typed must begin one of the emoji's words. Those that match the first word come first.
export function findEmojis(text: string): Emoji[] {
  const typed = text.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!typed.length) return [];
  const found = ALL.filter(({ sign, words }) => sign === typed[0] || typed.every(t => words.split(' ').some(word => word.startsWith(t))));
  return [...found].sort((a, b) => Number(b.words.startsWith(typed[0])) - Number(a.words.startsWith(typed[0])));
}
