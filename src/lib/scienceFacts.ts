import type { ScienceFact, ScienceFactField } from '../types';

const SEEN_FACTS_STORAGE_KEY = 'hearth_seen_science_facts_v1';

export const SCIENCE_FACT_FIELDS: ScienceFactField[] = [
  'Physics',
  'Astronomy',
  'Biology',
  'Chemistry',
  'Medicine',
  'Computing',
  'Earth & Space',
  'Mathematics',
];

export const CURATED_SCIENCE_FACTS: ScienceFact[] = [
  // Physics (12)
  {
    id: 'phy-1',
    year: 'c. 250 BCE',
    field: 'Physics',
    title: 'Archimedes and the buoyant crown',
    fact: 'Archimedes formulated the principle that an immersed object is buoyed up by a force equal to the weight of fluid it displaces, allowing density to be checked without damaging a metal object.',
  },
  {
    id: 'phy-2',
    year: '1581',
    field: 'Physics',
    title: 'Pendulums keep steady time',
    fact: 'Legend holds that young Galileo Galilei noticed a swinging chandelier in Pisa Cathedral took the same time per swing regardless of arc width, sparking his study of pendulum motion.',
  },
  {
    id: 'phy-3',
    year: '1666',
    field: 'Physics',
    title: 'White light splits into a spectrum',
    fact: 'During the Cambridge plague closure, Isaac Newton passed sunlight through a glass prism and proved that white light is a mixture of colors rather than pure light altered by glass.',
  },
  {
    id: 'phy-4',
    year: '1820',
    field: 'Physics',
    title: 'A compass reveals electromagnetism',
    fact: 'Hans Christian Ørsted discovered that electric current running through a wire deflected a nearby compass needle, establishing the first experimental link between electricity and magnetism.',
  },
  {
    id: 'phy-5',
    year: '1831',
    field: 'Physics',
    title: 'Faraday induces electric current',
    fact: 'Michael Faraday pushed a magnet through a coil of copper wire and generated electricity, uncovering electromagnetic induction—the physical principle behind almost every modern power generator.',
  },
  {
    id: 'phy-6',
    year: '1843',
    field: 'Physics',
    title: 'Brewing beer helped measure heat',
    fact: 'James Prescott Joule, whose family ran a brewery, carefully measured how mechanical paddling warmed water, demonstrating that mechanical work and heat are interconvertible forms of energy.',
  },
  {
    id: 'phy-7',
    year: '1865',
    field: 'Physics',
    title: 'Maxwell unites light and magnetism',
    fact: 'James Clerk Maxwell calculated the speed of electromagnetic waves from his equations and found it matched the measured speed of light, revealing that light itself is an electromagnetic wave.',
  },
  {
    id: 'phy-8',
    year: '1895',
    field: 'Physics',
    title: 'Accidental discovery of X-rays',
    fact: 'Wilhelm Röntgen noticed a coated screen glowing across his darkened lab while experimenting with cathode-ray tubes, and soon captured the first X-ray photograph of his wife Anna Bertha’s hand.',
  },
  {
    id: 'phy-9',
    year: '1900',
    field: 'Physics',
    title: 'Planck quantizes energy',
    fact: 'To explain the color spectrum of glowing hot objects, Max Planck reluctantly proposed that energy is emitted in discrete packets called quanta, inadvertently opening the door to quantum physics.',
  },
  {
    id: 'phy-10',
    year: '1909',
    field: 'Physics',
    title: 'Atoms are mostly empty space',
    fact: 'When Ernest Rutherford’s assistants Hans Geiger and Ernest Marsden fired alpha particles at ultra-thin gold foil, a tiny fraction bounced straight back—leading Rutherford to deduce the dense atomic nucleus.',
  },
  {
    id: 'phy-11',
    year: '1918',
    field: 'Physics',
    title: 'Emmy Noether links symmetry to physics',
    fact: 'Mathematician Emmy Noether proved that every continuous symmetry in nature corresponds to a conservation law—for instance, time-translation symmetry guarantees conservation of energy.',
  },
  {
    id: 'phy-12',
    year: '1947',
    field: 'Physics',
    title: 'The first point-contact transistor',
    fact: 'John Bardeen, Walter Brattain, and William Shockley built a tiny germanium amplifier at Bell Labs that launched solid-state electronics and eventually made pocket computers possible.',
  },

  // Astronomy (12)
  {
    id: 'ast-1',
    year: 'c. 240 BCE',
    field: 'Astronomy',
    title: 'Measuring Earth with a stick and a well',
    fact: 'Eratosthenes compared the noon shadow in Alexandria with sunlight reaching the bottom of a deep well in Syene and calculated Earth’s circumference remarkably close to its true value.',
  },
  {
    id: 'ast-2',
    year: '1543',
    field: 'Astronomy',
    title: 'De revolutionibus shifts the center',
    fact: 'Nicolaus Copernicus published his heliocentric model shortly before his death, placing the Sun near the center of the planetary system and simplifying explanations of retrograde motion.',
  },
  {
    id: 'ast-3',
    year: '1609',
    field: 'Astronomy',
    title: 'Kepler breaks the circle habit',
    fact: 'Using Tycho Brahe’s painstaking naked-eye observations of Mars, Johannes Kepler abandoned perfect circles and discovered that planets travel along elliptical orbits around the Sun.',
  },
  {
    id: 'ast-4',
    year: '1610',
    field: 'Astronomy',
    title: 'Jupiter has its own moons',
    fact: 'Pointing his improved refracting telescope at Jupiter, Galileo spotted four bright points changing position night after night—clear proof that not everything in the sky orbits Earth.',
  },
  {
    id: 'ast-5',
    year: '1676',
    field: 'Astronomy',
    title: 'Light has a finite speed',
    fact: 'Ole Rømer noticed eclipses of Jupiter’s moon Io arrived later when Earth was farther from Jupiter, giving the first quantitative proof that light does not travel instantaneously.',
  },
  {
    id: 'ast-6',
    year: '1781',
    field: 'Astronomy',
    title: 'A musician discovers Uranus',
    fact: 'William Herschel, originally an oboist and composer, built his own reflecting telescopes and spotted a pale disk in Gemini that turned out to be the first planet discovered with a telescope.',
  },
  {
    id: 'ast-7',
    year: '1846',
    field: 'Astronomy',
    title: 'Neptune found by mathematics first',
    fact: 'Urbain Le Verrier and John Couch Adams independently analyzed wobbles in Uranus’s orbit and predicted where an unseen planet should sit; Johann Galle found Neptune near that spot the very night he looked.',
  },
  {
    id: 'ast-8',
    year: '1912',
    field: 'Astronomy',
    title: 'Henrietta Swan Leavitt’s cosmic ruler',
    fact: 'Working as a human “computer” at Harvard, Henrietta Swan Leavitt discovered that Cepheid variable stars’ pulse rates reveal their true brightness, turning them into standard candles for cosmic distances.',
  },
  {
    id: 'ast-9',
    year: '1925',
    field: 'Astronomy',
    title: 'Stars are mostly hydrogen and helium',
    fact: 'In her doctoral thesis, Cecilia Payne-Gaposchkin deduced from stellar spectra that hydrogen and helium vastly outnumber heavier elements in stars—a finding initially doubted, then confirmed.',
  },
  {
    id: 'ast-10',
    year: '1929',
    field: 'Astronomy',
    title: 'The expanding universe',
    fact: 'Combining Vesto Slipher’s redshift measurements with his own distance estimates using Cepheids, Edwin Hubble showed that distant galaxies recede faster the farther away they lie.',
  },
  {
    id: 'ast-11',
    year: '1964',
    field: 'Astronomy',
    title: 'Radio static from the early universe',
    fact: 'Arno Penzias and Robert Wilson cleaned pigeon droppings out of a horn antenna trying to eliminate persistent hiss—only to learn they had detected the cosmic microwave background echo of the Big Bang.',
  },
  {
    id: 'ast-12',
    year: '1967',
    field: 'Astronomy',
    title: 'Jocelyn Bell Burnell finds pulsars',
    fact: 'Scanning miles of chart-recorder paper as a graduate student, Jocelyn Bell Burnell spotted an extraordinarily regular radio pulse every 1.337 seconds, revealing rapidly spinning neutron stars.',
  },

  // Biology (12)
  {
    id: 'bio-1',
    year: '1665',
    field: 'Biology',
    title: 'Hooke names the biological cell',
    fact: 'Examining thin slices of cork through a compound microscope, Robert Hooke saw tiny box-like chambers that reminded him of monks’ rooms and coined the word “cell.”',
  },
  {
    id: 'bio-2',
    year: '1674',
    field: 'Biology',
    title: 'A cloth merchant spots microbes',
    fact: 'Using single-lens microscopes of his own making, Antonie van Leeuwenhoek inspected pond water and dental plaque, becoming the first person to document bacteria and protozoa.',
  },
  {
    id: 'bio-3',
    year: '1859',
    field: 'Biology',
    title: 'Darwin publishes natural selection',
    fact: 'After years of correspondence—and a manuscript arriving from Alfred Russel Wallace—Charles Darwin published On the Origin of Species, explaining biodiversity through descent with modification.',
  },
  {
    id: 'bio-4',
    year: '1866',
    field: 'Biology',
    title: 'Pea plants reveal rules of inheritance',
    fact: 'Abbot Gregor Mendel carefully cross-bred thousands of pea plants in Brno, uncovering dominant and recessive inheritance ratios that went largely unnoticed until rediscovered in 1900.',
  },
  {
    id: 'bio-5',
    year: '1902',
    field: 'Biology',
    title: 'Chromosomes carry hereditary units',
    fact: 'Walter Sutton and Theodor Boveri independently noticed that chromosomes split and pair during cell division just like Mendel’s predicted hereditary factors.',
  },
  {
    id: 'bio-6',
    year: '1952',
    field: 'Biology',
    title: 'Photo 51 unveils the DNA helix',
    fact: 'Rosalind Franklin and Raymond Gosling captured X-ray diffraction image Photo 51, showing the unmistakable X-pattern that helped establish DNA’s double-helix geometry.',
  },
  {
    id: 'bio-7',
    year: '1967',
    field: 'Biology',
    title: 'Ancient bacteria moved inside cells',
    fact: 'Lynn Margulis revived and championed endosymbiotic theory, showing that mitochondria and chloroplasts evolved from free-living bacteria engulfed by ancestral host cells.',
  },
  {
    id: 'bio-8',
    year: '1970',
    field: 'Biology',
    title: 'The deep-sea ecosystem without sunlight',
    fact: 'While biologists had assumed all food webs depended on sunlight, the 1977 Alvin dive to Galápagos hydrothermal vents uncovered giant tube worms powered entirely by chemosynthetic bacteria.',
  },
  {
    id: 'bio-9',
    year: '1983',
    field: 'Biology',
    title: 'Barbara McClintock’s jumping genes',
    fact: 'Studying speckled corn kernels for decades, Barbara McClintock proved that DNA segments called transposons can move around a genome and switch other genes on or off.',
  },
  {
    id: 'bio-10',
    year: '1983',
    field: 'Biology',
    title: 'Copying DNA in a test tube',
    fact: 'Kary Mullis conceived the polymerase chain reaction (PCR), pairing thermal cycling with heat-tolerant enzymes from hot-spring bacteria to amplify tiny traces of DNA millions of times over.',
  },
  {
    id: 'bio-11',
    year: '1990',
    field: 'Biology',
    title: 'A third domain of life',
    fact: 'By comparing ribosomal RNA sequences, Carl Woese demonstrated that microbes once lumped together as bacteria actually included a distinct domain: Archaea.',
  },
  {
    id: 'bio-12',
    year: '2012',
    field: 'Biology',
    title: 'Repurposing bacterial immune scissors',
    fact: 'Jennifer Doudna, Emmanuelle Charpentier, and colleagues demonstrated how the bacterial CRISPR-Cas9 defense system could be programmed with RNA to edit specific DNA sequences.',
  },

  // Chemistry (11)
  {
    id: 'che-1',
    year: '1661',
    field: 'Chemistry',
    title: 'Separating chemistry from alchemy',
    fact: 'In The Sceptical Chymist, Robert Boyle challenged the four-element view of earth, water, air, and fire, advocating quantitative experiments to identify true chemical elements.',
  },
  {
    id: 'che-2',
    year: '1774',
    field: 'Chemistry',
    title: 'Isolating “dephlogisticated air”',
    fact: 'Joseph Priestley focused sunlight onto mercuric oxide and released oxygen gas, though Antoine Lavoisier soon recognized its true role in combustion and gave oxygen its name.',
  },
  {
    id: 'che-3',
    year: '1789',
    field: 'Chemistry',
    title: 'Mass is conserved in reactions',
    fact: 'With help from Marie-Anne Pierrette Paulze’s meticulous lab records and illustrations, Antoine Lavoisier weighed reactants and products in sealed vessels to establish conservation of mass.',
  },
  {
    id: 'che-4',
    year: '1803',
    field: 'Chemistry',
    title: 'Atoms return in whole-number ratios',
    fact: 'Meteorologist and chemist John Dalton noticed gases combine in simple whole-number weight ratios and proposed each chemical element consists of atoms with a characteristic weight.',
  },
  {
    id: 'che-5',
    year: '1828',
    field: 'Chemistry',
    title: 'Bridging inorganic and organic chemistry',
    fact: 'Friedrich Wöhler synthesized urea from inorganic ammonium cyanate, shattering the belief that organic molecules could only be produced by a mysterious “vital force” inside living things.',
  },
  {
    id: 'che-6',
    year: '1869',
    field: 'Chemistry',
    title: 'Mendeleev leaves deliberate blanks',
    fact: 'Dmitri Mendeleev arranged elements by atomic weight and recurring properties—and boldly left gaps for undiscovered elements like gallium and germanium, accurately predicting their traits.',
  },
  {
    id: 'che-7',
    year: '1898',
    field: 'Chemistry',
    title: 'Refining pitchblende in a leaky shed',
    fact: 'Working through tons of uranium ore residue by hand, Marie and Pierre Curie isolated polonium and radium, coining the term “radioactivity” for atoms that emit energy from within.',
  },
  {
    id: 'che-8',
    year: '1907',
    field: 'Chemistry',
    title: 'The first fully synthetic plastic',
    fact: 'Leo Baekeland reacted phenol and formaldehyde under heat and pressure to create Bakelite, the first moldable synthetic polymer that reshaped electrical insulation and household design.',
  },
  {
    id: 'che-9',
    year: '1913',
    field: 'Chemistry',
    title: 'Atomic number orders the table',
    fact: 'Using X-ray spectroscopy, Henry Moseley showed that each element’s identity comes from its nuclear charge (atomic number), resolving quirks in the weight-ordered periodic table.',
  },
  {
    id: 'che-10',
    year: '1956',
    field: 'Chemistry',
    title: 'The crystal structure of vitamin B12',
    fact: 'Dorothy Crowfoot Hodgkin solved the remarkably complex three-dimensional structure of vitamin B12 with X-ray crystallography—a triumph requiring early electronic computers.',
  },
  {
    id: 'che-11',
    year: '1974',
    field: 'Chemistry',
    title: 'Tracing CFCs to the ozone layer',
    fact: 'Mario Molina and F. Sherwood Rowland calculated that long-lived chlorofluorocarbons drift into the stratosphere and break down ozone, leading directly to the 1987 Montreal Protocol.',
  },

  // Medicine (11)
  {
    id: 'med-1',
    year: '1747',
    field: 'Medicine',
    title: 'Citrus wins the first naval trial',
    fact: 'Scottish physician James Lind divided twelve sailors with scurvy into pairs receiving different remedies; those given oranges and lemons recovered rapidly, showcasing an early controlled clinical trial.',
  },
  {
    id: 'med-2',
    year: '1796',
    field: 'Medicine',
    title: 'Cowpox protects against smallpox',
    fact: 'Following folk wisdom that milkmaids rarely caught smallpox, Edward Jenner inoculated a boy with cowpox matter and demonstrated immunity—giving rise to the word “vaccine” from the Latin for cow.',
  },
  {
    id: 'med-3',
    year: '1847',
    field: 'Medicine',
    title: 'Handwashing slashes maternity fever',
    fact: 'Ignaz Semmelweis drastically lowered childbed fever mortality in Vienna by requiring doctors to wash their hands in chlorinated lime solution before entering the delivery ward.',
  },
  {
    id: 'med-4',
    year: '1854',
    field: 'Medicine',
    title: 'Mapping a cholera pump in Soho',
    fact: 'John Snow plotted London cholera deaths on a street map and traced the cluster to the Broad Street water pump, proving cholera was waterborne decades before its bacterium was widely accepted.',
  },
  {
    id: 'med-5',
    year: '1861',
    field: 'Medicine',
    title: 'Swan-neck flasks refute spontaneous life',
    fact: 'Louis Pasteur boiled broth in flasks with curved necks that trapped airborne dust; the broth stayed clear indefinitely, bolstering germ theory and inspiring pasteurization.',
  },
  {
    id: 'med-6',
    year: '1906',
    field: 'Medicine',
    title: 'Spotting individual neurons with ink',
    fact: 'Using Camillo Golgi’s silver stain, Santiago Ramón y Cajal drew breathtaking portraits of brain tissue and proved the nervous system is made of distinct individual cells, not one continuous web.',
  },
  {
    id: 'med-7',
    year: '1921',
    field: 'Medicine',
    title: 'Insulin turns a fatal diagnosis treatable',
    fact: 'Frederick Banting, Charles Best, James Collip, and John Macleod isolated and purified pancreatic insulin in Toronto, transforming type 1 diabetes from a death sentence into a manageable condition.',
  },
  {
    id: 'med-8',
    year: '1928',
    field: 'Medicine',
    title: 'Mold clears a petri dish',
    fact: 'Returning from holiday, Alexander Fleming saw a Penicillium mold colony halting nearby bacteria; years later, Howard Florey, Ernst Chain, and Norman Heatley turned penicillin into a mass-produced antibiotic.',
  },
  {
    id: 'med-9',
    year: '1953',
    field: 'Medicine',
    title: 'The polio vaccine goes public',
    fact: 'After Jonas Salk’s inactivated polio vaccine passed a massive 1.8-million-child trial in 1955, he famously declined to patent it, remarking that you could not patent the sun.',
  },
  {
    id: 'med-10',
    year: '1972',
    field: 'Medicine',
    title: 'Ancient texts guide a malaria cure',
    fact: 'Reading a 4th-century Chinese handbook by Ge Hong, Tu Youyou tried a cold-ether extraction of sweet wormwood and isolated artemisinin, saving millions of lives from malaria.',
  },
  {
    id: 'med-11',
    year: '1984',
    field: 'Medicine',
    title: 'A bacterium causes stomach ulcers',
    fact: 'To overturn orthodoxy blaming ulcers purely on stress and acid, Barry Marshall famously swallowed a broth of Helicobacter pylori, proving it triggered gastritis before curing himself with antibiotics.',
  },

  // Computing (11)
  {
    id: 'cmp-1',
    year: '1804',
    field: 'Computing',
    title: 'Punched cards weave silk patterns',
    fact: 'Joseph Marie Jacquard’s loom read sequences of punched wooden cards to automate complex brocade weaves—an idea later borrowed by both Charles Babbage and Herman Hollerith.',
  },
  {
    id: 'cmp-2',
    year: '1843',
    field: 'Computing',
    title: 'Ada Lovelace writes the first algorithm',
    fact: 'Translating an article on Babbage’s Analytical Engine, Ada Lovelace appended Notes containing an algorithm for Bernoulli numbers and envisioned machines manipulating symbols and music, not just sums.',
  },
  {
    id: 'cmp-3',
    year: '1936',
    field: 'Computing',
    title: 'Turing imagines a universal machine',
    fact: 'To solve a foundational puzzle in mathematical logic, Alan Turing described a simple tape-reading abstract machine capable of simulating any computable procedure—the blueprint for stored-program computers.',
  },
  {
    id: 'cmp-4',
    year: '1945',
    field: 'Computing',
    title: 'Six women program the ENIAC',
    fact: 'Kathleen McNulty, Jean Jennings, Betty Snyder, Marlyn Wescoff, Frances Bilas, and Ruth Lichterman wired and programmed ENIAC’s ballistic calculations entirely by hand, laying early foundations of software engineering.',
  },
  {
    id: 'cmp-5',
    year: '1947',
    field: 'Computing',
    title: 'A real moth in the relay',
    fact: 'Engineers working with Grace Hopper on Harvard’s Mark II taped a trapped moth into their logbook labeled “First actual case of bug being found”—popularizing the already-existing term “debugging.”',
  },
  {
    id: 'cmp-6',
    year: '1948',
    field: 'Computing',
    title: 'Claude Shannon quantifies information',
    fact: 'In a single Bell Labs paper, Claude Shannon coined the “bit” and proved how to send messages reliably through noisy channels—mathematics that underpins Wi-Fi, compression, and streaming video.',
  },
  {
    id: 'cmp-7',
    year: '1952',
    field: 'Computing',
    title: 'Grace Hopper builds the first compiler',
    fact: 'Convinced programmers shouldn’t write raw numeric machine codes forever, Grace Hopper developed the A-0 system, paving the way for human-readable programming languages like COBOL.',
  },
  {
    id: 'cmp-8',
    year: '1968',
    field: 'Computing',
    title: 'The Mother of All Demos',
    fact: 'Douglas Engelbart’s team unveiled the computer mouse, hypertext links, video conferencing, and collaborative real-time editing all in a single 90-minute live demonstration in San Francisco.',
  },
  {
    id: 'cmp-9',
    year: '1969',
    field: 'Computing',
    title: 'The first ARPANET message crashes at “LO”',
    fact: 'Students attempting to send “LOGIN” from UCLA to Stanford crashed the remote host after just two letters—making “LO” (as in “Lo and behold”) the accidental first message on the early internet.',
  },
  {
    id: 'cmp-10',
    year: '1969',
    field: 'Computing',
    title: 'Software that saved the Moon landing',
    fact: 'Margaret Hamilton’s team designed the Apollo 11 flight software to prioritize critical tasks; minutes before touchdown, it shed low-priority radar displays and kept the lander safely descending.',
  },
  {
    id: 'cmp-11',
    year: '1989',
    field: 'Computing',
    title: 'Tim Berners-Lee pitches a “vague” web',
    fact: 'His supervisor scribbled “Vague, but exciting” on Tim Berners-Lee’s CERN memo proposing hyperlinked documents across the internet—the modest start of the World Wide Web.',
  },

  // Earth & Space (11)
  {
    id: 'ear-1',
    year: '1600',
    field: 'Earth & Space',
    title: 'Earth itself is a giant magnet',
    fact: 'William Gilbert sculpted a spherical lodestone called a terrella and showed a tiny compass needle behaved on its surface just like compasses on Earth, deducing our planet acts as a magnet.',
  },
  {
    id: 'ear-2',
    year: '1785',
    field: 'Earth & Space',
    title: 'James Hutton uncovers deep time',
    fact: 'Observing tilted and flat rock layers meeting at Siccar Point in Scotland, James Hutton concluded Earth’s geology operates over vast spans with “no vestige of a beginning.”',
  },
  {
    id: 'ear-3',
    year: '1811',
    field: 'Earth & Space',
    title: 'Mary Anning unearths marine dragons',
    fact: 'Walking the eroding cliffs of Lyme Regis as a girl, Mary Anning excavated the first complete Ichthyosaur and later Plesiosaur skeletons, revolutionizing early paleontology.',
  },
  {
    id: 'ear-4',
    year: '1856',
    field: 'Earth & Space',
    title: 'Eunice Newton Foote measures CO₂ heat',
    fact: 'Filling glass cylinders with air, moist air, and carbon dioxide in sunlight, Eunice Newton Foote demonstrated CO₂ trapped extra heat—three years before John Tyndall’s more detailed infrared experiments.',
  },
  {
    id: 'ear-5',
    year: '1912',
    field: 'Earth & Space',
    title: 'Continents fit like puzzle pieces',
    fact: 'Alfred Wegener pointed out matching coastlines, mountain belts, and identical fossils on opposite sides of the Atlantic to propose continental drift, though geologists awaited plate tectonics for its engine.',
  },
  {
    id: 'ear-6',
    year: '1936',
    field: 'Earth & Space',
    title: 'Inge Lehmann finds Earth’s solid inner core',
    fact: 'Studying faint seismic waves from a New Zealand earthquake that shouldn’t have reached Denmark, seismologist Inge Lehmann proved Earth hides a solid inner core inside its liquid outer core.',
  },
  {
    id: 'ear-7',
    year: '1953',
    field: 'Earth & Space',
    title: 'Mapping the hidden ocean floor',
    fact: 'Marie Tharp painstakingly drew sonar depth profiles by hand and discovered a giant rift valley running along the Mid-Atlantic Ridge, providing vital visual proof of seafloor spreading.',
  },
  {
    id: 'ear-8',
    year: '1956',
    field: 'Earth & Space',
    title: 'Radiometric clocks date Earth',
    fact: 'By measuring lead isotopes inside ancient meteorites free from geological recycling, Clair Patterson pinned down Earth’s age at roughly 4.55 billion years—and also exposed ubiquitous leaded-gasoline contamination.',
  },
  {
    id: 'ear-9',
    year: '1958',
    field: 'Earth & Space',
    title: 'The Keeling Curve begins breathing',
    fact: 'Charles David Keeling installed a precision carbon dioxide analyzer atop Mauna Loa in Hawaii, capturing both the steady annual rise of CO₂ and the seasonal dip as northern forests leaf out each spring.',
  },
  {
    id: 'ear-10',
    year: '1961',
    field: 'Earth & Space',
    title: 'Rounding decimals births chaos theory',
    fact: 'Meteorologist Edward Lorenz re-ran a weather simulation entering 0.506 instead of 0.506127 and watched the forecasts diverge wildly—revealing sensitive dependence on initial conditions, or the “butterfly effect.”',
  },
  {
    id: 'ear-11',
    year: '1962',
    field: 'Earth & Space',
    title: 'Hand-checked math for orbital flight',
    fact: 'Before boarding Friendship 7, astronaut John Glenn asked mathematician Katherine Johnson to verify the electronic computer’s orbital trajectory by hand—telling engineers, “If she says they’re good, then I’m ready to go.”',
  },

  // Mathematics (10)
  {
    id: 'mat-1',
    year: 'c. 300 BCE',
    field: 'Mathematics',
    title: 'Euclid builds geometry from five axioms',
    fact: 'In Alexandria, Euclid organized centuries of geometry into The Elements using crisp definitions and axioms; it remained a core textbook across cultures for more than two millennia.',
  },
  {
    id: 'mat-2',
    year: '628 CE',
    field: 'Mathematics',
    title: 'Brahmagupta treats zero as a number',
    fact: 'In his treatise Brahmasphutasiddhanta, Indian mathematician Brahmagupta laid out explicit arithmetic rules for calculating with both zero and negative numbers, calling them debts and fortunes.',
  },
  {
    id: 'mat-3',
    year: 'c. 820 CE',
    field: 'Mathematics',
    title: 'The origin of “algebra” and “algorithm”',
    fact: 'Persian scholar Muhammad ibn Musa al-Khwarizmi wrote a systematic guide to solving equations whose Arabic title, al-jabr, gave us “algebra,” while his Latinized name gave us “algorithm.”',
  },
  {
    id: 'mat-4',
    year: '1202',
    field: 'Mathematics',
    title: 'Fibonacci spreads Hindu-Arabic numerals',
    fact: 'In Liber Abaci, Leonardo of Pisa introduced European merchants to the ten-digit positional number system—and slipped in the rabbit puzzle that produced his famous sequence.',
  },
  {
    id: 'mat-5',
    year: '1654',
    field: 'Mathematics',
    title: 'Dice letters launch probability theory',
    fact: 'When a gambler asked how to divide stakes fairly if a dice game ended early, Blaise Pascal and Pierre de Fermat exchanged a brilliant series of letters that created mathematical probability.',
  },
  {
    id: 'mat-6',
    year: '1736',
    field: 'Mathematics',
    title: 'Bridges of Königsberg spark graph theory',
    fact: 'Asking whether anyone could walk across all seven bridges of Königsberg exactly once, Leonhard Euler stripped the map down to dots and lines—inventing topology and graph theory.',
  },
  {
    id: 'mat-7',
    year: '1858',
    field: 'Mathematics',
    title: 'Nightingale’s rose chart saves lives',
    fact: 'Florence Nightingale invented the striking polar area diagram to prove to British Parliament that poor sanitation—not battlefield wounds—caused most deaths in Crimean War hospitals.',
  },
  {
    id: 'mat-8',
    year: '1931',
    field: 'Mathematics',
    title: 'Gödel reveals limits of formal proof',
    fact: 'At age 25, Kurt Gödel proved that any consistent mathematical system rich enough for basic arithmetic contains true statements that can never be proven inside that system itself.',
  },
  {
    id: 'mat-9',
    year: '1965',
    field: 'Mathematics',
    title: 'Rediscovering the Fast Fourier Transform',
    fact: 'James Cooley and John Tukey published an algorithm that dramatically accelerated Fourier transforms—a trick Gauss had sketched in 1805—revolutionizing audio, medical imaging, and digital signal processing.',
  },
  {
    id: 'mat-10',
    year: '1994',
    field: 'Mathematics',
    title: 'Closing a 358-year-old margin note',
    fact: 'After working largely in secret for seven years, Andrew Wiles (with Richard Taylor) completed the proof of Fermat’s Last Theorem using deep links between elliptic curves and modular forms.',
  },
];

function loadSeenIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEEN_FACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveSeenIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEEN_FACTS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function drawThreeScienceFacts(excludeIds: string[] = []): ScienceFact[] {
  const excludeSet = new Set(excludeIds);
  let seenIds = loadSeenIds();
  let seenSet = new Set(seenIds);

  let pool = CURATED_SCIENCE_FACTS.filter((f) => !seenSet.has(f.id) && !excludeSet.has(f.id));
  if (pool.length < 3) {
    // Reset seen pool while avoiding immediate back-to-back repeats
    seenIds = [];
    seenSet = new Set();
    pool = CURATED_SCIENCE_FACTS.filter((f) => !excludeSet.has(f.id));
    if (pool.length < 3) {
      pool = [...CURATED_SCIENCE_FACTS];
    }
  }

  const shuffled = shuffle(pool);
  const picked: ScienceFact[] = [];
  const usedFields = new Set<ScienceFactField>();

  // First pass: prefer 3 distinct scientific fields for variety
  for (const candidate of shuffled) {
    if (picked.length === 3) break;
    if (!usedFields.has(candidate.field)) {
      picked.push({ ...candidate, source: 'curated' });
      usedFields.add(candidate.field);
    }
  }

  // Second pass: fill any remaining slots if fewer than 3 fields remained
  if (picked.length < 3) {
    const pickedIds = new Set(picked.map((f) => f.id));
    for (const candidate of shuffled) {
      if (picked.length === 3) break;
      if (!pickedIds.has(candidate.id)) {
        picked.push({ ...candidate, source: 'curated' });
        pickedIds.add(candidate.id);
      }
    }
  }

  const updatedSeen = [...new Set([...seenIds, ...picked.map((f) => f.id)])];
  saveSeenIds(updatedSeen);

  return picked;
}

export async function fetchAiScienceFacts(
  excludeTitles: string[] = [],
  completedStep?: string
): Promise<ScienceFact[] | null> {
  try {
    const res = await fetch('/api/ai/science-facts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ excludeTitles, completedStep }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data?.facts) || data.facts.length === 0) return null;

    const validFields = new Set<ScienceFactField>(SCIENCE_FACT_FIELDS);
    const parsed: ScienceFact[] = data.facts
      .slice(0, 3)
      .map((item: Record<string, unknown>, idx: number) => {
        const rawField = String(item.field ?? 'Physics') as ScienceFactField;
        const field: ScienceFactField = validFields.has(rawField) ? rawField : 'Physics';
        return {
          id: `ai-fact-${Date.now().toString(36)}-${idx}`,
          year: String(item.year ?? '').trim() || 'History',
          field,
          title: String(item.title ?? 'Scientific Milestone').trim(),
          fact: String(item.fact ?? '').trim(),
          source: 'ai' as const,
        };
      })
      .filter((f: ScienceFact) => f.fact.length > 0);

    return parsed.length === 3 ? parsed : null;
  } catch {
    return null;
  }
}
