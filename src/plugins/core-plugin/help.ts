import type { PluginApi } from '@arkadia/plugin-types';

type HelpEntry = { section: string } | { cmd: string; desc: string };
const isCmd = (e: HelpEntry): e is { cmd: string; desc: string } => 'cmd' in e;

export function setupHelpAliases(api: PluginApi): void {
  const printHelp = () => {
    const cmdColor = api.colors.fromHex('#7dd3fc');
    const borderColor = api.colors.fromHex('#4b5563');

    const rows: HelpEntry[] = [
      { section: 'HELP' },
      { cmd: 'help!', desc: 'show this help' },

      { section: 'KNOWLEDGE' },
      { cmd: 'wiedza20', desc: '20 nearest missing knowledge entries in the current GMCP domain' },

      { section: 'COMBAT' },
      { cmd: 'bd / bd-', desc: 'advance with c1 after own/team kills / stop (5s cooldown)' },
      { cmd: 'c', desc: 'attack target 1 (zabij CEL)' },
      { cmd: 'c<n>', desc: "attack enemy <n> from the client's list (/z n)" },
      { cmd: 'z [target/1–4]', desc: 'zabij named target or by slot' },
      { cmd: 'z1 / z2 / z3 / z4', desc: 'attack target by slot' },
      { cmd: 'dp', desc: 'attack all 4 targets in reverse priority' },
      { cmd: 'set <target>', desc: 'set targets 1–4 with ordinal prefixes' },
      { cmd: 'set1–4 <what>', desc: 'set individual target verbatim' },
      { cmd: 'xxx', desc: 'stop fighting' },
      { cmd: 'pyk+ / pyk-', desc: 'auto-attack for 15 min / off' },
      { cmd: 'zas+ / zas-', desc: 'preview automatic team cover / off; prints command and reason (own HP at least 4/7)' },
      { cmd: 'next!', desc: 'print N E X T visual banner' },

      { section: 'BATTLE PRESETS' },
      {
        cmd: 'b* presets',
        desc: 'b_wsiowe bakb bbod bcz bgb bgrz bhas bjas bkis bkur bryb bstr bszcz bu bwy bzbo bzol',
      },

      { section: 'PARTY SHIELD (10 keys)' },
      { cmd: 'rz', desc: 'order team to shield you (/rz @)' },
      { cmd: 'qq ww ee rr tt yy uu ii oo pp', desc: 'shield team member #1–10' },
      { cmd: '<key>w', desc: 'mark that member as defense target' },
      { cmd: '<key>x', desc: 'hide behind that member' },
      { cmd: '<key>z', desc: 'order team to shield that member' },

      { section: 'BIND' },
      { cmd: 'f+ <cmd>', desc: 'set persistent functional bind' },
      { cmd: 'f+! <cmd>', desc: 'set one-shot bind (clears after use)' },
      { cmd: 'f', desc: 'execute functional bind' },
      { cmd: 'f-', desc: 'clear functional bind' },

      { section: 'MULTIBIND' },
      { cmd: 'doo / doo2–doo4', desc: 'run action from multibind slot 1–4' },
      { cmd: 'doo+ <action>', desc: 'set multibind slot 1' },
      { cmd: 'doo-', desc: 'clear multibind slot 1' },

      { section: 'WEAPONS / SHEATHING' },
      { cmd: 'dob / db', desc: 'draw the selected loadout' },
      { cmd: 'dob1 / dob2', desc: 'Jens loadout: two-handed sword / sword and shield' },
      { cmd: 'dob1–dob5', desc: 'Gertruda and Karakson loadouts: swords / axes / maces / sword and mace / sword and axe' },
      { cmd: 'dobm', desc: 'Jens: draw the sword only' },
      { cmd: 'dobs', desc: 'draw dagger from ornate scabbard' },
      { cmd: 'opus', desc: 'sheathe dagger into ornate scabbard' },
      { cmd: 'opu', desc: 'put away weapons and wrap in cloak' },
      { cmd: 'skift', desc: 'swap worn shield for one from bag' },
      { cmd: 'dobny', desc: 're-arm after weapon break' },
      { cmd: 'nytarcz', desc: 'replace broken shield' },
      { cmd: 'zb!', desc: 'toggle armor on/off' },
      { cmd: 'macka!', desc: 'evaluate one-handed mace then drop' },
      { cmd: 'miecz!', desc: 'evaluate two-handed sword then drop' },
      { cmd: 'tar!', desc: 'evaluate shield then drop' },
      { cmd: 'wpr <what>', desc: 'swap gemstone in wielded weapon' },

      { section: 'EQUIPMENT / BAGS' },
      { cmd: 'la+', desc: 'lamp on sequence' },
      { cmd: 'la-', desc: 'lamp off sequence' },
      { cmd: 'naplam', desc: 'fill lamp with oil' },
      { cmd: 'sus', desc: 'extinguish lamp' },
      { cmd: 'napt', desc: 'open worn bag and fill it' },
      { cmd: 'obb', desc: 'look into worn bag' },
      { cmd: 'ot', desc: 'open worn bag' },
      { cmd: 'zt', desc: 'close worn bag' },
      { cmd: 'otu', desc: 'wrap in cloak' },
      { cmd: 'zpla', desc: 'wear cloak and fasten with brooch' },
      { cmd: 'r+ / r-', desc: 'lay out cloak to rest / stand up and re-wear' },
      { cmd: 'sk', desc: 'sprawdz kierunki' },
      { cmd: 'wlz <what>', desc: 'put into worn bag (| for multiple)' },
      { cmd: 'wyj <what>', desc: 'take from worn bag (| for multiple)' },
      { cmd: 'wyjzb', desc: 'take all armor out of bag' },
      { cmd: 'pj <text>', desc: 'open room container, przejrzyj <text>' },
      { cmd: 'we <what>', desc: 'open room container, take from it' },
      { cmd: 'wl <what>', desc: 'open room container, put into it' },
      { cmd: 'pj+ <m>|<d>', desc: 'bind container to this room (kufer|kufra)' },
      { cmd: 'pj- / pj?', desc: 'unbind room container / show current' },
      { cmd: 'pr <text>', desc: 'przeczytaj <text>' },
      { cmd: 'wz', desc: 'take armor from body, evaluate, drop' },
      { cmd: 've <item>', desc: 'take item from cart' },
      { cmd: 'vl <item>', desc: 'put item into cart' },
      { cmd: 'wywal <item>', desc: 'take from bag and drop' },
      { cmd: 'skk', desc: 'loot chests / coffers / sarcophagi' },
      { cmd: 'wsu <item>', desc: 'try ring on each finger' },
      { cmd: 'okk', desc: 'evaluate stone and put it away' },
      { cmd: 'ciach', desc: 'cut heads off up to 4 bodies' },
      { cmd: 'ciach2', desc: 'draw dagger, cut 4 heads, sheathe' },
      { cmd: 'skiftc', desc: 'move bodies 5–8 to clear space' },
      { cmd: 'rozkok / rozkok2', desc: 'open 5 / 14 cocoons and loot' },
      { cmd: 'wytj', desc: 'take eggs from 4 nests' },
      { cmd: 'sop', desc: 'place animal on left shoulder' },
      { cmd: 'napw', desc: 'fill a bag with remains and drop it' },
      { cmd: 'kolczyki+ / kolczyki-', desc: 'put on / remove all earrings and nose piercing' },
      { cmd: 'ktbuty', desc: 'take yellow boots from up to 5 bodies' },
      { cmd: 'wple', desc: 'move scraps and stones from bag to backpack' },
      { cmd: 'luk', desc: 'lock revolving door with signet ring' },
      { cmd: 'aabn', desc: 'unlock and open revolving door' },
      { cmd: 'zwal', desc: 'refill bag, take out and equip weapons + armor' },

      { section: 'LOOT' },
      { cmd: 'b+', desc: 'once after death: loot body, ground weapons/armor, then skk' },
      { cmd: 'w1–w20', desc: 'take everything from body N' },
      { cmd: 'm1–m20', desc: 'take coins from body N' },
      { cmd: 'b1–b20', desc: 'take weapon from body N' },
      { cmd: 'wyt1–wyt99', desc: 'cut everything from body N' },
      { cmd: 'wytw', desc: 'cut first body, then pack the remains' },
      { cmd: 'ww0', desc: 'strip weapons and armor from 8 bodies' },
      { cmd: 'mx[N]', desc: 'take coins from location + N bodies (default 5)' },
      { cmd: 'work / wgob / wcam', desc: 'take configured loot and fill the worn bag' },
      { cmd: 'whas', desc: 'take HAS loot and fill worn backpack + sack' },
      { cmd: 'w <ork|gob|cam|has>', desc: 'take loot for the selected group' },
      { cmd: 'spork / spgob / spcam / sphas', desc: 'sell loot for the selected group' },
      { cmd: 'sp <ork|gob|cam|has>', desc: 'sell loot for the selected group' },
      { cmd: 'sall', desc: 'run the loot-selling sequence' },
      { cmd: 'zlom+ / zlom-', desc: 'enable / disable scrap equipment mode' },
      { cmd: 'zlomuj', desc: 'take everything, drop remains, fill worn bag' },
      { cmd: 'groups', desc: 'show configured loot groups' },

      { section: 'FLASK' },
      { cmd: 'buk', desc: 'drink from flask' },
      { cmd: 'buk+ / buk-', desc: 'attach / detach flask' },
      { cmd: 'buk2', desc: 'quick drink: open bag, take flask, drink, put back' },
      { cmd: 'kub', desc: 'drink from cup' },
      { cmd: 'nap', desc: 'drink water to full' },
      { cmd: 'pbuk <person>', desc: 'detach flask and give to someone' },

      { section: 'HERBS' },
      { cmd: 'zi', desc: 'search for herbs (with repeat, /zio_szukaj)' },
      { cmd: 'ziizc [N] / ziizc stop', desc: 'Gertruda: follow Droga Czaszek gathering herbs (default 4 steps) / stop' },
      { cmd: 'zii [dir] [N]', desc: 'walk N times searching herbs, then pack (default idz, 4×)' },
      { cmd: 'zx[N]', desc: 'pack herbs into pouches (/zio_pakuj)' },
      { cmd: 'ziel [N] / ziel!', desc: 'auto-gather across N rooms / stop route' },
      { cmd: 'obz / obz!', desc: 'herb reserve (/ziola_pokaz) / herb UI (/ziola)' },
      { cmd: 'zisort!', desc: 'sort all herbs into category pouches' },
      { cmd: 'spziola', desc: 'take junk herbs from pouches and sell them' },
      { cmd: 'mana+ / st+ / zm+', desc: 'load herb set: mana / steroids / zm' },

      { section: 'SMOKING' },
      { cmd: 'smoke', desc: 'light pipe (full sequence)' },
      { cmd: 'smokec / cyg', desc: 'light cigar from box / quick cigar' },
      { cmd: 'tytind / tytud', desc: 'stash / take tobacco from box' },
      { cmd: 'skod', desc: 'empty the ashtray' },

      { section: 'COIN' },
      { cmd: 'otm', desc: 'open coin pouch and take coins' },
      { cmd: 'ztm', desc: 'close coin pouch' },
      { cmd: 'ztm1', desc: 'sort coins in pouch (shake out copper)' },
      { cmd: 'ztm2', desc: 'put copper and silver into worn bag' },
      { cmd: 'zden', desc: 'denominate coins from worn bag' },
      { cmd: 'zden2', desc: 'denominate coins from ornate backpack' },

      { section: 'MAIL' },
      { cmd: 'pl<N>', desc: 'read mail message N' },
      { cmd: 'li1–li4', desc: 'mail categories: 1=unread 2=received 3=sent 4=unsent' },
      { cmd: 'sms <text>', desc: 'quick mail: write, message, tl, send' },
      { cmd: 'send', desc: 'send animal' },
      { cmd: 'fw / fwd <args>', desc: 'forward mail (F/f)' },

      { section: 'TRAVEL / ARRIVAL' },
      { cmd: 'op+ / opp', desc: 'auto-board when transport arrives' },
      { cmd: 'op++', desc: 'auto-board, then auto-disembark on arrival' },
      { cmd: 'ned+ / nedd', desc: 'auto-disembark after reaching shore' },
      { cmd: 'na_statek', desc: 'arm boarding alert (visual block on board)' },
      { cmd: 'test-arrival', desc: 'simulate ship arrival line' },
      { cmd: 'ned', desc: 'disembark from raft or ship' },
      { cmd: 'op', desc: 'board transport (arm trigger, buy ticket, board)' },
      { cmd: 'opw', desc: 'board carriage / wagon / coach' },
      { cmd: 'wzb', desc: 'jump overboard and check gps' },
      { cmd: 'kigge', desc: 'board ship, loot, disembark' },

      { section: 'SEA / DIVING' },
      { cmd: 'mr+ / mr-', desc: 'enable / disable sea module (enabled by default)' },
      { cmd: 'wyp!', desc: 'cancel sea sequences and surface automatically' },
      { cmd: 'nur! <N>', desc: 'dive to depth N with auto-dive' },
      { cmd: 'nurek!', desc: 'pearl diver mode (depth 3, auto-per8 on bottom)' },
      { cmd: 'nurk <dir>', desc: 'full pearl routine: dive 3, search, move, search, surface 3' },
      { cmd: 'per! <dir>', desc: 'move then 5x search bottom' },
      { cmd: 'per4 / per8', desc: 'search bottom 4x / 8x' },
      { cmd: 'perly!', desc: 'open 5 shells with dagger, take pearls' },
      { cmd: 'wrak!', desc: 'szukaj wraku (8x), then notify' },
      { cmd: 'wodor! <dir>', desc: 'seaweed gathering mode in direction' },
      { cmd: 'bur!', desc: 'follow marked map route; search bottom 4x per step' },
      { cmd: 'bur!!', desc: 'continue amber route; one step if loop is inactive' },
      { cmd: 'qu', desc: 'cancel all sea modes and pending commands' },

      { section: 'TEAM' },
      { cmd: 'ps', desc: 'introduce yourself' },
      { cmd: 'ws', desc: 'support / buff ally' },
      { cmd: 'xx / xxb / xxc', desc: 'stop shielding / blocking / reading' },
      { cmd: 'xp', desc: 'stop current action' },
      { cmd: 'pd', desc: 'leave team' },
      { cmd: 'obd', desc: 'inspect team' },
      { cmd: 'pm / pmd', desc: 'sneak / sneak with team' },
      { cmd: 'prpr <n|imie>', desc: 'pass leadership to team slot n (or a name)' },
      { cmd: 'wylap', desc: 'decline team names missing from the DB' },
      { cmd: 'wylap <imie>', desc: 'decline one name (odmien) and remember it' },
      { cmd: 'wylap lista', desc: 'list remembered declensions' },
      { cmd: 'wylap zapomnij', desc: 'forget remembered declensions' },
      { cmd: 'lamanieres!', desc: 'reset shield-break state' },
      { cmd: 'lamanietest!', desc: 'replay fake shield-break lines (no commands sent)' },
      { cmd: 'kol_manewr / kol_rozkaz', desc: 'arm maneuver / order readiness timer' },
      { cmd: 'man!', desc: 'print the maneuver-ready reminder immediately' },
      { cmd: 'bp', desc: 'zablokuj przeciwnika (block enemy escape)' },
      { cmd: 'bloktest!', desc: 'replay fake block lines (no commands sent)' },

      { section: 'ANTYFLOOD' },
      { cmd: 'af0', desc: 'hide nothing' },
      { cmd: 'af1', desc: 'hide shield churn, blocked attacks, guards (default)' },
      { cmd: 'af2', desc: 'as af1 + hide weapon drawing' },
      { cmd: 'antyflood+ / antyflood-', desc: 'synonyms for af1 / af0' },

      { section: 'OPTIONS' },
      { cmd: 'opa', desc: 'show panic options' },
      { cmd: 'opa0–7', desc: 'set panic level (0=never … 7=swietna kondycja)' },
      { cmd: 'przyjm+ / przyjm-', desc: 'toggle receiving on/off' },
      { cmd: 'op1–3', desc: 'description level (kazda/druzyna/swoja)' },
      { cmd: 'opi+ / opi-', desc: 'toggle brief mode' },
      { cmd: 'res', desc: 'show resistances' },

      { section: 'HP / KONDYCJE' },
      { cmd: 'k', desc: 'kondycja wszystkich + zmeczenie' },
      { cmd: 'kon!', desc: 'test all HP states via /fake' },

      { section: 'STATS' },
      { cmd: 'stat', desc: 'kill stats (/zabici)' },
      { cmd: 'stat2', desc: 'detailed kill stats (/zabici2)' },
      { cmd: 'pos', desc: 'character progress (/postepy)' },
      { cmd: 'pos2', desc: 'detailed progress (/postepy2)' },

      { section: 'MAP' },
      { cmd: '?hl <color> [roomId]', desc: 'highlight room on map' },
      { cmd: '?hl remove [roomId]', desc: 'remove room highlight (restores previous)' },
      { cmd: '?hl clear', desc: 'destroy all highlights' },
      { cmd: 'col1 / col2 / col3', desc: 'highlight current room pink / green / orange' },
      { cmd: 'col0', desc: 'remove current room highlight' },
      { cmd: 'mran', desc: 'move in a random direction from current room' },

      { section: 'WALKER / ZC + PUSTKOWIA' },
      { cmd: 'wk', desc: 'show saved location shortcuts' },
      { cmd: 'wk_all', desc: 'show all shortcuts, including unreachable ones' },
      { cmd: 'wk_mobile', desc: 'show the mobile shortcut table on any screen' },
      { cmd: 'wk <shortcut>', desc: 'walk to a saved location with the client walker' },
      { cmd: 'wk <shortcut> !', desc: 'walk to a saved location with the client walker' },
      { cmd: 'wk+ <key> [label]', desc: 'save or update a Walker shortcut for the active character' },

      { section: 'POKONIUCHY' },
      { cmd: 'poko+ / poko-', desc: 'enable / disable automatic creature tracking' },
      { cmd: 'poko / poko_lista', desc: 'show saved creatures and distances' },
      { cmd: 'pokow', desc: 'open the graphical creature locations window' },
      { cmd: 'poko_dodaj <opis>', desc: 'save any description at the current location' },
      { cmd: 'poko_dodaj <ID> <opis>', desc: 'save a description at the specified map location' },
      { cmd: 'poko_tu', desc: 'refresh the creature description at this location' },
      { cmd: 'poko_status', desc: 'check for findings shared by other players' },
      { cmd: 'poko_reset', desc: 'remove all saved creatures' },
      { cmd: 'poko_zglos', desc: 'report a Pokoniuchy bug or idea on GitHub' },
      { cmd: 'poko_help', desc: 'show Pokoniuchy commands and list controls' },

      { section: 'TROLLE / MOB LOCATIONS' },
      { cmd: 'tro / tro_lista', desc: 'show the 30 nearest entries of selected types with actions' },
      { cmd: 'tro_all', desc: 'show every entry of selected types' },
      { cmd: 'tro_typ [typ,typ / wszystkie / domyslne]', desc: 'show or change the shared mob type filter' },
      { cmd: 'trow', desc: 'open the graphical troll locations window' },
      { cmd: 'tro!', desc: 'walk to the nearest reachable living troll of the selected types' },
      { cmd: 'gt+ / gt-', desc: 'enable / disable automatic troll map notes (Gertruda)' },

      { section: 'LOCATIONS' },
      { cmd: 'pcg', desc: 'pry up the black stone' },
      { cmd: 'pwyj', desc: 'sneak to exit' },
      { cmd: 'szcz / przec', desc: 'squeeze through a crack / generic' },
      { cmd: 'odr', desc: 'try multiple methods to open a door' },
      { cmd: 'radoor <door> <dir>', desc: 'open with signet ring, go through, re-lock' },
      { cmd: 'br', desc: 'knock on gate (zastukaj we wrota)' },
      { cmd: 'br2', desc: 'ring bell / gong / pull cord' },
      { cmd: 'qk', desc: 'lift grate / slab / hatch' },
      { cmd: 'ods!', desc: 'push slab aside' },
      { cmd: 'obsa / osa / zsa', desc: 'examine / open / close sarcophagus' },
      { cmd: 'lyspr / lyspr2', desc: 'light lamp (or candle), sp, extinguish' },
      { cmd: 'pdz / pdk / pdp', desc: 'swim to body / branch / trunk' },
      { cmd: 'pal!', desc: 'try to set a hut on fire' },
      { cmd: 'wod!', desc: 'water area navigation sequence' },
      { cmd: 'xblav', desc: 'Blav puzzle sequence' },
      { cmd: 'xblekitni', desc: 'lever puzzle (Blekitnokrwisci)' },
      { cmd: 'xdru', desc: 'examine stone slabs puzzle' },

      { section: 'BROKILON' },
      { cmd: 'brok+ / brok-', desc: 'enable / disable Brokilon trigger set' },
      { cmd: 'broktime_test', desc: 'test the 100-second countdown (requires brok+)' },
      { cmd: 'brokstop', desc: 'stop and hide the Brokilon countdown' },
      { cmd: 'brokszuk', desc: 'show search progress for all six places' },
      { cmd: 'brokszuk_reset', desc: 'reset Brokilon search progress' },
      { cmd: 'brokszuk_test', desc: 'replay four searches via /fake, then show status' },
      { cmd: 'ha1 / ha2', desc: 'say the saved Brokilon password' },
      { cmd: 'ha1 <password> / ha2 <password>', desc: 'set and save the first / second Brokilon password' },
      { cmd: 'ql', desc: 'examine the golden tomb' },
      { cmd: 'take', desc: 'unlock, open, and loot the coffin' },
      { cmd: 'sjj', desc: 'open tombs and take golden keys' },
      { cmd: 'klr / kll', desc: 'read inscription and use key in right / left lock' },
      { cmd: 'xb', desc: 'loot the golden tomb' },
      { cmd: 'szu', desc: 'open and search the golden tomb' },
      { cmd: 'cut', desc: 'draw dagger, cut strap, sheathe when cut finishes' },
      { cmd: 'al!', desc: 'inspect Brokilon puzzle objects' },
      { cmd: 'p1–p6', desc: 'search successive Brokilon puzzle objects' },

      { section: 'MISC' },
      { cmd: 'ze [dir]', desc: 'zerknij (quick look)' },
      { cmd: 'hi', desc: 'hide (schowaj)' },
      { cmd: 'siad', desc: 'sit down (random spot from the prompt)' },
      { cmd: 'tab', desc: 'read notice board / tablets' },
      { cmd: 'i1–5', desc: 'movement speed presets' },
      { cmd: 'vid', desc: 'print ruszam, then /dalej 2 and /walkerw' },
      { cmd: 'ooo', desc: 'pull down hood' },
      { cmd: 'pile <target>', desc: 'throw ball at target, auto-retrieve after delay' },
      { cmd: 'wj [target]', desc: 'wskaz (point at)' },
      { cmd: 'brr', desc: 'shake off water (8 times)' },
      { cmd: 'piek!', desc: 'order bread at bakery' },
      { cmd: 'zl', desc: 'ask a seller about an order' },
      { cmd: 'zl!', desc: 'show orders and auto-refresh on seller response' },
      { cmd: 'napwsz', desc: 'sharpen all weapons and repair all armor' },
      { cmd: 'idl', desc: 'send stan every 15–25 min for 3 hours' },
      { cmd: 'ti!', desc: 'stopwatch toggle (start/stop)' },
      { cmd: 'ti!+', desc: 'stopwatch force reset' },
      { cmd: 'prr', desc: 'stop current action, sea / zii / ziel / ziizc sequences and PYK' },
      { cmd: 'zakrec!', desc: 'spin the wheel (random result)' },
      { cmd: 'gale!', desc: 'navigate through galeon with random delays' },
      { cmd: 'hide+ / hide-', desc: 'toggle association listing + signet ring' },
      { cmd: 'rp!', desc: 'reload plugins' },
      { cmd: 'sig <text>', desc: 'print --> <text> to output' },
      { cmd: 'przepasc!', desc: 'loud warning: TAM PRZEPASC!' },
      { cmd: '< <item>', desc: 'sell item (sprzedaj)' },
      { cmd: 'logg', desc: 'mark interesting section in log' },
      { cmd: 'pjpb', desc: 'przejrzyj pobieznie' },
      { cmd: 'kt', desc: 'who is online (kto)' },
      { cmd: 'maketemp <pat> <cmds>', desc: 'arm one-shot trigger for commands' },
      { cmd: 'szuk! <pattern>', desc: 'one-shot search with visual alert' },
      { cmd: 'mgfn <text>', desc: 'megaphone print' },
      { cmd: 'liczpatrol', desc: 'count patrol members' },
      { cmd: '++ / ´´', desc: 'light / extinguish candle' },
      { cmd: 'keys', desc: 'display dungeon key reference list' },

      { section: 'TMPK' },
      { cmd: 'tmpk', desc: 'list highlight mob list' },
      { cmd: 'tmpk+ <name>', desc: 'add mob to highlight list' },
      { cmd: 'tmpk- [name]', desc: 'remove mob from list (or last)' },
      { cmd: 'tmpk--', desc: 'clear entire highlight list' },

      { section: 'DEBUG' },
      { cmd: '?map [id]', desc: 'print current or specific room JSON' },
      { cmd: '?gmcp [path]', desc: 'print GMCP state (or sub-path)' },

      { section: 'EMOTES' },
      {
        cmd: 'emotes',
        desc: 'ce, cmo, haha, hm?, kiw, krz1, krz2, kurw, ma, mach, obr, par, pod, pok, pokr, roll, roz, semig, usr1–3, uwa, wypat, wyb, wytr, wys1–2, zag, zagw, zam, zar, zat, zd',
      },
    ];

    type Cmd = { cmd: string; desc: string };

    // Entries that are short enough pack two-per-line; longer ones span the
    // full width on their own line.
    const isWide = (e: Cmd) => e.cmd.length > 20 || e.desc.length > 34;

    const packed = rows.filter(isCmd).filter((e) => !isWide(e));
    const cmdW = Math.max(0, ...packed.map((e) => e.cmd.length));
    const descW = Math.max(0, ...packed.map((e) => e.desc.length));
    const GAP = '   ';
    const cellW = cmdW + 2 + descW;
    const lineW = cellW * 2 + GAP.length;

    const printBorder = (text: string) => {
      const buf = new api.AnsiAwareBuffer(text);
      buf.color([0, text.length], borderColor);
      api.output.print(buf);
    };

    const cell = (e: Cmd) => `${e.cmd.padEnd(cmdW)}  ${e.desc}`;

    const printRow = (left: Cmd, right?: Cmd) => {
      const line = right ? cell(left).padEnd(cellW) + GAP + cell(right) : cell(left);
      const buf = new api.AnsiAwareBuffer(line);
      buf.color([0, left.cmd.length], cmdColor);
      if (right) {
        const r = cellW + GAP.length;
        buf.color([r, r + right.cmd.length], cmdColor);
      }
      api.output.print(buf);
    };

    let pending: Cmd | null = null;
    const flush = () => {
      if (pending) {
        printRow(pending);
        pending = null;
      }
    };

    printBorder('─'.repeat(lineW));
    printBorder(' My Aliases');

    for (const row of rows) {
      if (!isCmd(row)) {
        flush();
        const label = ` ${row.section} `;
        printBorder(`──${label}${'─'.repeat(Math.max(0, lineW - label.length - 2))}`);
      } else if (isWide(row)) {
        flush();
        printRow(row);
      } else if (pending) {
        printRow(pending, row);
        pending = null;
      } else {
        pending = row;
      }
    }
    flush();

    printBorder('─'.repeat(lineW));
  };

  api.aliases.register(/^help!$/i, () => {
    printHelp();
    return true;
  });
}
