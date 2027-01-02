import { readFileSync, writeFileSync } from 'node:fs';

const existingText = readFileSync(
  '/home/adam/.grok/worktrees/gf-wordseek-midi/src/lib/crossword/clues.tsv',
  'utf8',
);
const existing = new Map();
for (const line of existingText.split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const tab = line.indexOf('\t');
  existing.set(line.slice(0, tab), line.slice(tab + 1));
}

/** New answers only. Existing clues stay as solvers already know them. */
const added = `
ACE	A perfect tennis serve
ACT	One bit of a play
ADD	Find the sum
AGE	Years since you were born
AGO	Back in time
AIM	Point a camera
AIR	What we breathe
ALL	The whole amount
AND	Along with
ANT	A picnic pest
ANY	Whichever one
APE	A gorilla or a chimp
ARM	The limb that bends at the elbow
ART	Paintings and drawings
ASK	Pose a question
ATE	Finished a meal
AWE	A feeling of wonder
BAG	What groceries go in
BAT	A flying mammal, or a baseball club
BAY	A curved stretch of coast
BED	The place you sleep
BEE	A honey maker
BIG	Not small
BIT	A small piece
BOW	A ribbon knot
BOX	A cardboard container
BOY	A young fellow
BUD	A flower not yet open
BUG	A small creepy crawler
BUS	City transport on wheels
BUT	On the other hand
BUY	Pay money for
CAB	A taxi
CAN	Is able to
CAR	A family vehicle
CAT	A purring pet
COW	A farm animal that moos
CUB	A young bear
CUP	A holder for tea
CUT	Slice with scissors
DAD	A father
DAY	From sunrise to sunset
DIG	Scoop out soil
DIM	Not very bright
DIP	A quick swim
DOG	A barking pet
EAR	On each side of the head
EAT	Have a meal
EGG	What a hen lays
ELF	A storybook helper at the North Pole
ELM	A shady tree
EVE	The night before
EYE	You see with it
FAR	A long way off
FEW	Not many
FIG	A soft purple fruit
FIN	A fish steers with it
FIR	An evergreen tree
FIT	In good shape
FIX	Repair
FLY	Travel through the air
FOG	A thick mist
FOX	A clever red animal
FUN	A good time
FUR	The warm coat on an animal
GAP	An opening
GAS	Fuel for a car
GEM	A precious stone
GET	Go and fetch
GOT	Received
GUM	A chewy treat
GUY	A fellow
GYM	A place to work out
HAM	Deli meat from a pig
HAT	Something worn on the head
HAY	Dried grass for horses
HEN	A female chicken
HER	That woman
HID	Stayed out of sight
HIM	That man
HIP	The joint above the thigh
HIT	Strike a baseball
HOG	A large pig
HOP	Jump on one foot
HOT	Very warm
HOW	In what way
HUG	A warm squeeze
HUM	Sing without words
ICE	Frozen water
INK	Fluid in a pen
INN	A small hotel
IVY	A climbing green vine
JAM	A sweet partner for toast
JAR	A glass container
JAW	It holds your teeth
JET	A fast airplane
JOB	Work you are paid for
JOY	Great happiness
JUG	A pitcher with a handle
KID	A child
LAB	A room for science class
LAP	Where a cat curls up
LAW	A rule of the land
LID	A cover for a pot
LIE	Rest flat
LIP	The edge of the mouth
LOG	A cut piece of a tree
LOW	Close to the ground
MAD	Angry
MAN	An adult fellow
MAP	A paper guide to the streets
MAT	A small rug by the door
MAY	Is allowed to
MEN	Adult fellows
MIX	Stir together
MOM	A mother
MUD	Wet dirt
NAP	A short sleep
NEW	Just made or just bought
NOD	A yes with the head
NOT	The word that says no
NOW	At this moment
NUN	A woman who lives in a convent
NUT	An almond or a pecan
OAK	A sturdy tree that drops acorns
OAR	A paddle for a rowboat
OAT	A grain in the breakfast bowl
OIL	A fat used for cooking
OLD	Not new
ONE	A single thing
OUR	Belonging to us
OUT	Not in
OWE	Still need to pay
OWL	A bird that hunts at night
OWN	Have as yours
PAD	A tablet for writing
PAL	A good friend
PAN	A skillet
PAT	A gentle tap
PEA	A small green vegetable
PEN	A tool for writing
PET	An animal that lives with you
PIE	Dessert in a crust
PIG	A farm animal that oinks
PIN	A sharp fastener
PIT	The center of a peach
POD	The case a pea grows in
POP	A dad, informally
POT	A deep cooking vessel
PUP	A baby dog
RAG	A cloth for cleaning
RAN	Moved fast
RAT	A long-tailed rodent
RAW	Not cooked
RAY	A beam of light
RIB	A bone in the chest
RIM	The edge of a cup
RIP	Tear open
ROD	A pole for fishing
ROW	A line of seats
RUG	A covering for the floor
RUN	Move fast on foot
SAD	Unhappy
SAP	Sticky juice from a tree
SAT	Took a seat
SAY	Speak
SEA	The ocean
SET	A matching group
SEW	Stitch with needle and thread
SHY	Quiet around new people
SIP	A small drink
SIT	Take a seat
SIX	The number after five
SKI	Glide over snow
SKY	Where the clouds live
SOB	A heavy cry
SOD	A square of lawn
SOY	A bean used for sauce
SPY	A secret agent
SUM	The total
SUN	The star we see by day
TAG	A label with a name
TAN	Golden from sunshine
TAP	A light knock
TAR	Black sticky stuff used on roads
TAX	Money paid to the government
TEA	A hot drink made from leaves
THE	A very common little word
TIE	A cloth worn at the neck
TIN	A metal can
TIP	Extra money for a waiter
TON	A very heavy weight
TOO	Also
TUG	A strong pull
TWO	A pair
VAN	A roomy vehicle
VAT	A large tub
VET	A doctor for animals
VOW	A solemn promise
WAX	What a candle is made of
WAY	A path
WEB	A spider's silky trap
WHO	Which person
WHY	For what reason
WIG	A hairpiece
WIN	Take the game
WIT	Quick humor
WOK	A round pan for stir-fry
WON	Came in first
YAK	A shaggy ox of the mountains
YAM	A sweet orange root
YES	The opposite of no
YOU	The person being spoken to
ZAP	Change the channel with a remote
ZIP	Close a jacket's fastener
ZOO	A park full of animals
BAKE	Cook in the oven
BALL	A round toy you throw or kick
BAND	A group that plays music
BARN	A farm building for hay
BEAD	A small ball on a necklace
BEAK	A bird's bill
BEAN	A seed you can bake or boil
BEAR	A big furry wild animal
BEEF	Meat from cattle
BIKE	A two-wheeler you pedal
BLUE	The color of a clear sky
BOAT	A small craft for the water
BOOK	Pages bound between covers
BOOT	A tall shoe
BOWL	A round deep dish
CAKE	A frosted birthday dessert
CALF	A young cow
CALL	Phone someone
CARD	A note you send on a birthday
CITY	A large town
COLD	The opposite of hot
COOK	Make a meal
CORN	A yellow vegetable on a cob
DAWN	The day's first light
DOLL	A toy baby or person
DOOR	The way into a room
DOVE	A gentle bird, often white
DUCK	A bird that quacks
DUST	Fine dirt on a shelf
EAST	The direction of sunrise
FACE	The front of your head
FALL	Autumn, or a tumble
FARM	Land where crops grow
FISH	An animal with gills
FLAG	A country's cloth banner
FOOD	What you eat
FOOT	What a shoe covers
FROG	A hopper that lives by ponds
GATE	A door in a fence
GOAT	A horned farm animal
GOLD	A precious yellow metal
GOOD	The opposite of bad
HAIR	What grows on your head
HALF	One of two equal parts
HALL	A passage between rooms
HAND	The end of your arm
HEAD	The top of your body
HILL	A small rise of land
HOME	Where you live
HOUR	Sixty minutes
HUGE	Very, very big
JUMP	Leap into the air
KIND	Gentle and caring
KING	A royal man on a throne
KITE	A toy that rides the wind
LAKE	A body of fresh water
LAMB	A young sheep
LAMP	A light for a room
LAND	Solid ground
LAST	The final one
LATE	After the time you hoped
LEAF	A tree's flat green part
LION	A big cat with a mane
LOCK	What a key opens
LONG	Not short
LOOK	See with your eyes
LOUD	Full of sound
MAIL	Letters and packages
MILK	A white drink from cows
MOON	The bright face of the night sky
MORE	A greater amount
MOST	The greatest share
NEWS	Reports of what happened
NEXT	The one that follows
NICE	Pleasant and kind
NOON	The middle of the day
NOSE	You smell with it
NOTE	A short written message
PARK	A green space in a city
PINK	A soft red
PONY	A small horse
POOL	A place to swim
RACE	A contest of speed
RAIN	Water falling from clouds
READ	Look at written words
RICE	A grain often served in a bowl
ROAD	A way for cars
ROCK	A stone
ROOF	The cover on a house
ROOM	A space inside a house
ROOT	The underground part of a plant
SAFE	Free from harm
SALT	The white crystals in a shaker
SAND	What covers a beach
SEED	What a new plant grows from
SINK	The basin where dishes get washed
SKIN	Your body's outer cover
SNOW	White flakes from a cold sky
SOAP	What makes bath bubbles
SOCK	A soft liner for a shoe
SOFT	Not hard to the touch
SOUP	A meal you eat with a spoon
SPOT	A small mark
STAY	Remain where you are
SUIT	A matching jacket and trousers
TAIL	The part of an animal that trails behind
TALK	Speak with someone
TALL	High from the ground
TANK	A glass home for pet fish
TIME	What a clock tells
TOWN	A community smaller than a city
TURN	Change direction
WALK	Move along on foot
WARM	Pleasantly hot
WASH	Clean with soap and water
WAVE	A swell rolling toward shore
WIND	Air on the move
WING	What a bird flaps
WOLF	A wild cousin of the dog
WOOD	The material trees are made of
WOOL	A sheep's warm coat
WORD	A unit of writing
YARD	The ground around a house
YEAR	Twelve months
ZERO	Nothing at all
ZOOM	Move a camera in closer
BEACH	A sandy shore
BERRY	A small juicy fruit
BREAD	A loaf for sandwiches
BRUSH	A tool for hair or paint
CANDY	A sweet treat
CHAIR	A seat with a back
CHESS	A board game of kings and pawns
CHILD	A young person
CLOCK	It tells the hour
CLOUD	A white puff in the sky
CRANE	A tall machine that lifts
DRESS	A one-piece garment
EARTH	The planet we live on
ELBOW	Where the arm bends
FROST	Ice crystals on a cold morning
FRUIT	Apples, berries, and their kin
GLOVE	A cover for the hand
GRAPE	A fruit that grows in a bunch
GRASS	The green blades of a lawn
HEART	It beats in your chest
HONEY	A sweet gift from bees
HORSE	An animal you can ride
HOUSE	A building people live in
JELLY	A wobbly dessert
JUICE	A drink squeezed from fruit
KNIFE	The cutting tool at the table
LEMON	A sour yellow fruit
LIGHT	What a lamp gives off
LUNCH	The midday meal
MAPLE	A tree tapped for sweet sap
MOUSE	A small animal that squeaks
MOVIE	A story on a screen
MUSIC	Songs and tunes
NIGHT	The dark hours
NURSE	A caring hospital helper
OCEAN	A vast body of salt water
PANDA	A black and white bear
PARTY	A birthday gathering
PEACH	A fuzzy summer fruit
PIANO	A keyboard you play with both hands
PIZZA	A baked pie of crust, sauce, and cheese
PLANT	A living thing with leaves
PLATE	A flat dish for dinner
PUPPY	A young dog
QUEEN	A woman who rules a kingdom
QUIET	Free of noise
RADIO	A box for music and news
RIVER	Water flowing toward the sea
ROBOT	A machine that can move and work
SCALE	It tells you how heavy something is
SHARK	A large fish with a famous fin
SHEEP	A farm animal raised for wool
SHIRT	A top with sleeves and a collar
SKATE	Glide on ice
SKIRT	Clothing that hangs from the waist
SLEEP	What you do in a bed at night
SMILE	A happy look
SNACK	A small bite between meals
SNAIL	A slow mover with a shell on its back
SNAKE	A reptile with no legs
SPOON	The utensil you use for soup
STAMP	What you stick on an envelope
STICK	A small fallen branch
STORM	Wild wind and heavy rain
SUGAR	Sweet crystals for tea
SWEET	Sugary, like candy
TABLE	A flat surface for meals
TEETH	What a toothbrush cleans
THUMB	The short thick finger
TOAST	Bread heated until golden
TOOTH	One of the set you brush
TRAIL	A path through the woods
TRUCK	A sturdy vehicle for hauling
TULIP	A cup-shaped spring flower
UNCLE	A parent's brother
VISIT	Go and see someone
VOICE	The sound of a person speaking
WATCH	A small clock worn on the wrist
WATER	What a lake is full of
WHEEL	A round roller on a bike
WHALE	A giant mammal of the ocean
WORLD	Earth and all who live on it
YOUTH	The years of being young
ZEBRA	A striped wild horse
ANIMAL	A dog, a bird, or a whale
ANSWER	A reply to a question
ARTIST	Someone who draws or paints
AUTHOR	A person who writes books
BANANA	A long yellow fruit
BASKET	A woven carrier with a handle
BOTTLE	A glass or plastic container with a neck
BRIDGE	A road that crosses a river
BUCKET	A pail for carrying water
BUTTER	The spread you put on toast
BUTTON	A small fastener on a shirt
CAMERA	A tool for taking photos
CANDLE	Wax with a wick
CARROT	An orange root vegetable
CASTLE	A stone home for a king or queen
CEREAL	Breakfast that comes in a box
CHEESE	A food made from milk
CHERRY	A small red fruit with a stem
CHURCH	A building for worship
CIRCLE	A perfectly round shape
CIRCUS	A show with clowns and acrobats
CLOSET	The place coats are hung
COFFEE	A warm morning drink for grownups
COOKIE	A small sweet from the oven
COTTON	Soft white fiber made into cloth
COUSIN	The child of an aunt or uncle
COWBOY	A rider who works on a ranch
CRAYON	A stick of colored wax
DINNER	The evening meal
DOCTOR	A person trained to treat the sick
DONKEY	A sturdy animal with long ears
DRAGON	A storybook beast that breathes fire
DRAWER	A box that slides out of a desk
ENGINE	The machine that makes a car go
FAMILY	Parents, children, and the people closest to you
FARMER	A person who grows food
FATHER	A dad
FINGER	One of the five on a hand
FLOWER	A colorful bloom
FOREST	A large woods
FRIEND	Someone you trust and enjoy
GARDEN	A plot for flowers or vegetables
GARLIC	A strong-smelling cooking bulb
GENTLE	Soft and kind
GUITAR	An instrument you strum
HAMMER	A tool for driving nails
HARBOR	A sheltered place for boats
HELMET	A hard hat for safety
HOCKEY	A sport played on ice
ISLAND	Land with water on every side
JACKET	A short coat
JUNGLE	A thick tropical forest
KITTEN	A young cat
KNIGHT	A storybook hero in armor
LADDER	You climb its rungs
LETTER	A message that arrives by mail
LIZARD	A small scaly reptile
LOCKER	A narrow closet at school
MARKET	A place to buy food
MIRROR	Glass that shows your reflection
MONKEY	An animal that swings through trees
MOTHER	A mom
MOVIE	A film you watch
MUFFIN	A small round breakfast cake
MUSEUM	A building full of art or old treasures
NAPKIN	A cloth for a messy face
NEEDLE	Thread passes through its eye
NICKEL	A coin worth five cents
NOODLE	A long strand in soup
NUMBER	Three, twelve, or forty, for example
OFFICE	A room of desks and work
ONION	A vegetable that can bring tears
ORANGE	A citrus fruit you peel
PALACE	A grand home for royalty
PAPER	What you write and draw on
PARADE	A joyful march down the street
PARENT	A mother or a father
PARROT	A colorful bird that can mimic speech
PENCIL	A writing stick with an eraser
PEOPLE	Human beings, as a group
PEPPER	A spice that can make you sneeze
PICNIC	A meal eaten outdoors
PILLOW	A soft rest for your head
PILOT	The person who flies a plane
PIRATE	A storybook sailor of the high seas
PLANET	Earth is one of these
PLEASE	The word that makes a request polite
POCKET	A small pouch sewn into clothing
POTATO	A spud you can bake or mash
PRETTY	Nice to look at
PRINCE	A king's son
PUZZLE	A picture cut into pieces
RABBIT	A hopping animal with long ears
RECORD	Something you play to hear a song
RIBBON	A strip of silk for a bow
ROCKET	A craft that blasts into space
RULER	A straight edge marked for measuring
SCHOOL	Where children go to learn
SEASON	Spring, summer, fall, or winter
SECRET	Something kept quiet
SHADOW	The dark shape you cast in sunlight
SHELL	A hard cover, as on a turtle
SILVER	A shiny pale metal
SISTER	A girl or woman with the same parents
SOCCER	A game of kicks and goals
SPIDER	An eight-legged web spinner
SPRING	The season when flowers return
SQUARE	A shape with four equal sides
STREAM	A small flowing river
STREET	A road in a town
STRING	Thin cord
SUMMER	The warmest season
SUNSET	The colorful end of a day
SUPPER	A meal in the evening
TICKET	A pass into a show
TIGER	A big cat with stripes
TOMATO	A red fruit often used like a vegetable
TONGUE	You taste with it
TOWEL	What you dry off with
TOWER	A tall, narrow building
TURTLE	A slow reptile with a shell
WINDOW	A glass opening in a wall
WINTER	The coldest season
YELLOW	The color of a lemon
ZIPPER	A sliding fastener on a jacket
AIRPORT	Where airplanes take off and land
ANOTHER	One more
APRICOT	A soft orange fruit with a pit
BALANCE	Stay steady without tipping
BALLOON	A party float full of air
BATHTUB	The place you take a soak
BEDROOM	The room where the bed is
BICYCLE	A ride with two wheels and pedals
BLANKET	A warm cover on a bed
BLOSSOM	A flower just opening
CABINET	A cupboard with shelves and doors
CALENDAR	A chart of days and months
CAPTAIN	The leader of a team or a ship
CARTOON	A drawn show, often funny
CEILING	The top surface of a room
CENTRAL	Right in the middle
CHAPTER	One section of a book
CHICKEN	A bird raised for eggs
CLIMATE	The usual weather of a place
COLLEGE	School after high school
COOKIES	Small sweet bites from the oven
COUNTRY	A nation
CRICKET	A chirping insect
CRYSTAL	A clear stone that sparkles
CUPCAKE	A little cake in a paper liner
CURTAIN	Cloth hung over a window
DAYTIME	The hours when the sun is up
DESSERT	The sweet course after dinner
DIAMOND	A brilliant gem
DOLPHIN	A smart mammal of the sea
DRAWING	A picture made with pencil or pen
EVENING	The hours after afternoon
EXAMPLE	One case that shows the idea
EXCITED	Thrilled and eager
FACTORY	A building where goods are made
FANTASY	A tale full of magic
FEATHER	One light piece of a bird's coat
FIREFLY	A beetle that glows at night
FOREVER	For all time
FREEWAY	A wide road for fast cars
FRIENDS	People you like and trust
GARBAGE	Trash ready to be thrown out
GENERAL	A top officer in an army
GIRAFFE	The animal with the longest neck
GLASSES	Lenses that help some people see
GRANDMA	A parent's mother
GRANDPA	A parent's father
GROCERY	A shop for food
HAMSTER	A small pet that stuffs its cheeks
HARVEST	The gathering of ripe crops
HEALTHY	Good for your body
HISTORY	The story of what has already happened
HOLIDAY	A day set aside to celebrate
HORIZON	The line where sky meets land
HUNDRED	Ten times ten
HUSBAND	A man who is married
ICEBERG	A huge chunk of ice floating at sea
JOURNAL	A private notebook of days
JOURNEY	A long trip
KETCHUP	A red sauce for fries
KITCHEN	The room where meals are cooked
KITTENS	Young cats
LADYBUG	A small red beetle with black spots
LANTERN	A light you can carry
LAUNDRY	Clothes waiting to be washed
LEATHER	Material made from animal hide
LETTUCE	A leafy green for salads
LIBRARY	A building full of books to borrow
LOBSTER	An ocean animal with big claws
LUGGAGE	Bags packed for a trip
MACHINE	A device built to do a job
MAGICAL	Full of wonder, as a fairy tale
MANAGER	The person in charge of a shop or team
MARBLES	Small glass balls for a game
MESSAGE	A note you send someone
MINUTES	Sixty of them make an hour
MORNING	The early part of the day
MOUNTAIN	A very high hill
MYSTERY	A story built around a puzzle
NECKTIE	A strip of cloth knotted at the collar
NUMBERS	Figures such as 1, 2, and 3
NURSERY	A baby's room
OCTOPUS	A sea creature with eight arms
ORANGES	Citrus fruits you can peel
OUTSIDE	Not in a building
PACKAGE	A wrapped box in the mail
PAINTER	A person who paints pictures or walls
PANCAKE	A flat round breakfast cake
PARENTS	A mother and a father
PARTNER	A person you team up with
PEANUTS	Snack nuts that grow underground
PENCILS	Writing sticks with erasers
PENGUIN	A black and white bird of the ice
PERFECT	Without a flaw
PICTURE	A photo or a drawing
PILLOWS	Soft cushions for a bed
PLANETS	Worlds that travel around a sun
POPCORN	A fluffy snack at the movies
PRESENT	A gift wrapped with a bow
PROBLEM	A question that needs solving
PUMPKIN	A big orange gourd of autumn
PUPPIES	Young dogs
PUZZLES	Jigsaws and other brain teasers
RABBITS	Hopping animals with long ears
RAINBOW	A colored arch after the rain
READING	What you do with a book
ROOSTER	The male bird of the henhouse
SANDALS	Open shoes for warm weather
SAUSAGE	Seasoned meat in a casing
SCIENCE	The study of how the world works
SECRETS	Things people keep to themselves
SHELTER	A place that keeps you safe and dry
SILENCE	The absence of sound
SINGING	Making music with the voice
SLIPPER	A soft shoe for wearing indoors
SNOWMAN	A figure rolled from packed snow
SOLDIER	A person who serves in an army
SPARKLE	Shine in little flashes
SPECIAL	Out of the ordinary
SPINACH	A dark leafy green
STADIUM	A big arena for sports
STATION	A stop where trains arrive
STORIES	Tales you read or tell
STRANGE	Odd and unexpected
STUDENT	A person who goes to school to learn
SUCCESS	A good result after effort
SUNRISE	The sky's glow as day begins
SWEATER	A warm knitted top
TEACHER	The person who leads a class
THEATER	A place to see a play or a film
THUNDER	The boom that follows lightning
TONIGHT	This coming evening
TRACTOR	A strong vehicle used on a farm
TRAFFIC	Cars and trucks moving along a road
TROUBLE	A difficulty
TRUMPET	A bright brass horn
TUNNEL	A passage dug through or under
TURKEY	A large bird of the harvest feast
UNIFORM	Matching clothes for a team
VACATION	Time away from work or school
VANILLA	A familiar flavor of ice cream
VILLAGE	A community smaller than a town
VIOLIN	A small string instrument played with a bow
VOLCANO	A mountain that can erupt
WAFFLES	Crisp breakfast cakes full of pockets
WEATHER	Sun, rain, wind, and the rest
WEDDING	The celebration of a marriage
WEEKEND	Saturday and Sunday
WHISTLE	A small pipe you blow
WINDOWS	Glass openings that let in light
WONDERS	Sights that fill you with awe
AIRMAIL	Letters sent by airplane
ARTSHOW	A public display of paintings
BIGDEAL	A matter of real importance
BUSFARE	What you pay to ride a city bus
BUSSTOP	The place you wait for a city bus
CABRIDE	A trip in a taxi
CARWASH	A place where cars get scrubbed
CATFOOD	Dinner for a purring pet
CORNDOG	A sausage on a stick, fried in batter
DOGPARK	A fenced place where dogs can run
DOGSHOW	A contest for well-groomed dogs
FAIRPLAY	Honest play by the rules
GAMEDAY	The day the big match is played
GOODEGG	A kind and reliable person
HANDBAG	A bag carried by its handle
HAYRIDE	A wagon trip over a bed of straw
HEIGHTS	Measures of how tall things are
HOMERUN	A hit that lets the batter circle the bases
HOTDOGS	Sausages in buns, classic ballpark food
ICECUBE	One frozen square for a cold drink
LOWTIDE	When the sea draws back from the beach
MAILBOX	The box where letters are delivered
NEWMOON	The phase when the moon looks dark
NEWYEAR	The fresh start when the calendar turns
OAKTREE	A large tree that drops acorns
PETSHOP	A store for animals and their supplies
POPQUIZ	A surprise test
RACECAR	A car built to go very fast
ROADMAP	A paper guide for a drive
ROCKBAND	A group that plays loud music
SANDBOX	A play box filled with sand
SEASALT	Crystals gathered from the ocean
SKITRIP	A vacation on the ski slopes
SNOWDAY	A day off because snow closed school
SODAPOP	A sweet fizzy drink
TIMEOUT	A short break in a game
TOOLBOX	A case that holds hammers and such
WORKDAY	A day spent on the job
COMPASS	A tool that points north
CONCERT	A live music performance
CRAYONS	Sticks of colored wax
CUSTARD	A sweet baked or stirred pudding
DRAWERS	Sliding boxes in a dresser
FIREMAN	A firefighter
FISHING	Trying to catch fish
GARDENS	Plots of flowers and vegetables
GRAVITY	The pull that keeps us on the ground
HALFWAY	In the middle of a trip
HANDFUL	As much as a hand can hold
HELPFUL	Glad to lend a hand
HONESTY	The habit of telling the truth
JACKETS	Short coats
KINGDOM	The land a king or queen rules
KNIGHTS	Storybook heroes in armor
LADDERS	Things you climb rung by rung
LESSONS	What a teacher teaches
LETTERS	Messages sent by mail
MAGNETS	Metal pieces that stick to the fridge
MAILMAN	The person who delivers the mail
MATCHES	Little sticks that strike a flame
MISTAKE	Something done wrong
MONKEYS	Animals that swing through trees
MUFFINS	Small round breakfast cakes
MUSEUMS	Buildings full of art or treasures
MUSTARD	A yellow sauce for hot dogs
NATURAL	Coming from nature
NOTHING	Not a single thing
OCTOBER	The month of pumpkins and falling leaves
PARKING	Leaving a car in a space
PARTIES	Birthday gatherings
PATIENT	Willing to wait calmly
PATTERN	A design that repeats
PERFUME	A pleasant scent you wear
PIGEONS	City birds that coo
PLASTIC	A light material bottles are made from
PLEASED	Happy about something
POCKETS	Small pouches sewn into clothes
PRETEND	Make believe
PUDDING	A soft sweet dessert
PYRAMID	A triangle-sided tomb of ancient Egypt
QUARTER	A coin worth twenty-five cents
RAILWAY	The tracks a train runs on
RAISINS	Dried grapes
REPTILE	A snake, a lizard, or a turtle
ROCKETS	Craft that blast into space
SAILING	Traveling by wind and boat
SCRATCH	A light scrape on the skin
SEAWEED	Plants that grow in the ocean
SECONDS	The tiny ticks of a clock
SKATING	Gliding on ice or wheels
SLEEVES	The parts of a shirt that cover the arms
SOMEONE	Some person
SQUARES	Shapes with four equal sides
STARTED	Got going
STICKER	A sticky picture you peel and press
STOMACH	Where food goes after you swallow
STORAGE	A place for keeping things
STREETS	Roads in a town
SUBJECT	A class at school, such as math
SUPPORT	Hold up, or cheer for
SURFACE	The outside or the top
SWIMMER	A person moving through water
TICKETS	Passes into a show
TOASTER	The appliance that browns bread
TRAILER	A wagon pulled behind a vehicle
TRAINER	A person who coaches a team
TUESDAY	The day after Monday
VEHICLE	A car, a bus, or a truck
VINEGAR	A sour liquid used in dressing
VISITOR	A person who comes to see you
WAITING	Staying until something happens
WELCOME	A warm hello
WHISPER	Speak very softly
WISHING	Hoping for something
WRITING	Putting words on paper
`.trim();

function lettersOnly(clue) {
  return clue.toUpperCase().replace(/[^A-Z]/g, '');
}

const dict = new Map(existing);
const fresh = [];
for (const line of added.split('\n')) {
  const tab = line.indexOf('\t');
  const word = line.slice(0, tab).trim().toUpperCase();
  const clue = line.slice(tab + 1).trim();
  if (!/^[A-Z]+$/.test(word) || !clue) throw new Error(`bad line ${line}`);
  if (lettersOnly(clue).includes(word)) {
    console.error(`answer in clue ${word}: ${clue}`);
    continue;
  }
  fresh.push([word, clue]);
  if (!dict.has(word)) dict.set(word, clue);
}

const clueOwners = new Map();
for (const [word, clue] of dict) {
  const key = clue.trim().toLowerCase();
  if (!clueOwners.has(key)) clueOwners.set(key, []);
  clueOwners.get(key).push(word);
}
const clueDupes = [...clueOwners.entries()].filter(([, words]) => words.length > 1);
if (clueDupes.length) {
  console.log('shared clues (ok across puzzles, blocked inside one grid)');
  for (const [clue, words] of clueDupes) console.log(`  ${words.join(', ')} :: ${clue}`);
}

const BANNED = new Set(`
ESNE ALEE ETUI ANOA ERNE OLEO SMEE ESSE NENE STOA AIT EFT OCA UTE SERA EPEE ADIT AMAH ANIL APER
AAL ALA NTH ETH ESS ERS EDH AINE OKE SHIT FUCK DAMN HELL PORN SLUT PISS CRAP DICK COCK
TAD RYE YEN SLY RUT HUB FED EELS OBOE AMID ACRE AIDE UNDUE STINT WIELD WOKEN SMIRK FORTE
HERON SCONE PINTO PLEAT ELITE EASEL DECAY DREAD KNELT USHER TONIC TENOR FLARE FLOWN
`.split(/\s+/));

const ALLOW_EXISTING = new Set(`
ABLE ALSO AREA BACK BELL BELT BOSS CAMP CHAT COIN COME COOL CRAB CROW DARK DASH DECK DEED DEER DESK DISH
DOES EDGE ELSE EVEN EVER FAIR FAST FLAT FLOW FORK FORM GIFT HARD HAVE HERE HIDE HOLE HOPE IDEA INTO IRON
KEPT KNEE LIFE LIME LINE LIST LIVE LOVE MEAL MEAT MEET MUST NAME NEAR NEED NEST ONCE ONLY OPEN OVEN OVER
PART PASS PATH PINE PLAY POST RIDE RISE ROSE SEAT SEEN SEND SHIP SHOE SHOP SHUT SLOW SONG STAR STEP STOP
SWIM TEAM TENT TREE WALL WEEK WEST WHAT WIDE WIRE
ACTOR AGAIN AGENT AGREE ALARM ALERT ALIKE ALIVE AMEND APPLE BEGIN BELLY BELOW BOARD BONUS CAMEL CHILI
CLEAR CLOSE COLOR COULD COURT DANCE DELAY DIGIT EAGER EAGLE ENTER ERASE EVENT EVERY FENCE FINAL FORCE
FRAME GUIDE HAVEN HINGE HUMID IGLOO IMAGE INDEX LATTE LLAMA LOGIN LOVER LOWER MANGO MELON MONEY ORDER
ORGAN OTHER OTTER OWNER PAPER PASTA PEARL PILOT ROUND SALAD SCENE SINCE SOUND STAGE STEAM STONE STORE
STOVE SUPER THERE THREE THROW TOTAL TOWEL TRASH TREAT TRULY UNDER UNTIL UPPER WAGON WHOLE WOULD
AID ARC ARE ARK ASH BAD BAR BET BUN CAP COD CRY DEN DEW DRY END FAN FAT FRY KEY KIT LAY LED LEG LET
LOT MET MOP NET ODD OFF PAW PAY PUT RAM RAP RED RID ROT RUB SAW SHE SON SPA TAB TEN TOE TOP TOW TOY
TRY TUB USE WED WET YET
`.split(/\s+/));

const byLen = new Map();
for (const [word, clue] of dict) {
  if (BANNED.has(word)) continue;
  const isNew = fresh.some(([w]) => w === word);
  if (!isNew && !ALLOW_EXISTING.has(word)) continue;
  if (!byLen.has(word.length)) byLen.set(word.length, []);
  byLen.get(word.length).push(word);
}
for (const [len, words] of byLen) {
  words.sort();
  console.log('len', len, words.length);
}

function slotsOf(rows) {
  const n = rows.length;
  const slots = [];
  for (let r = 0; r < n; r++) {
    let cells = [];
    for (let c = 0; c < n; c++) {
      if (rows[r][c] === '#') {
        if (cells.length) slots.push({ dir: 'across', cells });
        cells = [];
      } else cells.push({ r, c });
    }
    if (cells.length) slots.push({ dir: 'across', cells });
  }
  for (let c = 0; c < n; c++) {
    let cells = [];
    for (let r = 0; r < n; r++) {
      if (rows[r][c] === '#') {
        if (cells.length) slots.push({ dir: 'down', cells });
        cells = [];
      } else cells.push({ r, c });
    }
    if (cells.length) slots.push({ dir: 'down', cells });
  }
  return slots;
}

function patternOf(grid, cells) {
  let s = '';
  for (const cell of cells) {
    const ch = grid[cell.r][cell.c];
    s += ch === '.' ? '?' : ch;
  }
  return s;
}

function matches(word, pat) {
  for (let i = 0; i < word.length; i++) if (pat[i] !== '?' && pat[i] !== word[i]) return false;
  return true;
}

function candidates(grid, slot, used) {
  const pat = patternOf(grid, slot.cells);
  const list = byLen.get(slot.cells.length) ?? [];
  const out = [];
  for (const word of list) {
    if (used.has(word)) continue;
    if (matches(word, pat)) out.push(word);
  }
  return out;
}

function place(grid, slot, word) {
  const prev = slot.cells.map((cell) => grid[cell.r][cell.c]);
  slot.cells.forEach((cell, i) => {
    grid[cell.r][cell.c] = word[i];
  });
  return prev;
}

function restore(grid, slot, prev) {
  slot.cells.forEach((cell, i) => {
    grid[cell.r][cell.c] = prev[i];
  });
}

const wordSet = new Map();
for (const [len, words] of byLen) wordSet.set(len, new Set(words));

function solve(rows, seed, nodeCap) {
  const slots = slotsOf(rows);
  const grid = rows.map((row) => row.split(''));
  let nodes = 0;
  let state = seed >>> 0;
  const rnd = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  function pickOrder(list) {
    const copy = list.slice();
    const limit = Math.min(copy.length, 24);
    for (let i = 0; i < limit; i++) {
      const j = i + Math.floor(rnd() * (copy.length - i));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, limit);
  }
  function openSlot(slot) {
    return slot.cells.some((cell) => grid[cell.r][cell.c] === '.');
  }
  function filledWord(slot) {
    let word = '';
    for (const cell of slot.cells) word += grid[cell.r][cell.c];
    return word;
  }
  function taken() {
    const words = new Set();
    const clues = new Set();
    for (const slot of slots) {
      if (openSlot(slot)) continue;
      const word = filledWord(slot);
      const known = wordSet.get(word.length);
      if (!known || !known.has(word)) return null;
      if (words.has(word)) return null;
      const clue = dict.get(word).trim().toLowerCase();
      if (clues.has(clue)) return null;
      words.add(word);
      clues.add(clue);
    }
    return words;
  }
  function dfs() {
    if (nodes > nodeCap) return false;
    nodes += 1;
    const words = taken();
    if (!words) return false;
    let best = null;
    for (const slot of slots) {
      if (!openSlot(slot)) continue;
      const cands = candidates(grid, slot, words);
      if (cands.length === 0) return false;
      if (!best || cands.length < best.cands.length) {
        best = { slot, cands };
        if (cands.length === 1) break;
      }
    }
    if (!best) return true;
    for (const word of pickOrder(best.cands)) {
      const prev = place(grid, best.slot, word);
      if (dfs()) return true;
      restore(grid, best.slot, prev);
    }
    return false;
  }
  const ok = dfs();
  if (!ok) return null;
  return { grid: grid.map((row) => row.join('')), nodes, words: [...taken()] };
}

const patterns = [
  ['...#...', '...#...', '.......', '##...##', '.......', '...#...', '...#...'],
  ['.....##', '.....##', '......#', '...#...', '#......', '##.....', '##.....'],
  ['#....##', '......#', '......#', '...#...', '#......', '#......', '##....#'],
  ['.....##', '......#', '......#', '...#...', '#......', '#......', '##.....'],
  ['##...##', '......#', '.......', '...#...', '.......', '#......', '##...##'],
  ['....###', '.....##', '.......', '...#...', '.......', '##.....', '###....'],
];

const found = [];
const seen = new Set();
const longUse = new Map();
const started = Date.now();

function longWords(words) {
  return words.filter((word) => word.length >= 6);
}

const DULL = new Set(`
ASH SHE TAB SPA ARC LAY LED MET RID ROT RUB RAP COD FED TAD RYE YEN HUB RUT SLY ARE WAS HAD DID GOT
NOT NOW TOO WHO WHY HOW MAY CAN OUR OUT OLD ONE ALL ANY AGE AGO YET OFF ODD LET LOT USE WED THE AND BUT
`.split(/\s+/));

function wordScore(word) {
  if (DULL.has(word)) return -4;
  if (word.length === 3) return 2;
  return 3;
}

function rotate(list, seed) {
  const shift = seed % list.length;
  return list.slice(shift).concat(list.slice(0, shift));
}

function fillPatternA(seed) {
  const sevens = byLen.get(7).filter((word) => (longUse.get(word) ?? 0) < 3);
  const threes = byLen.get(3);
  const threeSet = new Set(threes);
  if (sevens.length < 4) return null;
  const acrossA = rotate(sevens, seed);
  const acrossB = rotate(sevens, seed * 7 + 3);
  let pairs = 0;
  for (const row2 of acrossA) {
    for (const row4 of acrossB) {
      if (row2 === row4) continue;
      pairs += 1;
      if (pairs > 6000) return null;
      const col2s = sevens.filter((word) => word !== row2 && word !== row4 && word[2] === row2[2] && word[4] === row4[2]);
      if (!col2s.length) continue;
      const col4s = sevens.filter((word) => word !== row2 && word !== row4 && word[2] === row2[4] && word[4] === row4[4]);
      for (const col2 of col2s) {
        for (const col4 of col4s) {
          const spine = new Set([row2, row4, col2, col4]);
          if (spine.size < 4) continue;
          let midWord = '';
          let row3 = '';
          let midScore = -999;
          for (const three of threes) {
            if (DULL.has(three)) continue;
            if (three[0] !== row2[3] || three[2] !== row4[3]) continue;
            const across = col2[3] + three[1] + col4[3];
            if (!threeSet.has(across) || DULL.has(across)) continue;
            if (spine.has(three) || spine.has(across) || three === across) continue;
            if (dict.get(three).trim().toLowerCase() === dict.get(across).trim().toLowerCase()) continue;
            const score = wordScore(three) + wordScore(across);
            if (score > midScore) {
              midScore = score;
              midWord = three;
              row3 = across;
            }
          }
          if (!midWord) continue;
          const used = new Set([...spine, midWord, row3]);
          const grid = [
            '.......',
            '.......',
            row2,
            '##...##',
            row4,
            '.......',
            '.......',
          ].map((row) => row.split(''));
          grid[0][2] = col2[0];
          grid[1][2] = col2[1];
          grid[3][2] = col2[3];
          grid[3][3] = midWord[1];
          grid[3][4] = col4[3];
          grid[5][2] = col2[5];
          grid[6][2] = col2[6];
          grid[0][4] = col4[0];
          grid[1][4] = col4[1];
          grid[5][4] = col4[5];
          grid[6][4] = col4[6];
          grid[0][3] = '#';
          grid[1][3] = '#';
          grid[5][3] = '#';
          grid[6][3] = '#';
          grid[3][0] = '#';
          grid[3][1] = '#';
          grid[3][5] = '#';
          grid[3][6] = '#';

          const corners = [
            { r: 0, c: 0, ends: [col2[0], col2[1]], downs: [row2[0], row2[1]] },
            { r: 0, c: 4, ends: [col4[0], col4[1]], downs: [row2[5], row2[6]] },
            { r: 5, c: 0, ends: [col2[5], col2[6]], downs: [row4[0], row4[1]], below: true },
            { r: 5, c: 4, ends: [col4[5], col4[6]], downs: [row4[5], row4[6]], below: true },
          ];
          let ok = true;
          let score = [...used].reduce((sum, word) => sum + wordScore(word), 0);
          for (const corner of corners) {
            const fit = bestCorner(threes, threeSet, used, corner, seed + score);
            if (!fit) {
              ok = false;
              break;
            }
            for (const word of fit.words) used.add(word);
            score += fit.score;
            const [r0, r1] = fit.rows;
            if (corner.below) {
              grid[corner.r][corner.c] = r0[0];
              grid[corner.r][corner.c + 1] = r0[1];
              grid[corner.r + 1][corner.c] = r1[0];
              grid[corner.r + 1][corner.c + 1] = r1[1];
            } else {
              grid[corner.r][corner.c] = r0[0];
              grid[corner.r][corner.c + 1] = r0[1];
              grid[corner.r + 1][corner.c] = r1[0];
              grid[corner.r + 1][corner.c + 1] = r1[1];
            }
          }
          if (!ok) continue;
          if (score < 20) continue;
          return { grid: grid.map((row) => row.join('')), words: [...used], nodes: pairs, score };
        }
      }
    }
  }
  return null;
}

function bestCorner(threes, threeSet, used, corner, salt) {
  const row0s = threes.filter((word) => word[2] === corner.ends[0] && !used.has(word) && !DULL.has(word));
  const row1s = threes.filter((word) => word[2] === corner.ends[1] && !used.has(word) && !DULL.has(word));
  let best = null;
  let seenLocal = 0;
  for (const r0 of row0s) {
    for (const r1 of row1s) {
      if (r0 === r1) continue;
      const d0 = r0[0] + r1[0] + corner.downs[0];
      const d1 = r0[1] + r1[1] + corner.downs[1];
      if (corner.below) {
        // downs read top to bottom, and these rows are the top of the bottom block
      }
      const down0 = corner.below ? corner.downs[0] + r0[0] + r1[0] : d0;
      const down1 = corner.below ? corner.downs[1] + r0[1] + r1[1] : d1;
      const pack = [r0, r1, down0, down1];
      if (new Set(pack).size < 4) continue;
      if (pack.some((word) => used.has(word) || !threeSet.has(word) || DULL.has(word))) continue;
      const clues = new Set([...used].map((word) => dict.get(word).trim().toLowerCase()));
      if (pack.some((word) => clues.has(dict.get(word).trim().toLowerCase()))) continue;
      const localClues = pack.map((word) => dict.get(word).trim().toLowerCase());
      if (new Set(localClues).size < 4) continue;
      const score = pack.reduce((sum, word) => sum + wordScore(word), 0);
      seenLocal += 1;
      const rank = score * 1000 + ((salt + seenLocal * 17) % 97);
      if (!best || rank > best.rank) best = { rows: [r0, r1], words: pack, score, rank };
    }
  }
  return best;
}

for (let round = 0; round < 400 && found.length < 44; round++) {
  const result = fillPatternA(1000 + round * 19);
  if (!result) continue;
  const sig = result.grid.join('/');
  if (seen.has(sig)) continue;
  const longs = longWords(result.words);
  if (longs.some((word) => (longUse.get(word) ?? 0) >= 3)) continue;
  seen.add(sig);
  for (const word of longs) longUse.set(word, (longUse.get(word) ?? 0) + 1);
  found.push({ pattern: 0, grid: result.grid, words: result.words, nodes: result.nodes });
  console.log('found', found.length, 'score', result.score, 'in', Date.now() - started, 'ms', result.grid.join('/'));
}

console.log('total', found.length, 'elapsed', Date.now() - started);
const byPattern = {};
for (const item of found) byPattern[item.pattern] = (byPattern[item.pattern] ?? 0) + 1;
console.log(byPattern);

const payload = found.slice(0, 42).map((item, index) => ({
  id: String(65 + index).padStart(3, '0'),
  grid: item.grid,
  pattern: item.pattern,
}));
writeFileSync('/tmp/midi-puzzles.json', JSON.stringify(payload, null, 2));

const usedWords = new Set(payload.flatMap((item) => {
  const words = [];
  for (const row of item.grid) {
    for (const part of row.split('#')) if (part.length >= 3) words.push(part);
  }
  const n = item.grid.length;
  for (let c = 0; c < n; c++) {
    let cur = '';
    for (let r = 0; r < n; r++) {
      const ch = item.grid[r][c];
      if (ch === '#') {
        if (cur.length >= 3) words.push(cur);
        cur = '';
      } else cur += ch;
    }
    if (cur.length >= 3) words.push(cur);
  }
  return words;
}));
const newLines = [];
for (const word of [...usedWords].sort()) {
  if (!existing.has(word)) newLines.push(`${word}\t${dict.get(word)}`);
}
writeFileSync('/tmp/midi-new-clues.tsv', newLines.join('\n') + '\n');
console.log('new clues', newLines.length, 'used words', usedWords.size);
