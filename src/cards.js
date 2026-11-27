// Info-card content for each piece of equipment.
// Source: Egyptian Code for Fire Protection of Buildings, Part 1 (4th ed., 2007).
// "§" = clause, "p." = page number printed in the code (checked against the page images). Only Part 1 is used; where Part 1
// hands a topic to Part 3 (not available here) the card says so rather than
// inventing numbers. "General" lines are common practice, not code text.

export const CARDS = {
  'sprinkler': {
    name: 'Sprinkler head',
    group: 'Sprinklers',
    what: 'An automatic water nozzle fixed to the red sprinkler pipework under the ceiling. The pipes are always full of water under pressure.',
    how: 'A small glass bulb, filled with liquid, holds the head shut. When hot smoke under the ceiling reaches the bulb’s rated temperature, the bulb bursts and that one head sprays water. Only heads heated by the fire open, not the whole room.',
    code: [
      ['Where the code requires “automatic suppression”, it means automatic water sprinklers, or another automatic system where the code names one for that case.', '§3-9-1-1 · p.91'],
      ['Water flowing in the system raises the fire alarm. In a sprinklered area, required heat detectors may be left out if the sprinklers start the alarm when water flows.', '§3-9-2-2 · p.91'],
      ['With sprinklers installed, some other requirements may be reduced. The code states each reduction where it applies.', '§3-9-1-2 · p.91'],
      ['The choice of system type, design, installation, inspection, testing and maintenance follow Part 3 of the code.', '§3-9-2-1 · p.91'],
    ],
    sound: 'water',
  },
  'gate-valve': {
    name: 'Sprinkler riser & main control valve',
    group: 'Sprinklers',
    what: 'The vertical red pipe brings water up from the supply to the sprinkler pipes in the ceiling. The valve with the red hand-wheel can shut off the whole system.',
    how: 'The valve must stay open. If it is closed by mistake, the sprinklers have no water. That is why the code asks for it to be monitored.',
    code: [
      ['Where supervision is required, everything that could stop the sprinklers working is monitored, and any fault gives a distinct audible signal at the control panel.', '§3-9-4-1 · p.91'],
      ['The main control valve on the sprinkler supply gives an alarm when it is closed, for any reason.', '§3-9-4-1 (a) · p.91'],
      ['Water tanks used for other purposes too: alarm when the level drops below what the sprinklers need. Fire pumps: alarm on power loss, on pump start, and on failure to start automatically.', '§3-9-4-1 (b, c) · p.92'],
    ],
  },
  'hose-cabinet': {
    name: 'Fire hose reel cabinet',
    group: 'Firefighting water',
    what: 'A red cabinet with a rubber hose wound on a reel, always connected to water. Trained people can use it to fight a fire early, before the fire brigade arrives.',
    how: 'Open the door, turn on the valve, pull the hose out towards the fire and open the nozzle. The hose stays full of water, so it is ready at once.',
    code: [
      ['Hose reels use hose of 19–38 mm, placed so that a 30 m hose plus a 6 m water throw can reach every part of the floor.', '§3-10-7 · p.98–99'],
      ['Mounted no higher than 1.5 m, easy to see, and always charged with water.', '§3-10-7 · p.98–99'],
      ['Hose reels do not replace the riser landing valves that the fire brigade uses.', '§3-10-7 · p.98–99'],
    ],
  },
  'brigade-inlet': {
    name: 'Fire brigade inlet',
    group: 'Firefighting water',
    what: 'A connection where the fire engine plugs in its hoses to pump water into the building’s riser pipes.',
    how: 'Firefighters connect hoses from the pump to these couplings. A non-return valve stops the water flowing back out. In a real building this sits on the outside wall; it is shown inside here so you can see it up close.',
    code: [
      ['Male couplings that match the local fire appliances (or a two-way collecting head), with a non-return valve.', '§3-10-5-3 · §3-10-5-5 · p.95–96'],
      ['On the outside wall, visible from the fire appliance and no more than 18 m from its pump, protected and clearly marked.', '§3-10-5-3 · §3-10-5-5 · p.95–96'],
      ['At least one riser is needed once any floor is higher than 16 m. Above 28 m, or in any high-rise building, risers must be “wet” (always full of water).', '§3-10-5-1 · §3-10-5-2 · p.95'],
    ],
  },
  'call-point': {
    name: 'Manual call point',
    group: 'Detection & alarm',
    what: 'The red box on the wall that anyone can press to raise the fire alarm.',
    how: 'If you see a fire, press the centre of the box firmly. The alarm sounds through the building and the control panel shows where it was pressed.',
    code: [
      ['A fire alarm system has three parts: initiating devices (like this call point) → control panel → indicating devices (bells, sounders).', '§3-8-1-6 · p.89'],
      ['The alarm can start manually (call points), by automatic detection, or when a sprinkler system operates.', '§3-8-2-1 (a) · p.90'],
      ['Every circuit is supervised: a fault in the wiring gives a trouble signal.', '§3-8-1-4 · p.89'],
    ],
  },
  'alarm-bell': {
    name: 'Fire alarm bell',
    group: 'Detection & alarm',
    what: 'An indicating device: it tells everyone in the building that there is a fire.',
    how: 'When the control panel receives an alarm from a call point, a detector or the sprinklers, it rings the bells. Tap “Play sound” to hear it.',
    code: [
      ['Single-stage alarm: everyone is alerted at once. Two-stage alarm: a coded pre-signal first reaches trained staff, then a continuous general alarm sounds everywhere.', '§3-8-2-1 (b) · p.90'],
      ['Two-stage is used where a general alarm could cause panic, where occupants can’t be trained, or where a supervised evacuation is better.', '§3-8-2-2 · p.90'],
      ['Control equipment sits in a Fire Control Centre that staff and the fire brigade can reach.', '§3-8-3-1 · p.90'],
    ],
    sound: 'bell',
  },
  'smoke-detector': {
    name: 'Smoke detector',
    group: 'Detection & alarm',
    what: 'A ceiling device that senses smoke, usually before people notice a fire.',
    how: 'Smoke drifting up enters the detector’s chamber. When it detects smoke, it sends a signal to the control panel, which raises the alarm automatically.',
    code: [
      ['Detection and alarm systems are required wherever Parts 5 and 6 of the code, or the authority, ask for them.', '§3-8-1-1 · p.89'],
      ['Design, installation and testing follow Part 3 of the code.', '§3-8-1-2 · p.89'],
      ['Automatic detection is one of the ways an alarm can start.', '§3-8-2-1 (a) · p.90'],
    ],
  },
  'heat-detector': {
    name: 'Heat detector',
    group: 'Detection & alarm',
    what: 'A ceiling device that reacts to heat instead of smoke. Useful where smoke detectors would give false alarms, such as kitchens or dusty areas.',
    how: 'It signals the control panel when the air reaches a set temperature, or when the temperature rises very quickly.',
    code: [
      ['In an area protected by sprinklers, required heat detectors may be left out if the sprinkler system starts the alarm when water flows.', '§3-9-2-2 · p.91'],
      ['Design, installation and testing of detection follow Part 3 of the code.', '§3-8-1-2 · p.89'],
    ],
  },
  'ext-powder': {
    name: 'Dry powder extinguisher',
    group: 'Extinguishers',
    what: 'A portable extinguisher filled with dry chemical powder, for small fires in the early stage.',
    how: 'Remember P-A-S-S: Pull the pin, Aim at the base of the fire, Squeeze the handle, Sweep side to side. Keep a safe way out behind you.',
    general: true,
    code: [
      ['Where the code requires manual extinguishers (portable or on wheels), their types, sizes and locations must follow Part 3 of the code.', '§3-9-5-1 · p.92'],
    ],
    note: 'Part 3 is not covered here, so this card gives no sizes or spacing. The how-to-use tips are general good practice, not code text.',
  },
  'ext-co2': {
    name: 'CO₂ extinguisher',
    group: 'Extinguishers',
    what: 'A portable extinguisher filled with carbon dioxide gas. Recognise it by the black horn. Good for electrical equipment and flammable liquids, and it leaves no residue.',
    how: 'Use P-A-S-S like other extinguishers. Hold only the handle, never the horn: it gets extremely cold. In small closed rooms CO₂ reduces oxygen, so leave once the fire is out.',
    general: true,
    code: [
      ['Where the code requires manual extinguishers (portable or on wheels), their types, sizes and locations must follow Part 3 of the code.', '§3-9-5-1 · p.92'],
    ],
    note: 'Part 3 is not covered here, so this card gives no sizes or spacing. The usage tips are general good practice, not code text.',
  },
  'exit-sign': {
    name: 'Exit sign',
    group: 'Escape',
    what: 'A sign that shows people the way out of the building.',
    how: 'Signs above exits mark the door. Signs along the route add an arrow pointing the way. They must stay lit, even in a power cut.',
    code: [
      ['Exit signs carry the word “مخرج EXIT” in Arabic and English, with letters at least 8 cm high. Symbols or one language only need the authority’s approval.', '§4-3-6-3 · p.127'],
      ['Along routes to an exit, signs add an arrow showing the escape direction (both ways if escape is possible both ways).', '§4-3-6-4 · p.127'],
      ['Signs are lit while the building is occupied, and on the emergency lighting where that is required.', '§4-3-6-5 · §4-3-6-6 · p.127'],
      ['Best contrast: red or green on a matte white background. Signs must look the same throughout the building.', '§4-3-6-2 · §4-3-6-7 · p.127'],
    ],
    note: 'Spot the difference: this sign is English only, with white letters on green. Compare that with what the code asks for.',
  },
  'emergency-light': {
    name: 'Emergency light',
    group: 'Escape',
    what: 'A light with its own backup power that switches on by itself when the normal lights fail, so people can still see the escape route.',
    how: 'Normally it stays charged and off. In a power cut it turns on automatically, with no one touching it.',
    code: [
      ['Escape routes are lit to at least 25 lux at floor level whenever the building is occupied, laid out so that one failed lamp leaves no area dark.', '§4-3-7-1 · §4-3-7-4 · p.128'],
      ['On power failure, emergency lighting comes on automatically (a generator may take up to 10 s) and keeps at least 10 lux at floor level.', '§4-3-8-2 · §4-3-8-3 · §4-3-8-4 · p.129'],
      ['Duration: 2 h in high-rise buildings, 1½ h in institutional buildings, 1 h in all other cases.', '§4-3-8-2 · p.129'],
      ['Fittings no higher than 1 m above the floor are preferred, because smoke hides high ones.', '§4-3-8-6 · p.129'],
    ],
  },
  'exit-doors': {
    name: 'Fire exit doors',
    group: 'Escape',
    what: 'Doors on the escape route, with push bars so they open with one push, even in a crowd and in the dark.',
    how: 'Push the bar and the door swings outwards, in the direction people are escaping. They close by themselves to keep smoke and fire out.',
    code: [
      ['Exit doors are side-hinged swinging doors that open at least 90°, in the escape direction, by hand, with no key or tool.', '§4-4-1-1 · §4-4-1-2 · p.131'],
      ['Fire doors are self-closing and latching. Holding them open is only allowed on a device released by a detector, with the authority’s approval.', '§3-3-4-4 (b, c, h) · p.52'],
      ['As a rule each floor needs at least 2 exits.', '§4-2-2-1 · Table 4-C · p.118'],
      ['Exits are placed far apart (at least half the longest diagonal of the floor, never less than 10 m) so everyone has an alternative way out.', '§4-2-2-3 · p.119'],
    ],
  },
};

export const SOURCE = 'Egyptian Code for Fire Protection of Buildings, Part 1 (4th ed., 2007). § = clause, p. = page number printed in the code.';
